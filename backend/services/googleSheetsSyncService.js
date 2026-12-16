const SiteConfig = require('../models/SiteConfig');
const {
    getGoogleSheetUrl,
    formatDatabasePayload,
    syncFullDatabaseToSheet,
    testSheetConnection
} = require('../utils/googleSheets');

// Concurrency lock for Google Sheets sync
let isGoogleSheetsSyncing = false;

/**
 * Persist or retrieve Google Sheets sync status in SiteConfig collection
 */
const saveGoogleSheetsSyncStatus = async (statusData) => {
    try {
        await SiteConfig.findOneAndUpdate(
            { key: 'sync_status_google_sheets' },
            {
                value: JSON.stringify(statusData),
                type: 'text'
            },
            { upsert: true, returnDocument: 'after' }
        );
    } catch (err) {
        console.error('[GoogleSheetsSyncService] Failed to record sync status in SiteConfig:', err.message);
    }
};

const getGoogleSheetsSyncStatus = async () => {
    try {
        const record = await SiteConfig.findOne({ key: 'sync_status_google_sheets' });
        if (record && record.value) {
            return JSON.parse(record.value);
        }
    } catch (err) {
        console.warn('[GoogleSheetsSyncService] Could not parse stored sync status:', err.message);
    }
    return {
        status: 'idle',
        lastSuccessAt: null,
        lastAttemptAt: null,
        message: 'No Google Sheets sync recorded yet.',
        worksheets: {},
        totalRecords: 0
    };
};

/**
 * Main Google Sheets Synchronization Service
 * Maps authoritative MongoDB Atlas records to spreadsheet worksheets using stable IDs,
 * handles new records, updates, and clean mirror deletion.
 */
const syncToGoogleSheets = async (adminUser = null, options = {}) => {
    if (isGoogleSheetsSyncing) {
        const error = new Error('Google Sheets synchronization is already running. Please wait for the current job to complete.');
        error.statusCode = 409;
        throw error;
    }

    isGoogleSheetsSyncing = true;
    const startTime = Date.now();
    const syncId = `sheets_sync_${startTime}_${Math.random().toString(36).slice(2, 8)}`;

    try {
        // Step 1: Verify Google Apps Script Web App URL is configured
        const scriptUrl = await getGoogleSheetUrl();
        if (!scriptUrl) {
            const error = new Error('Google Apps Script URL is not configured. Please configure it in the Google Sheets Sync settings or backend .env.');
            error.statusCode = 400;
            throw error;
        }

        // Step 2: Extract authoritative database payload with stable primary IDs
        const payload = await formatDatabasePayload();

        // Step 3: Execute Google Sheets Database Sync via backend
        const syncResponse = await syncFullDatabaseToSheet();

        // Step 4: Calculate worksheet-by-worksheet breakdown
        const worksheetDetails = {};
        let totalRecordsProcessed = 0;

        const stableKeyMap = {
            "Events": "Event ID",
            "Passes": "Pass ID",
            "SiteConfig": "Config Key",
            "Departments": "Code",
            "CulturalSubcategories": "Code",
            "Categories": "Category Code",
            "Clubs": "Club Name",
            "PastEvents": "Title",
            "Admins": "Admin ID"
        };

        for (const [colName, colData] of Object.entries(payload.collections)) {
            const count = colData.count || (colData.rows ? colData.rows.length : 0);
            totalRecordsProcessed += count;
            worksheetDetails[colName] = {
                status: 'synced',
                recordsCount: count,
                columnsCount: colData.headers ? colData.headers.length : 0,
                stableKey: stableKeyMap[colName] || 'ID',
                deletionStrategy: 'mirror_purge (MongoDB is authoritative single source of truth)'
            };
        }

        const durationMs = Date.now() - startTime;
        const finalStatus = {
            status: 'success',
            syncId,
            lastSuccessAt: new Date().toISOString(),
            lastAttemptAt: new Date().toISOString(),
            durationMs,
            totalRecords: totalRecordsProcessed,
            totalWorksheets: Object.keys(worksheetDetails).length,
            worksheets: worksheetDetails,
            googleSheetsResponse: syncResponse.data || { status: 'success' },
            message: `Successfully synchronized ${totalRecordsProcessed} records across ${Object.keys(worksheetDetails).length} worksheets in Google Sheets.`
        };

        await saveGoogleSheetsSyncStatus(finalStatus);

        return finalStatus;
    } catch (error) {
        console.error('[GoogleSheetsSyncService] Sync to Google Sheets failed:', error);

        // Determine error categorization
        let errorType = 'general_error';
        if (error.message.includes('timeout') || error.code === 'ECONNABORTED') {
            errorType = 'timeout';
        } else if (error.message.includes('rate limit') || error.response?.status === 429) {
            errorType = 'rate_limit';
        } else if (error.message.includes('Google Apps Script Error')) {
            errorType = 'apps_script_runtime';
        }

        const failureStatus = {
            status: 'failed',
            syncId,
            lastAttemptAt: new Date().toISOString(),
            lastSuccessAt: (await getGoogleSheetsSyncStatus())?.lastSuccessAt || null,
            errorType,
            error: error.message,
            message: `Google Sheets sync failed: ${error.message}`
        };

        await saveGoogleSheetsSyncStatus(failureStatus);
        throw error;
    } finally {
        isGoogleSheetsSyncing = false;
    }
};

module.exports = {
    syncToGoogleSheets,
    getGoogleSheetsSyncStatus
};
