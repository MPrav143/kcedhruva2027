/**
 * Frontend direct integration with Google Apps Script Web App for Waiting Users.
 * 
 * Data Flow:
 * Frontend Form -> Google Apps Script Web App -> Google Sheet ("waiting users" tab)
 * 
 * Strictly zero database or MongoDB involvement.
 */

const DEFAULT_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyTEeOVck9V-M39bQ1Qt3f57AjHXV9PziIVLzVpCwsCCAOdLMkHvkueFK_GEMVNs7sZ/exec';
const DEFAULT_SPREADSHEET_ID = '1gA9dvSfATQVQiiY771yNXxsBPNh_sfYZSF1HRSSmZIQ';

/**
 * Extract Google Spreadsheet ID from a sheet URL
 */
export function extractSpreadsheetId(url) {
    if (!url || typeof url !== 'string') return null;
    const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    return match ? match[1] : null;
}

/**
 * Resolve the appropriate Google Apps Script endpoint
 */
export function getWaitingUsersScriptUrl(globalConfig = {}) {
    // 1. Environment variable override
    if (import.meta.env.VITE_WAITING_USERS_SCRIPT_URL) {
        return import.meta.env.VITE_WAITING_USERS_SCRIPT_URL.trim();
    }
    // 2. Dedicated config key from Admin / SiteConfig
    if (globalConfig.waiting_users_script_url && String(globalConfig.waiting_users_script_url).trim()) {
        return String(globalConfig.waiting_users_script_url).trim();
    }
    // 3. If waiting_users_sheet_url is an Apps Script Web App URL
    if (globalConfig.waiting_users_sheet_url && String(globalConfig.waiting_users_sheet_url).includes('script.google.com')) {
        return String(globalConfig.waiting_users_sheet_url).trim();
    }
    // 4. Fallback to general sheets script URL in config
    if (globalConfig.google_sheet_script_url && String(globalConfig.google_sheet_script_url).trim()) {
        return String(globalConfig.google_sheet_script_url).trim();
    }
    if (import.meta.env.VITE_GOOGLE_SCRIPT_URL) {
        return import.meta.env.VITE_GOOGLE_SCRIPT_URL.trim();
    }
    return DEFAULT_SCRIPT_URL;
}

/**
 * Resolve target spreadsheet ID
 */
export function getWaitingUsersSpreadsheetId(globalConfig = {}) {
    if (import.meta.env.VITE_WAITING_USERS_SPREADSHEET_ID) {
        return import.meta.env.VITE_WAITING_USERS_SPREADSHEET_ID.trim();
    }
    if (globalConfig.waiting_users_sheet_url) {
        const id = extractSpreadsheetId(globalConfig.waiting_users_sheet_url);
        if (id) return id;
    }
    return DEFAULT_SPREADSHEET_ID;
}

/**
 * Submit waiting user data DIRECTLY to Google Apps Script.
 * 
 * Uses CORS-safelisted 'Content-Type: text/plain;charset=utf-8' request
 * so the browser does NOT perform an OPTIONS preflight request.
 * Apps Script executes and returns 302 -> 200 with Access-Control-Allow-Origin: *
 */
export async function submitWaitingUserToGoogleSheet(formData, globalConfig = {}) {
    const scriptUrl = getWaitingUsersScriptUrl(globalConfig);
    const targetSpreadsheetId = getWaitingUsersSpreadsheetId(globalConfig);

    if (!scriptUrl) {
        throw new Error('Google Apps Script Web App URL is not configured. Please contact the administrator.');
    }

    const payload = {
        action: 'append_waiting_user',
        targetSpreadsheetId: targetSpreadsheetId || '',
        fullName: String(formData.fullName || '').trim(),
        department: String(formData.department || '').trim(),
        rollNumber: String(formData.rollNumber || '').trim(),
        email: String(formData.email || '').trim().toLowerCase(),
        phone: String(formData.phone || '').trim(),
        collegeName: String(formData.collegeName || '').trim(),
        collegeCity: String(formData.collegeCity || '').trim(),
        passName: String(formData.passName || '').trim(),
        passId: String(formData.passId || '').trim(),
        timestamp: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
    };

    let postError = null;

    // Strategy A: Simple CORS POST with text/plain body and 12s timeout
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 12000);

        const res = await fetch(scriptUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'text/plain;charset=utf-8'
            },
            body: JSON.stringify(payload),
            redirect: 'follow',
            signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (res.ok) {
            const data = await res.json();
            if (data.status === 'success') {
                return data;
            }
            if (data.status === 'error') {
                if (data.message && data.message.includes('append_waiting_user') && scriptUrl !== DEFAULT_SCRIPT_URL) {
                    return submitWaitingUserToGoogleSheet(formData, { ...globalConfig, waiting_users_script_url: DEFAULT_SCRIPT_URL, waiting_users_sheet_url: DEFAULT_SCRIPT_URL });
                }
                throw new Error(data.message || 'Google Sheet submission failed.');
            }
        } else {
            if (res.status === 403) {
                postError = new Error("Access Denied (HTTP 403): Google Apps Script deployment is private. In Apps Script, click Deploy > Manage deployments > Edit, change 'Who has access' to 'Anyone', and deploy.");
            } else if (res.status === 401) {
                postError = new Error("Unauthorized (HTTP 401): Please deploy your Apps Script Web App with 'Execute as: Me' and 'Who has access: Anyone'.");
            } else {
                postError = new Error(`Google Apps Script returned status ${res.status}`);
            }
        }
    } catch (err) {
        if (err.name === 'AbortError') {
            postError = new Error('Google Apps Script request timed out. Retrying via alternate channel...');
        } else {
            postError = err;
        }
    }

    // Strategy B: Fallback GET with query parameters (if POST was blocked by strict proxy/extension)
    try {
        const queryParams = new URLSearchParams();
        Object.entries(payload).forEach(([k, v]) => {
            queryParams.append(k, String(v));
        });

        const fallbackUrl = `${scriptUrl}?${queryParams.toString()}`;
        const fallbackController = new AbortController();
        const fallbackTimeoutId = setTimeout(() => fallbackController.abort(), 10000);

        const fallbackRes = await fetch(fallbackUrl, {
            method: 'GET',
            redirect: 'follow',
            signal: fallbackController.signal
        });
        clearTimeout(fallbackTimeoutId);

        if (fallbackRes.ok) {
            const fallbackData = await fallbackRes.json();
            if (fallbackData.status === 'success') {
                return fallbackData;
            }
            if (fallbackData.status === 'error') {
                throw new Error(fallbackData.message || 'Google Sheet submission failed.');
            }
        }
    } catch (fallbackErr) {
        // Throw the most descriptive error
        const finalMessage = postError?.message || fallbackErr?.message || 'Could not connect to Google Sheets Web App. Please verify network connectivity or script deployment.';
        throw new Error(finalMessage);
    }

    throw postError || new Error('Failed to record submission in Google Sheet.');
}
