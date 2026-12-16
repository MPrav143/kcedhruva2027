export const isLocalhost = typeof window !== 'undefined' && 
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export const isKalamDomain = typeof window !== 'undefined' && 
    (window.location.hostname === 'kcekalam.in' || 
     window.location.hostname.endsWith('.kcekalam.in') || 
     window.location.hostname.includes('github.io'));

/**
 * Public visitor pages should NOT connect to the backend when on kcekalam.in
 * or deployed in static mode. The pre-bundled JSON files in src/data/ provide
 * all authoritative event, pass, club, department, and site data directly.
 */
export const shouldConnectBackend = () => {
    if (typeof window === 'undefined') return false;
    // Strictly prevent backend connections on kcekalam.in domain
    if (isKalamDomain) {
        return false;
    }
    // Only connect if explicitly forced by VITE_ENABLE_LIVE_BACKEND
    if (import.meta.env.VITE_ENABLE_LIVE_BACKEND === 'true') {
        return true;
    }
    return isLocalhost;
};

const PROD_BACKEND_URL = 'https://kcekalam2026-backend.onrender.com';

const configuredBase = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || (isLocalhost ? 'http://localhost:5000' : PROD_BACKEND_URL);

// If running in production (e.g. kcekalam.in) but the environment variable was compiled with localhost:5000, fallback to live backend
const resolvedBase = (!isLocalhost && configuredBase.includes('localhost'))
    ? PROD_BACKEND_URL
    : configuredBase.replace(/\/+$/, '');

export const API_URL = resolvedBase.endsWith('/api') ? resolvedBase : `${resolvedBase}/api`;

// Helper to get full URL including API prefix
export const getApiUrl = (endpoint) => {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
    return `${API_URL}/${cleanEndpoint}`;
};

// Helper for static files (uploads)
export const BASE_URL = resolvedBase.replace(/\/api$/, '');

export const getUploadUrl = (path) => {
    if (!path) return '';
    if (path.startsWith('http')) return path;
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    return `${BASE_URL}/${cleanPath}`;
};

