import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { API_URL, shouldConnectBackend } from '../utils/config';
import initialSiteConfig from '../data/siteConfig.json';
import initialClubs from '../data/clubs.json';
import initialCategories from '../data/categories.json';
import initialDepartments from '../data/departments.json';
import initialCulturalSubs from '../data/culturalSubcategories.json';

const defaultContextValue = {
    config: {
        website_name: 'Dhruva',
        event_year: '2027',
        contact_email: '',
        contact_phone: '',
        contact_address: '',
        navbar_logo: 'https://ik.imagekit.io/kalam/About%20Page/DhruvaLogo.png?updatedAt=1797421898263',
        ...(initialSiteConfig && typeof initialSiteConfig === 'object' ? initialSiteConfig : {})
    },
    sponsors: [],
    clubs: Array.isArray(initialClubs) ? initialClubs : [],
    departments: Array.isArray(initialDepartments) ? initialDepartments : [],
    culturalSubcategories: Array.isArray(initialCulturalSubs) ? initialCulturalSubs : [],
    categories: Array.isArray(initialCategories) ? initialCategories : [],
    setCategories: () => { },
    loading: false,
    refreshConfig: () => Promise.resolve()
};

const GlobalConfigContext = createContext(defaultContextValue);

export const useGlobalConfig = () => {
    const context = useContext(GlobalConfigContext);
    return context || defaultContextValue;
};

const CACHE_KEY = 'dhruva_bootstrap_cache';
const CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes client-side session cache

export const GlobalConfigProvider = ({ children }) => {
    const [config, setConfig] = useState(defaultContextValue.config);
    const [sponsors, setSponsors] = useState([]);
    const [clubs, setClubs] = useState(Array.isArray(initialClubs) ? initialClubs : []);
    const [departments, setDepartments] = useState(Array.isArray(initialDepartments) ? initialDepartments : []);
    const [culturalSubcategories, setCulturalSubcategories] = useState(Array.isArray(initialCulturalSubs) ? initialCulturalSubs : []);
    const [categories, setCategories] = useState(Array.isArray(initialCategories) ? initialCategories : []);
    const [loading, setLoading] = useState(false);

    const applyPayload = useCallback((data) => {
        if (!data) return;
        if (data.config) {
            setConfig(prev => ({ ...prev, ...data.config }));
        }
        if (Array.isArray(data.sponsors)) setSponsors(data.sponsors);
        if (Array.isArray(data.clubs)) setClubs(data.clubs);
        if (Array.isArray(data.categories)) setCategories(data.categories);
        if (Array.isArray(data.departments)) setDepartments(data.departments);
        if (Array.isArray(data.culturalSubcategories)) setCulturalSubcategories(data.culturalSubcategories);
        setLoading(false);
    }, []);

    const fetchConfig = useCallback(async (bypassCache = false) => {
        // If on kcekalam.in or static mode, do not connect to backend
        if (!shouldConnectBackend()) {
            setLoading(false);
            return;
        }
        // 1. Try reading from sessionStorage unless bypassing cache
        if (!bypassCache && typeof window !== 'undefined' && window.sessionStorage) {
            try {
                const cachedRaw = sessionStorage.getItem(CACHE_KEY);
                if (cachedRaw) {
                    const cached = JSON.parse(cachedRaw);
                    if (cached && (Date.now() - cached.timestamp < CACHE_TTL_MS) && cached.payload) {
                        applyPayload(cached.payload);
                        return;
                    }
                }
            } catch (e) {
                // Ignore storage parse errors
            }
        }

        // 2. Fetch using high-efficiency consolidated bootstrap endpoint
        try {
            const bootstrapRes = await axios.get(`${API_URL}/content/bootstrap`);
            if (bootstrapRes?.data) {
                applyPayload(bootstrapRes.data);
                // Save to sessionStorage
                try {
                    sessionStorage.setItem(CACHE_KEY, JSON.stringify({
                        timestamp: Date.now(),
                        payload: bootstrapRes.data
                    }));
                } catch { }
                return;
            }
        } catch (bootstrapErr) {
            // Fallback to legacy individual requests if bootstrap route is unavailable
        }

        // 3. Graceful fallback (legacy parallel requests)
        try {
            const [confRes, sponsorsRes, clubsRes, deptsRes, culturalRes, catRes] = await Promise.all([
                axios.get(`${API_URL}/upload`).catch(() => ({ data: null })),
                axios.get(`${API_URL}/content/sponsors`).catch(() => ({ data: [] })),
                axios.get(`${API_URL}/content/clubs`).catch(() => ({ data: [] })),
                axios.get(`${API_URL}/content/departments`).catch(() => ({ data: [] })),
                axios.get(`${API_URL}/content/cultural-subcategories`).catch(() => ({ data: [] })),
                axios.get(`${API_URL}/categories`).catch(() => ({ data: [] }))
            ]);

            const payload = {
                config: confRes?.data || {},
                sponsors: sponsorsRes?.data || [],
                clubs: clubsRes?.data || [],
                departments: deptsRes?.data || [],
                culturalSubcategories: culturalRes?.data || [],
                categories: catRes?.data || []
            };

            applyPayload(payload);

            try {
                sessionStorage.setItem(CACHE_KEY, JSON.stringify({
                    timestamp: Date.now(),
                    payload
                }));
            } catch { }
        } catch (error) {
            console.error("Failed to fetch global config:", error);
            setLoading(false);
        }
    }, [applyPayload]);

    useEffect(() => {
        fetchConfig();
    }, [fetchConfig]);

    const refreshConfig = useCallback(() => {
        try {
            sessionStorage.removeItem(CACHE_KEY);
        } catch { }
        return fetchConfig(true);
    }, [fetchConfig]);

    return (
        <GlobalConfigContext.Provider value={{
            config,
            sponsors,
            clubs,
            departments,
            culturalSubcategories,
            categories,
            setCategories,
            loading,
            refreshConfig
        }}>
            {children}
        </GlobalConfigContext.Provider>
    );
};
