import technicalEventsData from '../data/events/technical-events.json';
import culturalOnStageEventsData from '../data/events/cultural-onstage-events.json';
import culturalOffStageEventsData from '../data/events/cultural-offstage-events.json';
import nonTechnicalEventsData from '../data/events/non-technical-events.json';
import allEventsData from '../data/events/events.json';

/**
 * DHRUVA 2027 - Central Published Event Data Utility
 * Serves static category JSON files to all public website components.
 */

export const getTechnicalEvents = () => Array.isArray(technicalEventsData) ? technicalEventsData : [];
export const getCulturalOnStageEvents = () => Array.isArray(culturalOnStageEventsData) ? culturalOnStageEventsData : [];
export const getCulturalOffStageEvents = () => Array.isArray(culturalOffStageEventsData) ? culturalOffStageEventsData : [];
export const getCulturalEvents = () => [...getCulturalOnStageEvents(), ...getCulturalOffStageEvents()];
export const getNonTechnicalEvents = () => Array.isArray(nonTechnicalEventsData) ? nonTechnicalEventsData : [];

export const getAllEvents = () => {
    if (Array.isArray(allEventsData) && allEventsData.length > 0) {
        return allEventsData;
    }
    return [
        ...getTechnicalEvents(),
        ...getCulturalOnStageEvents(),
        ...getCulturalOffStageEvents(),
        ...getNonTechnicalEvents()
    ];
};

/**
 * Filter events by category and optional subcategory
 */
export const getEventsByCategory = (category, subCategory = null) => {
    const all = getAllEvents();
    if (!category || category === 'All') return all;

    const catNorm = category.toLowerCase();
    return all.filter(e => {
        const eCat = (e.category || '').toLowerCase();
        let matchesCat = eCat === catNorm;
        if (!matchesCat) {
            if (catNorm.includes('cultur') && eCat.includes('cultur')) matchesCat = true;
            else if (!catNorm.includes('non') && catNorm.includes('tech') && !eCat.includes('non') && eCat.includes('tech')) matchesCat = true;
            else if (catNorm.includes('non') && eCat.includes('non')) matchesCat = true;
        }
        if (!matchesCat) return false;

        if (subCategory && subCategory !== 'All') {
            const subNorm = subCategory.toLowerCase();
            const eSub = (e.subCategory || '').toLowerCase();
            const eDept = (e.department || '').toLowerCase();
            const eType = (e.eventType || '').toLowerCase();
            return eSub === subNorm || eDept === subNorm || eType === subNorm ||
                (subNorm.includes('onstage') && (eSub.includes('on stage') || eDept.includes('on stage'))) ||
                (subNorm.includes('offstage') && (eSub.includes('off stage') || eDept.includes('off stage')));
        }
        return true;
    });
};

/**
 * Find single event by MongoDB _id, unique eventId (e.g. KLM-TEC-EVNT-001), or slug
 */
export const getEventById = (idOrSlug) => {
    if (!idOrSlug) return null;
    const target = String(idOrSlug).trim().toLowerCase();
    const all = getAllEvents();
    return all.find(e =>
        String(e._id || '').toLowerCase() === target ||
        String(e.id || '').toLowerCase() === target ||
        String(e.eventId || '').trim().toLowerCase() === target ||
        String(e.slug || '').trim().toLowerCase() === target
    ) || null;
};

/**
 * Timezone-safe calendar date formatter.
 * Formats "YYYY-MM-DD", ISO strings, or Date objects into human-readable e.g. "Nov 25, 2026"
 * with zero timezone distortion.
 */
export const formatEventDate = (dateVal) => {
    if (!dateVal) return '';
    try {
        if (typeof dateVal === 'string') {
            const m = dateVal.trim().match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
            if (m) {
                const y = parseInt(m[1], 10);
                const mo = parseInt(m[2], 10) - 1;
                const d = parseInt(m[3], 10);
                const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                return `${months[mo]} ${d}, ${y}`;
            }
        }
        const dObj = new Date(dateVal);
        if (!isNaN(dObj.getTime())) {
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            return `${months[dObj.getUTCMonth()]} ${dObj.getUTCDate()}, ${dObj.getUTCFullYear()}`;
        }
    } catch (e) { }
    return String(dateVal);
};

/**
 * Converts date to YYYY-MM-DD for standard HTML <input type="date">
 */
export const formatDateForInput = (dateVal) => {
    if (!dateVal) return '';
    try {
        if (typeof dateVal === 'string') {
            const m = dateVal.trim().match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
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
    } catch (e) { }
    return '';
};

/**
 * Extracts cleanly formatted time range
 */
export const getEventTime = (event) => {
    if (!event) return '';
    if (event.timings) return event.timings;
    if (event.fromTime && event.toTime) return `${event.fromTime} - ${event.toTime}`;
    if (event.fromTime) return event.fromTime;
    if (event.eventTime) return event.eventTime;
    return '';
};

/**
 * Generate clean URL slug for a category name
 * e.g. "Technical Fest" -> "technical"
 *      "Cultural Fest" -> "cultural"
 *      "Non Technical Fest" -> "non-technical"
 */
export const getCategorySlug = (categoryName) => {
    if (!categoryName) return '';
    const norm = String(categoryName).toLowerCase().replace(/[\s_-]+/g, '');
    if (norm.includes('nontech')) return 'non-technical';
    if (norm.includes('tech')) return 'technical';
    if (norm.includes('cultur')) return 'cultural';
    return String(categoryName).toLowerCase().replace(/\s+/g, '-');
};

/**
 * Resolve any category route param or query value to canonical category name
 * e.g. "technical", "tech", "technical-fest" -> "Technical Fest"
 */
export const resolveCategoryName = (identifier, categoriesList = []) => {
    if (!identifier) return null;
    const norm = String(identifier).toLowerCase().replace(/[\s_-]+/g, '');

    // 1. Direct match in categories list
    if (Array.isArray(categoriesList) && categoriesList.length > 0) {
        const found = categoriesList.find(c => {
            const cName = String(c.name || '').toLowerCase().replace(/[\s_-]+/g, '');
            const cCode = String(c.code || '').toLowerCase().replace(/[\s_-]+/g, '');
            return cName === norm || cCode === norm;
        });
        if (found) return found.name;
    }

    // 2. Canonical alias match
    if (norm.includes('nontech')) return 'Non Technical Fest';
    if (norm.includes('tech')) return 'Technical Fest';
    if (norm.includes('cultur')) return 'Cultural Fest';

    return identifier;
};

/**
 * Flatten nested subcategories into a single array with breadcrumb labels & depth
 */
export const flattenSubcategories = (subs = [], parentLabel = '', depth = 0) => {
    if (!Array.isArray(subs)) return [];
    const result = [];
    subs.forEach(s => {
        if (!s || (!s.name && !s.code)) return;
        const displayLabel = parentLabel ? `${parentLabel} › ${s.name || s.code}` : (s.name || s.code);
        result.push({ ...s, displayLabel, depth });
        if (Array.isArray(s.subcategories) && s.subcategories.length > 0) {
            result.push(...flattenSubcategories(s.subcategories, displayLabel, depth + 1));
        }
    });
    return result;
};

/**
 * Find a subcategory node at any depth by name or code
 */
export const findSubcategoryNode = (subs = [], identifier = '') => {
    if (!Array.isArray(subs) || !identifier) return null;
    const norm = String(identifier).toLowerCase().replace(/[\s_-]+/g, '');
    for (const s of subs) {
        const sName = String(s.name || '').toLowerCase().replace(/[\s_-]+/g, '');
        const sCode = String(s.code || '').toLowerCase().replace(/[\s_-]+/g, '');
        if (sName === norm || sCode === norm) return s;
        if (Array.isArray(s.subcategories) && s.subcategories.length > 0) {
            const nested = findSubcategoryNode(s.subcategories, identifier);
            if (nested) return nested;
        }
    }
    return null;
};

/**
 * Collect normalized identifiers for a subcategory and all its nested descendants
 */
export const getSubcategoryTreeTerms = (sub) => {
    if (!sub) return [];
    const terms = [];
    if (sub.name) terms.push(String(sub.name).toLowerCase());
    if (sub.code) terms.push(String(sub.code).toLowerCase());
    if (Array.isArray(sub.subcategories)) {
        sub.subcategories.forEach(child => {
            terms.push(...getSubcategoryTreeTerms(child));
        });
    }
    return Array.from(new Set(terms));
};

/**
 * Resolve subcategory slug to canonical subcategory code or name (searches nested trees too)
 */
export const resolveSubcategoryName = (identifier, categoryName, subcategoriesList = []) => {
    if (!identifier) return null;
    const norm = String(identifier).toLowerCase().replace(/[\s_-]+/g, '');

    const matched = findSubcategoryNode(subcategoriesList, identifier);
    if (matched) return matched.code || matched.name;

    if (norm === 'onstage' || norm === 'stage') return 'OnStage';
    if (norm === 'offstage') return 'OffStage';

    return identifier;
};

