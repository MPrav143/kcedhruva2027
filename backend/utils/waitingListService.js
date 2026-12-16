const axios = require('axios');
const SiteConfig = require('../models/SiteConfig');

const CONFIG_KEY = 'waiting_users_sheet_url';

/**
 * Sanitize strings to prevent CSV/Spreadsheet formula injection.
 * Prepends a single quote (') if the text begins with dangerous formula characters (=, +, -, @).
 */
const sanitizeFormulaInjection = (val) => {
    if (val === null || val === undefined) return '';
    const str = String(val).trim();
    if (/^[=+\-@]/.test(str)) {
        return `'${str}`;
    }
    return str;
};

/**
 * Extract Google Spreadsheet ID from a standard Google Spreadsheet URL
 * e.g. https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit...
 */
const extractSpreadsheetId = (url) => {
    if (!url || typeof url !== 'string') return null;
    const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/i);
    return match ? match[1] : null;
};

/**
 * Check if the URL is a Google Apps Script Web App URL
 */
const isAppsScriptUrl = (url) => {
    if (!url || typeof url !== 'string') return false;
    return /script\.google\.com\/macros\/s\/[a-zA-Z0-9-_]+\/exec/i.test(url);
};

/**
 * Check if the URL is a valid Google Spreadsheet URL or Web App URL
 */
const isValidGoogleUrl = (url) => {
    if (!url || typeof url !== 'string') return false;
    return Boolean(extractSpreadsheetId(url) || isAppsScriptUrl(url));
};

/**
 * Retrieve the configured Waiting Users Google Sheet URL from SiteConfig
 */
const getWaitingUsersSheetConfig = async () => {
    try {
        const config = await SiteConfig.findOne({ key: CONFIG_KEY });
        const url = config && config.value ? config.value.trim() : '';
        const spreadsheetId = extractSpreadsheetId(url);
        const isWebApp = isAppsScriptUrl(url);

        return {
            url,
            isConfigured: Boolean(url),
            spreadsheetId,
            isWebApp,
            type: isWebApp ? 'webapp' : spreadsheetId ? 'spreadsheet' : 'unknown'
        };
    } catch (err) {
        console.error('Error fetching waiting users sheet config:', err);
        return {
            url: '',
            isConfigured: false,
            spreadsheetId: null,
            isWebApp: false,
            type: 'none'
        };
    }
};

/**
 * Test connectivity and accessibility of the Waiting Users Google Sheet
 */
const testWaitingUsersSheet = async (customUrl = null) => {
    let targetUrl = customUrl;
    if (!targetUrl) {
        const cfg = await getWaitingUsersSheetConfig();
        targetUrl = cfg.url;
    }

    if (!targetUrl || !targetUrl.trim()) {
        return {
            success: false,
            message: 'Waiting Users Google Sheet URL is empty. Please paste your Google Spreadsheet or Web App URL.'
        };
    }

    const trimmed = targetUrl.trim();
    const spreadsheetId = extractSpreadsheetId(trimmed);
    const isWebApp = isAppsScriptUrl(trimmed);

    if (!spreadsheetId && !isWebApp) {
        return {
            success: false,
            message: 'Invalid URL. Please provide a valid Google Spreadsheet URL (https://docs.google.com/spreadsheets/d/...) or Google Apps Script Web App URL.'
        };
    }

    // If it's an Apps Script Web App URL: test directly
    if (isWebApp) {
        try {
            const response = await axios.post(
                trimmed,
                { action: 'test' },
                { timeout: 15000, headers: { 'Content-Type': 'application/json' }, maxRedirects: 5 }
            );

            if (response.data && (response.data.status === 'success' || response.data.spreadsheetTitle)) {
                return {
                    success: true,
                    message: response.data.message || 'Connected to Waiting Users Google Sheet successfully!',
                    spreadsheetTitle: response.data.spreadsheetTitle || 'Waiting Users Sheet',
                    spreadsheetId: null,
                    isWebApp: true
                };
            }
            return {
                success: true,
                message: 'Connected to Waiting Users Web App endpoint',
                isWebApp: true
            };
        } catch (error) {
            if (error.response && error.response.status === 403) {
                return {
                    success: false,
                    message: "Access Denied (HTTP 403): Google Apps Script is blocking requests because 'Who has access' is not set to 'Anyone'. In Apps Script, click Deploy > Manage deployments > Edit (pencil icon), change 'Who has access' to 'Anyone', then click Deploy."
                };
            }
            if (error.response && error.response.status === 401) {
                return {
                    success: false,
                    message: "Unauthorized (HTTP 401): Please deploy the Apps Script Web App with 'Execute as: Me' and 'Who has access: Anyone'."
                };
            }
            return {
                success: false,
                message: error.response?.data?.message || error.message || 'Could not reach the Web App endpoint.'
            };
        }
    }

    // If it's a Spreadsheet URL: verify through the primary Google Apps Script connector (if configured)
    try {
        const primaryScriptConfig = await SiteConfig.findOne({ key: 'google_sheet_script_url' });
        const primaryScriptUrl = primaryScriptConfig && primaryScriptConfig.value ? primaryScriptConfig.value.trim() : (process.env.GOOGLE_SCRIPT_URL || '').trim();

        if (primaryScriptUrl) {
            const response = await axios.post(
                primaryScriptUrl,
                {
                    action: 'test_waiting_sheet',
                    targetSpreadsheetId: spreadsheetId,
                    targetSpreadsheetUrl: trimmed
                },
                { timeout: 15000, headers: { 'Content-Type': 'application/json' }, maxRedirects: 5 }
            );

            if (response.data && response.data.status === 'success') {
                return {
                    success: true,
                    message: response.data.message || 'Waiting Users Spreadsheet verified and accessible!',
                    spreadsheetTitle: response.data.spreadsheetTitle || 'Waiting Users',
                    spreadsheetId,
                    isWebApp: false
                };
            }
        }

        // Spreadsheet ID extracted successfully
        return {
            success: true,
            message: `Valid Google Spreadsheet URL detected. Spreadsheet ID: ${spreadsheetId}`,
            spreadsheetId,
            isWebApp: false
        };
    } catch (error) {
        return {
            success: true,
            message: `Google Spreadsheet ID: ${spreadsheetId}. (Backend verification requires Apps Script deployment or Sheet sharing).`,
            spreadsheetId,
            isWebApp: false
        };
    }
};

/**
 * Append a waiting user registration row to the dedicated Waiting Users Google Sheet
 */
const appendWaitingUserToGoogleSheet = async (waitingUserData) => {
    const config = await getWaitingUsersSheetConfig();

    if (!config.isConfigured) {
        return {
            success: false,
            error: 'Waiting Users Google Sheet is not configured. Please configure the "Waiting Users Google Sheet URL" in the Admin Panel.'
        };
    }

    // Format row data with formula injection sanitization
    const timestamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    const row = [
        sanitizeFormulaInjection(timestamp),
        sanitizeFormulaInjection(waitingUserData.fullName),
        sanitizeFormulaInjection(waitingUserData.department),
        sanitizeFormulaInjection(waitingUserData.rollNumber),
        sanitizeFormulaInjection(waitingUserData.email),
        sanitizeFormulaInjection(waitingUserData.phone),
        sanitizeFormulaInjection(waitingUserData.collegeName),
        sanitizeFormulaInjection(waitingUserData.collegeCity),
        sanitizeFormulaInjection(waitingUserData.passName),
        sanitizeFormulaInjection(waitingUserData.passId)
    ];

    const payload = {
        action: 'append_waiting_user',
        submissionId: waitingUserData.submissionId,
        timestamp,
        fullName: sanitizeFormulaInjection(waitingUserData.fullName),
        department: sanitizeFormulaInjection(waitingUserData.department),
        rollNumber: sanitizeFormulaInjection(waitingUserData.rollNumber),
        email: sanitizeFormulaInjection(waitingUserData.email),
        phone: sanitizeFormulaInjection(waitingUserData.phone),
        collegeName: sanitizeFormulaInjection(waitingUserData.collegeName),
        collegeCity: sanitizeFormulaInjection(waitingUserData.collegeCity),
        passName: sanitizeFormulaInjection(waitingUserData.passName),
        passId: sanitizeFormulaInjection(waitingUserData.passId),
        row,
        targetSpreadsheetId: config.spreadsheetId,
        targetSpreadsheetUrl: config.url
    };

    // Determine target endpoint:
    // If waiting_users_sheet_url is a Web App URL, send directly to it.
    // If it's a Spreadsheet URL, relay through the main Google Apps Script connector.
    let endpointUrl = config.isWebApp ? config.url : null;

    if (!endpointUrl) {
        const primaryConfig = await SiteConfig.findOne({ key: 'google_sheet_script_url' });
        endpointUrl = (primaryConfig && primaryConfig.value ? primaryConfig.value.trim() : (process.env.GOOGLE_SCRIPT_URL || '').trim());
    }

    if (!endpointUrl) {
        return {
            success: false,
            error: 'Google Apps Script connector URL not configured. Please set the Web App URL or deploy Code.gs to authorize writes to the Waiting Users sheet.'
        };
    }

    try {
        const response = await axios.post(
            endpointUrl,
            payload,
            {
                timeout: 25000,
                headers: { 'Content-Type': 'application/json' },
                maxRedirects: 5
            }
        );

        if (response.data && response.data.status === 'success') {
            return {
                success: true,
                message: response.data.message || 'Row appended to Waiting Users Google Sheet successfully',
                data: response.data
            };
        } else if (response.data && response.data.status === 'error') {
            return {
                success: false,
                error: response.data.message || 'Google Apps Script returned an error'
            };
        }

        return {
            success: true,
            message: 'Appended waiting user row to Google Sheet'
        };
    } catch (error) {
        console.error('Error appending waiting user to Google Sheet:', error.message);
        return {
            success: false,
            error: error.response?.data?.message || error.message || 'Failed to append row to Google Sheet'
        };
    }
};

module.exports = {
    CONFIG_KEY,
    sanitizeFormulaInjection,
    extractSpreadsheetId,
    isAppsScriptUrl,
    isValidGoogleUrl,
    getWaitingUsersSheetConfig,
    testWaitingUsersSheet,
    appendWaitingUserToGoogleSheet
};
