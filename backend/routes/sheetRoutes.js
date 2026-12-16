const express = require('express');
const router = express.Router();
const {
    getSheetConfig,
    updateSheetConfig,
    testConnection,
    syncEntireDatabase,
    syncSingleCollection,
    getScriptTemplate,
    getWaitingUsersConfig,
    updateWaitingUsersConfig,
    testWaitingUsersConnection,
    getWaitingUsersSubmissions
} = require('../controllers/sheetController');
const { protect, admin } = require('../middlewares/authMiddleware');

router.get('/config', protect, admin, getSheetConfig);
router.post('/config', protect, admin, updateSheetConfig);
router.post('/test', protect, admin, testConnection);
router.post('/sync', protect, admin, syncEntireDatabase);
router.post('/sync/:collection', protect, admin, syncSingleCollection);
router.get('/template', protect, admin, getScriptTemplate);

// Dedicated "Waiting Users" Google Sheet endpoints
router.get('/waiting-users/config', protect, admin, getWaitingUsersConfig);
router.post('/waiting-users/config', protect, admin, updateWaitingUsersConfig);
router.post('/waiting-users/test', protect, admin, testWaitingUsersConnection);
router.get('/waiting-users/submissions', protect, admin, getWaitingUsersSubmissions);

module.exports = router;
