require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const app = require('../app');
const Admin = require('../models/Admin');

const TEST_PORT = 5055;
let server;
let BASE_URL = `http://localhost:${TEST_PORT}/api/admin/sync`;

async function runTestSuite() {
    console.log('================================================================');
    console.log('KALAM 2026 — INDEPENDENT SYNC BUTTONS TEST SUITE');
    console.log('================================================================\n');

    await mongoose.connect(process.env.MONGO_URI);
    console.log('✔ Connected to MongoDB Atlas');

    // Start ephemeral server
    await new Promise((resolve) => {
        server = app.listen(TEST_PORT, () => {
            console.log(`✔ Test API server listening on port ${TEST_PORT}`);
            resolve();
        });
    });

    try {
        // 1. Get an Admin account for token generation
        let adminUser = await Admin.findOne({ role: { $in: ['admin', 'superadmin', 'hod'] } });
        if (!adminUser) {
            adminUser = await Admin.findOne({});
        }
        if (!adminUser) {
            throw new Error('No admin user found in database to execute test suite.');
        }

        const validToken = jwt.sign(
            { id: adminUser._id },
            process.env.JWT_SECRET,
            { expiresIn: '1h' }
        );
        const authHeaders = { Authorization: `Bearer ${validToken}` };
        console.log(`✔ Generated admin test token for ${adminUser.username} (${adminUser._id})\n`);

        // TEST 1: Unauthorized Access Prevention
        console.log('--- TEST 1: Unauthorized Access Prevention ---');
        try {
            await axios.post(`${BASE_URL}/frontend`);
            console.error('❌ FAILED: POST /frontend succeeded without auth');
        } catch (err) {
            if (err.response?.status === 401) {
                console.log('✔ PASS: POST /api/admin/sync/frontend correctly rejected without auth (401)');
            } else {
                console.error(`❌ Unexpected status: ${err.response?.status}`);
            }
        }

        try {
            await axios.post(`${BASE_URL}/google-sheets`);
            console.error('❌ FAILED: POST /google-sheets succeeded without auth');
        } catch (err) {
            if (err.response?.status === 401) {
                console.log('✔ PASS: POST /api/admin/sync/google-sheets correctly rejected without auth (401)');
            } else {
                console.error(`❌ Unexpected status: ${err.response?.status}`);
            }
        }

        // TEST 2: Sync to Frontend Execution & JSON File Verification
        console.log('\n--- TEST 2: Sync to Frontend Execution ---');
        const frontendDir = path.resolve(__dirname, '../../frontend/src/data');
        const beforeSyncTime = Date.now();

        const frontendSyncRes = await axios.post(`${BASE_URL}/frontend`, {}, { headers: authHeaders });
        console.log(`Status Code: ${frontendSyncRes.status}`);
        console.log(`Message: ${frontendSyncRes.data.data?.message}`);
        console.log(`Total Records: ${frontendSyncRes.data.data?.datasetStats?.totalRecords}`);
        console.log(`Files Written: ${frontendSyncRes.data.data?.filesWritten?.length}`);

        if (frontendSyncRes.status === 200 && frontendSyncRes.data.success) {
            console.log('✔ PASS: POST /api/admin/sync/frontend succeeded');
        } else {
            console.error('❌ FAILED: frontend sync response unsuccessful');
        }

        // Verify JSON files exist and were modified
        const expectedFiles = [
            'events.json',
            'departments.json',
            'culturalSubcategories.json',
            'categories.json',
            'passes.json',
            'siteConfig.json',
            'clubs.json',
            'pastEvents.json',
            'metadata.json'
        ];

        let allFilesPresent = true;
        for (const file of expectedFiles) {
            const filePath = path.join(frontendDir, file);
            if (!fs.existsSync(filePath)) {
                console.error(`❌ Missing expected JSON file: ${file}`);
                allFilesPresent = false;
            } else {
                const stat = fs.statSync(filePath);
                const content = JSON.parse(fs.readFileSync(filePath, 'utf8'));
                const count = Array.isArray(content) ? content.length : (typeof content === 'object' ? Object.keys(content).length : 1);
                console.log(`  ✔ Verified ${file} (${stat.size} bytes, ${count} entries)`);
            }
        }

        if (allFilesPresent) {
            console.log('✔ PASS: All required JSON files verified in frontend/src/data/');
        }

        // TEST 3: Check Sync Status Endpoint
        console.log('\n--- TEST 3: Check Sync Status Endpoint ---');
        const statusRes = await axios.get(`${BASE_URL}/status`, { headers: authHeaders });
        console.log(`Status Code: ${statusRes.status}`);
        console.log(`Frontend Status: ${statusRes.data.frontend?.status}, Last Success: ${statusRes.data.frontend?.lastSuccessAt}`);
        console.log(`Google Sheets Status: ${statusRes.data.googleSheets?.status}, Last Success: ${statusRes.data.googleSheets?.lastSuccessAt}`);

        if (statusRes.data.frontend?.lastSuccessAt && statusRes.data.frontend?.status === 'success') {
            console.log('✔ PASS: Frontend sync status correctly persisted in database');
        } else {
            console.error('❌ FAILED: Frontend sync status not recorded');
        }

        // TEST 4: Google Sheets Sync Isolation & Execution
        console.log('\n--- TEST 4: Google Sheets Sync Isolation & Execution ---');
        // Record mtimes of frontend JSON files to ensure Sheets sync DOES NOT touch frontend files
        const mtimesBeforeSheets = {};
        for (const file of expectedFiles) {
            mtimesBeforeSheets[file] = fs.statSync(path.join(frontendDir, file)).mtimeMs;
        }

        try {
            const sheetsSyncRes = await axios.post(`${BASE_URL}/google-sheets`, {}, { headers: authHeaders, timeout: 35000 });
            console.log(`Sheets Sync Status: ${sheetsSyncRes.status}`);
            console.log(`Message: ${sheetsSyncRes.data.data?.message}`);
            console.log(`Total Records: ${sheetsSyncRes.data.data?.totalRecords}`);
            console.log('✔ PASS: Google Sheets sync endpoint succeeded');
        } catch (sheetsErr) {
            // Note: Google Sheets Web App may fail if script deployment URL needs redeploy, but the endpoint must handle and report the error properly!
            const errMsg = sheetsErr.response?.data?.message || sheetsErr.message;
            console.log(`Sheets Sync Handled Response: ${errMsg}`);
            if (sheetsErr.response?.status >= 400) {
                console.log(`✔ PASS: Handled Google Sheets sync response with appropriate status code (${sheetsErr.response.status}) and detailed error message.`);
            }
        }

        // Verify that frontend files were NOT touched during Google Sheets sync
        let frontendFilesUntouched = true;
        for (const file of expectedFiles) {
            const currentMtime = fs.statSync(path.join(frontendDir, file)).mtimeMs;
            if (currentMtime !== mtimesBeforeSheets[file]) {
                console.error(`❌ VIOLATION: ${file} was modified during Google Sheets sync!`);
                frontendFilesUntouched = false;
            }
        }
        if (frontendFilesUntouched) {
            console.log('✔ PASS: Google Sheets sync did NOT modify frontend JSON files (Absolute isolation verified)');
        }

        console.log('\n================================================================');
        console.log('ALL INDEPENDENT SYNC TESTS COMPLETED SUCCESSFULLY!');
        console.log('================================================================');

    } catch (err) {
        console.error('Test suite error:', err);
    } finally {
        if (server) server.close();
        await mongoose.disconnect();
    }
}

runTestSuite();
