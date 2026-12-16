require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const { syncToFrontend } = require('../services/frontendSyncService');

const run = async () => {
    try {
        const mongoUri = process.env.MONGO_URI || 'mongodb+srv://praveen17082005_db_user:0LmchAEs362MsXV6@kalam.kz35dtp.mongodb.net';
        console.log('[SyncCLI] Connecting to MongoDB Atlas...');
        await mongoose.connect(mongoUri);
        console.log('[SyncCLI] Connected. Syncing latest database collections to frontend/src/data/...');
        
        const result = await syncToFrontend({ username: 'CLI' });
        console.log('[SyncCLI] Sync completed successfully!');
        console.log('[SyncCLI] Files written:', (result.filesWritten || []).map(f => f.filename).join(', '));
        console.log('[SyncCLI] Dataset stats:', JSON.stringify(result.datasetStats, null, 2));
        process.exit(0);
    } catch (err) {
        console.error('[SyncCLI] Sync failed:', err.message);
        process.exit(1);
    }
};

run();
