const xlsx = require('xlsx');
const controller = require('../controllers/excelUniversalController');
const Event = require('../models/Event');
const Admin = require('../models/Admin');
const Category = require('../models/Category');

async function testValidationErrors() {
    console.log('Testing specific validation error reporting...');

    Admin.findOne = async () => ({ _id: '654321098765432109876543' });
    Category.find = () => ({
        sort: () => ({ lean: async () => [{ name: 'Technical Fest', code: 'Technical' }] }),
        lean: async () => [{ name: 'Technical Fest', code: 'Technical' }]
    });
    Event.find = () => ({
        sort: () => ({ lean: async () => [] }),
        lean: async () => []
    });

    const testRows = [
        controller.EXACT_HEADERS,
        // Row 2: Valid
        ['KLP-001', 'Valid Event', 'Technical Fest', 'Hackathon', '2026-11-25', 'Lab 1', '09:00 AM', '05:00 PM', '₹5000', '', '', '', '', 'Desc', '', '', 'Rule 1', 'Dr. A', '9894', 'Mr. B', '9080', ''],
        // Row 3: Blank spacer row (should be skipped!)
        ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
        // Row 4: Missing Event Title (has other info -> should report error on Row 4)
        ['KLP-002', '', 'Technical Fest', 'Workshop', '2026-11-25', 'Lab 2', '09:00 AM', '', '', '', '', '', '', 'Desc', '', '', '', '', '', '', '', ''],
        // Row 5: Missing Venue (should report error on Row 5)
        ['KLP-003', 'Event 3', 'Technical Fest', 'Workshop', '2026-11-25', '', '09:00 AM', '', '', '', '', '', '', 'Desc', '', '', '', '', '', '', '', ''],
        // Row 6: Invalid Date (should report error on Row 6)
        ['KLP-004', 'Event 4', 'Technical Fest', 'Workshop', 'invalid-date', 'Lab 4', '09:00 AM', '', '', '', '', '', '', 'Desc', '', '', '', '', '', '', '', ''],
        // Row 7: Duplicate Event ID (duplicate of KLP-001)
        ['KLP-001', 'Different Event Title', 'Technical Fest', 'Workshop', '2026-11-25', 'Lab 5', '09:00 AM', '', '', '', '', '', '', 'Desc', '', '', '', '', '', '', '', '']
    ];

    const wb = xlsx.utils.book_new();
    const ws = xlsx.utils.aoa_to_sheet(testRows);
    xlsx.utils.book_append_sheet(wb, ws, 'Events');
    const buf = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

    let result = null;
    await controller.previewUniversalImport({
        file: { originalname: 'Errors_Test.xlsx', buffer: buf },
        body: { targetCategory: '' }
    }, {
        status: () => {},
        json: (d) => { result = d; }
    });

    console.log('Summary:', result.summary);
    console.log('Blank rows skipped:', result.summary.blankRowsSkipped);
    if (result.summary.blankRowsSkipped !== 1) throw new Error('Expected 1 blank row skipped');
    if (result.summary.totalEvents !== 5) throw new Error('Expected 5 events (1 valid, 4 error)');
    if (result.summary.validCount !== 1) throw new Error('Expected 1 valid event');
    if (result.summary.errorCount !== 4) throw new Error('Expected 4 error events');

    const missingTitle = result.events.find(e => e.rowNum === 4);
    console.log('Row 4 error:', missingTitle.errors);
    if (!missingTitle.errors.includes('Event Title is required.')) throw new Error('Missing title error not reported');

    const missingVenue = result.events.find(e => e.rowNum === 5);
    console.log('Row 5 error:', missingVenue.errors);
    if (!missingVenue.errors.includes('Venue is required.')) throw new Error('Missing venue error not reported');

    const invalidDate = result.events.find(e => e.rowNum === 6);
    console.log('Row 6 error:', invalidDate.errors);
    if (!invalidDate.errors[0].includes('Valid Date (YYYY-MM-DD) is required')) throw new Error('Invalid date error not reported');

    const dupId = result.events.find(e => e.rowNum === 7);
    console.log('Row 7 error:', dupId.errors);
    if (!dupId.errors[0].includes('Duplicate Event ID')) throw new Error('Duplicate Event ID error not reported');

    console.log('ALL ERROR VALIDATION CHECKS PASSED PERFECTLY!');
}

testValidationErrors().catch(e => {
    console.error('Error validation test failed:', e);
    process.exit(1);
});

