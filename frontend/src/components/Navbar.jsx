import { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, ChevronDown, ArrowRight } from 'lucide-react';
import { useGlobalConfig } from '../context/GlobalConfigContext';
import OptimizedImage from './OptimizedImage';
import { useHasPageBackground } from './PageBackground';
import { getCategorySlug } from '../utils/eventData';

import initialCategories from '../data/categories.json';

const DEFAULT_NAVBAR_LOGO = 'https://ik.imagekit.io/kalam/About%20Page/DhruvaLogo.png?updatedAt=1797421898263';
const LEGACY_NAVBAR_LOGO = 'https://ik.imagekit.io/kalam/About%20Page/Logo.png';

const Navbar = () => {
    const hasBgImage = useHasPageBackground();
    const { config, categories = [] } = useGlobalConfig();
    const navbarLogoSrc = (!config.navbar_logo || config.navbar_logo === LEGACY_NAVBAR_LOGO)
        ? DEFAULT_NAVBAR_LOGO
        : config.navbar_logo;
    const location = useLocation();
    const navigate = useNavigate();
    const [isOpen, setIsOpen] = useState(false);
    const [activeSection, setActiveSection] = useState('home');
    const [isScrolled, setIsScrolled] = useState(false);
    const [openMegaMenuCat, setOpenMegaMenuCat] = useState(null);
    const navRef = useRef(null);

    useEffect(() => {
        const handleScroll = () => {
            setIsScrolled(window.scrollY > 15);
        };
        handleScroll();
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    // Build dynamic active Category Navigation Items from GlobalConfig (Manage Categories single source of truth)
    const catList = useMemo(() => {
        const rawCatList = (Array.isArray(categories) && categories.length > 0) ? categories : initialCategories;
        return rawCatList
            .filter(c => c && c.isActive !== false)
            .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
    }, [categories]);

    // Close Mega Menu on Escape key or route change
    useEffect(() => {
        Promise.resolve().then(() => setOpenMegaMenuCat(null));
    }, [location.pathname]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setOpenMegaMenuCat(null);
            }
        };
        const handleClickOutside = (e) => {
            if (openMegaMenuCat && navRef.current && !navRef.current.contains(e.target)) {
                setOpenMegaMenuCat(null);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [openMegaMenuCat]);

    // Active section / tab detection based on URL
    useEffect(() => {
        Promise.resolve().then(() => {
            if (location.pathname === '/about') {
                setActiveSection('about');
                return;
            }
            if (location.pathname === '/passes') {
                setActiveSection('passes');
                return;
            }
            if (location.pathname.startsWith('/events')) {
                const pathParts = location.pathname.toLowerCase().split('/').filter(Boolean);
                const slugPart = pathParts[1] || '';
                const matchedCat = catList.find(c =>
                    getCategorySlug(c.name) === slugPart ||
                    (c.code && getCategorySlug(c.code) === slugPart)
                );
                if (matchedCat) {
                    setActiveSection(matchedCat.name);
                } else {
                    setActiveSection('events');
                }
            }
        });
    }, [location.pathname, catList]);

    const getCategoryRoute = (categoryName, subCategoryCode = null) => {
        if (!categoryName) return '/events';
        const catSlug = getCategorySlug(categoryName);
        if (subCategoryCode) {
            const subSlug = subCategoryCode.toLowerCase().replace(/\s+/g, '-');
            return `/events/${catSlug}/${encodeURIComponent(subSlug)}`;
        }
        return `/events/${catSlug}`;
    };

    const categoryNavLinks = catList.map((cat) => {
        const subs = (Array.isArray(cat.subcategories) ? cat.subcategories : [])
            .filter(s => s && s.isActive !== false)
            .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
        const catSlug = getCategorySlug(cat.name);

        if (subs.length > 0) {
            return {
                name: cat.name,
                categoryCode: cat.code || cat.name,
                sectionId: cat.name,
                path: `/events/${catSlug}`,
                subcategories: subs.map(s => ({
                    name: s.name,
                    code: s.code || s.name,
                    categoryName: cat.name,
                    path: `/events/${catSlug}/${encodeURIComponent((s.code || s.name).toLowerCase().replace(/\s+/g, '-'))}`
                }))
            };
        }
        return {
            name: cat.name,
            categoryCode: cat.code || cat.name,
            sectionId: cat.name,
            path: `/events/${catSlug}`
        };
    });

    const activeMegaMenuLink = openMegaMenuCat
        ? categoryNavLinks.find(l => l.name === openMegaMenuCat && l.subcategories?.length > 0) || null
        : null;

    const navLinks = [
        { name: 'Home', sectionId: 'home', path: '/' },
        { name: 'About', sectionId: 'about', path: '/about' },
        // { name: 'Events', sectionId: 'events', path: '/events', isGeneralEvents: true },
        ...categoryNavLinks,
        { name: 'Passes', sectionId: 'passes', path: '/passes' },
        { name: 'Contact', sectionId: 'contact', path: '/#contact' }
    ];

    const [activeMobileDropdown, setActiveMobileDropdown] = useState(null);

    const toggleMobileDropdown = (name) => {
        setActiveMobileDropdown(activeMobileDropdown === name ? null : name);
    };

    const getLinkHref = (sectionId, categoryName = null, subCategoryCode = null) => {
        if (sectionId === 'home') return '/';
        if (sectionId === 'about') return '/about';
        if (sectionId === 'passes') return '/passes';
        if (sectionId === 'contact') return '/#contact';
        if (categoryName) {
            return getCategoryRoute(categoryName, subCategoryCode);
        }
        if (sectionId === 'events') return '/events';
        return '/';
    };

    // Smooth section scrolling handler without writing hash to URL
    const handleNavClick = (e, sectionId = 'events', categoryName = null, subCategoryCode = null) => {
        if (e) e.preventDefault();
        setIsOpen(false);
        setOpenMegaMenuCat(null);

        // 1. Home
        if (sectionId === 'home') {
            if (location.pathname === '/') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
                setActiveSection('home');
            } else {
                navigate('/');
            }
            return;
        }

        // 2. About
        if (sectionId === 'about') {
            if (location.pathname === '/') {
                const el = document.getElementById('about');
                if (el) {
                    el.scrollIntoView({ behavior: 'smooth' });
                    setActiveSection('about');
                    return;
                }
            }
            navigate('/about');
            return;
        }

        // 3. General Events (Clicking "Events" in Navbar)
        // STRICT REQUIREMENT: MUST ALWAYS RESET TO DEFAULT 3 CATEGORY CARDS!
        if (sectionId === 'events' && !categoryName) {
            navigate('/events');
            setTimeout(() => {
                const el = document.getElementById('events') || document.getElementById('technical-events');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
                setActiveSection('events');
            }, 60);
            return;
        }

        // 4. Passes
        if (sectionId === 'passes') {
            navigate('/passes');
            return;
        }

        // 5. Contact
        if (sectionId === 'contact') {
            const el = document.getElementById('contact') || document.querySelector('footer');
            if (el) {
                el.scrollIntoView({ behavior: 'smooth' });
                setActiveSection('contact');
                return;
            }
            navigate('/');
            setTimeout(() => {
                document.querySelector('footer')?.scrollIntoView({ behavior: 'smooth' });
            }, 100);
            return;
        }

        // 6. Category-Specific Navigation (ONLY for Technical Fest, Cultural Fest, Non-Technical Fest)
        if (categoryName) {
            const catRoute = getCategoryRoute(categoryName, subCategoryCode);
            navigate(catRoute);
            setTimeout(() => {
                const el = document.getElementById('events') || document.getElementById('technical-events');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
                setActiveSection(categoryName);
            }, 60);
            return;
        }

        navigate('/');
    };

    // Active section detection via IntersectionObserver
    useEffect(() => {
        if (location.pathname !== '/') return;

        const sectionIds = ['home', 'about', 'technical-events', 'cultural-events', 'passes', 'sponsors', 'contact'];
        const observers = [];

        sectionIds.forEach(id => {
            const element = document.getElementById(id);
            if (!element) return;

            const observer = new IntersectionObserver(
                ([entry]) => {
                    if (entry.isIntersecting) {
                        setActiveSection(id);
                    }
                },
                { rootMargin: '-20% 0px -70% 0px', threshold: 0 }
            );

            observer.observe(element);
            observers.push(observer);
        });

        return () => {
            observers.forEach(obs => obs.disconnect());
        };
    }, [location.pathname]);

    return (
        <nav
            ref={navRef}
            className={`fixed top-0 left-0 w-full z-[70] transition-all duration-300 ease-in-out montserrat-light h-16 ${isScrolled
                ? 'bg-[#10040D]/95 backdrop-blur-2xl border-b border-[#24BCE0]/30 shadow-[0_10px_35px_rgba(0,0,0,0.7)]'
                : hasBgImage
                    ? 'bg-[#12040E]/80 backdrop-blur-xl border-b border-[#24BCE0]/20'
                    : 'bg-[#140610]/90 backdrop-blur-xl border-b border-[#24BCE0]/20'
                }`}
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full">
                <div className="flex items-center justify-between h-full">
                    {/* Logo Area */}
                    <div className="flex-shrink-0 flex items-center">
                        <a
                            href="/"
                            onClick={(e) => handleNavClick(e, 'home')}
                            className="flex items-center gap-2 cursor-pointer"
                        >
                            {navbarLogoSrc ? (
                                <OptimizedImage
                                    src={navbarLogoSrc}
                                    alt={config.website_name || "Dhruva Logo"}
                                    preset="NAVBAR_LOGO"
                                    priority={true}
                                    width={160}
                                    height={40}
                                    className="h-8 sm:h-9 md:h-10 w-auto object-contain transition-all duration-200"
                                />
                            ) : (
                                <span className="font-heading font-extrabold text-xl sm:text-2xl tracking-wider bg-gradient-to-r from-[#24BCE0] via-[#D62C76] to-[#F5A623] bg-clip-text text-transparent select-none">
                                    {config.website_name || 'DHRUVA'} <span className="text-[#FFE6A0]">{config.event_year || '2027'}</span>
                                </span>
                            )}
                        </a>
                    </div>

                    {/* Centered Desktop Menu */}
                    <div className="hidden lg:flex flex-1 justify-center">
                        <div className="flex items-center space-x-4 xl:space-x-6">
                            {navLinks.map((link) => {
                                const hasSubcategories = Array.isArray(link.subcategories) && link.subcategories.length > 0;
                                const isMegaOpen = hasSubcategories && openMegaMenuCat === link.name;
                                const isActive =
                                    isMegaOpen ||
                                    activeSection === link.sectionId ||
                                    (link.isGeneralEvents && location.pathname === '/events') ||
                                    (link.categoryCode && location.pathname.startsWith(link.path));

                                if (hasSubcategories) {
                                    return (
                                        <div key={link.name} className="relative flex items-center h-16">
                                            <button
                                                type="button"
                                                onClick={() => setOpenMegaMenuCat(prev => prev === link.name ? null : link.name)}
                                                aria-expanded={isMegaOpen}
                                                className={`text-[13px] xl:text-[14px] font-medium transition-all duration-200 ease-out flex items-center gap-1 cursor-pointer py-1 ${isActive ? 'text-white font-semibold' : 'text-white/75 hover:text-white'
                                                    }`}
                                            >
                                                <span>{link.name}</span>
                                                <ChevronDown
                                                    size={13}
                                                    className={`transition-transform duration-200 ${isMegaOpen ? 'rotate-180 text-[#F2D10A]' : 'opacity-70'}`}
                                                />
                                            </button>
                                        </div>
                                    );
                                }

                                return (
                                    <div key={link.name} className="relative flex items-center h-16">
                                        <a
                                            href={link.path || getLinkHref(link.sectionId, link.categoryCode, null)}
                                            onClick={(e) => handleNavClick(e, link.sectionId, link.categoryCode, null)}
                                            className={`text-[13px] xl:text-[14px] font-medium transition-all duration-200 ease-out flex items-center gap-1 cursor-pointer py-1 ${isActive ? 'text-[#F2D10A] font-semibold' : 'text-white/75 hover:text-white'
                                                }`}
                                        >
                                            {link.name}
                                        </a>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* CTA on Desktop */}
                    <div className="hidden lg:flex items-center gap-3">
                        <a
                            href="/passes"
                            onClick={(e) => handleNavClick(e, 'passes')}
                            className="px-5 py-2 rounded-xl text-xs font-heading font-semibold text-white bg-gradient-to-r from-[#D62C76] via-[#F47721] to-[#F5A623] hover:from-[#bf2264] hover:to-[#e09418] shadow-[0_0_20px_rgba(214,44,118,0.4)] border border-[#F2D10A]/40 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                        >
                            Get Passes
                        </a>
                    </div>

                    {/* Mobile Menu Button */}
                    <div className="flex items-center lg:hidden">
                        <button
                            onClick={() => setIsOpen(!isOpen)}
                            className="p-2 text-white/80 hover:text-white cursor-pointer"
                            aria-label={isOpen ? "Close navigation menu" : "Open navigation menu"}
                            aria-expanded={isOpen}
                        >
                            {isOpen ? (
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-semibold text-white/90">Close</span>
                                    <X size={22} />
                                </div>
                            ) : (
                                <Menu size={22} />
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {/* Full-Width Desktop Mega Menu Overlay */}
            {activeMegaMenuLink && (
                <div className="hidden lg:block fixed inset-x-0 top-16 bottom-0 z-[68]">
                    {/* Backdrop overlay (click outside closes Mega Menu) */}
                    <div
                        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
                        onClick={() => setOpenMegaMenuCat(null)}
                        aria-hidden="true"
                    />

                    {/* Adaptive Horizontal Dark Transparent Mega Menu Panel (1 / 2 / 3 columns) */}
                    <div
                        className={`relative mx-auto px-4 sm:px-6 lg:px-8 pt-2.5 animate-[fadeIn_0.18s_ease-out] ${
                            activeMegaMenuLink.subcategories.length === 1
                                ? 'max-w-lg'
                                : activeMegaMenuLink.subcategories.length === 2
                                    ? 'max-w-2xl'
                                    : 'max-w-6xl'
                        }`}
                    >
                        <div
                            className="bg-[#05060d]/85 backdrop-blur-2xl border border-white/15 rounded-2xl px-7 py-4 shadow-[0_24px_70px_rgba(0,0,0,0.8)]"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div
                                className={`grid gap-x-8 gap-y-1.5 ${
                                    activeMegaMenuLink.subcategories.length === 1
                                        ? 'grid-cols-1'
                                        : activeMegaMenuLink.subcategories.length === 2
                                            ? 'grid-cols-2'
                                            : 'grid-cols-3'
                                }`}
                            >
                                {activeMegaMenuLink.subcategories.map((subLink, sIdx) => (
                                    <a
                                        key={subLink.code || subLink.name || sIdx}
                                        href={getLinkHref('events', subLink.categoryName || activeMegaMenuLink.name, subLink.code)}
                                        onClick={(e) => handleNavClick(e, 'events', subLink.categoryName || activeMegaMenuLink.name, subLink.code)}
                                        className="text-[13.5px] xl:text-[14px] font-medium text-white/85 hover:text-[#F2D10A] hover:bg-white/[0.06] rounded-lg transition-colors leading-snug break-words px-2.5 py-1 flex items-start justify-between gap-2 group/mega cursor-pointer"
                                    >
                                        <span>{subLink.name}</span>
                                        <ArrowRight
                                            size={13}
                                            className="shrink-0 mt-1 opacity-0 group-hover/mega:opacity-100 group-hover/mega:translate-x-0.5 text-[#24BCE0] transition-all"
                                        />
                                    </a>
                                ))}
                            </div>

                            {/* Subtle footer action to view all category cards/events */}
                            <div className="mt-3.5 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-white/50">
                                <span>Explore {activeMegaMenuLink.name} Tracks</span>
                                <a
                                    href={getLinkHref('events', activeMegaMenuLink.categoryCode, null)}
                                    onClick={(e) => handleNavClick(e, 'events', activeMegaMenuLink.categoryCode, null)}
                                    className="inline-flex items-center gap-1.5 text-[#24BCE0] hover:text-[#F2D10A] font-medium transition-colors cursor-pointer"
                                >
                                    <span>View All {activeMegaMenuLink.name}</span>
                                    <ArrowRight size={13} />
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Mobile Menu Backdrop */}
            {isOpen && (
                <div
                    className="lg:hidden fixed inset-0 z-[75] bg-black/60 backdrop-blur-sm"
                    onClick={() => setIsOpen(false)}
                    aria-hidden="true"
                />
            )}

            {/* Mobile Menu Drawer */}
            <div
                className={`lg:hidden fixed top-16 right-0 z-[80] w-[85%] max-w-sm h-[calc(100dvh-4rem)] bg-[#140610]/98 backdrop-blur-2xl border-l border-[#D62C76]/30 transition-all duration-300 ease-in-out ${isOpen ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-full pointer-events-none'
                    }`}
            >
                <div className="flex flex-col p-6 space-y-2 overflow-y-auto h-full">
                    {navLinks.map((link) => (
                        <div key={link.name} className="border-b border-white/5 last:border-0 pb-2">
                            {(link.subcategories?.length > 0) ? (
                                <div>
                                    <div className="flex items-center justify-between w-full">
                                        <a
                                            href={link.path || getLinkHref(link.sectionId, link.categoryCode, null)}
                                            onClick={(e) => handleNavClick(e, link.sectionId, link.categoryCode, null)}
                                            className="flex-1 py-2 text-base font-medium text-white/80 cursor-pointer"
                                        >
                                            {link.name}
                                        </a>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                toggleMobileDropdown(link.name);
                                            }}
                                            className="p-2 text-white/80 cursor-pointer"
                                        >
                                            <ChevronDown
                                                size={18}
                                                className={`transition-transform duration-300 ${activeMobileDropdown === link.name ? 'rotate-180' : ''
                                                    }`}
                                            />
                                        </button>
                                    </div>

                                    {/* Mobile Dropdown */}
                                    <div
                                        className={`grid transition-all duration-300 overflow-hidden ${activeMobileDropdown === link.name
                                            ? 'grid-rows-[1fr] opacity-100'
                                            : 'grid-rows-[0fr] opacity-0'
                                            }`}
                                    >
                                        <div className="min-h-0 pl-4 flex flex-col space-y-1.5 pt-2 pb-3">
                                            {link.subcategories.map((subItem, idx) => (
                                                <a
                                                    key={subItem.code || idx}
                                                    href={getLinkHref('events', subItem.categoryName || link.name, subItem.code)}
                                                    className="block py-1.5 text-sm text-white/65 hover:text-[#F2D10A] transition-colors cursor-pointer"
                                                    onClick={(e) => handleNavClick(e, 'events', subItem.categoryName || link.name, subItem.code)}
                                                >
                                                    {subItem.name}
                                                </a>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <a
                                    href={link.path || getLinkHref(link.sectionId, link.categoryCode, null)}
                                    className="block py-2 text-base font-medium text-white/80 cursor-pointer"
                                    onClick={(e) => handleNavClick(e, link.sectionId, link.categoryCode, null)}
                                >
                                    {link.name}
                                </a>
                            )}
                        </div>
                    ))}

                    <a
                        href="/passes"
                        className="mt-6 bg-gradient-to-r from-[#D62C76] via-[#F47721] to-[#F5A623] text-white py-3 rounded-xl font-bold text-center text-sm shadow-lg shadow-[#D62C76]/30 cursor-pointer"
                        onClick={(e) => handleNavClick(e, 'passes')}
                    >
                        Get Your Pass
                    </a>
                </div>
            </div>
        </nav>
    );
};

export default Navbar;
