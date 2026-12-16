import { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import {
    Calendar, MapPin, Zap, Search, Filter, Sparkles, Cpu, Music,
    RotateCcw, ArrowRight, ArrowLeft, ChevronRight, Trophy, BookOpen,
    Code, Palette, Layers, Eye
} from 'lucide-react';
import { getImageUrl } from '../utils/imageUtils';
import { useGlobalConfig } from '../context/GlobalConfigContext';
import { API_URL, shouldConnectBackend } from '../utils/config';
import Navbar from './Navbar';
import Footer from './Footer';
import EventCard from './EventCard';
import SubcategoryCard from './SubcategoryCard';
import ResponsiveCardGrid from './ResponsiveCardGrid';
import EventDetailsModal from './EventDetailsModal';
import SectionBackground from './SectionBackground';
import PastEvents from './PastEvents';
import Doodles from './Doodles';
import OptimizedImage from './OptimizedImage';
import Popup from './Popup';
import About from './About';
import Passes from './Passes';
import {
    getAllEvents,
    getCategorySlug,
    resolveCategoryName,
    resolveSubcategoryName,
    findSubcategoryNode
} from '../utils/eventData';
import initialCategories from '../data/categories.json';

const dhruvaLogo = 'https://ik.imagekit.io/kalam/About%20Page/DhruvaLogo.png?updatedAt=1797421898263';
const DEFAULT_CARD_IMAGE = 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=800&q=80';

const normTerm = (val) => (val || '').toString().toLowerCase().replace(/[\s_-]+/g, '');

const matchesSubNodeStrict = (evt, node, parentNode = null) => {
    if (!evt || !node) return false;
    const nodeOwnTerms = [normTerm(node.code), normTerm(node.name)].filter(Boolean);
    const evtSubSub = normTerm(evt.subSubCategory);
    const evtSub = normTerm(evt.subCategory || evt.department || evt.eventType);

    if (parentNode) {
        const parentTerms = [normTerm(parentNode.code), normTerm(parentNode.name)].filter(Boolean);
        const matchesParent =
            (parentNode._id && evt.subcategoryId && String(evt.subcategoryId) === String(parentNode._id)) ||
            parentTerms.some(pt => evtSub === pt);
        if (!matchesParent) return false;

        return (node._id && evt.subSubcategoryId && String(evt.subSubcategoryId) === String(node._id)) ||
            nodeOwnTerms.some(t => evtSubSub === t);
    }

    // Top-level Subcategory (e.g. Department): match by ID or explicit subCategory / department
    if (node._id && evt.subcategoryId && String(evt.subcategoryId) === String(node._id)) return true;
    return nodeOwnTerms.some(t =>
        evtSub === t ||
        (t.includes('onstage') && evtSub.includes('stage') && !evtSub.includes('offstage'))
    );
};

const filterActiveTree = (list) => (Array.isArray(list) ? list : [])
    .filter(item => item && item.isActive !== false)
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
    .map(item => ({
        ...item,
        subcategories: filterActiveTree(item.subcategories)
    }));

const Home = () => {
    const { config, categories = [], culturalSubcategories = [] } = useGlobalConfig();
    const [events, setEvents] = useState(() =>
        getAllEvents()
            .filter(e => e && e.isActive !== false)
            .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
    );
    const [categoryCounts, setCategoryCounts] = useState([]);
    const [selectedEvent, setSelectedEvent] = useState(null);

    // Three-Level Event Navigation State:
    // Level 1: activeEventType: null (shows all category cards)
    const [activeEventType, setActiveEventType] = useState(null);

    // Level 2 & 3: selectedCategory: null (shows subcategories if any) | string (e.g. 'Hackathon')
    const [selectedCategory, setSelectedCategory] = useState(null);

    // Category search query (filters category cards in Level 2)
    const [categorySearchQuery, setCategorySearchQuery] = useState('');

    // Event filtering within the selected category (Level 3)
    const [eventSearchQuery, setEventSearchQuery] = useState('');

    const location = useLocation();
    const navigate = useNavigate();
    const { category: routeCategory, subcategory: routeSubcategory, '*': routeSplat } = useParams();

    // Multi-level subcategory path segments (supports Category -> Subcategory -> Sub-subcategory...)
    const subPathSegments = useMemo(() => {
        const queryParams = new URLSearchParams(location.search);
        const querySub = queryParams.get('subcategory') || queryParams.get('sub');
        const raw = routeSubcategory || routeSplat || querySub || '';
        if (!raw) return [];
        return String(raw)
            .split('/')
            .map(seg => {
                try {
                    return decodeURIComponent(seg).trim();
                } catch {
                    return seg.trim();
                }
            })
            .filter(Boolean);
    }, [routeSubcategory, routeSplat, location.search]);

    // Sync live events & MongoDB Atlas category event counts when backend connection is active
    useEffect(() => {
        let isMounted = true;
        const loadEventsAndCounts = async () => {
            if (shouldConnectBackend()) {
                try {
                    const [eventsRes, countsRes] = await Promise.all([
                        axios.get(`${API_URL}/events?t=${Date.now()}`),
                        axios.get(`${API_URL}/categories/counts?t=${Date.now()}`).catch(() => ({ data: [] }))
                    ]);
                    if (isMounted) {
                        if (Array.isArray(countsRes?.data)) {
                            setCategoryCounts(countsRes.data);
                        }
                        if (Array.isArray(eventsRes?.data)) {
                            const activeEvents = eventsRes.data
                                .filter(e => e && e.isActive !== false)
                                .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
                            setEvents(activeEvents);
                            return;
                        }
                    }
                } catch (err) {
                    console.warn('Live events fetch failed, falling back to static data:', err.message);
                }
            }
            if (isMounted) {
                setEvents(
                    getAllEvents()
                        .filter(e => e && e.isActive !== false)
                        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
                );
            }
        };
        loadEventsAndCounts();
        return () => { isMounted = false; };
    }, []);

    // Smooth scroll helper without writing hash to URL
    const scrollTo = (elementId) => {
        const el = document.getElementById(elementId);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth' });
        }
    };

    // Active & ordered category tree from Admin Panel (fallback to initialCategories)
    const activeCategoriesList = useMemo(() => {
        const source = (categories && categories.length > 0) ? categories : initialCategories;
        return filterActiveTree(source);
    }, [categories]);

    // Primary URL-Driven Category & View Sync
    // Guarantees:
    // - Visiting / or /events with no category ALWAYS resets to show all 3 main category cards
    // - Navigating to /events/technical, /events/cultural, or /events/non-technical activates only that category
    // - Browser Back / Forward and page refresh work reliably without stale state
    useEffect(() => {
        const queryParams = new URLSearchParams(location.search);
        const queryCat = queryParams.get('category') || queryParams.get('cat');

        const activeCatRaw = routeCategory || queryCat;

        // 1. General Events or Homepage (No Category specified in URL):
        // STRICT REQUIREMENT: MUST ALWAYS DISPLAY ALL MAIN CATEGORY CARDS!
        if (!activeCatRaw) {
            Promise.resolve().then(() => {
                setActiveEventType(null);
                setSelectedCategory(null);
                setCategorySearchQuery('');
                setEventSearchQuery('');
            });

            if (location.pathname === '/events') {
                const timer = setTimeout(() => {
                    const el = document.getElementById('events') || document.getElementById('technical-events');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                }, 60);
                return () => clearTimeout(timer);
            }
            return;
        }

        // 2. Category-specific route (/events/technical, /events/technical/sub/sub2, etc.)
        const resolvedCatName = resolveCategoryName(activeCatRaw, activeCategoriesList);

        // Determine top-level active subcategories for this active category
        let subs = [];
        const foundCat = activeCategoriesList.find(c =>
            (c.name || '').toLowerCase() === resolvedCatName.toLowerCase() ||
            (c.code || '').toLowerCase() === resolvedCatName.toLowerCase()
        );
        if (foundCat && Array.isArray(foundCat.subcategories) && foundCat.subcategories.length > 0) {
            subs = filterActiveTree(foundCat.subcategories);
        } else if (resolvedCatName.toLowerCase().includes('cultur')) {
            subs = filterActiveTree(
                culturalSubcategories && culturalSubcategories.length > 0 ? culturalSubcategories : [
                    { code: 'OnStage', name: 'On Stage' },
                    { code: 'OffStage', name: 'Off Stage' }
                ]
            );
        }

        let nextSelectedCategory = null;
        if (subPathSegments.length > 0) {
            // Walk down nested subcategories along URL segments
            let currList = subs;
            let matchedNode = null;
            for (const seg of subPathSegments) {
                const found = findSubcategoryNode(currList, seg);
                if (found) {
                    matchedNode = found;
                    currList = Array.isArray(found.subcategories) ? found.subcategories : [];
                } else {
                    matchedNode = null;
                    break;
                }
            }

            if (matchedNode && Array.isArray(matchedNode.subcategories) && matchedNode.subcategories.length > 0) {
                nextSelectedCategory = null;
            } else {
                const lastSeg = subPathSegments[subPathSegments.length - 1];
                nextSelectedCategory = matchedNode
                    ? (matchedNode.code || matchedNode.name)
                    : resolveSubcategoryName(lastSeg, resolvedCatName, subs);
            }
        } else if (subs.length === 0) {
            nextSelectedCategory = resolvedCatName;
        } else {
            nextSelectedCategory = null;
        }

        Promise.resolve().then(() => {
            setActiveEventType(resolvedCatName);
            setSelectedCategory(nextSelectedCategory);
            setCategorySearchQuery('');
            setEventSearchQuery('');
        });

        const timer = setTimeout(() => {
            const el = document.getElementById('events') || document.getElementById('technical-events');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
        }, 60);
        return () => clearTimeout(timer);
    }, [routeCategory, subPathSegments, location.pathname, location.search, activeCategoriesList, culturalSubcategories]);

    // Listen for custom navigation events from legacy components
    useEffect(() => {
        const handleReset = () => {
            navigate('/events');
        };

        const handleSelect = (e) => {
            if (e.detail?.category) {
                const catSlug = getCategorySlug(e.detail.category);
                if (e.detail.subCategory) {
                    const subSlug = e.detail.subCategory.toLowerCase().replace(/\s+/g, '-');
                    navigate(`/events/${catSlug}/${encodeURIComponent(subSlug)}`);
                } else {
                    navigate(`/events/${catSlug}`);
                }
            }
        };

        window.addEventListener('reset-event-categories', handleReset);
        window.addEventListener('select-category', handleSelect);

        return () => {
            window.removeEventListener('reset-event-categories', handleReset);
            window.removeEventListener('select-category', handleSelect);
        };
    }, [navigate]);

    // Match event to category helper
    const isEventInCategory = (evt, cat) => {
        if (!evt || !cat) return false;
        const catName = (cat.name || '').toLowerCase().trim();
        const catCode = (cat.code || '').toLowerCase().trim();
        const eventCat = (evt.category || '').toLowerCase().trim();

        // Non Technical specific matching to prevent substring collision with 'Technical'
        if (catName.includes('non tech') || catCode.includes('non tech')) {
            return eventCat.includes('non tech');
        }

        if (eventCat === catName || eventCat === catCode) return true;
        if (catName.includes('cultur') && eventCat.includes('cultur')) return true;
        if ((catName.includes('technical') || catCode.includes('technical')) &&
            !eventCat.includes('non tech') &&
            (eventCat === 'technical' || eventCat === 'technical fest' || eventCat === 'workshop')) {
            return true;
        }
        return false;
    };

    const activeCategoryObj = useMemo(() => {
        if (!activeEventType) return null;
        const resolvedName = resolveCategoryName(activeEventType, activeCategoriesList);
        return activeCategoriesList.find(c =>
            (c.name || '').toLowerCase() === resolvedName.toLowerCase() ||
            (c.code || '').toLowerCase() === resolvedName.toLowerCase()
        ) || { name: resolvedName, code: resolvedName, subcategories: [] };
    }, [activeCategoriesList, activeEventType]);

    // Subcategories of active category (supports multi-level nested trail)
    const { activeSubcategories, activeSubTrail } = useMemo(() => {
        if (!activeCategoryObj) return { activeSubcategories: [], activeSubTrail: [] };

        let topSubs = [];
        if (Array.isArray(activeCategoryObj.subcategories) && activeCategoryObj.subcategories.length > 0) {
            topSubs = filterActiveTree(activeCategoryObj.subcategories);
        } else if ((activeCategoryObj.name || '').toLowerCase().includes('cultur')) {
            const initialCulturalSubs = [
                {
                    id: 'onstage',
                    code: 'OnStage',
                    name: 'On Stage',
                    image: 'https://images.unsplash.com/photo-1514525253361-bee8a48790c3?auto=format&fit=crop&w=800&q=80',
                    description: 'Music, dance, fashion show and live stage performances.'
                },
                {
                    id: 'offstage',
                    code: 'OffStage',
                    name: 'Off Stage',
                    image: 'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=800&q=80',
                    description: 'Fine arts, photography, literary arts and creative competitions.'
                }
            ];
            topSubs = filterActiveTree((culturalSubcategories && culturalSubcategories.length > 0) ? culturalSubcategories : initialCulturalSubs);
        }

        const trail = [];
        let currList = topSubs;
        for (const seg of subPathSegments) {
            const found = findSubcategoryNode(currList, seg);
            if (!found) break;
            trail.push(found);
            currList = Array.isArray(found.subcategories) ? found.subcategories : [];
        }

        const lastNode = trail[trail.length - 1];

        return {
            activeSubcategories: trail.length > 0 && lastNode && Array.isArray(lastNode.subcategories) && lastNode.subcategories.length > 0
                ? lastNode.subcategories
                : topSubs,
            activeSubTrail: trail
        };
    }, [activeCategoryObj, culturalSubcategories, subPathSegments]);

    // Dynamically filter active events for the selected Category from live/synced events dataset
    const categorySpecificEvents = useMemo(() => {
        if (!activeEventType) return events;
        if (activeCategoryObj) {
            const matched = events.filter(evt => isEventInCategory(evt, activeCategoryObj));
            if (matched.length > 0) return matched;
        }
        const norm = (activeEventType || '').toLowerCase();
        if (norm.includes('non') && norm.includes('tech')) {
            return events.filter(e => (e.category || '').toLowerCase().includes('non tech'));
        }
        return events.filter(evt => isEventInCategory(evt, activeCategoryObj || { name: activeEventType, code: activeEventType }));
    }, [activeEventType, activeCategoryObj, events]);

    // Aggregate event counter for any Subcategory (Department) or Sub-subcategory (Event Type) node
    const getEventsForSubNode = (node, parentTrail = activeSubTrail) => {
        if (!node) return [];
        const parentDeptNode = Array.isArray(parentTrail) && parentTrail.length > 0 ? parentTrail[0] : null;
        return categorySpecificEvents.filter(evt => matchesSubNodeStrict(evt, node, parentDeptNode));
    };

    // Filtered subcategories for category search in Level 2/3
    const filteredActiveSubcategories = useMemo(() => {
        if (!categorySearchQuery.trim()) return activeSubcategories;
        const q = categorySearchQuery.toLowerCase();
        return activeSubcategories.filter(s =>
            (s.name || '').toLowerCase().includes(q) ||
            (s.code || '').toLowerCase().includes(q) ||
            (s.description || '').toLowerCase().includes(q)
        );
    }, [activeSubcategories, categorySearchQuery]);

    // Current events when viewing Level 4 (Leaf Subcategory, Sub-subcategory, or Category without subcategories)
    const currentCategoryEvents = useMemo(() => {
        if (!activeEventType) return [];

        const hasSubcategories = activeCategoryObj && activeSubcategories.length > 0;
        let matchedEvents = [];

        if (!hasSubcategories || !selectedCategory) {
            matchedEvents = categorySpecificEvents.filter(evt =>
                activeCategoryObj ? isEventInCategory(evt, activeCategoryObj) : (evt.category === activeEventType)
            );
        } else {
            const activeLeafNode = activeSubTrail[activeSubTrail.length - 1];
            const parentDeptNode = activeSubTrail.length >= 2 ? activeSubTrail[0] : null;

            matchedEvents = categorySpecificEvents.filter(evt => {
                if (activeLeafNode) {
                    return matchesSubNodeStrict(evt, activeLeafNode, parentDeptNode);
                }
                const targetNorm = normTerm(selectedCategory);
                const evtSubSub = normTerm(evt.subSubCategory);
                const evtSub = normTerm(evt.subCategory || evt.department || evt.eventType);
                if (evtSubSub) return evtSubSub === targetNorm;
                return evtSub === targetNorm || (targetNorm.includes('onstage') && evtSub.includes('stage') && !evtSub.includes('offstage'));
            });
        }

        if (eventSearchQuery.trim()) {
            const q = eventSearchQuery.toLowerCase();
            matchedEvents = matchedEvents.filter(evt =>
                (evt.title || '').toLowerCase().includes(q) ||
                (evt.shortDescription || evt.description || evt.eventDescription || '').toLowerCase().includes(q)
            );
        }

        return matchedEvents;
    }, [selectedCategory, activeEventType, activeCategoryObj, activeSubcategories, activeSubTrail, categorySpecificEvents, eventSearchQuery]);

    // Events assigned directly to a parent Subcategory that ALSO has nested Sub-subcategories
    const directParentSubEvents = useMemo(() => {
        if (activeSubTrail.length === 0 || selectedCategory !== null) return [];
        const parentNode = activeSubTrail[activeSubTrail.length - 1];
        if (!parentNode || !Array.isArray(parentNode.subcategories) || parentNode.subcategories.length === 0) return [];
        const parentTerms = [normTerm(parentNode.code), normTerm(parentNode.name)].filter(Boolean);
        return categorySpecificEvents.filter(evt => {
            if (normTerm(evt.subSubCategory)) return false;
            const evtSub = normTerm(evt.subCategory || evt.department || evt.eventType);
            return parentTerms.some(t => t === evtSub);
        });
    }, [activeSubTrail, selectedCategory, categorySpecificEvents]);

    // Metadata for the currently selected category / subcategory
    const selectedCategoryMeta = useMemo(() => {
        if (!selectedCategory) return null;
        const isCatDirect = activeCategoryObj && activeSubcategories.length === 0;

        if (isCatDirect) {
            return {
                title: activeCategoryObj.name,
                code: activeCategoryObj.code || activeCategoryObj.name,
                accentColor: '#24BCE0',
                badgeText: activeCategoryObj.name
            };
        }

        const foundSub = findSubcategoryNode(activeCategoryObj?.subcategories || activeSubcategories, selectedCategory);

        return {
            title: foundSub?.name || selectedCategory,
            code: foundSub?.code || selectedCategory,
            accentColor: (activeEventType || '').toLowerCase().includes('cultur') ? '#D62C76' : '#24BCE0',
            badgeText: activeCategoryObj ? activeCategoryObj.name : activeEventType
        };
    }, [selectedCategory, activeEventType, activeCategoryObj, activeSubcategories]);

    // High quality card artwork
    const technicalCardImage = config.technical_card_image || config.cat_technical_image || 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80';
    const culturalCardImage = config.cultural_card_image || config.cat_cultural_image || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80';

    return (
        <div className="min-h-screen bg-transparent text-white font-body relative overflow-x-hidden">
            <Doodles />
            <Popup />
            <Navbar />

            <main className="w-full max-w-full overflow-x-clip">
                {/* ============================================================ */}
                {/* 1. Hero Section — Visitor Portal Background                   */}
                {/* ============================================================ */}
                <section
                    id="home"
                    className="w-full max-w-full relative pt-16 pb-4 h-[100dvh] min-h-[100dvh] flex flex-col justify-center items-center text-center overflow-hidden border-b border-[#24BCE0]/20"
                >
                    <SectionBackground
                        bgKey="home_hero_bg"
                        fallbackKey="home_bg"
                        config={config}
                        fallbackGradient="bg-[#0a0715]"
                        overlayOpacity=""
                    />

                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full flex-1 flex flex-col items-center justify-center relative z-10 my-auto py-2">
                        {/* Dhruva Fest Logo */}
                        <div className="w-full flex justify-center animate-fadeInUp mb-3 sm:mb-4 md:mb-5">
                            <OptimizedImage
                                src={dhruvaLogo}
                                alt="DHRUVA - Inter-College Science Fest"
                                priority={true}
                                width={1080}
                                height={383}
                                className="w-full max-w-[420px] sm:max-w-[560px] md:max-w-[700px] lg:max-w-[800px] max-h-[19vh] sm:max-h-[22vh] md:max-h-[25vh] min-h-[85px] h-auto object-contain drop-shadow-[0_20px_50px_rgba(0,0,0,0.95)] transition-transform duration-300 hover:scale-[1.02]"
                                fallbackSrc={dhruvaLogo}
                            />
                        </div>

                        {/* Hero Headline */}
                        <h1 className="text-2xl sm:text-3xl md:text-5xl lg:text-6xl font-extrabold tracking-tight font-heading text-white leading-tight mb-3 sm:mb-4 max-w-4xl drop-shadow-[0_6px_24px_rgba(0,0,0,0.95)] animate-fadeInUp">
                            <span className="bg-gradient-to-r from-[#24BCE0] via-[#F2D10A] to-[#D62C76] bg-clip-text text-transparent">
                                The Extraordinary
                            </span>
                        </h1>

                        {/* Description */}
                        <p className="text-sm sm:text-base md:text-lg text-gray-200 max-w-2xl mx-auto mb-4 sm:mb-6 leading-relaxed font-body font-normal px-4 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] animate-fadeInUp">
                            Get ready for an extraordinary celebration of innovation, creativity, and talent!{' '}
                            <span
                                style={{ fontFamily: "'Kanit', sans-serif" }}
                                className="inline-block font-black italic tracking-wider text-base sm:text-lg md:text-xl px-1 bg-gradient-to-r from-[#24BCE0] via-[#F2D10A] to-[#D62C76] bg-clip-text text-transparent"
                            >
                                Dhruva
                            </span>{' '}
                            brings together exciting competitions, cultural performances, and thrilling sports. Showcase your skills, challenge your limits, and create unforgettable memories!
                        </p>

                        {/* Event Key Details Pills */}
                        <div className="mb-5 sm:mb-7 flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-xs sm:text-sm text-white animate-fadeInUp font-body font-medium drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                            <div className="flex items-center gap-2 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-black/65 border border-[#24BCE0]/40 backdrop-blur-md shadow-md">
                                <Calendar size={15} className="text-[#F5A623] shrink-0" />
                                <span>Annual Fest <strong className="font-semibold text-white">{config.event_year || '2027'}</strong></span>
                            </div>
                            <div className="flex items-center gap-2 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-black/65 border border-[#24BCE0]/40 backdrop-blur-md shadow-md">
                                <MapPin size={15} className="text-[#24BCE0] shrink-0" />
                                <span><strong className="font-semibold text-white">Karpagam College of Engineering</strong>, Coimbatore</span>
                            </div>
                            <div className="flex items-center gap-2 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-black/65 border border-[#24BCE0]/40 backdrop-blur-md shadow-md">
                                <Zap size={15} className="text-[#F2D10A] shrink-0" />
                                <span>Registration <strong className="font-semibold text-white">Open for All Colleges</strong></span>
                            </div>
                        </div>

                        {/* CTAs */}
                        <div className="flex flex-row gap-3 sm:gap-4 items-center justify-center animate-fadeInUp">
                            <button
                                onClick={() => scrollTo('passes')}
                                className="px-7 py-2.5 sm:px-9 sm:py-3.5 rounded-2xl font-heading font-bold text-sm sm:text-base text-white bg-gradient-to-r from-[#D62C76] via-[#F47721] to-[#F5A623] hover:from-[#bf2264] hover:to-[#e09418] shadow-[0_0_30px_rgba(214,44,118,0.65)] hover:shadow-[0_0_40px_rgba(244,119,33,0.85)] border border-[#F2D10A]/50 transition-all duration-300 hover:-translate-y-0.5 cursor-pointer"
                            >
                                Register Now
                            </button>
                            <button
                                onClick={() => scrollTo('events')}
                                className="px-7 py-2.5 sm:px-9 sm:py-3.5 rounded-2xl font-body font-semibold text-sm sm:text-base text-white bg-black/60 hover:bg-[#24BCE0]/25 border border-[#24BCE0]/50 hover:border-[#24BCE0] backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 cursor-pointer shadow-[0_0_25px_rgba(36,188,224,0.4)]"
                            >
                                Explore Events
                            </button>
                        </div>
                    </div>
                </section>

                {/* ============================================================ */}
                {/* 2. About KCE / About DHRUVA Section — Independently Configured */}
                {/* ============================================================ */}
                <About embed={true} />

                {/* ============================================================ */}
                {/* 3. Festival Highlights Section — Independently Configured     */}
                {/* ============================================================ */}
                <PastEvents />

                {/* ============================================================ */}
                {/* 4. Three-Level Event Navigation & Image Cards Section         */}
                {/* ============================================================ */}
                <section
                    id="events"
                    className="w-full max-w-full relative py-8 sm:py-12 border-t border-[#24BCE0]/25 overflow-hidden"
                >
                    {/* Anchors for navigation without offset gaps */}
                    <div id="technical-events" className="absolute top-0 pointer-events-none" />
                    <div id="cultural-events" className="absolute top-0 pointer-events-none" />

                    {/* Section-Specific Independently Configured Background */}
                    <SectionBackground
                        bgKey={activeEventType === 'Cultural' ? 'cultural_events_bg' : 'events_bg'}
                        fallbackKey="events_bg"
                        config={config}
                        fallbackGradient="bg-gradient-to-b from-[#070913] via-[#0c0d1e] to-[#080914]"
                        overlayOpacity=""
                    />

                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">

                        {/* ======================================================== */}
                        {/* LEVEL 1: DYNAMIC CATEGORY CARDS                          */}
                        {/* ======================================================== */}
                        {activeEventType === null && (
                            <div className="space-y-6 sm:space-y-7 animate-fadeInUp">
                                {location.pathname === '/events' && (
                                    <div className="flex flex-wrap items-center gap-3 pb-3.5 border-b border-white/10">
                                        <button
                                            onClick={() => navigate('/')}
                                            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white/90 bg-white/10 hover:bg-white/20 border border-white/15 transition-all flex items-center gap-2 cursor-pointer active:scale-95"
                                        >
                                            <ArrowLeft size={16} />
                                            <span>Back</span>
                                        </button>
                                        <div className="flex items-center gap-1.5 text-xs sm:text-sm text-white/50 flex-wrap">
                                            <button onClick={() => navigate('/')} className="hover:text-white transition-colors cursor-pointer">Home</button>
                                            <ChevronRight size={14} />
                                            <span className="font-semibold text-white">Events</span>
                                        </div>
                                    </div>
                                )}

                                {/* Section Header */}
                                <div className="text-center max-w-3xl mx-auto">
                                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider text-[#24BCE0] bg-[#24BCE0]/15 border border-[#24BCE0]/35 mb-2">
                                        <Sparkles size={13} className="text-[#F2D10A]" />
                                        Festival Event · DHRUVA {config.event_year || '2027'}
                                    </div>
                                    <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold font-heading text-white tracking-tight">
                                        Choose Your <span className="bg-gradient-to-r from-[#24BCE0] via-[#F2D10A] to-[#D62C76] bg-clip-text text-transparent">Arena of Glory</span>
                                    </h2>
                                    <p className="text-xs sm:text-sm text-[#D8D4F0]/80 mt-1.5 font-body leading-relaxed max-w-2xl mx-auto">
                                        Explore our fest categories, specialized tracks, and flagship competitions.
                                    </p>
                                </div>

                                {/* Dynamic Category Cards Grid — Section 5 column & centering rules */}
                                <div className={
                                    activeCategoriesList.length === 1
                                        ? 'max-w-[380px] mx-auto'
                                        : activeCategoriesList.length === 2
                                            ? 'max-w-3xl mx-auto'
                                            : 'max-w-6xl mx-auto'
                                }>
                                    <ResponsiveCardGrid
                                        items={activeCategoriesList}
                                        maxCols={activeCategoriesList.length === 1 ? 1 : activeCategoriesList.length === 2 ? 2 : 3}
                                        tabletCols={activeCategoriesList.length === 1 ? 1 : 2}
                                        gap="gap-4 sm:gap-6 md:gap-6"
                                        renderItem={(cat, idx) => {
                                            const backendCatCount = categoryCounts.find(c =>
                                                (c.categoryId && cat._id && String(c.categoryId) === String(cat._id)) ||
                                                normTerm(c.category) === normTerm(cat.name) ||
                                                normTerm(c.code) === normTerm(cat.code)
                                            );
                                            const catEvents = events.filter(e => isEventInCategory(e, cat));
                                            const totalCatEvents = backendCatCount ? backendCatCount.totalEvents : catEvents.length;

                                            // Direct subcategories (used to display counts on cards such as Cultural Fest -> OnStage / OffStage)
                                            let catSubs = Array.isArray(cat.subcategories) ? cat.subcategories : [];
                                            if (catSubs.length === 0 && (cat.name || '').toLowerCase().includes('cultur')) {
                                                catSubs = filterActiveTree(
                                                    culturalSubcategories && culturalSubcategories.length > 0
                                                        ? culturalSubcategories
                                                        : [
                                                            { code: 'OnStage', name: 'On Stage' },
                                                            { code: 'OffStage', name: 'Off Stage' }
                                                        ]
                                                );
                                            }
                                            const hasGrandchildren = catSubs.some(s => Array.isArray(s.subcategories) && s.subcategories.length > 0);
                                            const catLeafSubCounts = (!hasGrandchildren && catSubs.length > 0 && catSubs.length <= 5)
                                                ? catSubs.map(sub => {
                                                    const bSub = backendCatCount?.subcategories?.find(bs =>
                                                        (bs.subcategoryId && sub._id && String(bs.subcategoryId) === String(sub._id)) ||
                                                        normTerm(bs.code) === normTerm(sub.code) ||
                                                        normTerm(bs.subcategory) === normTerm(sub.name)
                                                    );
                                                    const fallbackCount = catEvents.filter(e => matchesSubNodeStrict(e, sub, null)).length;
                                                    return {
                                                        name: sub.name,
                                                        code: sub.code || sub.name,
                                                        count: bSub ? bSub.totalEvents : fallbackCount
                                                    };
                                                })
                                                : [];

                                            const subCount = catSubs.length;
                                            const displayImg = cat.image || (cat.name.toLowerCase().includes('cultur') ? culturalCardImage : (cat.name.toLowerCase().includes('tech') ? technicalCardImage : DEFAULT_CARD_IMAGE));
                                            const isEven = idx % 2 === 0;
                                            const accentHex = isEven ? '#24BCE0' : '#D62C76';

                                            return (
                                                <div
                                                    key={cat._id || cat.code || idx}
                                                    onClick={() => {
                                                        const catSlug = getCategorySlug(cat.name);
                                                        navigate(`/events/${catSlug}`);
                                                    }}
                                                    className={`group flex flex-col w-full h-full rounded-2xl sm:rounded-3xl border border-white/10 ${isEven ? 'hover:border-[#24BCE0]/60 hover:shadow-[0_20px_50px_rgba(36,188,224,0.35)]' : 'hover:border-[#D62C76]/60 hover:shadow-[0_20px_50px_rgba(214,44,118,0.35)]'} bg-[#140816]/90 backdrop-blur-xl shadow-2xl transition-all duration-500 cursor-pointer overflow-hidden hover:-translate-y-1.5`}
                                                >
                                                    {/* Top Image — 4:3 Ratio */}
                                                    <div className="aspect-[4/3] w-full overflow-hidden relative bg-[#14050E]">
                                                        <img
                                                            src={getImageUrl(displayImg)}
                                                            alt={cat.name}
                                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                                                            loading="eager"
                                                            onError={(e) => {
                                                                e.target.onerror = null;
                                                                e.target.src = DEFAULT_CARD_IMAGE;
                                                            }}
                                                        />
                                                        <div className="absolute inset-0 bg-gradient-to-t from-[#140816] via-[#140816]/25 to-transparent" />
                                                        <div className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-10">
                                                            <span className="px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-wider text-black shadow-lg"
                                                                style={{ backgroundColor: accentHex }}>
                                                                {totalCatEvents} {totalCatEvents === 1 ? 'Event' : 'Events'}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    {/* Info Panel — Descriptions hidden per requirement */}
                                                    <div className="p-4 sm:p-5 flex flex-col flex-1 justify-between">
                                                        <div className="space-y-3">
                                                            <h3 className={`text-base sm:text-xl md:text-2xl font-bold font-heading text-white ${isEven ? 'group-hover:text-[#24BCE0]' : 'group-hover:text-[#F472B6]'} transition-colors leading-snug sm:leading-tight`}>
                                                                {cat.name}
                                                            </h3>

                                                            {catLeafSubCounts.length > 0 && (
                                                                <div className="space-y-1.5 pt-1">
                                                                    {catLeafSubCounts.map((entry, sIdx) => (
                                                                        <div
                                                                            key={entry.code || entry.name || sIdx}
                                                                            className="flex items-center text-[11px] sm:text-xs font-medium text-[#D8D4F0]/90"
                                                                        >
                                                                            <span className="truncate max-w-[68%] text-[#D8D4F0]/85">
                                                                                {entry.name}
                                                                            </span>
                                                                            <span className="flex-1 mx-2 border-b border-dotted border-white/20" />
                                                                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums bg-white/10 text-white border border-white/10">
                                                                                {entry.count}
                                                                            </span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>

                                                        {/* Bottom Action Footer */}
                                                        <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs sm:text-sm font-semibold mt-3.5">
                                                            <span className="text-[#D8D4F0]/70 group-hover:text-white transition-colors tabular-nums">
                                                                {subCount > 0 ? `${subCount} Tracks` : `Total Events — ${totalCatEvents}`}
                                                            </span>
                                                            <span
                                                                className="flex items-center gap-1.5 transition-all duration-300 group-hover:translate-x-1"
                                                                style={{ color: accentHex }}
                                                            >
                                                                <span>Explore</span>
                                                                <ChevronRight size={15} />
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        }}
                                    />
                                </div>
                            </div>
                        )}

                        {/* ======================================================== */}
                        {/* LEVEL 2: DYNAMIC ADMIN-DRIVEN SUBCATEGORIES               */}
                        {/* ======================================================== */}
                        {activeEventType !== null && activeSubcategories.length > 0 && selectedCategory === null && (
                            <div className="space-y-6 animate-fadeInUp">
                                {/* Navigation Breadcrumbs & Back Button */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
                                    <div className="flex items-center gap-3 flex-wrap">
                                        <button
                                            onClick={() => {
                                                if (activeSubTrail.length > 0) {
                                                    const catSlug = getCategorySlug(activeEventType);
                                                    const parentSlugs = activeSubTrail.slice(0, -1).map(s => encodeURIComponent((s.code || s.name).toLowerCase().replace(/\s+/g, '-')));
                                                    navigate(parentSlugs.length > 0 ? `/events/${catSlug}/${parentSlugs.join('/')}` : `/events/${catSlug}`);
                                                } else {
                                                    navigate('/events');
                                                }
                                            }}
                                            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white/90 bg-white/10 hover:bg-white/20 border border-white/15 transition-all flex items-center gap-2 cursor-pointer active:scale-95"
                                        >
                                            <ArrowLeft size={16} />
                                            <span>Back</span>
                                        </button>
                                        <div className="flex items-center gap-1.5 text-xs sm:text-sm text-white/50 flex-wrap">
                                            <button onClick={() => navigate('/')} className="hover:text-white transition-colors cursor-pointer">Home</button>
                                            <ChevronRight size={14} />
                                            <button onClick={() => navigate('/events')} className="hover:text-white transition-colors cursor-pointer">Events</button>
                                            <ChevronRight size={14} />
                                            <button
                                                onClick={() => navigate(`/events/${getCategorySlug(activeEventType)}`)}
                                                className={`hover:text-white transition-colors cursor-pointer ${activeSubTrail.length === 0 ? 'font-semibold text-white' : ''}`}
                                            >
                                                {activeCategoryObj?.name || activeEventType}
                                            </button>
                                            {activeSubTrail.map((trailNode, tIdx) => {
                                                const catSlug = getCategorySlug(activeEventType);
                                                const pathToNode = activeSubTrail.slice(0, tIdx + 1).map(s => encodeURIComponent((s.code || s.name).toLowerCase().replace(/\s+/g, '-'))).join('/');
                                                const isLast = tIdx === activeSubTrail.length - 1;
                                                return (
                                                    <span key={trailNode.code || trailNode.name || tIdx} className="inline-flex items-center gap-1.5">
                                                        <ChevronRight size={14} />
                                                        <button
                                                            onClick={() => navigate(`/events/${catSlug}/${pathToNode}`)}
                                                            className={`hover:text-white transition-colors cursor-pointer ${isLast ? 'font-semibold text-white' : ''}`}
                                                        >
                                                            {trailNode.name}
                                                        </button>
                                                    </span>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Search input for subcategories */}
                                    <div className="relative w-full sm:w-72">
                                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
                                        <input
                                            type="text"
                                            value={categorySearchQuery}
                                            onChange={(e) => setCategorySearchQuery(e.target.value)}
                                            placeholder={`Search ${(activeCategoryObj?.name || activeEventType).toLowerCase()}...`}
                                            className="w-full pl-10 pr-8 py-2 rounded-xl bg-[#140612]/80 border border-white/15 text-xs sm:text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#24BCE0] transition-colors"
                                        />
                                        {categorySearchQuery && (
                                            <button
                                                onClick={() => setCategorySearchQuery('')}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-white/40 hover:text-white"
                                            >
                                                ×
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Section Header */}
                                <div>
                                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider mb-2 text-[#24BCE0] bg-[#24BCE0]/15 border border-[#24BCE0]/35">
                                        <Layers size={14} />
                                        <span>{activeCategoryObj?.name || activeEventType}</span>
                                    </div>
                                    <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold font-heading text-white">
                                        Select a <span className="bg-gradient-to-r from-[#24BCE0] via-[#F2D10A] to-[#D62C76] bg-clip-text text-transparent">Subcategory</span> to View Events
                                    </h2>
                                    <p className="text-xs sm:text-sm text-[#D8D4F0]/80 mt-1 font-body">
                                        Click any track below to display its assigned events and competitions.
                                    </p>
                                </div>

                                {/* Dynamic Subcategories / Sub-subcategories Grid — Section 5 column rules */}
                                <div>
                                    {filteredActiveSubcategories.length > 0 ? (
                                        <div className={
                                            filteredActiveSubcategories.length === 1
                                                ? 'max-w-[380px] mx-auto'
                                                : filteredActiveSubcategories.length === 2
                                                    ? 'max-w-3xl mx-auto'
                                                    : 'max-w-6xl mx-auto'
                                        }>
                                            <ResponsiveCardGrid
                                                items={filteredActiveSubcategories}
                                                maxCols={filteredActiveSubcategories.length === 1 ? 1 : filteredActiveSubcategories.length === 2 ? 2 : 3}
                                                tabletCols={filteredActiveSubcategories.length === 1 ? 1 : 2}
                                                gap="gap-4 sm:gap-6 md:gap-6"
                                                renderItem={(sub, idx) => {
                                                    const backendCatCount = categoryCounts.find(c =>
                                                        (activeCategoryObj?._id && c.categoryId && String(c.categoryId) === String(activeCategoryObj._id)) ||
                                                        normTerm(c.category) === normTerm(activeCategoryObj?.name || activeEventType)
                                                    );

                                                    const isInsideDeptLevel = activeSubTrail.length >= 1;
                                                    const parentDept = isInsideDeptLevel ? activeSubTrail[0] : null;
                                                    const backendDeptEntry = backendCatCount?.subcategories?.find(bs => {
                                                        const targetDept = parentDept || sub;
                                                        return (targetDept._id && bs.subcategoryId && String(bs.subcategoryId) === String(targetDept._id)) ||
                                                            normTerm(bs.code) === normTerm(targetDept.code) ||
                                                            normTerm(bs.subcategory) === normTerm(targetDept.name);
                                                    });

                                                    let cardTotalEvents = getEventsForSubNode(sub, activeSubTrail).length;
                                                    let subCountsList = [];

                                                    if (!isInsideDeptLevel) {
                                                        // Level 2 Department / Subcategory card: include per-sub-subcategory breakdown counts from MongoDB Atlas
                                                        if (backendDeptEntry) {
                                                            cardTotalEvents = backendDeptEntry.totalEvents;
                                                            subCountsList = Array.isArray(backendDeptEntry.eventCounts) ? backendDeptEntry.eventCounts : [];
                                                        } else if (Array.isArray(sub.subcategories) && sub.subcategories.length > 0) {
                                                            subCountsList = sub.subcategories.map(child => ({
                                                                subSubcategoryId: child._id ? String(child._id) : '',
                                                                name: child.name,
                                                                code: child.code || child.name,
                                                                count: categorySpecificEvents.filter(e => matchesSubNodeStrict(e, child, sub)).length
                                                            }));
                                                        }
                                                    } else if (backendDeptEntry) {
                                                        // Level 3 Sub-subcategory card (Technical Events / Non Technical Events / Workshop)
                                                        const matchedSubSub = backendDeptEntry.eventCounts?.find(ec =>
                                                            (ec.subSubcategoryId && sub._id && String(ec.subSubcategoryId) === String(sub._id)) ||
                                                            normTerm(ec.code) === normTerm(sub.code) ||
                                                            normTerm(ec.name) === normTerm(sub.name)
                                                        );
                                                        if (matchedSubSub) {
                                                            cardTotalEvents = matchedSubSub.count;
                                                        }
                                                    }

                                                    const isEven = idx % 2 === 0;
                                                    const subAccent = (activeEventType || '').toLowerCase().includes('cultur')
                                                        ? (isEven ? '#D62C76' : '#F5A623')
                                                        : (isEven ? '#24BCE0' : '#D62C76');

                                                    return (
                                                        <SubcategoryCard
                                                            key={sub._id || sub.code || sub.name || idx}
                                                            inGrid={true}
                                                            subcategory={{
                                                                ...sub,
                                                                image: sub.image || config[`sub_${sub.code}_image`] || config[`dept_${sub.code}_image`] || DEFAULT_CARD_IMAGE
                                                            }}
                                                            totalEvents={cardTotalEvents}
                                                            subCounts={subCountsList}
                                                            accentColor={subAccent}
                                                            onClick={() => {
                                                                const catSlug = getCategorySlug(activeEventType);
                                                                const prefixSlugs = activeSubTrail.map(t => encodeURIComponent((t.code || t.name).toLowerCase().replace(/\s+/g, '-')));
                                                                const subSlug = encodeURIComponent((sub.code || sub.name).toLowerCase().replace(/\s+/g, '-'));
                                                                const fullPath = [...prefixSlugs, subSlug].join('/');
                                                                navigate(`/events/${catSlug}/${fullPath}`);
                                                            }}
                                                        />
                                                    );
                                                }}
                                            />
                                        </div>
                                    ) : (
                                        <div className="text-center py-16 bg-[#180715]/40 rounded-3xl border border-white/5 p-8 max-w-md mx-auto">
                                            <Layers className="mx-auto mb-3 text-white/30" size={36} />
                                            <p className="text-base text-white/80 font-medium">No matched "{categorySearchQuery}".</p>
                                            <button
                                                onClick={() => setCategorySearchQuery('')}
                                                className="mt-4 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-all flex items-center gap-1.5 mx-auto cursor-pointer"
                                            >
                                                <RotateCcw size={14} /> Clear Search
                                            </button>
                                        </div>
                                    )}

                                    {/* Direct Events attached directly to this parent subcategory alongside sub-subcategories */}
                                    {directParentSubEvents.length > 0 && (
                                        <div className="mt-10 pt-8 border-t border-white/10 space-y-4">
                                            <div className="flex items-center justify-between">
                                                <h3 className="text-lg sm:text-xl font-bold font-heading text-white">
                                                    Direct Events in {activeSubTrail[activeSubTrail.length - 1]?.name}
                                                </h3>
                                                <span className="px-3 py-1 rounded-xl text-xs font-bold bg-white/10 text-white border border-white/15">
                                                    {directParentSubEvents.length} {directParentSubEvents.length === 1 ? 'Event' : 'Events'}
                                                </span>
                                            </div>
                                            <div className={
                                                directParentSubEvents.length === 1
                                                    ? 'max-w-[380px] mx-auto'
                                                    : directParentSubEvents.length === 2
                                                        ? 'max-w-3xl mx-auto'
                                                        : 'max-w-6xl mx-auto'
                                            }>
                                                <ResponsiveCardGrid
                                                    items={directParentSubEvents}
                                                    maxCols={directParentSubEvents.length === 1 ? 1 : directParentSubEvents.length === 2 ? 2 : 3}
                                                    tabletCols={directParentSubEvents.length === 1 ? 1 : 2}
                                                    gap="gap-3 sm:gap-5 md:gap-6"
                                                    renderItem={(event) => (
                                                        <EventCard
                                                            key={event._id || event.id}
                                                            event={event}
                                                            onExplore={(evt) => navigate(`/event/${evt.slug || evt._id}`, { state: { fromEventListUrl: location.pathname + location.search } })}
                                                            onRegister={(evt) => navigate(`/register/${evt.slug || evt._id}`)}
                                                            onView={(evt) => navigate(`/event/${evt.slug || evt._id}`, { state: { fromEventListUrl: location.pathname + location.search } })}
                                                        />
                                                    )}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* ======================================================== */}
                        {/* LEVEL 3: INDIVIDUAL EVENT CARDS (For Selected Category)  */}
                        {/* ======================================================== */}
                        {activeEventType !== null && (selectedCategory !== null || activeSubcategories.length === 0) && (
                            <div className="space-y-5 sm:space-y-6 animate-fadeInUp">
                                {/* Navigation Breadcrumbs & Back Button (1 level backward) */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-white/10">
                                    <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                                        <button
                                            onClick={() => {
                                                if (activeCategoryObj && activeSubcategories.length === 0 && activeSubTrail.length === 0) {
                                                    navigate('/events');
                                                } else {
                                                    const catSlug = getCategorySlug(activeEventType);
                                                    const parentSlugs = activeSubTrail.slice(0, -1).map(s => encodeURIComponent((s.code || s.name).toLowerCase().replace(/\s+/g, '-')));
                                                    navigate(parentSlugs.length > 0 ? `/events/${catSlug}/${parentSlugs.join('/')}` : `/events/${catSlug}`);
                                                }
                                            }}
                                            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white/90 bg-white/10 hover:bg-white/20 border border-white/15 transition-all flex items-center gap-2 cursor-pointer active:scale-95"
                                        >
                                            <ArrowLeft size={16} />
                                            <span>Back</span>
                                        </button>

                                        <div className="flex items-center gap-1.5 text-xs sm:text-sm text-white/50 flex-wrap">
                                            <button onClick={() => navigate('/')} className="hover:text-white transition-colors cursor-pointer">Home</button>
                                            <ChevronRight size={13} />
                                            <button onClick={() => navigate('/events')} className="hover:text-white transition-colors cursor-pointer">Events</button>
                                            <ChevronRight size={13} />
                                            <button
                                                onClick={() => navigate(`/events/${getCategorySlug(activeEventType)}`)}
                                                className={`hover:text-white transition-colors cursor-pointer ${activeSubTrail.length === 0 ? 'font-semibold text-white' : ''}`}
                                            >
                                                {activeCategoryObj?.name || activeEventType}
                                            </button>
                                            {activeSubTrail.map((trailNode, tIdx) => {
                                                const catSlug = getCategorySlug(activeEventType);
                                                const pathToNode = activeSubTrail.slice(0, tIdx + 1).map(s => encodeURIComponent((s.code || s.name).toLowerCase().replace(/\s+/g, '-'))).join('/');
                                                const isLast = tIdx === activeSubTrail.length - 1;
                                                return (
                                                    <span key={trailNode.code || trailNode.name || tIdx} className="inline-flex items-center gap-1.5">
                                                        <ChevronRight size={13} />
                                                        <button
                                                            onClick={() => navigate(`/events/${catSlug}/${pathToNode}`)}
                                                            className={`hover:text-white transition-colors cursor-pointer ${isLast ? 'font-semibold text-white' : ''}`}
                                                        >
                                                            {trailNode.name}
                                                        </button>
                                                    </span>
                                                );
                                            })}
                                            {activeSubTrail.length === 0 && activeSubcategories.length > 0 && selectedCategoryMeta?.title && (
                                                <>
                                                    <ChevronRight size={13} />
                                                    <span className="font-semibold text-white line-clamp-1 max-w-[200px]">
                                                        {selectedCategoryMeta?.title}
                                                    </span>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    {/* Event Search Box within Category */}
                                    <div className="relative w-full sm:w-64">
                                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
                                        <input
                                            type="text"
                                            value={eventSearchQuery}
                                            onChange={(e) => setEventSearchQuery(e.target.value)}
                                            placeholder="Search events in this category..."
                                            className="w-full pl-9 pr-7 py-1.5 rounded-xl bg-[#140612]/80 border border-white/15 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#24BCE0] transition-colors"
                                        />
                                        {eventSearchQuery && (
                                            <button
                                                onClick={() => setEventSearchQuery('')}
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-white/40 hover:text-white"
                                            >
                                                ×
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Active Category Header */}
                                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 sm:p-5 rounded-2xl bg-[#140612]/80 border border-white/10">
                                    <div>
                                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider mb-1.5"
                                            style={{
                                                color: selectedCategoryMeta?.accentColor,
                                                background: `${selectedCategoryMeta?.accentColor}20`,
                                                border: `1px solid ${selectedCategoryMeta?.accentColor}40`
                                            }}
                                        >
                                            <span>{selectedCategoryMeta?.badgeText}</span>
                                            <span>·</span>
                                            <span>{selectedCategoryMeta?.code}</span>
                                        </div>
                                        <h2 className="text-xl sm:text-2xl font-bold font-heading text-white">
                                            {selectedCategoryMeta?.title}
                                        </h2>
                                        {/* <p className="text-xs text-[#D8D4F0]/80 mt-0.5 font-body">
                                            Showing events assigned to this category. Click any event card below to open its full details and registration popup.
                                        </p> */}
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                        <span className="px-3 py-1 rounded-xl text-xs font-bold uppercase tracking-wider bg-white/10 text-white border border-white/15">
                                            {currentCategoryEvents.length} {currentCategoryEvents.length === 1 ? 'Event' : 'Events'}
                                        </span>
                                    </div>
                                </div>

                                {/* Grid of Event Cards — Section 5 column & centering rules */}
                                {currentCategoryEvents.length > 0 ? (
                                    <div className={
                                        currentCategoryEvents.length === 1
                                            ? 'max-w-[380px] mx-auto'
                                            : currentCategoryEvents.length === 2
                                                ? 'max-w-3xl mx-auto'
                                                : 'max-w-6xl mx-auto'
                                    }>
                                        <ResponsiveCardGrid
                                            items={currentCategoryEvents}
                                            maxCols={currentCategoryEvents.length === 1 ? 1 : currentCategoryEvents.length === 2 ? 2 : 3}
                                            tabletCols={currentCategoryEvents.length === 1 ? 1 : 2}
                                            gap="gap-3 sm:gap-5 md:gap-6"
                                            renderItem={(event) => (
                                                <EventCard
                                                    key={event._id || event.id}
                                                    event={event}
                                                    onExplore={(evt) => navigate(`/event/${evt.slug || evt._id}`, {
                                                        state: { fromEventListUrl: location.pathname + location.search }
                                                    })}
                                                    onRegister={(evt) => navigate(`/register/${evt.slug || evt._id}`)}
                                                    onView={(evt) => navigate(`/event/${evt.slug || evt._id}`, {
                                                        state: { fromEventListUrl: location.pathname + location.search }
                                                    })}
                                                />
                                            )}
                                        />
                                    </div>
                                ) : (
                                    <div className="text-center py-16 bg-[#180715]/40 rounded-3xl border border-white/5 p-8 max-w-md mx-auto">
                                        <Calendar className="mx-auto mb-3 text-white/30" size={36} />
                                        <p className="text-base text-white/80 font-medium">No events available in this category yet.</p>
                                        <p className="text-xs text-[#D8D4F0]/60 mt-1">Check back soon or explore other categories.</p>
                                        {eventSearchQuery && (
                                            <button
                                                onClick={() => setEventSearchQuery('')}
                                                className="mt-4 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-all flex items-center gap-1.5 mx-auto cursor-pointer"
                                            >
                                                <RotateCcw size={14} /> Clear Search
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </section>

                {/* ============================================================ */}
                {/* 5. Passes Section — Independently Configured Background       */}
                {/* ============================================================ */}
                <Passes embed={true} />

                {/* ============================================================ */}
                {/* 6. Sponsors & Footer Section — Independently Configured       */}
                {/* ============================================================ */}
                <Footer />
            </main>

            {/* In-place Centered Event Details Modal Popup */}
            <EventDetailsModal
                event={selectedEvent}
                onClose={() => setSelectedEvent(null)}
                showRegister={true}
            />
        </div>
    );
};

export default Home;
