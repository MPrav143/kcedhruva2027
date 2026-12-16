import initialCategories from '../data/categories.json';

export const CATEGORIES = Array.isArray(initialCategories) && initialCategories.length > 0
    ? initialCategories
    : [];

// Deprecated backwards-compatible aliases
export const DEPARTMENTS = [];
export const TECHNICAL_CATEGORIES = [];
export const CULTURAL_SUBCATEGORIES = [];

export const DEFAULT_PAGE_BACKGROUNDS = {
    // Desktop View Backgrounds
    global_bg: '',
    home_hero_bg: '',
    home_bg: '',
    about_bg: '',
    passes_bg: '',
    events_bg: '',
    cultural_events_bg: '',
    highlights_bg: '',
    event_detail_bg: '',
    register_bg: '',
    admin_bg: '',
    footer_bg: '',
    footer_bg_video: '',

    // Mobile View Backgrounds (Optimized for portrait smartphone displays)
    global_bg_mobile: '',
    home_hero_bg_mobile: '',
    home_bg_mobile: '',
    about_bg_mobile: '',
    passes_bg_mobile: '',
    events_bg_mobile: '',
    cultural_events_bg_mobile: '',
    highlights_bg_mobile: '',
    event_detail_bg_mobile: '',
    register_bg_mobile: '',
    admin_bg_mobile: '',
    footer_bg_mobile: '',
    footer_bg_video_mobile: ''
};


