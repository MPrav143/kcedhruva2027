const xlsx = require('xlsx');
const mongoose = require('mongoose');
const Event = require('../models/Event');
const Category = require('../models/Category');
const Admin = require('../models/Admin');
const SiteConfig = require('../models/SiteConfig');
const { syncToFrontend } = require('../services/frontendSyncService');

/**
 * EXACT 28 COLUMNS IN STRICT REFERENCE ORDER (DHRUVA 2027)
 */
const EXACT_HEADERS = [
    'Event ID',
    'Event Title',
    'Category',
    'Subcategory',
    'Sub-Subcategory',
    'Date (YYYY-MM-DD)',
    'Venue',
    'From Time',
    'To Time',
    'Winner Prize',
    'Runner Prize',
    'Other Prizes / Perks',
    'Event Image URL',
    'PPT Template URL',
    'Theme',
    'Short Description',
    'Complete Event Description',
    'Display Order',
    'Event Enabled',
    'Record Type',
    'Round No.',
    'Round Title',
    'Round Description',
    'Rule No.',
    'Rule',
    'Coordinator Type',
    'Coordinator Name',
    'Coordinator Phone'
];

const VALID_RECORD_TYPES = ['EVENT', 'RULE', 'ROUND', 'COORDINATOR'];

const COLUMN_WIDTHS = [
    { wch: 16 }, // 1. Event ID
    { wch: 28 }, // 2. Event Title
    { wch: 20 }, // 3. Category
    { wch: 22 }, // 4. Subcategory
    { wch: 24 }, // 5. Sub-Subcategory
    { wch: 18 }, // 6. Date (YYYY-MM-DD)
    { wch: 24 }, // 7. Venue
    { wch: 14 }, // 8. From Time
    { wch: 14 }, // 9. To Time
    { wch: 15 }, // 10. Winner Prize
    { wch: 15 }, // 11. Runner Prize
    { wch: 28 }, // 12. Other Prizes / Perks
    { wch: 36 }, // 13. Event Image URL
    { wch: 32 }, // 14. PPT Template URL
    { wch: 26 }, // 15. Theme
    { wch: 34 }, // 16. Short Description
    { wch: 46 }, // 17. Complete Event Description
    { wch: 14 }, // 18. Display Order
    { wch: 15 }, // 19. Event Enabled
    { wch: 15 }, // 20. Record Type
    { wch: 12 }, // 21. Round No.
    { wch: 26 }, // 22. Round Title
    { wch: 38 }, // 23. Round Description
    { wch: 11 }, // 24. Rule No.
    { wch: 48 }, // 25. Rule
    { wch: 18 }, // 26. Coordinator Type
    { wch: 24 }, // 27. Coordinator Name
    { wch: 18 }  // 28. Coordinator Phone
];

const sanitizeCellText = (val) => {
    if (val === undefined || val === null) return '';
    return String(val).replace(/\0/g, '').trim();
};

const normToken = (val) => sanitizeCellText(val).toLowerCase().replace(/[\s_-]+/g, '');
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const formatDateVal = (dateVal) => {
    if (!dateVal) return '';
    try {
        if (typeof dateVal === 'string') {
            const m = dateVal.trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
            if (m) {
                return `${m[1]}-${String(parseInt(m[2], 10)).padStart(2, '0')}-${String(parseInt(m[3], 10)).padStart(2, '0')}`;
            }
        }
        const d = new Date(dateVal);
        if (!isNaN(d.getTime())) {
            const y = d.getUTCFullYear();
            const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
            const day = String(d.getUTCDate()).padStart(2, '0');
            return `${y}-${mo}-${day}`;
        }
    } catch {
        // ignore
    }
    return String(dateVal);
};

const isValidCalendarYMD = (year, month, day) => {
    if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
    const d = new Date(Date.UTC(year, month - 1, day));
    return d.getUTCFullYear() === year && (d.getUTCMonth() + 1) === month && d.getUTCDate() === day;
};

/**
 * Strictly parses Date cell into YYYY-MM-DD or returns null if invalid.
 */
const parseExcelDate = (val) => {
    if (val === undefined || val === null || val === '') return null;

    if (typeof val === 'number' && Number.isFinite(val)) {
        try {
            if (xlsx && xlsx.SSF && typeof xlsx.SSF.parse_date_code === 'function') {
                const parsed = xlsx.SSF.parse_date_code(val);
                if (parsed && parsed.y && parsed.m && parsed.d && isValidCalendarYMD(parsed.y, parsed.m, parsed.d)) {
                    return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
                }
            }
        } catch {
            // fallback
        }
        const excelEpoch = new Date(Date.UTC(1899, 11, 30));
        const d = new Date(excelEpoch.getTime() + Math.round(val * 86400 * 1000));
        if (!isNaN(d.getTime())) {
            return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
        }
        return null;
    }

    if (val instanceof Date && !isNaN(val.getTime())) {
        const ref = val.getUTCHours() >= 18 ? new Date(val.getTime() + 6 * 3600 * 1000) : val;
        return `${ref.getUTCFullYear()}-${String(ref.getUTCMonth() + 1).padStart(2, '0')}-${String(ref.getUTCDate()).padStart(2, '0')}`;
    }

    const str = sanitizeCellText(val);
    if (!str) return null;

    const ymd = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (ymd) {
        const y = parseInt(ymd[1], 10);
        const m = parseInt(ymd[2], 10);
        const d = parseInt(ymd[3], 10);
        if (!isValidCalendarYMD(y, m, d)) return null;
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }

    const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmy) {
        const d = parseInt(dmy[1], 10);
        const m = parseInt(dmy[2], 10);
        const y = parseInt(dmy[3], 10);
        if (!isValidCalendarYMD(y, m, d)) return null;
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }

    return null;
};

const formatTimeVal = (val) => {
    if (val === undefined || val === null || val === '') return '';
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0 && val < 1) {
        const totalSeconds = Math.round(val * 86400);
        const hours24 = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const ampm = hours24 >= 12 ? 'PM' : 'AM';
        const hours12 = hours24 % 12 || 12;
        return `${hours12}:${String(minutes).padStart(2, '0')} ${ampm}`;
    }
    return sanitizeCellText(val);
};

const isValidTimeVal = (rawVal) => {
    if (rawVal === undefined || rawVal === null || sanitizeCellText(rawVal) === '') return true;
    if (typeof rawVal === 'number' && Number.isFinite(rawVal) && rawVal >= 0 && rawVal < 1) return true;
    const str = sanitizeCellText(rawVal);
    return /^(\d{1,2})(:\d{2})?\s*(AM|PM)?$/i.test(str);
};

const parseEnabledFlag = (rawVal) => {
    const str = sanitizeCellText(rawVal).toLowerCase();
    if (!str) return { valid: true, value: true };
    if (['yes', 'y', 'true', '1', 'enabled', 'active'].includes(str)) return { valid: true, value: true };
    if (['no', 'n', 'false', '0', 'disabled', 'inactive'].includes(str)) return { valid: true, value: false };
    return { valid: false, value: true };
};

const isValidUrlOrEmpty = (rawVal) => {
    const str = sanitizeCellText(rawVal);
    if (!str) return true;
    if (str.startsWith('/')) return true;
    try {
        const parsed = new URL(str);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
};

const cleanPhone = (val) => {
    if (val === undefined || val === null) return '';
    return String(val).replace(/\.0$/, '').trim();
};

const isValidPhoneOrEmpty = (phone) => {
    if (!phone) return true;
    const digits = phone.replace(/\D/g, '');
    return digits.length >= 7 && digits.length <= 15 && /^[+\d\s().-]+$/.test(phone);
};

const normalizeHeader = (hdr) => {
    if (!hdr) return '';
    return String(hdr)
        .toLowerCase()
        .replace(/[*_/().-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
};

const canonicalKeyForHeader = (hdr) => {
    const norm = normalizeHeader(hdr);
    if (!norm) return null;

    if (norm === 'event id' || norm === 'eventid') return 'eventId';
    if (norm === 'event title' || norm === 'title' || norm === 'event name') return 'title';
    if (norm === 'category') return 'category';
    if (norm === 'sub subcategory' || norm === 'subsubcategory' || norm === 'sub sub category') return 'subSubCategory';
    if (norm === 'subcategory' || norm === 'sub category' || norm === 'department') return 'subCategory';
    if (norm.startsWith('date')) return 'date';
    if (norm === 'venue' || norm === 'location') return 'venue';
    if (norm === 'from time' || norm === 'start time') return 'fromTime';
    if (norm === 'to time' || norm === 'end time') return 'toTime';
    if (norm === 'winner prize') return 'winnerPrize';
    if (norm === 'runner prize') return 'runnerPrize';
    if (norm.includes('other prize') || norm.includes('perks')) return 'otherPrizes';
    if (norm === 'event image url' || norm === 'image url' || norm === 'image') return 'image';
    if (norm === 'ppt template url' || norm === 'ppt url') return 'pptTemplateUrl';
    if (norm === 'theme' || norm === 'topic') return 'theme';
    if (norm === 'short description' || norm === 'short desc') return 'shortDescription';
    if (norm === 'complete event description' || norm === 'complete description' || norm === 'description') return 'description';
    if (norm === 'display order' || norm === 'order') return 'order';
    if (norm === 'event enabled' || norm === 'enabled' || norm === 'active') return 'isActive';
    if (norm === 'record type' || norm === 'recordtype') return 'recordType';
    if (norm === 'round no' || norm === 'round number') return 'roundNo';
    if (norm === 'round title' || norm === 'round name') return 'roundTitle';
    if (norm === 'round description' || norm === 'round desc') return 'roundDescription';
    if (norm === 'rule no' || norm === 'rule number') return 'ruleNo';
    if (norm === 'rule' || norm === 'rules') return 'rule';
    if (norm === 'coordinator type') return 'coordinatorType';
    if (norm === 'coordinator name') return 'coordinatorName';
    if (norm === 'coordinator phone') return 'coordinatorPhone';

    return null;
};

const isRowCompletelyEmpty = (rowCells) => {
    if (!Array.isArray(rowCells) || rowCells.length === 0) return true;
    return rowCells.every(cell => cell === undefined || cell === null || String(cell).trim() === '');
};

const generateUniqueSlug = async (title, existingDocId = null, session = null) => {
    let base = (title || 'dhruva-event')
        .toLowerCase()
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .trim();
    if (!base) base = 'dhruva-event';

    let candidate = base;
    let counter = 1;
    while (true) {
        const query = Event.findOne({ slug: candidate });
        if (session) query.session(session);
        const found = await query;
        if (!found || (existingDocId && found._id.toString() === existingDocId.toString())) {
            return candidate;
        }
        candidate = `${base}-${counter++}`;
    }
};

/**
 * Recursive node lookup inside a category's subcategories tree
 */
const findNodeByNameOrCode = (nodes, term) => {
    if (!Array.isArray(nodes) || !term) return null;
    const tNorm = normToken(term);
    for (const node of nodes) {
        if (normToken(node.name) === tNorm || normToken(node.code) === tNorm) {
            return node;
        }
    }
    return null;
};

const findNodeRecursive = (nodes, term, trail = []) => {
    if (!Array.isArray(nodes) || !term) return null;
    const tNorm = normToken(term);
    for (const node of nodes) {
        const nextTrail = [...trail, node];
        if (normToken(node.name) === tNorm || normToken(node.code) === tNorm) {
            return nextTrail;
        }
        if (Array.isArray(node.subcategories) && node.subcategories.length > 0) {
            const deep = findNodeRecursive(node.subcategories, term, nextTrail);
            if (deep) return deep;
        }
    }
    return null;
};

/**
 * Build repeated columns 1-19 for every row of an event
 */
const buildBaseRowFromEventDoc = (e, fallbackIndex = 0) => {
    const catClean = (e.category || 'General').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || 'GEN';
    const subClean = (e.subCategory || e.department || 'EVT').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || 'EVT';
    const evId = e.eventId || `DHR-${catClean}-${subClean}-${String(fallbackIndex + 1).padStart(3, '0')}`;
    const otherPrizesList = Array.isArray(e.otherPrizes) && e.otherPrizes.length > 0
        ? e.otherPrizes
        : (Array.isArray(e.generalPrize) ? e.generalPrize : []);
    const themeStr = Array.isArray(e.theme) ? e.theme.filter(Boolean).join(', ') : (e.theme || '');

    return {
        'Event ID': evId,
        'Event Title': e.title || '',
        'Category': e.category || '',
        'Subcategory': e.subCategory || e.department || '',
        'Sub-Subcategory': e.subSubCategory || '',
        'Date (YYYY-MM-DD)': formatDateVal(e.eventDate || e.date),
        'Venue': e.venue || '',
        'From Time': formatTimeVal(e.fromTime || ''),
        'To Time': formatTimeVal(e.toTime || ''),
        'Winner Prize': e.winnerPrize || '',
        'Runner Prize': e.runnerPrize || '',
        'Other Prizes / Perks': otherPrizesList.filter(Boolean).join(', '),
        'Event Image URL': e.image || '',
        'PPT Template URL': e.pptTemplateUrl || '',
        'Theme': themeStr,
        'Short Description': e.shortDescription || '',
        'Complete Event Description': e.description || e.eventDescription || '',
        'Display Order': typeof e.order === 'number' ? e.order : (Number(e.order) || 0),
        'Event Enabled': e.isActive === false ? 'No' : 'Yes'
    };
};

/**
 * Convert an event document array into normalized 28-column rows (EVENT, RULE, ROUND, COORDINATOR)
 */
const serializeEventsTo28ColRows = (events = []) => {
    const rows = [];

    events.forEach((e, idx) => {
        const base = buildBaseRowFromEventDoc(e, idx);

        const blankRecordTail = {
            'Round No.': '',
            'Round Title': '',
            'Round Description': '',
            'Rule No.': '',
            'Rule': '',
            'Coordinator Type': '',
            'Coordinator Name': '',
            'Coordinator Phone': ''
        };

        // 1. Master EVENT row
        rows.push({
            ...base,
            'Record Type': 'EVENT',
            ...blankRecordTail
        });

        // 2. Event-level RULE rows
        const eventRules = Array.isArray(e.rules) ? e.rules.filter(r => sanitizeCellText(typeof r === 'string' ? r : r?.text)) : [];
        eventRules.forEach((ruleItem, rIdx) => {
            const ruleText = sanitizeCellText(typeof ruleItem === 'string' ? ruleItem : ruleItem?.text);
            rows.push({
                ...base,
                'Record Type': 'RULE',
                ...blankRecordTail,
                'Rule No.': rIdx + 1,
                'Rule': ruleText
            });
        });

        // 3. ROUND rows + 4. Round-specific RULE rows
        const rounds = Array.isArray(e.rounds) ? e.rounds : [];
        rounds.forEach((round, rndIdx) => {
            const roundNo = round.roundNo !== undefined && round.roundNo !== null && round.roundNo !== ''
                ? Number(round.roundNo)
                : rndIdx + 1;
            if (!round.name && !round.description) return;

            rows.push({
                ...base,
                'Record Type': 'ROUND',
                ...blankRecordTail,
                'Round No.': roundNo,
                'Round Title': round.name || `Round ${roundNo}`,
                'Round Description': round.description || ''
            });

            const roundRules = Array.isArray(round.rules) ? round.rules.filter(r => sanitizeCellText(r)) : [];
            roundRules.forEach((rrText, rrIdx) => {
                rows.push({
                    ...base,
                    'Record Type': 'RULE',
                    ...blankRecordTail,
                    'Round No.': roundNo,
                    'Rule No.': rrIdx + 1,
                    'Rule': sanitizeCellText(rrText)
                });
            });
        });

        // 5. COORDINATOR rows (deduplicated Faculty & Student)
        const seenCoords = new Set();
        const addCoordRow = (type, name, phone) => {
            const cleanName = sanitizeCellText(name);
            const cleanPh = cleanPhone(phone);
            if (!cleanName) return;
            const key = `${type.toLowerCase()}::${cleanName.toLowerCase()}::${cleanPh}`;
            if (seenCoords.has(key)) return;
            seenCoords.add(key);

            rows.push({
                ...base,
                'Record Type': 'COORDINATOR',
                ...blankRecordTail,
                'Coordinator Type': type,
                'Coordinator Name': cleanName,
                'Coordinator Phone': cleanPh
            });
        };

        (Array.isArray(e.facultyCoordinators) ? e.facultyCoordinators : []).forEach(c => addCoordRow('Faculty', c?.name, c?.phone));
        (Array.isArray(e.studentCoordinators) ? e.studentCoordinators : []).forEach(c => addCoordRow('Student', c?.name, c?.phone));
        (Array.isArray(e.coordinators) ? e.coordinators : []).forEach(c => {
            const type = (c?.coordinatorType || '').toLowerCase().includes('fac') ? 'Faculty' : 'Student';
            addCoordRow(type, c?.name, c?.phone);
        });
    });

    return rows;
};

const applyWorksheetFormatting = (ws, rowCount) => {
    ws['!cols'] = COLUMN_WIDTHS;
    ws['!freeze'] = { xSplit: 0, ySplit: 1, topLeftCell: 'A2', activePane: 'bottomLeft', state: 'frozen' };
    const totalRows = Math.max(1, rowCount + 1);
    ws['!autofilter'] = { ref: `A1:AB${totalRows}` };
};

const buildCategoriesReferenceSheet = (categories = []) => {
    const rows = [];
    const walkSubs = (catName, subs, parentPath = '') => {
        (subs || []).forEach(sub => {
            const subName = sub.name || sub.code || '';
            if (Array.isArray(sub.subcategories) && sub.subcategories.length > 0 && !parentPath) {
                rows.push({
                    'Category': catName,
                    'Subcategory': subName,
                    'Sub-Subcategory': sub.subcategories.map(c => c.name || c.code).join(', '),
                    'Status': sub.isActive === false ? 'Disabled' : 'Enabled'
                });
                walkSubs(catName, sub.subcategories, subName);
            } else {
                rows.push({
                    'Category': catName,
                    'Subcategory': parentPath || subName,
                    'Sub-Subcategory': parentPath ? subName : '',
                    'Status': sub.isActive === false ? 'Disabled' : 'Enabled'
                });
            }
        });
    };

    categories.forEach(cat => {
        if (!Array.isArray(cat.subcategories) || cat.subcategories.length === 0) {
            rows.push({
                'Category': cat.name,
                'Subcategory': '(Direct Events — leave Subcategory blank)',
                'Sub-Subcategory': '',
                'Status': cat.isActive === false ? 'Disabled' : 'Enabled'
            });
        } else {
            walkSubs(cat.name, cat.subcategories);
        }
    });

    const wsRef = xlsx.utils.json_to_sheet(rows.length > 0 ? rows : [
        { 'Category': 'Technical Fest', 'Subcategory': 'EEE', 'Sub-Subcategory': 'Technical Events', 'Status': 'Enabled' },
        { 'Category': 'Cultural Fest', 'Subcategory': 'On Stage', 'Sub-Subcategory': '', 'Status': 'Enabled' }
    ]);
    wsRef['!cols'] = [{ wch: 24 }, { wch: 30 }, { wch: 42 }, { wch: 12 }];
    return wsRef;
};

/**
 * Resolve category hierarchy against existing Manage Categories DB
 */
const resolveHierarchyAgainstDB = (catName, subName, subSubName, dbCategories) => {
    const errors = [];
    const catClean = sanitizeCellText(catName);
    const subClean = sanitizeCellText(subName);
    const subSubClean = sanitizeCellText(subSubName);

    if (!catClean) {
        errors.push({
            column: 'Category',
            error: 'Category is required.',
            suggestion: dbCategories.length > 0 ? `Use one of: ${dbCategories.map(c => c.name).join(', ')}` : 'Provide a valid Category name'
        });
        return { category: '', categoryId: '', subCategory: '', subcategoryId: '', subSubCategory: '', subSubcategoryId: '', errors };
    }

    const matchedCat = dbCategories.find(c =>
        normToken(c.name) === normToken(catClean) ||
        (c.code && normToken(c.code) === normToken(catClean))
    );

    if (!matchedCat) {
        errors.push({
            column: 'Category',
            error: `Unknown category "${catClean}".`,
            suggestion: dbCategories.length > 0 ? `Valid categories: ${dbCategories.map(c => c.name).join(', ')}` : 'Create this category in Manage Categories first'
        });
        return { category: catClean, categoryId: '', subCategory: subClean, subcategoryId: '', subSubCategory: subSubClean, subSubcategoryId: '', errors };
    }

    const categorySubs = Array.isArray(matchedCat.subcategories) ? matchedCat.subcategories : [];
    let resolvedSub = '';
    let resolvedSubId = '';
    let resolvedSubSub = '';
    let resolvedSubSubId = '';

    if (subClean) {
        const matchedSub = findNodeByNameOrCode(categorySubs, subClean);
        if (!matchedSub) {
            errors.push({
                column: 'Subcategory',
                error: `Unknown subcategory "${subClean}" under "${matchedCat.name}".`,
                suggestion: categorySubs.length > 0
                    ? `Valid subcategories: ${categorySubs.map(s => s.name).join(', ')}`
                    : `Category "${matchedCat.name}" has no subcategories; leave Subcategory blank`
            });
            return {
                category: matchedCat.name,
                categoryId: String(matchedCat._id),
                subCategory: subClean,
                subcategoryId: '',
                subSubCategory: subSubClean,
                subSubcategoryId: '',
                errors
            };
        }
        resolvedSub = matchedSub.code || matchedSub.name;
        resolvedSubId = String(matchedSub._id || '');

        if (subSubClean) {
            const subChildren = Array.isArray(matchedSub.subcategories) ? matchedSub.subcategories : [];
            const matchedSubSub = findNodeByNameOrCode(subChildren, subSubClean);
            if (!matchedSubSub) {
                errors.push({
                    column: 'Sub-Subcategory',
                    error: `Unknown sub-subcategory "${subSubClean}" under "${matchedSub.name}".`,
                    suggestion: subChildren.length > 0
                        ? `Valid sub-subcategories: ${subChildren.map(s => s.name).join(', ')}`
                        : `Subcategory "${matchedSub.name}" has no sub-subcategories; leave Sub-Subcategory blank`
                });
            } else {
                resolvedSubSub = matchedSubSub.code || matchedSubSub.name;
                resolvedSubSubId = String(matchedSubSub._id || '');
            }
        }
    } else if (subSubClean) {
        const deepTrail = findNodeRecursive(categorySubs, subSubClean);
        if (deepTrail && deepTrail.length >= 2) {
            resolvedSub = deepTrail[0].code || deepTrail[0].name;
            resolvedSubId = String(deepTrail[0]._id || '');
            resolvedSubSub = deepTrail[deepTrail.length - 1].code || deepTrail[deepTrail.length - 1].name;
            resolvedSubSubId = String(deepTrail[deepTrail.length - 1]._id || '');
        } else {
            errors.push({
                column: 'Subcategory',
                error: `Sub-Subcategory "${subSubClean}" requires a valid parent Subcategory.`,
                suggestion: 'Provide the parent Subcategory name or code in Column 4'
            });
        }
    }

    return {
        category: matchedCat.name,
        categoryId: String(matchedCat._id),
        subCategory: resolvedSub,
        subcategoryId: resolvedSubId,
        subSubCategory: resolvedSubSub,
        subSubcategoryId: resolvedSubSubId,
        errors
    };
};

/**
 * Pure parser/validator usable by both preview endpoint and automated verification tests
 */
const parseAndValidateWorkbookBuffer = (buffer, dbCategories = [], existingEvents = []) => {
    let wb;
    try {
        wb = xlsx.read(buffer, { type: 'buffer', cellDates: false, raw: true });
    } catch (readErr) {
        return { fatalError: `Unable to read Excel workbook: ${readErr.message}` };
    }

    if (!wb || !Array.isArray(wb.SheetNames) || wb.SheetNames.length === 0) {
        return { fatalError: 'The uploaded Excel workbook contains no worksheets.' };
    }

    const eventsSheetName = wb.SheetNames.find(n => n.toLowerCase() === 'events') || wb.SheetNames[0];
    const sheet = wb.Sheets[eventsSheetName];
    const grid = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: true });

    if (!Array.isArray(grid) || grid.length === 0) {
        return { fatalError: 'The uploaded Excel worksheet contains no rows.' };
    }

    // Locate Header Row in top 10 rows
    let headerRowIdx = -1;
    let colMap = {};

    for (let rIdx = 0; rIdx < Math.min(10, grid.length); rIdx++) {
        const row = grid[rIdx];
        if (!Array.isArray(row)) continue;
        const tempMap = {};
        let matchCount = 0;
        row.forEach((cell, cIdx) => {
            const key = canonicalKeyForHeader(cell);
            if (key) {
                tempMap[key] = cIdx;
                matchCount++;
            }
        });
        if (matchCount >= 4 && tempMap.eventId !== undefined && (tempMap.recordType !== undefined || tempMap.title !== undefined)) {
            headerRowIdx = rIdx;
            colMap = tempMap;
            break;
        }
    }

    if (headerRowIdx === -1) {
        return {
            fatalError: 'Invalid Excel header row. Ensure the sheet includes all 28 standard columns starting with Event ID, Event Title, Category, ..., Record Type.'
        };
    }

    const requiredStructuralKeys = [
        { key: 'eventId', label: 'Event ID' },
        { key: 'title', label: 'Event Title' },
        { key: 'category', label: 'Category' },
        { key: 'date', label: 'Date (YYYY-MM-DD)' },
        { key: 'venue', label: 'Venue' },
        { key: 'recordType', label: 'Record Type' }
    ];
    const missingCols = requiredStructuralKeys.filter(c => colMap[c.key] === undefined).map(c => c.label);
    if (missingCols.length > 0) {
        return {
            fatalError: `Missing required Excel columns: ${missingCols.join(', ')}. Please download and follow the 28-column DHRUVA template.`
        };
    }

    const getCell = (cells, key) => {
        const idx = colMap[key];
        if (idx === undefined || idx < 0 || idx >= cells.length) return '';
        return sanitizeCellText(cells[idx]);
    };

    const getRaw = (cells, key) => {
        const idx = colMap[key];
        if (idx === undefined || idx < 0 || idx >= cells.length) return null;
        return cells[idx];
    };

    // Map existing MongoDB events by case-insensitive Event ID
    const existingByIdMap = new Map();
    existingEvents.forEach(e => {
        if (e.eventId) {
            existingByIdMap.set(sanitizeCellText(e.eventId).toUpperCase(), e);
        }
    });

    let blankRowsSkipped = 0;
    let totalRowsDetected = 0;
    let duplicateRecords = 0;
    const validationErrors = [];
    const groupMap = new Map(); // UPPERCASE Event ID -> { eventId, rows: [] }
    const orderedGroupKeys = [];

    // Pass 1: Collect rows and group by Event ID
    for (let rIdx = headerRowIdx + 1; rIdx < grid.length; rIdx++) {
        const excelRow = rIdx + 1;
        const cells = grid[rIdx];
        if (isRowCompletelyEmpty(cells)) {
            blankRowsSkipped++;
            continue;
        }
        totalRowsDetected++;

        const eventIdRaw = getCell(cells, 'eventId');
        const recordTypeRaw = getCell(cells, 'recordType').toUpperCase();

        if (!eventIdRaw) {
            validationErrors.push({
                row: excelRow,
                eventId: '(Missing)',
                column: 'Event ID',
                error: 'Event ID is required on every row.',
                suggestion: 'Provide the unique Event ID (e.g., EEE001)'
            });
            continue;
        }

        if (!VALID_RECORD_TYPES.includes(recordTypeRaw)) {
            validationErrors.push({
                row: excelRow,
                eventId: eventIdRaw,
                column: 'Record Type',
                error: `Invalid Record Type "${recordTypeRaw || '(Blank)'}".`,
                suggestion: 'Use one of: EVENT, RULE, ROUND, COORDINATOR'
            });
        }

        const upperId = eventIdRaw.toUpperCase();
        if (!groupMap.has(upperId)) {
            groupMap.set(upperId, { eventId: upperId, rawEventId: eventIdRaw, rows: [] });
            orderedGroupKeys.push(upperId);
        }
        groupMap.get(upperId).rows.push({
            excelRow,
            cells,
            recordType: recordTypeRaw
        });
    }

    let totalRounds = 0;
    let totalRules = 0;
    let totalCoordinators = 0;
    let validRecords = 0;
    let invalidRecords = 0;
    let newEventsCount = 0;
    let existingEventsCount = 0;
    const parsedEvents = [];

    // Pass 2: Validate each grouped Event ID
    for (const groupKey of orderedGroupKeys) {
        const group = groupMap.get(groupKey);
        const eventErrors = [];
        const pushErr = (row, column, error, suggestion = '') => {
            const errObj = { row, eventId: group.rawEventId, column, error, suggestion };
            eventErrors.push(errObj);
            validationErrors.push(errObj);
        };

        const eventRows = group.rows.filter(r => r.recordType === 'EVENT');
        const roundRows = group.rows.filter(r => r.recordType === 'ROUND');
        const ruleRows = group.rows.filter(r => r.recordType === 'RULE');
        const coordRows = group.rows.filter(r => r.recordType === 'COORDINATOR');

        // Master EVENT record count checks
        if (eventRows.length === 0) {
            const orphanRow = group.rows[0]?.excelRow || 0;
            pushErr(
                orphanRow,
                'Record Type',
                `No master EVENT row found for Event ID "${group.rawEventId}".`,
                'Add one row with Record Type = EVENT containing master event details'
            );
        } else if (eventRows.length > 1) {
            duplicateRecords += (eventRows.length - 1);
            eventRows.slice(1).forEach(dup => {
                pushErr(
                    dup.excelRow,
                    'Event ID',
                    `Duplicate EVENT master record for "${group.rawEventId}" (already defined at Row ${eventRows[0].excelRow}).`,
                    'Keep only one EVENT row per Event ID; use RULE, ROUND, or COORDINATOR for extra rows'
                );
            });
        }

        const master = eventRows[0] || group.rows[0];
        const mCells = master.cells;
        const mRow = master.excelRow;

        const title = getCell(mCells, 'title');
        const catRaw = getCell(mCells, 'category');
        const subRaw = getCell(mCells, 'subCategory');
        const subSubRaw = getCell(mCells, 'subSubCategory');
        const rawDate = getRaw(mCells, 'date');
        const venue = getCell(mCells, 'venue');
        const rawFromTime = getRaw(mCells, 'fromTime');
        const rawToTime = getRaw(mCells, 'toTime');
        const winnerPrize = getCell(mCells, 'winnerPrize');
        const runnerPrize = getCell(mCells, 'runnerPrize');
        const otherPrizesRaw = getCell(mCells, 'otherPrizes');
        const image = getCell(mCells, 'image');
        const pptTemplateUrl = getCell(mCells, 'pptTemplateUrl');
        const themeRaw = getCell(mCells, 'theme');
        const shortDescription = getCell(mCells, 'shortDescription');
        const description = getCell(mCells, 'description');
        const orderRaw = getCell(mCells, 'order');
        const enabledRaw = getCell(mCells, 'isActive');

        // Master Event field validations
        if (!title) {
            pushErr(mRow, 'Event Title', 'Event Title is required.', 'Enter the title of the event');
        }
        if (!venue) {
            pushErr(mRow, 'Venue', 'Venue is required.', 'Enter the campus room, lab, or hall');
        }
        const parsedDateStr = parseExcelDate(rawDate);
        if (!parsedDateStr) {
            pushErr(mRow, 'Date (YYYY-MM-DD)', `Invalid or missing date "${sanitizeCellText(rawDate)}".`, 'Use YYYY-MM-DD format (e.g., 2026-11-26)');
        }
        if (!isValidTimeVal(rawFromTime)) {
            pushErr(mRow, 'From Time', `Invalid From Time "${sanitizeCellText(rawFromTime)}".`, 'Use format like 10:00 AM');
        }
        if (!isValidTimeVal(rawToTime)) {
            pushErr(mRow, 'To Time', `Invalid To Time "${sanitizeCellText(rawToTime)}".`, 'Use format like 04:00 PM');
        }
        const enabledParsed = parseEnabledFlag(enabledRaw);
        if (!enabledParsed.valid) {
            pushErr(mRow, 'Event Enabled', `Invalid Event Enabled value "${enabledRaw}".`, 'Use Yes or No');
        }
        let parsedOrder = 0;
        if (orderRaw) {
            const num = Number(orderRaw);
            if (!Number.isFinite(num)) {
                pushErr(mRow, 'Display Order', `Invalid Display Order "${orderRaw}".`, 'Enter an integer such as 0, 1, 2');
            } else {
                parsedOrder = num;
            }
        }
        if (!isValidUrlOrEmpty(image)) {
            pushErr(mRow, 'Event Image URL', `Invalid URL "${image}".`, 'Provide a valid http:// or https:// image URL');
        }
        if (!isValidUrlOrEmpty(pptTemplateUrl)) {
            pushErr(mRow, 'PPT Template URL', `Invalid URL "${pptTemplateUrl}".`, 'Provide a valid http:// or https:// template URL');
        }

        const effectiveDesc = description || shortDescription;
        if (!effectiveDesc) {
            pushErr(mRow, 'Complete Event Description', 'Complete Event Description is required.', 'Provide a description for the event');
        }

        // Validate Category hierarchy against Manage Categories DB
        const hierarchyRes = resolveHierarchyAgainstDB(catRaw, subRaw, subSubRaw, dbCategories);
        hierarchyRes.errors.forEach(hErr => pushErr(mRow, hErr.column, hErr.error, hErr.suggestion));

        // Process ROUND records
        const roundsMap = new Map();
        for (const rItem of roundRows) {
            const rCells = rItem.cells;
            const rRow = rItem.excelRow;
            const rNoStr = getCell(rCells, 'roundNo');
            const rTitle = getCell(rCells, 'roundTitle');
            const rDesc = getCell(rCells, 'roundDescription');

            const rNoNum = Number(rNoStr);
            if (!rNoStr || !Number.isInteger(rNoNum) || rNoNum < 1) {
                pushErr(rRow, 'Round No.', `Invalid Round No. "${rNoStr}".`, 'Provide a positive integer (1, 2, 3...)');
                continue;
            }
            if (!rTitle) {
                pushErr(rRow, 'Round Title', 'Round Title is required on ROUND rows.', 'Provide a title such as Preliminary Quiz');
                continue;
            }
            if (roundsMap.has(rNoNum)) {
                duplicateRecords++;
                pushErr(rRow, 'Round No.', `Duplicate Round No. ${rNoNum} for "${group.rawEventId}".`, 'Assign each ROUND a unique Round No.');
                continue;
            }
            roundsMap.set(rNoNum, {
                roundNo: rNoNum,
                name: rTitle,
                description: rDesc,
                rules: []
            });
            totalRounds++;
        }

        // Process RULE records (event-level OR linked to Round No.)
        const eventLevelRules = [];
        for (const rlItem of ruleRows) {
            const rlCells = rlItem.cells;
            const rlRow = rlItem.excelRow;
            const rlRoundStr = getCell(rlCells, 'roundNo');
            const rlNoStr = getCell(rlCells, 'ruleNo');
            const rlText = getCell(rlCells, 'rule');

            if (rlNoStr) {
                const rlNoNum = Number(rlNoStr);
                if (!Number.isInteger(rlNoNum) || rlNoNum < 1) {
                    pushErr(rlRow, 'Rule No.', `Invalid Rule No. "${rlNoStr}".`, 'Provide a positive integer or leave blank');
                }
            }
            if (!rlText) {
                pushErr(rlRow, 'Rule', 'Rule text is required on RULE rows.', 'Enter the rule text');
                continue;
            }

            if (rlRoundStr) {
                const targetRoundNo = Number(rlRoundStr);
                if (!Number.isInteger(targetRoundNo) || targetRoundNo < 1) {
                    pushErr(rlRow, 'Round No.', `Invalid Round No. "${rlRoundStr}" on RULE row.`, 'Provide a valid Round No. matching a ROUND row or leave blank');
                    continue;
                }
                const targetRound = roundsMap.get(targetRoundNo);
                if (!targetRound) {
                    pushErr(
                        rlRow,
                        'Round No.',
                        `RULE references Round No. ${targetRoundNo}, which has no matching ROUND row for "${group.rawEventId}".`,
                        'Add a ROUND record with that Round No. or clear Round No. for an event-level rule'
                    );
                    continue;
                }
                targetRound.rules.push({ ruleNo: Number(rlNoStr) || (targetRound.rules.length + 1), text: rlText });
                totalRules++;
            } else {
                eventLevelRules.push({ ruleNo: Number(rlNoStr) || (eventLevelRules.length + 1), text: rlText });
                totalRules++;
            }
        }

        // Sort rounds & rules
        const sortedRounds = Array.from(roundsMap.values())
            .sort((a, b) => a.roundNo - b.roundNo)
            .map(r => ({
                roundNo: r.roundNo,
                name: r.name,
                description: r.description,
                rules: r.rules.sort((a, b) => a.ruleNo - b.ruleNo).map(x => x.text)
            }));

        const sortedEventRules = eventLevelRules
            .sort((a, b) => a.ruleNo - b.ruleNo)
            .map(x => x.text);

        // Process COORDINATOR records
        const facultyCoordinators = [];
        const studentCoordinators = [];
        const allCoordinators = [];

        for (const cItem of coordRows) {
            const cCells = cItem.cells;
            const cRow = cItem.excelRow;
            const cTypeRaw = getCell(cCells, 'coordinatorType').toLowerCase();
            const cName = getCell(cCells, 'coordinatorName');
            const cPhone = cleanPhone(getRaw(cCells, 'coordinatorPhone'));

            if (!cTypeRaw || !['faculty', 'student'].includes(cTypeRaw)) {
                pushErr(cRow, 'Coordinator Type', `Invalid Coordinator Type "${getCell(cCells, 'coordinatorType')}".`, 'Use Faculty or Student');
                continue;
            }
            if (!cName) {
                pushErr(cRow, 'Coordinator Name', 'Coordinator Name is required.', 'Enter coordinator name');
                continue;
            }
            if (!isValidPhoneOrEmpty(cPhone)) {
                pushErr(cRow, 'Coordinator Phone', `Invalid phone number "${cPhone}".`, 'Enter a valid 7-15 digit phone number');
                continue;
            }

            const normalizedType = cTypeRaw === 'faculty' ? 'Faculty' : 'Student';
            if (normalizedType === 'Faculty') {
                facultyCoordinators.push({ name: cName, phone: cPhone });
            } else {
                studentCoordinators.push({ name: cName, phone: cPhone });
            }
            allCoordinators.push({ coordinatorType: normalizedType, name: cName, phone: cPhone });
            totalCoordinators++;
        }

        // Unrecognized recordType rows in this group also invalidate the group
        const unknownTypeRows = group.rows.filter(r => !VALID_RECORD_TYPES.includes(r.recordType));
        const isExisting = existingByIdMap.has(groupKey);
        const existingDoc = isExisting ? existingByIdMap.get(groupKey) : null;
        const isValid = eventErrors.length === 0 && unknownTypeRows.length === 0;

        if (isValid) {
            validRecords++;
        } else {
            invalidRecords++;
        }
        if (isExisting) existingEventsCount++;
        else newEventsCount++;

        const fromTime = formatTimeVal(rawFromTime);
        const toTime = formatTimeVal(rawToTime);

        parsedEvents.push({
            rowNum: mRow,
            eventId: group.rawEventId.trim(),
            title,
            category: hierarchyRes.category,
            categoryId: hierarchyRes.categoryId,
            subCategory: hierarchyRes.subCategory,
            subcategoryId: hierarchyRes.subcategoryId,
            subSubCategory: hierarchyRes.subSubCategory,
            subSubcategoryId: hierarchyRes.subSubcategoryId,
            department: hierarchyRes.subCategory || '',
            date: parsedDateStr || '',
            venue,
            fromTime,
            toTime,
            winnerPrize,
            runnerPrize,
            otherPrizes: otherPrizesRaw ? otherPrizesRaw.split(/[\r\n,]+/).map(s => s.trim()).filter(Boolean) : [],
            image,
            pptTemplateUrl,
            theme: themeRaw ? themeRaw.split(/[\r\n,]+/).map(s => s.trim()).filter(Boolean) : [],
            shortDescription,
            description: effectiveDesc,
            order: parsedOrder,
            isActive: enabledParsed.value,
            rounds: sortedRounds,
            rules: sortedEventRules,
            facultyCoordinators,
            studentCoordinators,
            coordinators: allCoordinators,
            isExisting,
            existingId: existingDoc ? String(existingDoc._id) : null,
            action: isExisting ? 'UPDATE' : 'INSERT',
            isValid,
            errors: eventErrors
        });
    }

    return {
        summary: {
            totalRowsDetected,
            totalUniqueEvents: parsedEvents.length,
            newEvents: newEventsCount,
            existingEvents: existingEventsCount,
            totalRounds,
            totalRules,
            totalCoordinators,
            validRecords,
            invalidRecords,
            duplicateRecords,
            blankRowsSkipped,
            hasValidationErrors: validationErrors.length > 0
        },
        errors: validationErrors,
        events: parsedEvents
    };
};

/**
 * ============================================================================
 * DOWNLOAD 28-COLUMN EXCEL TEMPLATE (WITH SAMPLE RECORDS + INSTRUCTIONS SHEET)
 * Route: GET /api/events/template
 * ============================================================================
 */
const downloadTemplate = async (req, res) => {
    try {
        const categories = await Category.find({}).sort({ order: 1, name: 1 }).lean();

        const sampleBase1 = {
            'Event ID': 'EEE001',
            'Event Title': 'Science Quiz',
            'Category': categories[0]?.name || 'Technical Fest',
            'Subcategory': categories[0]?.subcategories?.[0]?.name || 'EEE',
            'Sub-Subcategory': categories[0]?.subcategories?.[0]?.subcategories?.[0]?.name || 'Technical Events',
            'Date (YYYY-MM-DD)': '2026-11-26',
            'Venue': 'A Block Auditorium',
            'From Time': '12:00 PM',
            'To Time': '01:00 PM',
            'Winner Prize': '₹3,000',
            'Runner Prize': '₹2,000',
            'Other Prizes / Perks': 'Best Performer Award + Certificate',
            'Event Image URL': 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=800&q=80',
            'PPT Template URL': '',
            'Theme': 'Science, Innovation, General Aptitude',
            'Short Description': 'Fast-paced multidisciplinary science quiz challenge.',
            'Complete Event Description': 'An exciting inter-college science quiz testing analytical speed, scientific reasoning, and teamwork.',
            'Display Order': 1,
            'Event Enabled': 'Yes'
        };

        const emptyTail = {
            'Round No.': '',
            'Round Title': '',
            'Round Description': '',
            'Rule No.': '',
            'Rule': '',
            'Coordinator Type': '',
            'Coordinator Name': '',
            'Coordinator Phone': ''
        };

        const templateRows = [
            { ...sampleBase1, 'Record Type': 'EVENT', ...emptyTail },
            { ...sampleBase1, 'Record Type': 'RULE', ...emptyTail, 'Rule No.': 1, 'Rule': 'Participants must report 15 minutes early.' },
            { ...sampleBase1, 'Record Type': 'RULE', ...emptyTail, 'Rule No.': 2, 'Rule': 'Mobile phones and smartwatches are prohibited.' },
            { ...sampleBase1, 'Record Type': 'ROUND', ...emptyTail, 'Round No.': 1, 'Round Title': 'Preliminary Written Quiz', 'Round Description': '30 multiple-choice questions in 20 minutes.' },
            { ...sampleBase1, 'Record Type': 'ROUND', ...emptyTail, 'Round No.': 2, 'Round Title': 'Rapid Fire', 'Round Description': '60-second rapid-fire round for top 6 teams.' },
            { ...sampleBase1, 'Record Type': 'RULE', ...emptyTail, 'Round No.': 2, 'Rule No.': 1, 'Rule': 'No negative marking in the Rapid Fire round.' },
            { ...sampleBase1, 'Record Type': 'ROUND', ...emptyTail, 'Round No.': 3, 'Round Title': 'Buzzer Round', 'Round Description': 'Final head-to-head buzzer showdown.' },
            { ...sampleBase1, 'Record Type': 'COORDINATOR', ...emptyTail, 'Coordinator Type': 'Faculty', 'Coordinator Name': 'Dr. Kumar', 'Coordinator Phone': '9876543210' },
            { ...sampleBase1, 'Record Type': 'COORDINATOR', ...emptyTail, 'Coordinator Type': 'Student', 'Coordinator Name': 'Arun', 'Coordinator Phone': '9876543212' }
        ];

        const instructionsRows = [
            { 'Topic / Column': 'How This Workbook Works', 'Details': 'Each event uses one master Record Type = EVENT row plus related RULE, ROUND, and COORDINATOR rows sharing the exact same Event ID.' },
            { 'Topic / Column': 'Event ID (Column 1) *Required', 'Details': 'Unique identifier per event (e.g., EEE001). Repeat the exact same Event ID and columns 1-19 across all RULE, ROUND, and COORDINATOR rows for that event.' },
            { 'Topic / Column': 'Event Title (Column 2) *Required', 'Details': 'Display title of the event on the public website and Admin Panel.' },
            { 'Topic / Column': 'Category (Column 3) *Required', 'Details': 'Must match a Category created in Admin -> Manage Categories (see Categories Reference sheet).' },
            { 'Topic / Column': 'Subcategory (Column 4)', 'Details': 'Must belong to the chosen Category. Leave blank only if the Category has no subcategories.' },
            { 'Topic / Column': 'Sub-Subcategory (Column 5)', 'Details': 'Must belong under the chosen Subcategory. Leave blank if assigning directly under Subcategory or Category.' },
            { 'Topic / Column': 'Date (YYYY-MM-DD) (Column 6) *Required', 'Details': 'Strict date format YYYY-MM-DD (example: 2026-11-26).' },
            { 'Topic / Column': 'Venue (Column 7) *Required', 'Details': 'Physical room, lab, or auditorium location for the event.' },
            { 'Topic / Column': 'From Time & To Time (Columns 8-9)', 'Details': 'Event schedule timing (e.g., 10:00 AM and 04:00 PM).' },
            { 'Topic / Column': 'Prizes & URLs (Columns 10-15)', 'Details': 'Optional Winner Prize, Runner Prize, Other Prizes / Perks, valid http(s) Event Image URL, PPT Template URL, and comma-separated Theme.' },
            { 'Topic / Column': 'Short & Complete Descriptions (Columns 16-17)', 'Details': 'Short Description appears on event cards; Complete Event Description is mandatory for event details.' },
            { 'Topic / Column': 'Display Order & Event Enabled (Columns 18-19)', 'Details': 'Numeric Display Order (0, 1, 2...) and Event Enabled ("Yes" or "No").' },
            { 'Topic / Column': 'Record Type (Column 20) *Required', 'Details': 'Must be exactly one of: EVENT, RULE, ROUND, COORDINATOR. Every Event ID must have exactly one EVENT row.' },
            { 'Topic / Column': 'ROUND Rows (Columns 21-23)', 'Details': 'Set Record Type = ROUND, enter integer Round No. (1, 2, 3...), Round Title, and Round Description.' },
            { 'Topic / Column': 'RULE Rows (Columns 21, 24-25)', 'Details': 'Set Record Type = RULE, Rule No. (1, 2...), and Rule text. Leave Round No. blank for event-level rules, OR set Round No. to link the rule to a specific ROUND.' },
            { 'Topic / Column': 'COORDINATOR Rows (Columns 26-28)', 'Details': 'Set Record Type = COORDINATOR, Coordinator Type ("Faculty" or "Student"), Coordinator Name, and Coordinator Phone.' }
        ];

        const wb = xlsx.utils.book_new();
        const wsEvents = xlsx.utils.json_to_sheet(templateRows, { header: EXACT_HEADERS });
        applyWorksheetFormatting(wsEvents, templateRows.length);

        const wsInstructions = xlsx.utils.json_to_sheet(instructionsRows);
        wsInstructions['!cols'] = [{ wch: 36 }, { wch: 95 }];
        wsInstructions['!freeze'] = { xSplit: 0, ySplit: 1, topLeftCell: 'A2', activePane: 'bottomLeft', state: 'frozen' };

        const wsRef = buildCategoriesReferenceSheet(categories);

        xlsx.utils.book_append_sheet(wb, wsEvents, 'Events');
        xlsx.utils.book_append_sheet(wb, wsInstructions, 'Instructions');
        xlsx.utils.book_append_sheet(wb, wsRef, 'Categories Reference');

        const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
        res.setHeader('Content-Disposition', 'attachment; filename="DHRUVA_Events_Template.xlsx"');
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        return res.send(buffer);
    } catch (error) {
        console.error('[UniversalTemplate] Error:', error);
        return res.status(500).json({ message: 'Failed to generate Excel template.' });
    }
};

/**
 * ============================================================================
 * EXPORT EVENTS FROM MONGODB ATLAS IN EXACT 28-COLUMN REFERENCE FORMAT
 * Route: GET /api/events/export?category=&subcategory=&subSubCategory=&status=
 * ============================================================================
 */
const exportEvents = async (req, res) => {
    try {
        const { category, subcategory, subSubCategory, status } = req.query;
        const query = {};

        if (category && category.toLowerCase() !== 'all') {
            query.category = { $regex: new RegExp(`^${escapeRegex(category.trim())}$`, 'i') };
        }
        if (subcategory && subcategory.toLowerCase() !== 'all') {
            const subRe = new RegExp(`^${escapeRegex(subcategory.trim())}$`, 'i');
            query.$or = [{ subCategory: subRe }, { department: subRe }];
        }
        if (subSubCategory && subSubCategory.toLowerCase() !== 'all') {
            query.subSubCategory = { $regex: new RegExp(`^${escapeRegex(subSubCategory.trim())}$`, 'i') };
        }
        if (status && status.toLowerCase() === 'enabled') {
            query.isActive = { $ne: false };
        }

        const [events, categories] = await Promise.all([
            Event.find(query).sort({ order: 1, category: 1, date: 1, title: 1 }).lean(),
            Category.find({}).sort({ order: 1, name: 1 }).lean()
        ]);

        const rows = serializeEventsTo28ColRows(events);
        const wb = xlsx.utils.book_new();
        const wsEvents = rows.length > 0
            ? xlsx.utils.json_to_sheet(rows, { header: EXACT_HEADERS })
            : xlsx.utils.aoa_to_sheet([EXACT_HEADERS]);

        applyWorksheetFormatting(wsEvents, rows.length);

        const wsRef = buildCategoriesReferenceSheet(categories);
        xlsx.utils.book_append_sheet(wb, wsEvents, 'Events');
        xlsx.utils.book_append_sheet(wb, wsRef, 'Categories Reference');

        const today = new Date().toISOString().slice(0, 10);
        const fileName = `DHRUVA_Events_Export_${today}.xlsx`;
        const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        return res.send(buffer);
    } catch (error) {
        console.error('[UniversalExport] Error:', error);
        return res.status(500).json({ message: 'Failed to export events from MongoDB Atlas.' });
    }
};

/**
 * ============================================================================
 * PREVIEW & VALIDATE 28-COLUMN EXCEL IMPORT
 * Route: POST /api/events/import/preview
 * ============================================================================
 */
const previewUniversalImport = async (req, res) => {
    try {
        if (!req.file || !req.file.buffer) {
            return res.status(400).json({ message: 'Please upload an Excel file (.xlsx or .xls).' });
        }

        const [dbCategories, existingEvents] = await Promise.all([
            Category.find({}).sort({ order: 1, name: 1 }).lean(),
            Event.find({}, { _id: 1, eventId: 1, title: 1 }).lean()
        ]);

        const result = parseAndValidateWorkbookBuffer(req.file.buffer, dbCategories, existingEvents);
        if (result.fatalError) {
            return res.status(400).json({ message: result.fatalError });
        }

        return res.json({
            fileName: req.file.originalname,
            fileSize: req.file.size,
            ...result
        });
    } catch (error) {
        console.error('[UniversalImport] Preview error:', error);
        return res.status(500).json({ message: 'Failed to validate uploaded Excel file.' });
    }
};

/**
 * ============================================================================
 * COMMIT CONFIRMED EXCEL IMPORT TO MONGODB ATLAS
 * Route: POST /api/events/import/execute
 * Strategies: 'add_new_only' (default) | 'update_existing_only' | 'add_and_update'
 * ============================================================================
 */
const executeUniversalImport = async (req, res) => {
    const {
        events,
        strategy = 'add_new_only',
        allowPartial = false,
        hasValidationErrors = false,
        fileName = 'upload.xlsx'
    } = req.body;

    if (!Array.isArray(events) || events.length === 0) {
        return res.status(400).json({ message: 'No event records provided for import.' });
    }

    if (hasValidationErrors && !allowPartial) {
        return res.status(400).json({
            message: 'Workbook contains validation errors. Correct the errors or enable partial import of valid records only.'
        });
    }

    const adminId = req.admin?._id || req.user?._id || (await Admin.findOne({}, { _id: 1 }).lean())?._id;
    if (!adminId) {
        return res.status(401).json({ message: 'Administrator authorization required for Excel import.' });
    }

    const applyImportOps = async (session = null) => {
        let importedCount = 0;
        let updatedCount = 0;
        let skippedCount = 0;
        let failedCount = 0;
        let roundsImported = 0;
        let rulesImported = 0;
        let coordinatorsImported = 0;
        const recordErrors = [];

        for (const evt of events) {
            if (!evt.isValid) {
                skippedCount++;
                continue;
            }

            try {
                const cleanId = sanitizeCellText(evt.eventId);
                if (!cleanId) {
                    failedCount++;
                    recordErrors.push({ eventId: '(Missing)', error: 'Event ID is required.' });
                    continue;
                }

                const existingQuery = Event.findOne({ eventId: new RegExp(`^${escapeRegex(cleanId)}$`, 'i') });
                if (session) existingQuery.session(session);
                const existing = await existingQuery;

                // Duplicate handling strategy
                if (existing && strategy === 'add_new_only') {
                    skippedCount++;
                    continue;
                }
                if (!existing && strategy === 'update_existing_only') {
                    skippedCount++;
                    continue;
                }

                let parsedDate = new Date();
                if (evt.date) {
                    const m = String(evt.date).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
                    if (m) {
                        parsedDate = new Date(Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10), 12, 0, 0, 0));
                    }
                }

                const roundsArr = Array.isArray(evt.rounds) ? evt.rounds.map((r, i) => ({
                    roundNo: r.roundNo || i + 1,
                    name: sanitizeCellText(r.name),
                    description: sanitizeCellText(r.description),
                    rules: Array.isArray(r.rules) ? r.rules.map(sanitizeCellText).filter(Boolean) : []
                })) : [];

                const rulesArr = Array.isArray(evt.rules) ? evt.rules.map(sanitizeCellText).filter(Boolean) : [];
                const facArr = Array.isArray(evt.facultyCoordinators) ? evt.facultyCoordinators : [];
                const stuArr = Array.isArray(evt.studentCoordinators) ? evt.studentCoordinators : [];
                const coordArr = Array.isArray(evt.coordinators) ? evt.coordinators : [];
                const roundRulesCount = roundsArr.reduce((acc, r) => acc + (r.rules?.length || 0), 0);

                const docData = {
                    eventId: cleanId,
                    title: sanitizeCellText(evt.title),
                    category: sanitizeCellText(evt.category),
                    categoryId: sanitizeCellText(evt.categoryId),
                    subCategory: sanitizeCellText(evt.subCategory),
                    subcategoryId: sanitizeCellText(evt.subcategoryId),
                    subSubCategory: sanitizeCellText(evt.subSubCategory),
                    subSubcategoryId: sanitizeCellText(evt.subSubcategoryId),
                    department: sanitizeCellText(evt.subCategory || evt.department),
                    date: parsedDate,
                    venue: sanitizeCellText(evt.venue),
                    fromTime: sanitizeCellText(evt.fromTime),
                    toTime: sanitizeCellText(evt.toTime),
                    timings: evt.fromTime && evt.toTime ? `${evt.fromTime} - ${evt.toTime}` : sanitizeCellText(evt.fromTime),
                    winnerPrize: sanitizeCellText(evt.winnerPrize),
                    runnerPrize: sanitizeCellText(evt.runnerPrize),
                    otherPrizes: Array.isArray(evt.otherPrizes) ? evt.otherPrizes : [],
                    generalPrize: Array.isArray(evt.otherPrizes) ? evt.otherPrizes : [],
                    image: sanitizeCellText(evt.image),
                    pptTemplateUrl: sanitizeCellText(evt.pptTemplateUrl),
                    theme: Array.isArray(evt.theme) ? evt.theme : [],
                    shortDescription: sanitizeCellText(evt.shortDescription),
                    description: sanitizeCellText(evt.description),
                    order: Number(evt.order) || 0,
                    isActive: evt.isActive !== false,
                    rounds: roundsArr,
                    rules: rulesArr,
                    facultyCoordinators: facArr,
                    studentCoordinators: stuArr,
                    coordinators: coordArr,
                    lastImportedAt: new Date()
                };

                if (existing) {
                    docData.createdBy = existing.createdBy || adminId;
                    docData.slug = existing.slug || await generateUniqueSlug(docData.title, existing._id, session);
                    docData.version = (existing.version || 1) + 1;

                    await Event.findByIdAndUpdate(existing._id, docData, {
                        new: true,
                        runValidators: true,
                        ...(session ? { session } : {})
                    });
                    updatedCount++;
                } else {
                    docData.createdBy = adminId;
                    docData.slug = await generateUniqueSlug(docData.title, null, session);

                    if (session) {
                        await Event.create([docData], { session });
                    } else {
                        await Event.create(docData);
                    }
                    importedCount++;
                }

                roundsImported += roundsArr.length;
                rulesImported += rulesArr.length + roundRulesCount;
                coordinatorsImported += coordArr.length || (facArr.length + stuArr.length);
            } catch (rowErr) {
                failedCount++;
                recordErrors.push({ eventId: evt.eventId, error: rowErr.message });
            }
        }

        return {
            importedCount,
            updatedCount,
            skippedCount,
            failedCount,
            roundsImported,
            rulesImported,
            coordinatorsImported,
            recordErrors
        };
    };

    try {
        let stats;
        const session = await mongoose.startSession();
        try {
            await session.withTransaction(async () => {
                stats = await applyImportOps(session);
            });
        } catch (txErr) {
            // Standalone MongoDB without replica set doesn't support multi-document transactions
            if (
                txErr.code === 20 ||
                (txErr.message && (txErr.message.includes('replica set') || txErr.message.includes('Transaction numbers')))
            ) {
                stats = await applyImportOps(null);
            } else {
                throw txErr;
            }
        } finally {
            await session.endSession();
        }

        // Persist lightweight import log in SiteConfig (non-blocking)
        try {
            await SiteConfig.findOneAndUpdate(
                { key: 'last_universal_excel_import' },
                {
                    key: 'last_universal_excel_import',
                    type: 'text',
                    value: JSON.stringify({
                        fileName,
                        strategy,
                        importedBy: String(adminId),
                        stats,
                        importedAt: new Date().toISOString()
                    })
                },
                { upsert: true, new: true }
            );
        } catch {
            // ignore logging failure
        }

        // Sync regenerated static datasets (non-fatal on read-only FS)
        try {
            await syncToFrontend();
        } catch {
            // ignore
        }

        return res.json({
            success: true,
            message: 'Excel Import Completed Successfully!',
            summary: stats
        });
    } catch (error) {
        console.error('[UniversalImport] Commit error:', error);
        return res.status(500).json({ message: 'Failed to commit Excel import to MongoDB Atlas.' });
    }
};

module.exports = {
    EXACT_HEADERS,
    exportEvents,
    downloadTemplate,
    previewUniversalImport,
    executeUniversalImport,
    parseAndValidateWorkbookBuffer,
    serializeEventsTo28ColRows
};
