const { syncToFrontend, getFrontendSyncStatus } = require('../services/frontendSyncService');
const { syncToGoogleSheets, getGoogleSheetsSyncStatus } = require('../services/googleSheetsSyncService');

/**
 * @desc    Synchronize MongoDB Atlas data to Frontend JSON files (src/data/)
 * @route   POST /api/admin/sync/frontend
 * @access  Private/Admin
 */
const syncFrontendController = async (req, res) => {
    try {
        console.log(`[AdminSync] Frontend sync initiated by admin: ${req.admin?.username || 'admin'}`);
        const result = await syncToFrontend(req.admin);
        res.status(200).json({
            success: true,
            data: result
        });
    } catch (error) {
        console.error('[AdminSync] Frontend sync error:', error.message);
        const statusCode = error.statusCode || 500;
        res.status(statusCode).json({
            success: false,
            message: error.message || 'Failed to synchronize frontend data'
        });
    }
};

/**
 * @desc    Synchronize MongoDB Atlas data to Google Sheets worksheets
 * @route   POST /api/admin/sync/google-sheets
 * @access  Private/Admin
 */
const syncGoogleSheetsController = async (req, res) => {
    try {
        console.log(`[AdminSync] Google Sheets sync initiated by admin: ${req.admin?.username || 'admin'}`);
        const result = await syncToGoogleSheets(req.admin, req.body);
        res.status(200).json({
            success: true,
            data: result
        });
    } catch (error) {
        console.error('[AdminSync] Google Sheets sync error:', error.message);
        const statusCode = error.statusCode || 500;
        res.status(statusCode).json({
            success: false,
            message: error.message || 'Failed to synchronize Google Sheets'
        });
    }
};

/**
 * @desc    Retrieve status and statistics for both Frontend and Google Sheets sync
 * @route   GET /api/admin/sync/status
 * @access  Private/Admin
 */
const getSyncStatusController = async (req, res) => {
    try {
        const [frontendStatus, sheetsStatus] = await Promise.all([
            getFrontendSyncStatus(),
            getGoogleSheetsSyncStatus()
        ]);

        res.status(200).json({
            success: true,
            frontend: frontendStatus,
            googleSheets: sheetsStatus
        });
    } catch (error) {
        console.error('[AdminSync] Error fetching sync status:', error.message);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to fetch synchronization status'
        });
    }
};

module.exports = {
    syncFrontendController,
    syncGoogleSheetsController,
    getSyncStatusController
};
