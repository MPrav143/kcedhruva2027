const express = require('express');
const router = express.Router();
const {
    syncFrontendController,
    syncGoogleSheetsController,
    getSyncStatusController
} = require('../controllers/adminSyncController');
const { protect, admin } = require('../middlewares/authMiddleware');

// Admin Data Synchronization Endpoints
router.post('/frontend', protect, admin, syncFrontendController);
router.post('/google-sheets', protect, admin, syncGoogleSheetsController);
router.get('/status', protect, admin, getSyncStatusController);

module.exports = router;
