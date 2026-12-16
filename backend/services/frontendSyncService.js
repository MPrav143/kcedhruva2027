const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');

// Models
const Event = require('../models/Event');
const Department = require('../models/Department');
const CulturalSubcategory = require('../models/CulturalSubcategory');
const Category = require('../models/Category');
const Pass = require('../models/Pass');
const SiteConfig = require('../models/SiteConfig');
const Club = require('../models/Club');
const PastEvent = require('../models/PastEvent');

// Concurrency lock for frontend sync
let isFrontendSyncing = false;

/**
 * Determine the destination directory for frontend data JSON files.
 * Defaults to `frontend/src/data` relative to the backend directory.
 */
const getFrontendDataDir = () => {
    if (process.env.FRONTEND_DATA_DIR && process.env.FRONTEND_DATA_DIR.trim().length > 0) {
        return path.resolve(process.env.FRONTEND_DATA_DIR.trim());
    }
    return path.resolve(__dirname, '../../frontend/src/data');
};

/**
 * Atomically writes data to a JSON file using a temporary file replacement pattern.
 */
const safeWriteJsonAtomic = (filePath, data) => {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }

    const jsonString = JSON.stringify(data, null, 2);
    const hash = crypto.createHash('sha256').update(jsonString).digest('hex');
    const tempFile = path.join(dir, `.${path.basename(filePath)}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`);

    fs.writeFileSync(tempFile, jsonString, 'utf8');

    try {
        fs.renameSync(tempFile, filePath);
    } catch (err) {
        // Windows fallback if file is locked during atomic rename
        fs.copyFileSync(tempFile, filePath);
        try { fs.unlinkSync(tempFile); } catch (e) { /* ignore cleanup error */ }
    }

    const stat = fs.statSync(filePath);
    return {
        filename: path.basename(filePath),
        relativePath: path.relative(path.resolve(__dirname, '../../frontend'), filePath).replace(/\\/g, '/'),
        size: stat.size,
        checksum: `sha256-${hash}`
    };
};

/**
 * Persist or retrieve frontend sync status in SiteConfig collection
 */
const saveFrontendSyncStatus = async (statusData) => {
    try {
        await SiteConfig.findOneAndUpdate(
            { key: 'sync_status_frontend' },
            {
                value: JSON.stringify(statusData),
                type: 'text'
            },
            { upsert: true, returnDocument: 'after' }
        );
    } catch (err) {
        console.error('[FrontendSyncService] Failed to record sync status in SiteConfig:', err.message);
    }
};

const getFrontendSyncStatus = async () => {
    try {
        const record = await SiteConfig.findOne({ key: 'sync_status_frontend' });
        if (record && record.value) {
            return JSON.parse(record.value);
        }
    } catch (err) {
        console.warn('[FrontendSyncService] Could not parse stored sync status:', err.message);
    }
    return {
        status: 'idle',
        lastSuccessAt: null,
        lastAttemptAt: null,
        message: 'No frontend sync recorded yet.',
        datasetStats: {},
        filesWritten: []
    };
};

/**
 * Main Frontend Synchronization Service
 * Fetches authoritative MongoDB Atlas data, validates, strips secrets,
 * writes JSON files into frontend/src/data/, triggers publishing/deploy hook if configured,
 * and records status.
 */
const syncToFrontend = async (adminUser = null) => {
    if (isFrontendSyncing) {
        const error = new Error('Frontend synchronization is already running. Please wait for the current job to complete.');
        error.statusCode = 409;
        throw error;
    }

    isFrontendSyncing = true;
    const startTime = Date.now();
    const syncId = `frontend_sync_${startTime}_${Math.random().toString(36).slice(2, 8)}`;

    try {
        // Step 1: Fetch authoritative data from MongoDB
        const [
            rawEvents,
            rawDepartments,
            rawCulturalSubs,
            rawCategories,
            rawPasses,
            rawSiteConfigs,
            rawClubs,
            rawPastEvents
        ] = await Promise.all([
            Event.find().lean().sort({ createdAt: -1 }),
            Department.find().lean().sort({ order: 1 }),
            CulturalSubcategory.find().lean().sort({ order: 1 }),
            Category.find().lean().sort({ order: 1 }),
            Pass.find().lean().sort({ createdAt: -1 }),
            SiteConfig.find().lean().sort({ key: 1 }),
            Club.find().lean().sort({ createdAt: -1 }),
            PastEvent.find().lean().sort({ createdAt: -1 })
        ]);

        // Step 2: Validate, sanitize, and transform data (excluding internal secrets & disabled events)
        const events = (rawEvents || []).filter(e => e && e.isActive !== false).map(e => {
            let calendarDate = '';
            if (e.date) {
                const dObj = new Date(e.date);
                if (!isNaN(dObj.getTime())) {
                    const y = dObj.getUTCFullYear();
                    const m = String(dObj.getUTCMonth() + 1).padStart(2, '0');
                    const d = String(dObj.getUTCDate()).padStart(2, '0');
                    calendarDate = `${y}-${m}-${d}`;
                }
            }

            const facList = Array.isArray(e.facultyCoordinators) ? e.facultyCoordinators : [];
            const stuList = Array.isArray(e.studentCoordinators) ? e.studentCoordinators : [];
            const otherPrizesList = Array.isArray(e.otherPrizes) && e.otherPrizes.length > 0 
                ? e.otherPrizes 
                : (Array.isArray(e.generalPrize) ? e.generalPrize : []);

            return {
                _id: String(e._id),
                id: String(e._id),
                title: e.title || '',
                eventName: e.title || '',
                eventId: e.eventId || '',
                category: e.category || 'General',
                eventType: e.eventType || 'Normal',
                department: e.department || '',
                subCategory: e.subCategory || '',
                subSubCategory: e.subSubCategory || '',
                order: typeof e.order === 'number' ? e.order : 0,
                isActive: e.isActive !== false,
                eventSubType: e.subCategory || e.department || e.eventType || '',
                timings: e.timings || (e.fromTime && e.toTime ? `${e.fromTime} - ${e.toTime}` : (e.fromTime || '')),
                fromTime: e.fromTime || '',
                toTime: e.toTime || '',
                eventTime: e.timings || (e.fromTime && e.toTime ? `${e.fromTime} - ${e.toTime}` : (e.fromTime || '')),
                date: calendarDate ? `${calendarDate}T12:00:00.000Z` : (e.date ? new Date(e.date).toISOString() : null),
                eventDate: calendarDate,
                venue: e.venue || '',
                shortDescription: e.shortDescription || '',
                description: e.description || '',
                eventDescription: e.description || '',
                registrationFee: typeof e.registrationFee === 'number' ? e.registrationFee : 0,
                prize: e.prize || '',
                winnerPrize: e.winnerPrize || '',
                runnerPrize: e.runnerPrize || '',
                otherPrizes: otherPrizesList,
                generalPrize: otherPrizesList,
                rules: Array.isArray(e.rules) ? e.rules : [],
                rounds: Array.isArray(e.rounds) ? e.rounds.map((r, rIdx) => ({
                    id: String(r._id || r.id || ''),
                    roundNo: r.roundNo !== undefined ? r.roundNo : (rIdx + 1),
                    name: r.name || '',
                    description: r.description || '',
                    rules: Array.isArray(r.rules) ? r.rules : []
                })) : [],
                image: e.image || '',
                posterUrl: e.image || '',
                pptTemplateUrl: e.pptTemplateUrl || '',
                theme: Array.isArray(e.theme) ? e.theme : (e.theme ? [e.theme] : []),
                facultyCoordinators: facList,
                studentCoordinators: stuList,
                facultyCoordinator: facList[0] ? `${facList[0].name || ''} (${facList[0].phone || ''})`.trim() : '',
                studentCoordinator: stuList[0] ? `${stuList[0].name || ''} (${stuList[0].phone || ''})`.trim() : '',
                coordinators: Array.isArray(e.coordinators) ? e.coordinators.map(c => ({
                    name: c.name || '',
                    phone: c.phone || '',
                    email: c.email || '',
                    role: c.role || ''
                })) : [],
                slug: e.slug || '',
                createdAt: e.createdAt ? new Date(e.createdAt).toISOString() : null,
                updatedAt: e.updatedAt ? new Date(e.updatedAt).toISOString() : null
            };
        });

        // Step 2b: Group events into category buckets
        const isTechnical = (e) => {
            const cat = (e.category || '').toLowerCase();
            return !cat.includes('non') && (
                cat.includes('tech') ||
                cat.includes('hack') ||
                cat.includes('work') ||
                cat.includes('paper')
            );
        };

        const isNonTechnical = (e) => {
            const cat = (e.category || '').toLowerCase();
            return cat.includes('non');
        };

        const isCultural = (e) => {
            const cat = (e.category || '').toLowerCase();
            return cat.includes('cultur');
        };

        const isOnStage = (e) => {
            const sub = (e.subCategory || e.department || e.eventType || '').toLowerCase();
            return sub.includes('on stage') || sub.includes('onstage') || sub.includes('on-stage');
        };

        const isOffStage = (e) => {
            const sub = (e.subCategory || e.department || e.eventType || '').toLowerCase();
            return sub.includes('off stage') || sub.includes('offstage') || sub.includes('off-stage');
        };

        const technicalEvents = events.filter(isTechnical);
        const nonTechnicalEvents = events.filter(isNonTechnical);
        const culturalOnStageEvents = events.filter(e => isCultural(e) && isOnStage(e));
        const culturalOffStageEvents = events.filter(e => isCultural(e) && isOffStage(e));

        const departments = (rawDepartments || []).map(d => ({
            _id: String(d._id),
            id: String(d._id),
            code: d.code || '',
            name: d.name || '',
            image: d.image || '',
            order: typeof d.order === 'number' ? d.order : 0,
            description: d.description || ''
        }));

        const culturalSubcategories = (rawCulturalSubs || []).map(c => ({
            _id: String(c._id),
            id: String(c._id),
            code: c.code || '',
            name: c.name || '',
            image: c.image || '',
            order: typeof c.order === 'number' ? c.order : 0,
            description: c.description || ''
        }));

        const serializeSubcategories = (subs) => {
            if (!Array.isArray(subs)) return [];
            return subs
                .filter(s => s && s.isActive !== false)
                .sort((a, b) => (a.order || 0) - (b.order || 0))
                .map(s => ({
                    _id: String(s._id || ''),
                    id: String(s._id || ''),
                    name: s.name || '',
                    code: s.code || '',
                    image: s.image || '',
                    description: s.description || '',
                    order: typeof s.order === 'number' ? s.order : 0,
                    isActive: s.isActive !== false,
                    subcategories: serializeSubcategories(s.subcategories)
                }));
        };

        const categories = (rawCategories || [])
            .filter(cat => cat && cat.isActive !== false)
            .sort((a, b) => (a.order || 0) - (b.order || 0))
            .map(cat => ({
                _id: String(cat._id),
                id: String(cat._id),
                name: cat.name || '',
                code: cat.code || '',
                image: cat.image || '',
                description: cat.description || '',
                order: typeof cat.order === 'number' ? cat.order : 0,
                isActive: cat.isActive !== false,
                subcategories: serializeSubcategories(cat.subcategories)
            }));

        const passes = (rawPasses || []).map(p => ({
            _id: String(p._id),
            id: String(p._id),
            name: p.name || '',
            price: String(p.price || '0'),
            type: p.type || 'Individual',
            color: p.color || '#6D28D9',
            description: p.description || '',
            perks: Array.isArray(p.perks) ? p.perks : [],
            isActive: typeof p.isActive === 'boolean' ? p.isActive : true,
            currency: p.currency || '₹',
            buttonText: p.buttonText || 'GET MY PASS',
            customLogo: p.customLogo || '',
            eventName: p.eventName || 'DHRUVA',
            eventYear: p.eventYear || '2027',
            registrationUrl: p.registrationUrl || '',
            themeConfig: p.themeConfig || null,
            createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : null,
            updatedAt: p.updatedAt ? new Date(p.updatedAt).toISOString() : null
        }));

        // Filter out secrets (passwords, tokens, internal Google Script URLs) from site config
        const sensitiveConfigKeys = new Set([
            'google_sheet_script_url',
            'sync_status_frontend',
            'sync_status_google_sheets',
            'jwt_secret',
            'admin_password',
            'email_password'
        ]);

        const sanitizedSiteConfig = {};
        (rawSiteConfigs || []).forEach(item => {
            if (item.key && !sensitiveConfigKeys.has(item.key.toLowerCase())) {
                sanitizedSiteConfig[item.key] = item.value || '';
            }
        });

        const clubs = (rawClubs || []).map(c => ({
            _id: String(c._id),
            id: String(c._id),
            name: c.name || '',
            logo: c.logo || '',
            tier: c.tier || 'Silver',
            description: c.description || ''
        }));

        const pastEvents = (rawPastEvents || []).map(p => ({
            _id: String(p._id),
            id: String(p._id),
            title: p.title || '',
            image: p.image || '',
            description: p.description || ''
        }));

        // Step 3: Write JSON files safely into frontend/src/data/ and frontend/src/data/events/
        const targetDir = getFrontendDataDir();
        const eventsDir = path.join(targetDir, 'events');
        if (!fs.existsSync(eventsDir)) {
            fs.mkdirSync(eventsDir, { recursive: true });
        }

        const filesWritten = [];

        // 1. Root-level data files
        filesWritten.push(safeWriteJsonAtomic(path.join(targetDir, 'events.json'), events));
        filesWritten.push(safeWriteJsonAtomic(path.join(targetDir, 'categories.json'), categories));
        filesWritten.push(safeWriteJsonAtomic(path.join(targetDir, 'passes.json'), passes));
        filesWritten.push(safeWriteJsonAtomic(path.join(targetDir, 'siteConfig.json'), sanitizedSiteConfig));
        filesWritten.push(safeWriteJsonAtomic(path.join(targetDir, 'clubs.json'), clubs));
        filesWritten.push(safeWriteJsonAtomic(path.join(targetDir, 'pastEvents.json'), pastEvents));

        // 2. Separate category-based JSON files inside data/events/
        filesWritten.push(safeWriteJsonAtomic(path.join(eventsDir, 'technical-events.json'), technicalEvents));
        filesWritten.push(safeWriteJsonAtomic(path.join(eventsDir, 'cultural-onstage-events.json'), culturalOnStageEvents));
        filesWritten.push(safeWriteJsonAtomic(path.join(eventsDir, 'cultural-offstage-events.json'), culturalOffStageEvents));
        filesWritten.push(safeWriteJsonAtomic(path.join(eventsDir, 'non-technical-events.json'), nonTechnicalEvents));
        filesWritten.push(safeWriteJsonAtomic(path.join(eventsDir, 'events.json'), events));

        const datasetStats = {
            eventsCount: events.length,
            technicalCount: technicalEvents.length,
            culturalOnStageCount: culturalOnStageEvents.length,
            culturalOffStageCount: culturalOffStageEvents.length,
            nonTechnicalCount: nonTechnicalEvents.length,
            categoriesCount: categories.length,
            passesCount: passes.length,
            siteConfigCount: Object.keys(sanitizedSiteConfig).length,
            clubsCount: clubs.length,
            pastEventsCount: pastEvents.length,
            totalRecords: events.length + categories.length + passes.length +
                Object.keys(sanitizedSiteConfig).length + clubs.length + pastEvents.length
        };

        // Write metadata manifest
        const manifest = {
            schemaVersion: 1,
            syncId,
            generatedAt: new Date().toISOString(),
            generatedBy: adminUser?.username || 'admin',
            targetDirectory: targetDir,
            datasetStats,
            files: filesWritten
        };
        const manifestResult = safeWriteJsonAtomic(path.join(targetDir, 'metadata.json'), manifest);
        filesWritten.push(manifestResult);

        // Step 4: Handle Publishing / Build & Deployment Workflow
        let publishingResult = {
            published: false,
            provider: 'local_filesystem',
            message: 'JSON files written to frontend/src/data/. (Local workspace build ready).'
        };

        const deployHookUrl = process.env.FRONTEND_DEPLOY_HOOK_URL || process.env.RENDER_FRONTEND_DEPLOY_HOOK;
        if (deployHookUrl) {
            try {
                console.log(`[FrontendSyncService] Triggering frontend deployment via webhook: ${deployHookUrl}`);
                const deployRes = await axios.post(deployHookUrl, {
                    trigger: 'admin_frontend_sync',
                    syncId,
                    timestamp: new Date().toISOString()
                }, { timeout: 15000 });

                publishingResult = {
                    published: true,
                    provider: 'deploy_webhook',
                    message: 'Frontend deployment webhook triggered successfully!',
                    deployResponse: deployRes.data || { status: deployRes.status }
                };
            } catch (deployErr) {
                console.error('[FrontendSyncService] Deployment webhook trigger failed:', deployErr.message);
                publishingResult = {
                    published: false,
                    provider: 'deploy_webhook',
                    error: deployErr.message,
                    message: `JSON generated successfully, but deployment webhook failed: ${deployErr.message}`
                };
            }
        }

        const durationMs = Date.now() - startTime;
        const finalStatus = {
            status: 'success',
            syncId,
            lastSuccessAt: new Date().toISOString(),
            lastAttemptAt: new Date().toISOString(),
            durationMs,
            targetDir,
            datasetStats,
            filesWritten: filesWritten.map(f => ({ filename: f.filename, size: f.size })),
            publishing: publishingResult,
            message: `Successfully synchronized ${datasetStats.totalRecords} records across ${filesWritten.length} JSON files into frontend/src/data/.`
        };

        await saveFrontendSyncStatus(finalStatus);

        return finalStatus;
    } catch (error) {
        console.error('[FrontendSyncService] Sync to frontend failed:', error);
        const failureStatus = {
            status: 'failed',
            syncId,
            lastAttemptAt: new Date().toISOString(),
            lastSuccessAt: (await getFrontendSyncStatus())?.lastSuccessAt || null,
            error: error.message,
            message: `Frontend synchronization failed: ${error.message}`
        };
        await saveFrontendSyncStatus(failureStatus);
        throw error;
    } finally {
        isFrontendSyncing = false;
    }
};

module.exports = {
    syncToFrontend,
    getFrontendSyncStatus,
    getFrontendDataDir
};
