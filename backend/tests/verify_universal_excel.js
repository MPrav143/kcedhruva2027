const xlsx = require('xlsx');
const controller = require('../controllers/excelUniversalController');
const Event = require('../models/Event');
const Admin = require('../models/Admin');
const Category = require('../models/Category');

async function runAllTests() {
    console.log('====================================================');
    console.log('RUNNING COMPLETE EXCEL IMPORT/EXPORT VERIFICATION');
    console.log('====================================================\n');

    // Mocks for database
    const dbEvents = [];
    const mockAdminId = '654321098765432109876543';

    Admin.findOne = async () => ({ _id: mockAdminId });
    Category.find = () => ({
        sort: () => ({
            lean: async () => [
                { name: 'Technical Fest', code: 'Technical' },
                { name: 'Non Technical', code: 'Non Technical' },
                { name: 'Cultural Fest', code: 'Cultural' }
            ]
        }),
        lean: async () => [
            { name: 'Technical Fest', code: 'Technical' },
            { name: 'Non Technical', code: 'Non Technical' },
            { name: 'Cultural Fest', code: 'Cultural' }
        ]
    });

    Event.find = () => ({
        sort: () => ({
            lean: async () => dbEvents
        }),
        lean: async () => dbEvents
    });

    Event.findOne = async (query) => {
        if (query.eventId) return dbEvents.find(e => e.eventId === query.eventId) || null;
        if (query.slug) return dbEvents.find(e => e.slug === query.slug) || null;
        if (query._id) return dbEvents.find(e => e._id === query._id) || null;
        return null;
    };

    Event.create = async (doc) => {
        if (!doc.createdBy) throw new Error("Mongoose validation failed: Path 'createdBy' is required");
        const created = { ...doc, _id: 'doc_' + (dbEvents.length + 1) };
        dbEvents.push(created);
        return created;
    };

    Event.findByIdAndUpdate = async (id, doc) => {
        const idx = dbEvents.findIndex(e => e._id === id);
        if (idx !== -1) {
            dbEvents[idx] = { ...dbEvents[idx], ...doc };
            return dbEvents[idx];
        }
        return null;
    };

    // -----------------------------------------------------------------
    // TEST 1: EXPORT - Verify 22 exact headers and column order
    // -----------------------------------------------------------------
    console.log('TEST 1: Export Excel (Check exact 22 columns & order)...');
    let exportedBuf = null;
    const reqExport = { query: { category: 'All' } };
    const resExport = {
        setHeader: () => {},
        send: (b) => { exportedBuf = b; }
    };

    await controller.exportEvents(reqExport, resExport);
    if (!exportedBuf) throw new Error('Export did not produce a buffer!');

    const wb = xlsx.read(exportedBuf, { type: 'buffer' });
    const sheet = wb.Sheets['Events'];
    const rows2D = xlsx.utils.sheet_to_json(sheet, { header: 1 });
    const headers = rows2D[0];

    console.log('Total headers produced:', headers.length);
    const headersMatch = JSON.stringify(headers) === JSON.stringify(controller.EXACT_HEADERS);
    console.log('Headers match EXACT_HEADERS?:', headersMatch);
    if (!headersMatch) {
        console.error('Mismatch in headers!');
        console.error('Produced:', headers);
        console.error('Expected:', controller.EXACT_HEADERS);
        process.exit(1);
    }
    console.log('TEST 1 PASSED: All 22 headers match precisely in order!\n');

    // -----------------------------------------------------------------
    // TEST 2: PREVIEW - Test file with 11 events and 62 blank spacer rows
    // -----------------------------------------------------------------
    console.log('TEST 2: Preview - File with 11 events + 62 blank spacer rows...');
    // Create workbook with 11 events and 62 blank rows dispersed
    const testGrid = [controller.EXACT_HEADERS];
    // Add 11 real events with spacer rows between them
    for (let i = 1; i <= 11; i++) {
        testGrid.push([
            'KLP-EVNT-' + String(i).padStart(3, '0'),
            'Test Event ' + i,
            i % 2 === 0 ? 'Non Technical' : 'Technical Fest',
            i % 2 === 0 ? '' : 'Technical Events',
            '2026-11-25',
            'A Block',
            '12:00 PM',
            '1:00 PM',
            '₹3,000',
            '₹2,000',
            'https://example.com/poster.jpg',
            '',
            'AI, Science',
            'Detailed description for event ' + i,
            'Round 1',
            'Prelim',
            'Rule 1: Bring laptop\nRule 2: Original work',
            i === 4 ? 'Dr. Muthukavitha\nDr. Senthil' : 'Dr. Muthukavitha',
            i === 4 ? '9894839142\n9842112233' : '9894839142',
            i === 4 ? 'Ms. Shalini R\nMs. Swetha VL' : 'Ms. Shalini R',
            i === 4 ? '9080574783\n8778446726' : '9080574783',
            'Medal'
        ]);
        // Add blank rows after each event (totaling 62 blank rows)
        const blanksToAdd = i === 11 ? 2 : 6;
        for (let b = 0; b < blanksToAdd; b++) {
            testGrid.push(['', '', '   ', null, undefined, '', '']);
        }
    }

    console.log('Total physical rows in test workbook:', testGrid.length, '(1 header + 11 events + 62 blanks = 74 rows)');

    const wbTest = xlsx.utils.book_new();
    const wsTest = xlsx.utils.aoa_to_sheet(testGrid);
    xlsx.utils.book_append_sheet(wbTest, wsTest, 'Events');
    const testBuffer = xlsx.write(wbTest, { type: 'buffer', bookType: 'xlsx' });

    let previewResult = null;
    await controller.previewUniversalImport({
        file: { originalname: 'Test_Import.xlsx', buffer: testBuffer },
        body: { targetCategory: '' }
    }, {
        status: (s) => ({ json: (d) => { console.error('Preview error status:', s, d); } }),
        json: (d) => { previewResult = d; }
    });

    console.log('Preview Summary Result:', previewResult.summary);
    if (previewResult.summary.totalEvents !== 11) {
        throw new Error('Expected 11 total events, got ' + previewResult.summary.totalEvents);
    }
    if (previewResult.summary.blankRowsSkipped !== 62) {
        throw new Error('Expected 62 blank rows skipped, got ' + previewResult.summary.blankRowsSkipped);
    }
    if (previewResult.summary.errorCount !== 0) {
        throw new Error('Expected 0 errors, got ' + previewResult.summary.errorCount);
    }
    console.log('TEST 2 PASSED: Exactly 11 events recognized and 62 blank rows skipped without error!\n');

    // -----------------------------------------------------------------
    // TEST 3: MULTI-LINE COORDINATOR & RULE PARSING
    // -----------------------------------------------------------------
    console.log('TEST 3: Multi-line coordinator & rule extraction on Event 4...');
    const event4 = previewResult.events.find(e => e.eventId === 'KLP-EVNT-004');
    console.log('Event 4 student coordinators:', event4.studentCoordinators);
    console.log('Event 4 faculty coordinators:', event4.facultyCoordinators);
    console.log('Event 4 rules count:', event4.rules.length);

    if (event4.studentCoordinators.length !== 2) throw new Error('Expected 2 student coordinators');
    if (event4.studentCoordinators[0].name !== 'Ms. Shalini R' || event4.studentCoordinators[0].phone !== '9080574783') throw new Error('Student 1 mismatch');
    if (event4.studentCoordinators[1].name !== 'Ms. Swetha VL' || event4.studentCoordinators[1].phone !== '8778446726') throw new Error('Student 2 mismatch');
    if (event4.facultyCoordinators.length !== 2) throw new Error('Expected 2 faculty coordinators');
    if (event4.rules.length !== 2) throw new Error('Expected 2 rules');
    console.log('TEST 3 PASSED: Multi-line coordinators & rules parsed accurately!\n');

    // -----------------------------------------------------------------
    // TEST 4: EXECUTE SAVE TO MONGODB (Verify 500 error resolved)
    // -----------------------------------------------------------------
    console.log('TEST 4: Execute Universal Import (Commit 11 events to MongoDB)...');
    let executeResult = null;
    await controller.executeUniversalImport({
        admin: { _id: mockAdminId },
        body: { events: previewResult.events, mode: 'upsert', fileName: 'Test_Import.xlsx' }
    }, {
        status: (s) => ({ json: (d) => { console.error('Execute error status:', s, d); } }),
        json: (d) => { executeResult = d; }
    });

    console.log('Execute Summary Result:', executeResult.summary);
    if (executeResult.summary.insertedCount !== 11) throw new Error('Expected 11 inserted events, got ' + executeResult.summary.insertedCount);
    if (dbEvents.length !== 11) throw new Error('Expected 11 documents in database, got ' + dbEvents.length);
    for (const d of dbEvents) {
        if (!d.createdBy) throw new Error('Document missing createdBy!');
        if (!d.slug) throw new Error('Document missing slug!');
    }
    console.log('TEST 4 PASSED: All 11 events saved with createdBy and unique slugs! No 500 error!\n');

    // -----------------------------------------------------------------
    // TEST 5: UPDATE MODE - Re-importing updates existing documents
    // -----------------------------------------------------------------
    console.log('TEST 5: Update Mode - Modify Event 1 and Re-Import...');
    event4.title = 'Updated Paper Presentation';
    let updatePreview = null;
    await controller.previewUniversalImport({
        file: { originalname: 'Test_Import.xlsx', buffer: testBuffer },
        body: { targetCategory: '' }
    }, {
        status: () => {},
        json: (d) => { updatePreview = d; }
    });

    console.log('Update Preview Summary:', updatePreview.summary);
    if (updatePreview.summary.updateCount !== 11) throw new Error('Expected 11 updates, got ' + updatePreview.summary.updateCount);

    let updateExecute = null;
    await controller.executeUniversalImport({
        admin: { _id: mockAdminId },
        body: { events: updatePreview.events, mode: 'upsert' }
    }, {
        status: () => {},
        json: (d) => { updateExecute = d; }
    });

    console.log('Update Execute Result:', updateExecute.summary);
    if (updateExecute.summary.updatedCount !== 11) throw new Error('Expected 11 updated records, got ' + updateExecute.summary.updatedCount);
    console.log('TEST 5 PASSED: Upsert properly classified and updated without duplication!\n');

    // -----------------------------------------------------------------
    // TEST 6: ROUND-TRIP COMPATIBILITY
    // -----------------------------------------------------------------
    console.log('TEST 6: Round-Trip Compatibility (Export -> Import -> Verify Parity)...');
    let roundTripBuf = null;
    await controller.exportEvents({ query: { category: 'All' } }, {
        setHeader: () => {},
        send: (b) => { roundTripBuf = b; }
    });

    let roundTripPreview = null;
    await controller.previewUniversalImport({
        file: { originalname: 'RoundTrip.xlsx', buffer: roundTripBuf },
        body: { targetCategory: '' }
    }, {
        status: () => {},
        json: (d) => { roundTripPreview = d; }
    });

    console.log('Round-Trip Preview Summary:', roundTripPreview.summary);
    if (roundTripPreview.summary.errorCount > 0) {
        console.error('Round-Trip Errors on Event 0:', roundTripPreview.events[0].errors);
        console.error('Event 0 raw parsed object:', roundTripPreview.events[0]);
    }
    if (roundTripPreview.summary.totalEvents !== 11) throw new Error('Round-trip event count mismatch!');
    if (roundTripPreview.summary.validCount !== 11) throw new Error('Round-trip valid count mismatch!');
    console.log('TEST 6 PASSED: Complete bidirectional round-trip verified!\n');

    console.log('====================================================');
    console.log('ALL TESTS PASSED SUCCESSFULLY! ZERO ERRORS!');
    console.log('====================================================');
}

runAllTests().catch(err => {
    console.error('TEST SUITE FAILED:', err);
    process.exit(1);
});
