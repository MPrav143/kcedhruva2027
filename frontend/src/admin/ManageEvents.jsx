import { useState, useEffect } from 'react';
import axios from 'axios';
import {
    Plus, Search, Filter, X, Save, Edit, Trash2, Link as LinkIcon,
    ExternalLink, FileSpreadsheet, Download, UploadCloud, CheckCircle2,
    AlertCircle, Calendar, Clock, MapPin
} from 'lucide-react';
import Sidebar from './components/AdminSidebar';
import Loader from '../components/Loader';
import EventDetailsModal from './components/EventDetailsModal';
import CulturalImportModal from './components/CulturalImportModal';
import TechnicalImportModal from './components/TechnicalImportModal';
import UniversalImportModal from './components/UniversalImportModal';
import UniversalExportModal from './components/UniversalExportModal';

import { useParams, Link } from 'react-router-dom';
import { getImageUrl } from '../utils/imageUtils';
import { useGlobalConfig } from '../context/GlobalConfigContext';
import { API_URL } from '../utils/config';
import { formatEventDate, formatDateForInput, getEventTime, flattenSubcategories, findSubcategoryNode, getSubcategoryTreeTerms } from '../utils/eventData';

const ManageEvents = () => {
    const { categories = [] } = useGlobalConfig();
    const { category, subcategory } = useParams();
    const [events, setEvents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [showCulturalImport, setShowCulturalImport] = useState(false);
    const [showTechnicalImport, setShowTechnicalImport] = useState(false);
    const [showUniversalImport, setShowUniversalImport] = useState(false);
    const [showUniversalExport, setShowUniversalExport] = useState(false);
    const [universalImportCategory, setUniversalImportCategory] = useState('All');
    const [downloadingTemplate, setDownloadingTemplate] = useState(false);
    const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('All');
    const [selectedSubFilter, setSelectedSubFilter] = useState('All');
    const [currentEvent, setCurrentEvent] = useState(null);
    const [selectedDetailsEvent, setSelectedDetailsEvent] = useState(null);

    // Sync to Frontend Publishing State
    const [isSyncingFrontend, setIsSyncingFrontend] = useState(false);
    const [frontendSyncStatus, setFrontendSyncStatus] = useState(null);

    // Form State
    const [formData, setFormData] = useState({
        eventId: '',
        title: '',
        eventDescription: '',
        shortDescription: '',
        date: '',
        venue: '',
        eventType: 'Normal', // Added eventType for specific classification
        category: 'Technical',
        subCategory: '',
        subSubCategory: '',
        club: '',
        image: '',
        pptTemplateUrl: '',
        order: 0,
        isActive: true,
        rounds: [{ name: '', description: '' }],
        rules: [''],
        fromTime: '', // Added fromTime
        toTime: '',   // Added toTime
        runnerPrize: '', // Added runner prize
        artistName: '', // Added artistName
        theme: [''], // Changed to array for multiple topics
        generalPrize: [''], // Added general prize array
        otherPrizes: [''], // Added other prizes
        facultyCoordinators: [],
        studentCoordinators: [],
        resourcePerson: '',
        resourcePersonPosition: '',
        resourcePersonCompany: '',
        gender: '', // Added gender
        teamPrice: '', // Added teamPrice
    });

    const getAuthConfig = () => {
        const token = localStorage.getItem('adminToken');
        return { headers: { Authorization: `Bearer ${token}` } };
    };

    const [uploadingEventImage, setUploadingEventImage] = useState(false);

    useEffect(() => {
        fetchEvents();
    }, [category, subcategory]); // Re-fetch or re-filter when params change

    const fetchEvents = async () => {
        try {
            const { data } = await axios.get(`${API_URL}/events?includeInactive=true&t=${Date.now()}`);
            setEvents(data);
            setLoading(false);
        } catch (error) {
            console.error('Failed to fetch events from MongoDB:', error);
            setLoading(false);
        }
    };

    const handleEventImageUpload = async (file) => {
        if (!file) return;
        setUploadingEventImage(true);
        try {
            const fd = new FormData();
            fd.append('image', file);
            const res = await axios.post(`${API_URL}/upload/generic/file`, fd, getAuthConfig());
            if (res.data?.url) {
                setFormData(prev => ({ ...prev, image: res.data.url }));
            }
        } catch (error) {
            console.error('Event image upload failed:', error);
            alert(error.response?.data?.message || 'Failed to upload image');
        } finally {
            setUploadingEventImage(false);
        }
    };

    const handleDownloadTemplate = async () => {
        setDownloadingTemplate(true);
        try {
            const res = await axios.get(`${API_URL}/events/template`, {
                ...getAuthConfig(),
                responseType: 'blob'
            });
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', 'DHRUVA_Events_Template.xlsx');
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
            setFrontendSyncStatus({ type: 'success', message: 'Excel Template downloaded successfully!' });
            setTimeout(() => setFrontendSyncStatus(null), 5000);
        } catch (err) {
            setFrontendSyncStatus({
                type: 'error',
                message: err.response?.data?.message || err.message || 'Failed to download Excel template.'
            });
            setTimeout(() => setFrontendSyncStatus(null), 5000);
        } finally {
            setDownloadingTemplate(false);
        }
    };

    const handleSyncToFrontend = async () => {
        setIsSyncingFrontend(true);
        setFrontendSyncStatus(null);
        try {
            const res = await axios.post(`${API_URL}/admin/sync/frontend`, {}, getAuthConfig());
            if (res.data.success) {
                const stats = res.data.data?.datasetStats || {};
                setFrontendSyncStatus({
                    type: 'success',
                    message: `Frontend Synced! Published ${stats.eventsCount || 0} events into category JSON files (${stats.technicalCount || 0} Technical, ${stats.culturalOnStageCount || 0} Cultural On-Stage, ${stats.nonTechnicalCount || 0} Non-Technical).`
                });
            } else {
                setFrontendSyncStatus({
                    type: 'error',
                    message: res.data.message || 'Frontend synchronization failed.'
                });
            }
        } catch (err) {
            setFrontendSyncStatus({
                type: 'error',
                message: err.response?.data?.message || err.message || 'Error executing sync to frontend.'
            });
        } finally {
            setIsSyncingFrontend(false);
            setTimeout(() => {
                setFrontendSyncStatus(null);
            }, 6000);
        }
    };

    // Filter events based on dynamic category selection, subcategory selection, URL params, and search
    const filteredEvents = events.filter(e => {
        // Quick Category Filter
        if (selectedCategoryFilter !== 'All') {
            const catNorm = (e.category || '').toLowerCase();
            const filterNorm = selectedCategoryFilter.toLowerCase();
            const matchesCat = catNorm === filterNorm ||
                (filterNorm.includes('cultur') && catNorm.includes('cultur')) ||
                (!filterNorm.includes('non') && filterNorm.includes('tech') && !catNorm.includes('non') && catNorm.includes('tech')) ||
                (filterNorm.includes('non') && catNorm.includes('non'));
            if (!matchesCat) return false;
        }

        // Subcategory Filter (supports nested subcategories)
        if (selectedSubFilter !== 'All') {
            const subNorm = selectedSubFilter.toLowerCase();
            const activeCat = categories.find(c => c.name === selectedCategoryFilter || c.code === selectedCategoryFilter);
            const subObj = findSubcategoryNode(activeCat?.subcategories || [], selectedSubFilter);
            const validTerms = subObj ? getSubcategoryTreeTerms(subObj) : [subNorm];

            const evSub = (e.subCategory || '').toLowerCase();
            const evDept = (e.department || '').toLowerCase();
            const evType = (e.eventType || '').toLowerCase();

            const matchesSub = validTerms.some(term => evSub === term || evDept === term || evType === term);
            if (!matchesSub) return false;
        }

        // Category Filter from URL
        if (category && category !== 'All') {
            const urlCatNorm = category.toLowerCase();
            const eventCatNorm = (e.category || '').toLowerCase();
            if (urlCatNorm === 'technical') {
                const techTypes = ['technical', 'workshop', 'hackathon', 'ideathon', 'paper presentation', 'project presentation', 'non technical'];
                if (!techTypes.includes(eventCatNorm)) return false;
            } else if (eventCatNorm !== urlCatNorm) {
                return false;
            }
        }

        // Subcategory Filter from URL
        if (subcategory && subcategory !== 'All') {
            const decodedSub = decodeURIComponent(subcategory).toLowerCase();
            if ((e.department || '').toLowerCase() !== decodedSub &&
                (e.subCategory || '').toLowerCase() !== decodedSub &&
                (e.eventType || '').toLowerCase() !== decodedSub) return false;
        }

        // Search Filter
        const s = searchTerm.toLowerCase();
        return (
            (e.title || '').toLowerCase().includes(s) ||
            (e.eventId && e.eventId.toLowerCase().includes(s)) ||
            (e.venue && e.venue.toLowerCase().includes(s)) ||
            (e.department && e.department.toLowerCase().includes(s)) ||
            (e.subCategory && e.subCategory.toLowerCase().includes(s)) ||
            (e.category && e.category.toLowerCase().includes(s))
        );
    });


    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };



    const handleCoordinatorChange = (index, field, value, type) => {
        const listName = type === 'faculty' ? 'facultyCoordinators' : 'studentCoordinators';
        const newCoordinators = [...formData[listName]];
        newCoordinators[index][field] = value;
        setFormData({ ...formData, [listName]: newCoordinators });
    };

    const addCoordinator = (type) => {
        const listName = type === 'faculty' ? 'facultyCoordinators' : 'studentCoordinators';
        setFormData({ ...formData, [listName]: [...formData[listName], { name: '', phone: '' }] });
    };

    const removeCoordinator = (index, type) => {
        const listName = type === 'faculty' ? 'facultyCoordinators' : 'studentCoordinators';
        const newCoordinators = formData[listName].filter((_, i) => i !== index);
        setFormData({ ...formData, [listName]: newCoordinators });
    };

    // Rounds Handling
    const handleRoundChange = (index, field, value) => {
        const newRounds = [...formData.rounds];
        newRounds[index][field] = value;
        setFormData({ ...formData, rounds: newRounds });
    };

    const addRound = () => {
        setFormData({ ...formData, rounds: [...formData.rounds, { name: '', description: '' }] });
    };

    const removeRound = (index) => {
        const newRounds = formData.rounds.filter((_, i) => i !== index);
        setFormData({ ...formData, rounds: newRounds });
    };

    // Rules Handling
    const handleRuleChange = (index, value) => {
        const newRules = [...formData.rules];
        newRules[index] = value;
        setFormData({ ...formData, rules: newRules });
    };

    const addRule = () => {
        setFormData({ ...formData, rules: [...formData.rules, ''] });
    };

    const removeRule = (index) => {
        const newRules = formData.rules.filter((_, i) => i !== index);
        setFormData({ ...formData, rules: newRules });
    };

    // Theme Handling (Multiple Topics)
    const handleThemeChange = (index, value) => {
        const newThemes = [...formData.theme];
        newThemes[index] = value;
        setFormData({ ...formData, theme: newThemes });
    };

    const addTheme = () => {
        setFormData({ ...formData, theme: [...formData.theme, ''] });
    };

    const removeTheme = (index) => {
        const newThemes = formData.theme.filter((_, i) => i !== index);
        setFormData({ ...formData, theme: newThemes });
    };

    // General Prize Handling
    const handleGeneralPrizeChange = (index, value) => {
        const newPrizes = [...formData.generalPrize];
        newPrizes[index] = value;
        setFormData({ ...formData, generalPrize: newPrizes });
    };

    const addGeneralPrize = () => {
        setFormData({ ...formData, generalPrize: [...formData.generalPrize, ''] });
    };

    const removeGeneralPrize = (index) => {
        const newPrizes = formData.generalPrize.filter((_, i) => i !== index);
        setFormData({ ...formData, generalPrize: newPrizes });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            // Construct a fallback timings string if needed, or backend can handle it.
            // But let's keep data consistent if we want to support both.
            // Ensure Description is passed correctly
            // Clean up the payload before sending
            const curCatObj = categories.find(c =>
                (c.name || '').toLowerCase() === (formData.category || '').toLowerCase() ||
                (c.code || '').toLowerCase() === (formData.category || '').toLowerCase()
            );
            const curSubVal = formData.subCategory || formData.department || '';
            const curSubObj = curCatObj && curSubVal ? findSubcategoryNode(curCatObj.subcategories || [], curSubVal) : null;
            const curSubSubVal = formData.subSubCategory || '';
            const curSubSubObj = curSubObj && curSubSubVal ? findSubcategoryNode(curSubObj.subcategories || [], curSubSubVal) : null;

            const cleanPayload = {
                ...formData,
                eventId: formData.eventId?.trim() || undefined,
                description: formData.eventDescription || formData.description,
                shortDescription: (formData.shortDescription || '').trim(),
                categoryId: curCatObj?._id ? String(curCatObj._id) : '',
                subCategory: curSubVal,
                subcategoryId: curSubObj?._id ? String(curSubObj._id) : '',
                subSubCategory: curSubSubVal,
                subSubcategoryId: curSubSubObj?._id ? String(curSubSubObj._id) : '',
                department: curSubVal,
                order: Number(formData.order) || 0,
                isActive: formData.isActive !== false,
                timings: `${formData.fromTime} - ${formData.toTime}`,
                rounds: formData.rounds.filter(r => isNotEmpty(r.name)).map((r, rIdx) => ({
                    ...r,
                    roundNo: r.roundNo || rIdx + 1,
                    rules: Array.isArray(r.rules) ? r.rules.filter(isNotEmpty) : []
                })),
                rules: formData.rules.filter(r => isNotEmpty(r)),
                theme: formData.theme.filter(t => isNotEmpty(t)),
                generalPrize: formData.generalPrize.filter(p => isNotEmpty(p)),
                otherPrizes: (formData.otherPrizes || formData.generalPrize || []).filter(p => isNotEmpty(p)),
                facultyCoordinators: formData.facultyCoordinators.filter(c => isNotEmpty(c.name)),
                studentCoordinators: formData.studentCoordinators.filter(c => isNotEmpty(c.name))
            };

            // Sanitize numeric fields - Mongoose fails if these are empty strings
            if (cleanPayload.teamPrice === '' || cleanPayload.teamPrice === null) {
                delete cleanPayload.teamPrice;
            } else {
                cleanPayload.teamPrice = Number(cleanPayload.teamPrice);
            }

            if (cleanPayload.registrationFee === '' || cleanPayload.registrationFee === null) {
                delete cleanPayload.registrationFee;
            } else if (cleanPayload.registrationFee) {
                cleanPayload.registrationFee = Number(cleanPayload.registrationFee);
            }

            // Ensure date is not an empty string if it's required by schema
            if (!cleanPayload.date) {
                delete cleanPayload.date;
            }

            console.log('Final Cleaned Payload:', cleanPayload);

            // Helper to check for meaningful content
            function isNotEmpty(str) {
                if (str === null || str === undefined) return false;
                if (typeof str !== 'string') return true; // Non-string objects are not "empty"
                return str.trim() !== '';
            }

            if (currentEvent) {
                await axios.put(`${API_URL}/events/${currentEvent._id}`, cleanPayload, getAuthConfig());
            } else {
                await axios.post(`${API_URL}/events`, cleanPayload, getAuthConfig());
            }
            try { localStorage.removeItem('dhruva_events_cache'); } catch { /* ignore */ }
            setShowModal(false);
            resetForm();
            fetchEvents();
        } catch (error) {
            console.error('Save Event Error Details:', error.response?.data);
            console.error(error);
            if (error.response?.status === 401) {
                alert('Session expired. Please login again.');
                window.location.href = '/login';
            } else {
                alert('Error saving event');
            }
        }
    };

    const handleDelete = async (id) => {
        if (window.confirm('Are you sure you want to delete this event?')) {
            try {
                // 1. Optimistic removal from UI immediately
                setEvents(prev => prev.filter(e => e._id !== id && e.eventId !== id));

                // 2. Clear client-side sessionStorage caches
                if (typeof window !== 'undefined' && window.sessionStorage) {
                    sessionStorage.removeItem('dhruva_events_cache');
                    sessionStorage.removeItem('dhruva_bootstrap_cache');
                }

                await axios.delete(`${API_URL}/events/${id}`, getAuthConfig());
                fetchEvents();
            } catch (error) {
                console.error('Delete error:', error);
                fetchEvents();
                if (error.response?.status === 401) {
                    window.location.href = '/login';
                }
            }
        }
    };

    const handleEdit = (event) => {
        setCurrentEvent(event);

        // Attempt to split legacy timings if fromTime/toTime are missing
        let fromTime = event.fromTime || '';
        let toTime = event.toTime || '';

        if (!fromTime && !toTime && event.timings && event.timings.includes('-')) {
            const parts = event.timings.split('-');
            fromTime = parts[0].trim();
            toTime = parts[1].trim();
        }

        // Safely extract date string YYYY-MM-DD for the date input without timezone drift
        const dateVal = formatDateForInput(event.eventDate || event.date);

        setFormData({
            eventId: event.eventId || '',
            title: event.title || '',
            eventDescription: event.eventDescription || event.description || '',
            shortDescription: event.shortDescription || '',
            date: dateVal,
            venue: event.venue || '',
            category: event.category || 'Technical',
            eventType: event.eventType || 'Normal',
            subCategory: event.subCategory || event.department || '',
            subSubCategory: event.subSubCategory || '',
            club: event.club || '',
            image: event.image || '',
            pptTemplateUrl: event.pptTemplateUrl || '',
            order: Number(event.order) || 0,
            isActive: event.isActive !== false,
            rounds: Array.isArray(event.rounds) && event.rounds.length > 0
                ? event.rounds
                : (event.rounds && typeof event.rounds === 'string')
                    ? [{ name: 'Round Details', description: event.rounds }]
                    : [{ name: '', description: '' }],
            rules: Array.isArray(event.rules) && event.rules.length > 0
                ? event.rules
                : (event.rules && typeof event.rules === 'string')
                    ? event.rules.split('\n').filter(r => r.trim() !== '')
                    : [''],
            fromTime: fromTime,
            toTime: toTime,
            winnerPrize: event.winnerPrize || '',
            runnerPrize: event.runnerPrize || '',
            generalPrize: Array.isArray(event.generalPrize) && event.generalPrize.length > 0
                ? event.generalPrize
                : (event.prize && typeof event.prize === 'string' && !event.winnerPrize)
                    ? [event.prize]
                    : [''],
            artistName: event.artistName || '',
            theme: Array.isArray(event.theme) && event.theme.length > 0
                ? event.theme
                : (event.theme && typeof event.theme === 'string')
                    ? [event.theme]
                    : [''],
            facultyCoordinators: event.facultyCoordinators || [],
            studentCoordinators: event.studentCoordinators || event.coordinators || [],
            resourcePerson: event.resourcePerson || '',
            resourcePersonPosition: event.resourcePersonPosition || '',
            resourcePersonCompany: event.resourcePersonCompany || '',
            gender: event.gender || '',
            teamPrice: event.teamPrice || ''
        });
        setShowModal(true);
    };

    const resetForm = () => {
        setCurrentEvent(null);
        setFormData({
            eventId: '',
            title: '',
            eventDescription: '',
            shortDescription: '',
            date: '',
            venue: '',
            category: category || 'Technical',
            eventType: category === 'Technical' ? 'Normal' :
                category === 'Workshop' ? 'Workshop' :
                    category === 'Cultural' ? 'Cultural' :
                        category === 'Non Technical' ? 'Non Technical' : 'Normal',
            subCategory: subcategory && subcategory !== 'All' ? subcategory : '',
            subSubCategory: '',
            department: subcategory && subcategory !== 'All' ? subcategory : '',
            club: '',
            image: '',
            pptTemplateUrl: '',
            order: 0,
            isActive: true,
            rounds: [{ name: '', description: '' }],
            rules: [''],
            fromTime: '',
            toTime: '',
            winnerPrize: '',
            runnerPrize: '',
            generalPrize: [''],
            artistName: '',
            theme: [''],
            facultyCoordinators: [],
            studentCoordinators: [],
            resourcePerson: '',
            resourcePersonPosition: '',
            resourcePersonCompany: ''
        });
    };

    const openModal = () => {
        resetForm();
        setShowModal(true);
    };

    return (
        <div className="flex min-h-screen bg-[#14050E] text-white font-inter flex-col md:flex-row">
            <Sidebar />
            <div className="flex-1 flex flex-col lg:ml-64">
                <main className="flex-1 p-4 lg:p-8 pt-20 lg:pt-8 relative z-10">
                    {/* Header */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                        <div>
                            <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-[#F2D10A] via-[#F47721] to-[#D62C76]">
                                {subcategory ? `${subcategory} Events` : category ? `${category} Events` : 'Manage Events'}
                            </h1>
                            <div className="text-gray-400 mt-1 flex items-center gap-2 text-sm">
                                {category && <span className="px-2 py-0.5 bg-[#24BCE0]/20 text-[#24BCE0] rounded border border-[#24BCE0]/40">{category}</span>}
                                {subcategory && <span>/</span>}
                                {subcategory && <span className="px-2 py-0.5 bg-[#D62C76]/20 text-[#D62C76] rounded border border-[#D62C76]/40">{subcategory}</span>}
                            </div>
                        </div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                            {/* All Categories Excel Action Hub */}
                            <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-white/[0.04] border border-white/15 flex-wrap">
                                <span className="text-[11px] uppercase font-bold tracking-wider text-white/70 px-2 flex items-center gap-1.5">
                                    <FileSpreadsheet size={14} className="text-[#24BCE0]" />
                                    <span className="hidden sm:inline">Excel:</span>
                                </span>

                                {/* Import Excel */}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setUniversalImportCategory(selectedCategoryFilter);
                                        setShowUniversalImport(true);
                                    }}
                                    className="bg-gradient-to-r from-[#24BCE0] to-[#0284C7] hover:from-[#38bdf8] hover:to-[#0369a1] text-[#0A051B] px-3.5 py-1.5 rounded-xl flex items-center gap-1.5 font-bold text-xs transition-all cursor-pointer shadow-md shadow-[#24BCE0]/20 active:scale-95"
                                    title="Import Events from 28-column Excel (.xlsx / .xls)"
                                >
                                    <FileSpreadsheet size={14} />
                                    <span>Import Excel</span>
                                </button>

                                {/* Export Excel */}
                                <button
                                    type="button"
                                    onClick={() => setShowUniversalExport(true)}
                                    className="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 px-3.5 py-1.5 rounded-xl flex items-center gap-1.5 font-bold text-xs transition-all cursor-pointer shadow-sm active:scale-95"
                                    title="Export latest MongoDB Atlas events to 28-column Excel"
                                >
                                    <Download size={14} />
                                    <span>Export Excel</span>
                                </button>

                                {/* Download Template */}
                                <button
                                    type="button"
                                    onClick={handleDownloadTemplate}
                                    disabled={downloadingTemplate}
                                    className="bg-[#24BCE0]/15 hover:bg-[#24BCE0]/25 text-[#24BCE0] border border-[#24BCE0]/40 px-3 py-1.5 rounded-xl flex items-center gap-1.5 font-semibold text-xs transition-all cursor-pointer shadow-sm active:scale-95 disabled:opacity-50"
                                    title="Download standard 28-column Excel template with Instructions sheet"
                                >
                                    <Download size={14} />
                                    <span>{downloadingTemplate ? 'Downloading...' : 'Download Template'}</span>
                                </button>

                                {/* Sync to Frontend Publishing Button */}
                                <button
                                    type="button"
                                    onClick={handleSyncToFrontend}
                                    disabled={isSyncingFrontend}
                                    className="bg-gradient-to-r from-[#24BCE0]/20 to-[#0E94B3]/25 hover:from-[#24BCE0]/35 hover:to-[#0E94B3]/40 text-[#24BCE0] border border-[#24BCE0]/50 px-3 py-1.5 rounded-xl flex items-center gap-1.5 font-bold text-xs transition-all cursor-pointer shadow-md shadow-[#24BCE0]/15 active:scale-95 disabled:opacity-50"
                                    title="Generate and publish all category JSON files to frontend/src/data/events/"
                                >
                                    <UploadCloud size={14} className={isSyncingFrontend ? 'animate-bounce text-[#24BCE0]' : 'text-[#24BCE0]'} />
                                    <span>{isSyncingFrontend ? 'Publishing...' : 'Sync to Frontend'}</span>
                                </button>
                            </div>

                            {/* Add Individual Event */}
                            <button
                                onClick={openModal}
                                className="bg-gradient-to-r from-[#D62C76] to-[#F47721] hover:from-[#c22066] hover:to-[#df6615] text-white px-4 py-2 rounded-xl flex items-center gap-2 font-medium shadow-lg shadow-[#D62C76]/20 transition-all cursor-pointer text-xs active:scale-95"
                            >
                                <Plus size={16} /> Add {subcategory && subcategory !== 'All' ? subcategory : (selectedCategoryFilter !== 'All' ? selectedCategoryFilter : category || '')} Event
                            </button>
                        </div>
                    </div>

                    {/* Frontend Sync Alert Banner */}
                    {frontendSyncStatus && (
                        <div className={`mb-6 p-4 rounded-2xl flex items-center gap-3 border shadow-lg animate-fadeIn text-sm font-medium ${
                            frontendSyncStatus.type === 'success'
                                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                        }`}>
                            {frontendSyncStatus.type === 'success' ? (
                                <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
                            ) : (
                                <AlertCircle size={18} className="text-rose-400 shrink-0" />
                            )}
                            <span>{frontendSyncStatus.message}</span>
                        </div>
                    )}

                    {/* Dynamic Category & Subcategory Filter Bar */}
                    <div className="space-y-2.5 mb-6">
                        <div className="flex items-center gap-2 flex-wrap p-2 rounded-2xl bg-white/[0.02] border border-white/10">
                            <span className="text-xs text-white/50 px-2 flex items-center gap-1 font-semibold">
                                <Filter size={13} /> Filter:
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedCategoryFilter('All');
                                    setSelectedSubFilter('All');
                                }}
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                                    selectedCategoryFilter === 'All'
                                        ? 'bg-gradient-to-r from-[#D62C76] to-[#F47721] text-white shadow-md'
                                        : 'bg-white/5 hover:bg-white/10 text-white/70 hover:text-white border border-white/10'
                                }`}
                            >
                                All Events ({events.length})
                            </button>

                            {categories.map((cat) => {
                                const catCount = events.filter(e => {
                                    const c = (e.category || '').toLowerCase();
                                    const target = cat.name.toLowerCase();
                                    const code = (cat.code || '').toLowerCase();
                                    return c === target || c === code || (target.includes('cultur') && c.includes('cultur'));
                                }).length;

                                return (
                                    <button
                                        key={cat._id || cat.code}
                                        type="button"
                                        onClick={() => {
                                            setSelectedCategoryFilter(cat.name);
                                            setSelectedSubFilter('All');
                                        }}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                                            selectedCategoryFilter === cat.name
                                                ? 'bg-gradient-to-r from-[#24BCE0] to-[#0E94B3] text-black shadow-md font-bold'
                                                : 'bg-white/5 hover:bg-white/10 text-white/70 hover:text-white border border-white/10'
                                        }`}
                                    >
                                        <span>{cat.name}</span>
                                        <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
                                            {catCount}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Secondary Subcategory Filter Chips if active category has subcategories */}
                        {(() => {
                            const activeCatObj = categories.find(c => c.name === selectedCategoryFilter || c.code === selectedCategoryFilter);
                            if (!activeCatObj || !activeCatObj.subcategories || activeCatObj.subcategories.length === 0) return null;

                            // Calculate count for All subcategories under this active category
                            const allSubCount = events.filter(e => {
                                const c = (e.category || '').toLowerCase();
                                const target = activeCatObj.name.toLowerCase();
                                const code = (activeCatObj.code || '').toLowerCase();
                                return c === target || c === code || (target.includes('cultur') && c.includes('cultur')) ||
                                    (!target.includes('non') && target.includes('tech') && !c.includes('non') && c.includes('tech')) ||
                                    (target.includes('non') && c.includes('non'));
                            }).length;

                            return (
                                <div className="flex items-center gap-2 flex-wrap pl-2 py-1 text-xs animate-fadeIn">
                                    <span className="text-gray-400 font-medium">Subcategories in {activeCatObj.name}:</span>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedSubFilter('All')}
                                        className={`px-2.5 py-1 rounded-lg text-xs transition-all cursor-pointer flex items-center gap-1.5 ${
                                            selectedSubFilter === 'All'
                                                ? 'bg-[#F2D10A] text-black font-bold shadow-sm'
                                                : 'bg-white/5 text-gray-300 hover:text-white border border-white/10'
                                        }`}
                                    >
                                        <span>All Subcategories</span>
                                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                                            selectedSubFilter === 'All' ? 'bg-black/20 text-black' : 'bg-white/15 text-white/80'
                                        }`}>
                                            {allSubCount}
                                        </span>
                                    </button>
                                    {flattenSubcategories(activeCatObj.subcategories).map(sub => {
                                        // Calculate count for this specific subcategory (including any nested child subcategories)
                                        const treeTerms = getSubcategoryTreeTerms(sub);

                                        const subCount = events.filter(e => {
                                            const c = (e.category || '').toLowerCase();
                                            const target = activeCatObj.name.toLowerCase();
                                            const code = (activeCatObj.code || '').toLowerCase();
                                            const matchesCat = c === target || c === code || (target.includes('cultur') && c.includes('cultur')) ||
                                                (!target.includes('non') && target.includes('tech') && !c.includes('non') && c.includes('tech')) ||
                                                (target.includes('non') && c.includes('non'));
                                            if (!matchesCat) return false;

                                            const evSub = (e.subCategory || '').toLowerCase();
                                            const evDept = (e.department || '').toLowerCase();
                                            const evType = (e.eventType || '').toLowerCase();

                                            return treeTerms.some(t => evSub === t || evDept === t || evType === t);
                                        }).length;

                                        const isSelected = selectedSubFilter === (sub.code || sub.name);

                                        return (
                                            <button
                                                key={`${sub.displayLabel}-${sub.code || sub.name}`}
                                                type="button"
                                                onClick={() => setSelectedSubFilter(sub.code || sub.name)}
                                                className={`px-2.5 py-1 rounded-lg text-xs transition-all cursor-pointer flex items-center gap-1.5 ${
                                                    isSelected
                                                        ? 'bg-[#24BCE0] text-black font-bold shadow-sm'
                                                        : 'bg-white/5 text-gray-300 hover:text-white border border-white/10'
                                                }`}
                                            >
                                                <span>{sub.displayLabel}</span>
                                                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                                                    isSelected ? 'bg-black/20 text-black' : 'bg-white/15 text-white/80'
                                                }`}>
                                                    {subCount}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            );
                        })()}
                    </div>

                    {/* Search */}
                    <div className="relative mb-8">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={20} />
                        <input
                            type="text"
                            placeholder="Search by name, venue or category..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-12 pr-4 text-white focus:outline-none focus:border-blue-500 transition-colors"
                        />
                    </div>

                    {/* Grid */}
                    {loading ? (
                        <Loader text="Loading events..." />
                    ) : filteredEvents.length === 0 ? (
                        <div className="text-center text-gray-500 py-12 bg-white/5 rounded-xl border border-white/5 border-dashed">
                            No events found in {subcategory || category}.
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-6">
                            {filteredEvents.map(event => (
                                <div key={event._id} className="bg-white/5 backdrop-blur-md border border-white/10 rounded-xl sm:rounded-2xl overflow-hidden hover:transform hover:scale-[1.02] transition-all duration-300 group flex flex-col justify-between">
                                    <div className="h-28 sm:h-48 overflow-hidden relative">
                                        <img
                                            src={getImageUrl(event.image) || 'https://via.placeholder.com/400x200?text=No+Image'}
                                            alt={event.title}
                                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                                            onError={(e) => { e.target.onerror = null; e.target.src = 'https://via.placeholder.com/400x200?text=No+Image'; }}
                                        />
                                        <div className="absolute top-2 right-2 sm:top-4 sm:right-4 bg-black/60 backdrop-blur-md px-2 sm:px-3 py-0.5 sm:py-1 rounded-full text-[9px] sm:text-xs font-semibold text-white border border-white/20 truncate max-w-[120px]">
                                            {event.subCategory || event.category}
                                        </div>
                                    </div>
                                    <div className="p-2.5 sm:p-6 flex flex-col flex-1 justify-between">
                                        <div>
                                            <div className="flex items-center justify-between gap-1 mb-1.5 flex-wrap">
                                                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-[#24BCE0] font-bold">
                                                    {event.eventId || 'NO-ID'}
                                                </span>
                                                <span className="text-[11px] text-[#F2D10A] font-semibold flex items-center gap-1">
                                                    <Calendar size={11} className="text-[#F2D10A]" />
                                                    {formatEventDate(event.eventDate || event.date)}
                                                </span>
                                            </div>
                                            <h3 className="text-xs sm:text-xl font-bold text-white mb-1 sm:mb-2 line-clamp-1">{event.title}</h3>
                                            <p className="text-gray-400 text-[10px] sm:text-sm mb-2 sm:mb-3 line-clamp-2">{event.eventDescription || event.description}</p>
                                            <div className="flex items-center gap-3 text-[11px] text-gray-400 mb-3 flex-wrap">
                                                <span className="flex items-center gap-1 truncate"><MapPin size={11} className="text-[#24BCE0]" /> {event.venue}</span>
                                                {(event.fromTime || event.timings) && (
                                                    <span className="flex items-center gap-1 truncate"><Clock size={11} className="text-[#D62C76]" /> {getEventTime(event)}</span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex flex-col gap-1 sm:gap-2 mt-auto">
                                            <button onClick={() => setSelectedDetailsEvent(event)} className="w-full flex items-center justify-center gap-1 sm:gap-2 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 py-1 sm:py-2 px-1 rounded-lg transition-colors border border-blue-500/20 text-[10px] sm:text-sm font-medium">
                                                <ExternalLink size={12} className="sm:w-4 sm:h-4 shrink-0" /> <span className="truncate">Participants</span>
                                            </button>
                                            <div className="flex gap-1 sm:gap-2">
                                                <button onClick={() => handleEdit(event)} className="flex-1 flex items-center justify-center gap-1 bg-white/5 hover:bg-white/10 text-white py-1 sm:py-2 rounded-lg transition-colors border border-white/10 text-[10px] sm:text-sm font-medium">
                                                    <Edit size={12} className="sm:w-4 sm:h-4 shrink-0" /> Edit
                                                </button>
                                                <button onClick={() => handleDelete(event._id)} className="flex-1 flex items-center justify-center gap-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 py-1 sm:py-2 rounded-lg transition-colors border border-red-500/20 text-[10px] sm:text-sm font-medium">
                                                    <Trash2 size={12} className="sm:w-4 sm:h-4 shrink-0" /> Delete
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </main>
            </div>

            {/* Edit/Create Modal */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                    <div className="bg-[#1a1a1a] rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-white/10 shadow-2xl custom-scrollbar">
                        <div className="p-6 border-b border-white/10 flex justify-between items-center sticky top-0 bg-[#1a1a1a] z-10">
                            <h2 className="text-2xl font-bold text-white">{currentEvent ? 'Edit Event' : 'Create New Event'}</h2>
                            <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-white transition-colors">
                                <X size={24} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Basic Info */}
                                <div className="space-y-4">
                                    <div>
                                        <label className="text-[11px] font-semibold text-white/60 mb-1 block">Event ID (Unique Stable Identifier)</label>
                                        <input
                                            name="eventId"
                                            value={formData.eventId || ''}
                                            onChange={handleChange}
                                            placeholder="e.g. CULT-ON-001 (or leave blank to auto-generate)"
                                            className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors font-mono text-sm"
                                        />
                                    </div>
                                    <input name="title" value={formData.title} onChange={handleChange} placeholder="Event Title" className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors" required />
                                    {/* Category Field - Dynamically populated from Categories */}
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-400 mb-1">
                                            Event Category <span className="text-red-400">*</span>
                                        </label>
                                        <select
                                            name="category"
                                            value={formData.category}
                                            onChange={(e) => {
                                                const newCat = e.target.value;
                                                setFormData({
                                                    ...formData,
                                                    category: newCat,
                                                    subCategory: '',
                                                    subSubCategory: '',
                                                    department: '',
                                                    eventType: 'Normal'
                                                });
                                            }}
                                            className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors [&>option]:bg-[#1a1a1a] [&>option]:text-white"
                                            required
                                        >
                                            <option value="">Select Category</option>
                                            {categories.map(cat => (
                                                <option key={cat._id || cat.code} value={cat.name}>
                                                    {cat.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* Subcategory & Sub-subcategory Cascading Fields */}
                                    {(() => {
                                        const curCat = categories.find(c => c.name === formData.category || c.code === formData.category);
                                        const topSubs = curCat && Array.isArray(curCat.subcategories) ? curCat.subcategories : [];
                                        const hasSubs = topSubs.length > 0;
                                        const currentSubVal = formData.subCategory || formData.department || '';
                                        const matchedSub = currentSubVal ? findSubcategoryNode(topSubs, currentSubVal) : null;
                                        const childSubs = matchedSub && Array.isArray(matchedSub.subcategories) ? matchedSub.subcategories : [];
                                        const flattenedAll = flattenSubcategories(topSubs);
                                        const isLegacyDeepSelection = currentSubVal && !topSubs.some(s => (s.code || s.name) === currentSubVal);

                                        if (hasSubs) {
                                            return (
                                                <div className="space-y-3">
                                                    <div>
                                                        <label className="block text-xs font-semibold text-gray-400 mb-1">
                                                            {(curCat.name || '').toLowerCase().includes('tech') && !(curCat.name || '').toLowerCase().includes('non')
                                                                ? 'Department'
                                                                : `Subcategory / Track in ${curCat.name}`}{' '}
                                                            <span className="text-gray-500 font-normal">(optional if assigning directly to Category)</span>
                                                        </label>
                                                        <select
                                                            name="subCategory"
                                                            value={currentSubVal}
                                                            onChange={(e) => {
                                                                const val = e.target.value;
                                                                setFormData({
                                                                    ...formData,
                                                                    subCategory: val,
                                                                    subSubCategory: '',
                                                                    department: val
                                                                });
                                                            }}
                                                            className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors [&>option]:bg-[#1a1a1a] [&>option]:text-white"
                                                        >
                                                            <option value="">Direct under {curCat.name} (No Subcategory)</option>
                                                            {topSubs.map(sub => (
                                                                <option key={sub._id || `${sub.code}-${sub.name}`} value={sub.code || sub.name}>
                                                                    {sub.name} {sub.code ? `(${sub.code})` : ''}{sub.isActive === false ? ' [Disabled]' : ''}
                                                                </option>
                                                            ))}
                                                            {isLegacyDeepSelection && flattenedAll
                                                                .filter(s => (s.code || s.name) === currentSubVal)
                                                                .map(s => (
                                                                    <option key={`legacy-${s.code || s.name}`} value={s.code || s.name}>
                                                                        {s.displayLabel} ({s.code || s.name})
                                                                    </option>
                                                                ))}
                                                        </select>
                                                    </div>

                                                    {childSubs.length > 0 && (
                                                        <div>
                                                            <label className="block text-xs font-semibold text-cyan-400 mb-1">
                                                                {(curCat.name || '').toLowerCase().includes('tech') && !(curCat.name || '').toLowerCase().includes('non')
                                                                    ? `Event Type in ${matchedSub.name}`
                                                                    : `Sub-subcategory in ${matchedSub.name}`}
                                                            </label>
                                                            <select
                                                                name="subSubCategory"
                                                                value={formData.subSubCategory || ''}
                                                                onChange={(e) => setFormData({ ...formData, subSubCategory: e.target.value })}
                                                                className="w-full bg-white/5 border border-cyan-500/30 rounded-xl p-3 focus:border-cyan-400 outline-none transition-colors [&>option]:bg-[#1a1a1a] [&>option]:text-white"
                                                            >
                                                                <option value="">Direct under {matchedSub.name} (No Sub-subcategory)</option>
                                                                {childSubs.map(child => (
                                                                    <option key={child._id || `${child.code}-${child.name}`} value={child.code || child.name}>
                                                                        {child.name} {child.code ? `(${child.code})` : ''}{child.isActive === false ? ' [Disabled]' : ''}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        }

                                        if (formData.category) {
                                            return (
                                                <div className="p-3 bg-white/5 rounded-xl border border-white/10 text-xs text-gray-400 flex items-center gap-2">
                                                    <span>Category <strong>"{formData.category}"</strong> has no subcategories. Event will be placed directly under {formData.category}.</span>
                                                </div>
                                            );
                                        }

                                        return null;
                                    })()}

                                    {/* Club Field - Hide if Technical */}
                                    {formData.category !== 'Technical' && (
                                        <input name="club" value={formData.club} onChange={handleChange} placeholder="Club Name (Optional)" className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors" />
                                    )}

                                    {/* Theme Field - Show for specific Technical Event Types */}
                                    {(['Hackathon', 'Ideathon', 'Paper Presentation', 'Project Presentation', 'Workshop'].includes(formData.eventType) ||
                                        ['Hackathon', 'Ideathon', 'Paper Presentation', 'Project Presentation', 'Workshop'].includes(formData.category)) && (
                                            <div className="space-y-3">
                                                <h3 className="text-lg font-semibold text-blue-400">Themes / Topics</h3>
                                                {formData.theme.map((topic, index) => (
                                                    <div key={index} className="flex gap-2">
                                                        <input
                                                            value={topic}
                                                            onChange={(e) => handleThemeChange(index, e.target.value)}
                                                            placeholder={`Topic ${index + 1} (e.g. AI, Cyber Security)`}
                                                            className="flex-1 bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors"
                                                        />
                                                        {formData.theme.length > 1 && (
                                                            <button type="button" onClick={() => removeTheme(index)} className="p-3 bg-red-500/10 text-red-400 rounded-xl hover:bg-red-500/20">
                                                                <Trash2 size={20} />
                                                            </button>
                                                        )}
                                                    </div>
                                                ))}
                                                <button type="button" onClick={addTheme} className="w-full px-4 py-2 bg-blue-500/10 text-blue-400 rounded-lg hover:bg-blue-500/20 font-medium text-sm transition-colors border border-blue-500/20">
                                                    + Add Another Topic
                                                </button>
                                            </div>
                                        )}



                                    {/* Resource Person - Show for Workshop */}
                                    {formData.category === 'Workshop' && (
                                        <div className="space-y-4 pt-4 border-t border-white/10">
                                            <h3 className="text-lg font-semibold text-green-400">Resource Person Details</h3>
                                            <input name="resourcePerson" value={formData.resourcePerson} onChange={handleChange} placeholder="Resource Person Name" className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors" />
                                            <input name="resourcePersonPosition" value={formData.resourcePersonPosition} onChange={handleChange} placeholder="Resource Person's Position (e.g. Senior Architect)" className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors" />
                                            <input name="resourcePersonCompany" value={formData.resourcePersonCompany} onChange={handleChange} placeholder="Resource Person's Company (e.g. Google)" className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors" />
                                        </div>
                                    )}

                                    <input type="date" name="date" value={formData.date} onChange={handleChange} className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors text-white" />
                                    <input name="venue" value={formData.venue} onChange={handleChange} placeholder="Venue" className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors" />
                                    <div className="grid grid-cols-2 gap-4">
                                        <input name="fromTime" value={formData.fromTime} onChange={handleChange} placeholder="From Time (e.g. 10:00 AM)" className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors" required />
                                        <input name="toTime" value={formData.toTime} onChange={handleChange} placeholder="To Time (e.g. 04:00 PM)" className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors" />
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <input name="winnerPrize" value={formData.winnerPrize} onChange={handleChange} placeholder="Winner Prize (₹)" className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors" />
                                        <input name="runnerPrize" value={formData.runnerPrize} onChange={handleChange} placeholder="Runner Prize (₹)" className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors" />
                                    </div>



                                    {/* General Prize - Dynamic Array */}
                                    <div className="space-y-3">
                                        <h3 className="text-lg font-semibold text-yellow-400">Other Prizes / Perks</h3>
                                        {formData.generalPrize.map((prize, index) => (
                                            <div key={index} className="flex gap-2">
                                                <input
                                                    value={prize}
                                                    onChange={(e) => handleGeneralPrizeChange(index, e.target.value)}
                                                    placeholder={`Prize ${index + 1} (e.g. Merit Certificate, Goodies)`}
                                                    className="flex-1 bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors"
                                                />
                                                {formData.generalPrize.length > 1 && (
                                                    <button type="button" onClick={() => removeGeneralPrize(index)} className="p-3 bg-red-500/10 text-red-400 rounded-xl hover:bg-red-500/20">
                                                        <Trash2 size={20} />
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                        <button type="button" onClick={addGeneralPrize} className="w-full px-4 py-2 bg-yellow-500/10 text-yellow-400 rounded-lg hover:bg-yellow-500/20 font-medium text-sm transition-colors border border-yellow-500/20">
                                            + Add Another Prize
                                        </button>
                                    </div>
                                </div>

                                {/* Details */}
                                <div className="space-y-4">
                                    <div className="space-y-2.5 p-3 bg-white/5 rounded-xl border border-white/10">
                                        <div className="flex items-center justify-between">
                                            <label className="text-xs font-semibold text-gray-300">Event Image</label>
                                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/30 text-cyan-300 text-xs font-medium cursor-pointer transition-colors">
                                                <UploadCloud size={14} />
                                                <span>{uploadingEventImage ? 'Uploading...' : 'Upload Image'}</span>
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    className="hidden"
                                                    disabled={uploadingEventImage}
                                                    onChange={(e) => handleEventImageUpload(e.target.files?.[0])}
                                                />
                                            </label>
                                        </div>
                                        <div className="flex gap-2 items-center">
                                            <div className="relative flex-1">
                                                <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                                                    <LinkIcon size={16} className="text-gray-500" />
                                                </div>
                                                <input
                                                    name="image"
                                                    value={formData.image}
                                                    onChange={handleChange}
                                                    placeholder="Image URL (Drive link or uploaded URL)"
                                                    className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 pl-10 pr-3 focus:border-blue-500 outline-none transition-colors text-sm"
                                                />
                                            </div>
                                            {formData.image && (
                                                <button
                                                    type="button"
                                                    onClick={() => setFormData(prev => ({ ...prev, image: '' }))}
                                                    className="p-2.5 rounded-xl bg-red-500/10 text-red-400 hover:bg-red-500/20"
                                                    title="Remove image"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            )}
                                        </div>
                                        {formData.image && (
                                            <div className="h-28 w-full rounded-lg overflow-hidden bg-black/40 border border-white/10">
                                                <img src={getImageUrl(formData.image)} alt="Preview" className="w-full h-full object-cover" />
                                            </div>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-400 mb-1">Display Order</label>
                                            <input
                                                type="number"
                                                name="order"
                                                value={formData.order ?? 0}
                                                onChange={handleChange}
                                                className="w-full bg-white/5 border border-white/10 rounded-xl p-2.5 text-sm focus:border-blue-500 outline-none transition-colors"
                                            />
                                        </div>
                                        <div className="flex items-end">
                                            <label className="w-full flex items-center justify-between gap-2 bg-white/5 border border-white/10 rounded-xl p-2.5 cursor-pointer select-none">
                                                <span className="text-xs font-semibold text-gray-300">Event Enabled</span>
                                                <input
                                                    type="checkbox"
                                                    checked={formData.isActive !== false}
                                                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                                                    className="w-4 h-4 accent-cyan-400"
                                                />
                                            </label>
                                        </div>
                                    </div>

                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                                            <LinkIcon size={16} className="text-gray-500" />
                                        </div>
                                        <input
                                            name="pptTemplateUrl"
                                            value={formData.pptTemplateUrl}
                                            onChange={handleChange}
                                            placeholder="PPT Template URL (Optional)"
                                            className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-3 focus:border-blue-500 outline-none transition-colors"
                                        />
                                    </div>
                                    <input
                                        name="shortDescription"
                                        value={formData.shortDescription || ''}
                                        onChange={handleChange}
                                        placeholder="Short Description (Shown on Event Card)"
                                        className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors text-sm"
                                    />
                                    {/* Rounds */}
                                    <textarea name="eventDescription" value={formData.eventDescription} onChange={handleChange} placeholder="Complete Event Description" rows="3" className="w-full bg-white/5 border border-white/10 rounded-xl p-3 focus:border-blue-500 outline-none transition-colors" required />
                                    <div>
                                        <h3 className="text-lg font-semibold mb-3 text-purple-400">Rounds</h3>
                                        {formData.rounds.map((round, index) => (
                                            <div key={index} className="space-y-3 mb-4 p-3 bg-white/5 rounded-xl border border-white/5 relative">
                                                <input
                                                    value={round.name}
                                                    onChange={(e) => handleRoundChange(index, 'name', e.target.value)}
                                                    placeholder={`Round ${index + 1} Title`}
                                                    className="w-full bg-white/5 border border-white/10 rounded-lg p-2.5 text-sm"
                                                />
                                                <textarea
                                                    value={round.description}
                                                    onChange={(e) => handleRoundChange(index, 'description', e.target.value)}
                                                    placeholder="Round Description"
                                                    rows="2"
                                                    className="w-full bg-white/5 border border-white/10 rounded-lg p-2.5 text-sm"

                                                />
                                                <button type="button" onClick={() => removeRound(index)} className="absolute top-2 right-2 p-1.5 bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500/20"><Trash2 size={16} /></button>
                                            </div>
                                        ))}
                                        <button type="button" onClick={addRound} className="w-full px-4 py-2 bg-purple-500/10 text-purple-400 rounded-lg hover:bg-purple-500/20 font-medium text-sm transition-colors border border-purple-500/20">+ Add Round</button>
                                    </div>

                                    {/* Rules */}
                                    <div>
                                        <h3 className="text-lg font-semibold mb-3 text-orange-400">Rules</h3>
                                        {formData.rules.map((rule, index) => (
                                            <div key={index} className="flex gap-2 mb-2">
                                                <input
                                                    value={rule}
                                                    onChange={(e) => handleRuleChange(index, e.target.value)}
                                                    placeholder={`Rule ${index + 1}`}
                                                    className="flex-1 bg-white/5 border border-white/10 rounded-lg p-2.5 text-sm"
                                                />
                                                <button type="button" onClick={() => removeRule(index)} className="p-2.5 bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500/20"><Trash2 size={18} /></button>
                                            </div>
                                        ))}
                                        <button type="button" onClick={addRule} className="w-full px-4 py-2 bg-orange-500/10 text-orange-400 rounded-lg hover:bg-orange-500/20 font-medium text-sm transition-colors border border-orange-500/20">+ Add Rule</button>
                                    </div>


                                </div>
                            </div>

                            {/* Coordinators */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Faculty Coordinators */}
                                <div>
                                    <h3 className="text-lg font-semibold mb-3 text-purple-400">Faculty Coordinators</h3>
                                    {formData.facultyCoordinators.map((coordinator, index) => (
                                        <div key={index} className="grid grid-cols-1 sm:grid-cols-[1fr,1fr,auto] gap-3 mb-4 p-3 bg-white/5 rounded-xl border border-white/5">
                                            <input value={coordinator.name} onChange={(e) => handleCoordinatorChange(index, 'name', e.target.value, 'faculty')} placeholder="Name" className="w-full bg-white/5 border border-white/10 rounded-lg p-2.5 text-sm" />
                                            <input value={coordinator.phone} onChange={(e) => handleCoordinatorChange(index, 'phone', e.target.value, 'faculty')} placeholder="Phone" className="w-full bg-white/5 border border-white/10 rounded-lg p-2.5 text-sm" />
                                            <button type="button" onClick={() => removeCoordinator(index, 'faculty')} className="p-2.5 bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500/20 flex items-center justify-center"><Trash2 size={18} /></button>
                                        </div>
                                    ))}
                                    <button type="button" onClick={() => addCoordinator('faculty')} className="w-full md:w-auto px-4 py-2 bg-purple-500/10 text-purple-400 rounded-lg hover:bg-purple-500/20 font-medium text-sm transition-colors border border-purple-500/20">+ Add Faculty</button>
                                </div>

                                {/* Student Coordinators */}
                                <div>
                                    <h3 className="text-lg font-semibold mb-4 text-blue-400">Student Coordinators</h3>
                                    {formData.studentCoordinators.map((coordinator, index) => (
                                        <div key={index} className="grid grid-cols-1 sm:grid-cols-[1fr,1fr,auto] gap-3 mb-4 p-3 bg-white/5 rounded-xl border border-white/5">
                                            <input value={coordinator.name} onChange={(e) => handleCoordinatorChange(index, 'name', e.target.value, 'student')} placeholder="Name" className="w-full bg-white/5 border border-white/10 rounded-lg p-2.5 text-sm" />
                                            <input value={coordinator.phone} onChange={(e) => handleCoordinatorChange(index, 'phone', e.target.value, 'student')} placeholder="Phone" className="w-full bg-white/5 border border-white/10 rounded-lg p-2.5 text-sm" />
                                            <button type="button" onClick={() => removeCoordinator(index, 'student')} className="p-2.5 bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500/20 flex items-center justify-center"><Trash2 size={18} /></button>
                                        </div>
                                    ))}
                                    <button type="button" onClick={() => addCoordinator('student')} className="w-full md:w-auto px-4 py-2 bg-blue-500/10 text-blue-400 rounded-lg hover:bg-blue-500/20 font-medium text-sm transition-colors border border-blue-500/20">+ Add Student</button>
                                </div>
                            </div>

                            <button type="submit" className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-blue-900/20">
                                {currentEvent ? 'Update Event' : 'Create Event'}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            <EventDetailsModal event={selectedDetailsEvent} onClose={() => setSelectedDetailsEvent(null)} isAdminView={true} />
            <CulturalImportModal isOpen={showCulturalImport} onClose={() => setShowCulturalImport(false)} onImportSuccess={fetchEvents} />
            <TechnicalImportModal isOpen={showTechnicalImport} onClose={() => setShowTechnicalImport(false)} onImportSuccess={fetchEvents} />
            <UniversalImportModal
                isOpen={showUniversalImport}
                onClose={() => setShowUniversalImport(false)}
                onImportSuccess={fetchEvents}
                initialCategory={universalImportCategory}
            />
            <UniversalExportModal
                isOpen={showUniversalExport}
                onClose={() => setShowUniversalExport(false)}
                onExportSuccess={(msg) => {
                    setFrontendSyncStatus({ type: 'success', message: msg });
                    setTimeout(() => setFrontendSyncStatus(null), 5000);
                }}
            />
        </div>
    );
};

export default ManageEvents;