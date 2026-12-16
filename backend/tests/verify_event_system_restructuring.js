require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const xlsx = require('xlsx');
const Event = require('../models/Event');
const Admin = require('../models/Admin');
const { syncToFrontend } = require('../services/frontendSyncService');
const { executeUniversalImport, previewUniversalImport } = require('../controllers/excelUniversalController');
const fs = require('fs');
const path = require('path');

const mongoUri = process.env.MONGO_URI || 'mongodb+srv://praveen17082005_db_user:0LmchAEs362MsXV6@kalam.kz35dtp.mongodb.net';

async function runTests() {
    console.log('================================================================');
    console.log('KALAM 2026 - COMPREHENSIVE ARCHITECTURAL VERIFICATION SUITE');
    console.log('================================================================\n');

    try {
        console.log('[Setup] Connecting to MongoDB Atlas...');
        await mongoose.connect(mongoUri);
        console.log('[Setup] MongoDB Atlas connected.\n');

        const adminUser = await Admin.findOne({}) || { _id: new mongoose.Types.ObjectId(), username: 'test-admin' };

        // -------------------------------------------------------------
        // TEST 1: Excel Import (Update Existing Event & Date Precision)
        // -------------------------------------------------------------
        console.log('--- TEST 1: Excel Import (Update Existing Event & Date Precision) ---');
        const existingEvent = await Event.findOne({ eventId: 'KLM-TEC-EVNT-001' });
        if (!existingEvent) {
            throw new Error('Base event KLM-TEC-EVNT-001 not found in MongoDB');
        }

        const originalTitle = existingEvent.title;
        const originalImage = existingEvent.image;
        console.log(`Original Event: ID=${existingEvent.eventId}, Title="${originalTitle}", Image="${originalImage}"`);

        // Create import payload that updates venue, description, and date (serial 46351 -> 2026-11-25)
        // Leaves image and rules empty to test field preservation
        const updatePayload = [{
            eventId: 'KLM-TEC-EVNT-001',
            title: originalTitle,
            category: 'Technical Fest',
            subCategory: 'Technical Events',
            date: '2026-11-25', // Intent: Nov 25, 2026
            venue: 'Main Seminar Hall 1',
            fromTime: '10:00 AM',
            toTime: '01:00 PM',
            winnerPrize: '₹4,000',
            runnerPrize: '₹2,500',
            image: '', // Empty -> Should preserve originalImage!
            description: 'Updated comprehensive description for Science Model Show.',
            isValid: true
        }];

        const mockReqUpdate = {
            body: { events: updatePayload, mode: 'upsert' },
            admin: adminUser
        };
        let updateResData = null;
        const mockResUpdate = {
            status: () => mockResUpdate,
            json: (d) => { updateResData = d; return d; }
        };

        await executeUniversalImport(mockReqUpdate, mockResUpdate);
        console.log('Import Execute Result:', updateResData?.message);

        // Verify MongoDB updated record
        const updatedDoc = await Event.findOne({ eventId: 'KLM-TEC-EVNT-001' });
        console.log('Updated Record in DB:');
        console.log(`- Venue: "${updatedDoc.venue}" (Expected: "Main Seminar Hall 1")`);
        console.log(`- Preserved Image: "${updatedDoc.image}" (Preserved: ${updatedDoc.image === originalImage})`);
        
        const dateIso = updatedDoc.date.toISOString();
        const calDay = dateIso.substring(0, 10);
        console.log(`- Date in DB (ISO): "${dateIso}" -> Calendar Date: "${calDay}" (Expected: "2026-11-25")`);
        
        if (updatedDoc.venue !== 'Main Seminar Hall 1' || calDay !== '2026-11-25' || updatedDoc.image !== originalImage) {
            throw new Error('Test 1 Failed: Event was not updated accurately or fields were not preserved');
        }
        console.log('✓ TEST 1 PASSED: Event updated, fields preserved, date normalized.\n');

        // -------------------------------------------------------------
        // TEST 2: Insert New Event via Excel Import
        // -------------------------------------------------------------
        console.log('--- TEST 2: Insert New Event via Excel Import ---');
        const testNewId = 'KLM-TEST-NEW-099';
        await Event.deleteOne({ eventId: testNewId });

        const newEventPayload = [{
            eventId: testNewId,
            title: 'Quantum Computing Workshop',
            category: 'Technical Fest',
            subCategory: 'Workshop',
            date: '2026-11-26',
            venue: 'Quantum Lab 3',
            fromTime: '02:00 PM',
            toTime: '05:00 PM',
            winnerPrize: '₹5,000',
            runnerPrize: '₹3,000',
            image: 'https://example.com/quantum.jpg',
            description: 'Hands-on introduction to quantum gates and qubits.',
            isValid: true
        }];

        const mockReqNew = {
            body: { events: newEventPayload, mode: 'upsert' },
            admin: adminUser
        };
        let newResData = null;
        const mockResNew = {
            status: () => mockResNew,
            json: (d) => { newResData = d; return d; }
        };

        await executeUniversalImport(mockReqNew, mockResNew);
        console.log('Import Execute Result:', newResData?.message);

        const insertedDoc = await Event.findOne({ eventId: testNewId });
        if (!insertedDoc) throw new Error('Test 2 Failed: New event was not inserted into MongoDB');
        console.log(`✓ TEST 2 PASSED: Inserted new event "${insertedDoc.title}" (${insertedDoc.eventId}) in MongoDB.\n`);

        // -------------------------------------------------------------
        // TEST 3: Sync to Frontend (Publish to Category JSON Files)
        // -------------------------------------------------------------
        console.log('--- TEST 3: Sync to Frontend (Publish Category JSON Files) ---');
        const syncResult = await syncToFrontend(adminUser);
        console.log('Sync Result Stats:', syncResult.datasetStats);

        const eventsDir = path.resolve(__dirname, '../../frontend/src/data/events');
        const techJsonPath = path.join(eventsDir, 'technical-events.json');
        const culturalOnStagePath = path.join(eventsDir, 'cultural-onstage-events.json');
        const nonTechJsonPath = path.join(eventsDir, 'non-technical-events.json');

        const techEvents = JSON.parse(fs.readFileSync(techJsonPath, 'utf8'));
        const culturalOnStage = JSON.parse(fs.readFileSync(culturalOnStagePath, 'utf8'));
        const nonTechEvents = JSON.parse(fs.readFileSync(nonTechJsonPath, 'utf8'));

        console.log(`- technical-events.json count: ${techEvents.length}`);
        console.log(`- cultural-onstage-events.json count: ${culturalOnStage.length}`);
        console.log(`- non-technical-events.json count: ${nonTechEvents.length}`);

        const foundNewInTech = techEvents.find(e => e.eventId === testNewId);
        if (!foundNewInTech) {
            throw new Error(`Test 3 Failed: ${testNewId} was not found in technical-events.json`);
        }
        console.log(`- Found newly synced event in technical-events.json: "${foundNewInTech.title}", EventDate: "${foundNewInTech.eventDate}"`);
        console.log('✓ TEST 3 PASSED: Sync successfully generated category JSON files.\n');

        // -------------------------------------------------------------
        // TEST 4: Category Change (Move Event Across JSON Files)
        // -------------------------------------------------------------
        console.log('--- TEST 4: Category Change (Move Event Across JSON Files) ---');
        console.log(`Moving ${testNewId} from "Technical Fest" to "Non Technical Fest"...`);
        await Event.findOneAndUpdate(
            { eventId: testNewId },
            { category: 'Non Technical Fest', subCategory: '', eventType: 'Normal' }
        );

        await syncToFrontend(adminUser);

        const techEventsAfter = JSON.parse(fs.readFileSync(techJsonPath, 'utf8'));
        const nonTechEventsAfter = JSON.parse(fs.readFileSync(nonTechJsonPath, 'utf8'));

        const inTech = techEventsAfter.some(e => e.eventId === testNewId);
        const inNonTech = nonTechEventsAfter.some(e => e.eventId === testNewId);

        console.log(`- Present in technical-events.json: ${inTech} (Expected: false)`);
        console.log(`- Present in non-technical-events.json: ${inNonTech} (Expected: true)`);

        if (inTech || !inNonTech) {
            throw new Error('Test 4 Failed: Event was not cleanly moved between category JSON files');
        }
        console.log('✓ TEST 4 PASSED: Category change reflected across category JSON files.\n');

        // -------------------------------------------------------------
        // TEST 5: Delete Event (Removal from MongoDB and JSON Files)
        // -------------------------------------------------------------
        console.log('--- TEST 5: Delete Event & Resync ---');
        await Event.deleteOne({ eventId: testNewId });
        console.log(`Deleted ${testNewId} from MongoDB.`);

        await syncToFrontend(adminUser);

        const nonTechEventsFinal = JSON.parse(fs.readFileSync(nonTechJsonPath, 'utf8'));
        const stillInNonTech = nonTechEventsFinal.some(e => e.eventId === testNewId);
        console.log(`- Still present in non-technical-events.json: ${stillInNonTech} (Expected: false)`);

        if (stillInNonTech) {
            throw new Error('Test 5 Failed: Deleted event remained in JSON file after sync');
        }
        console.log('✓ TEST 5 PASSED: Deleted event removed from published JSON files.\n');

        console.log('================================================================');
        console.log('ALL TESTS COMPLETED SUCCESSFULLY! ZERO REGRESSIONS DETECTED.');
        console.log('================================================================\n');
        process.exit(0);
    } catch (err) {
        console.error('TEST RUNNER FAILED:', err);
        process.exit(1);
    }
}

runTests();

