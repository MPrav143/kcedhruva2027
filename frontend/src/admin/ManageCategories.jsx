import { useState, useEffect } from 'react';
import axios from 'axios';
import Sidebar from './components/AdminSidebar';
import { getImageUrl } from '../utils/imageUtils';
import {
    Save, Plus, Trash2, Pencil, Layers, Check, X,
    ChevronDown, ChevronRight, Image as ImageIcon,
    Sparkles, AlertCircle, CornerDownRight, UploadCloud,
    Calendar, Clock, MapPin, Eye, EyeOff, Loader as LoaderIcon
} from 'lucide-react';
import { useGlobalConfig } from '../context/GlobalConfigContext';
import { API_URL } from '../utils/config';
import { getSubcategoryTreeTerms, formatDateForInput } from '../utils/eventData';

// Tree helpers for nested subcategories (Category -> Subcategory -> Sub-subcategory...)
const getSubAtPath = (subs = [], path = []) => {
    let curr = { subcategories: subs };
    for (const idx of path) {
        if (!Array.isArray(curr?.subcategories) || !curr.subcategories[idx]) return null;
        curr = curr.subcategories[idx];
    }
    return curr;
};

const addSubAtPath = (subs = [], parentPath = [], newSub) => {
    if (parentPath.length === 0) {
        return [...subs, newSub].sort((a, b) => (a.order || 0) - (b.order || 0));
    }
    const [head, ...rest] = parentPath;
    return subs.map((item, idx) =>
        idx === head
            ? { ...item, subcategories: addSubAtPath(item.subcategories || [], rest, newSub) }
            : item
    );
};

const updateSubAtPath = (subs = [], targetPath = [], updatedSub) => {
    const [head, ...rest] = targetPath;
    const next = subs.map((item, idx) => {
        if (idx !== head) return item;
        if (rest.length === 0) {
            return {
                ...item,
                ...updatedSub,
                subcategories: Array.isArray(item.subcategories) ? item.subcategories : []
            };
        }
        return {
            ...item,
            subcategories: updateSubAtPath(item.subcategories || [], rest, updatedSub)
        };
    });
    return rest.length === 0
        ? [...next].sort((a, b) => (a.order || 0) - (b.order || 0))
        : next;
};

const deleteSubAtPath = (subs = [], targetPath = []) => {
    const [head, ...rest] = targetPath;
    if (rest.length === 0) {
        return subs.filter((_, idx) => idx !== head);
    }
    return subs.map((item, idx) =>
        idx === head
            ? { ...item, subcategories: deleteSubAtPath(item.subcategories || [], rest) }
            : item
    );
};

const collectExpandedSubKeys = (catId, subs = [], prefix = [], acc = {}) => {
    (subs || []).forEach((sub, idx) => {
        const path = [...prefix, idx];
        if (Array.isArray(sub.subcategories) && sub.subcategories.length > 0) {
            acc[`${catId}:${path.join('.')}`] = true;
            collectExpandedSubKeys(catId, sub.subcategories, path, acc);
        }
    });
    return acc;
};

const normVal = (v) => String(v || '').trim().toLowerCase().replace(/[\s_-]+/g, '');

const doesEventMatchCategory = (evt, cat) => {
    if (!evt || !cat) return false;
    const cName = normVal(cat.name);
    const cCode = normVal(cat.code);
    const evCat = normVal(evt.category);
    if (!evCat) return false;
    if (cName.includes('nontech') || cCode.includes('nontech')) return evCat.includes('nontech');
    if (evCat === cName || evCat === cCode) return true;
    if (cName.includes('cultur') && evCat.includes('cultur')) return true;
    if ((cName.includes('tech') || cCode.includes('tech')) && !evCat.includes('nontech') &&
        (evCat === 'technical' || evCat === 'technicalfest' || evCat === 'workshop')) return true;
    return false;
};

const doesEventMatchNode = (evt, cat, trailNodes = []) => {
    if (!doesEventMatchCategory(evt, cat)) return false;
    if (!trailNodes || trailNodes.length === 0) return true;

    const targetNode = trailNodes[trailNodes.length - 1];
    const terms = getSubcategoryTreeTerms(targetNode).map(normVal);

    const evSubSub = normVal(evt.subSubCategory);
    const evSub = normVal(evt.subCategory || evt.department || evt.eventType);

    if (trailNodes.length >= 2) {
        // Strict Department + Sub-subcategory isolation so shared names (Workshop, Technical Events) never leak across departments
        const parentNode = trailNodes[trailNodes.length - 2];
        const parentTerms = [normVal(parentNode.code), normVal(parentNode.name)].filter(Boolean);
        const targetOwnTerms = [normVal(targetNode.code), normVal(targetNode.name)].filter(Boolean);

        const matchesParent =
            (parentNode._id && evt.subcategoryId && String(evt.subcategoryId) === String(parentNode._id)) ||
            parentTerms.some(pt => evSub === pt);
        if (!matchesParent) return false;

        return (targetNode._id && evt.subSubcategoryId && String(evt.subSubcategoryId) === String(targetNode._id)) ||
            targetOwnTerms.some(t => evSubSub === t);
    }

    // Top-level Subcategory (Department): match by ID, subCategory/department, or direct node terms
    const deptOwnTerms = [normVal(targetNode.code), normVal(targetNode.name)].filter(Boolean);
    if (targetNode._id && evt.subcategoryId && String(evt.subcategoryId) === String(targetNode._id)) return true;
    return deptOwnTerms.some(t => evSub === t || (t.includes('onstage') && evSub.includes('stage'))) ||
        terms.some(t => !evSub && evSubSub === t);
};

const clearClientCaches = () => {
    if (typeof window !== 'undefined' && window.sessionStorage) {
        try {
            sessionStorage.removeItem('dhruva_events_cache');
            sessionStorage.removeItem('dhruva_bootstrap_cache');
            sessionStorage.removeItem('kalam_events_cache');
            sessionStorage.removeItem('kalam_bootstrap_cache');
        } catch {
            // ignore storage errors
        }
    }
};

const EMPTY_EVENT_FORM = {
    _id: null,
    title: '',
    shortDescription: '',
    description: '',
    image: '',
    rulesText: '',
    date: '',
    fromTime: '',
    toTime: '',
    venue: '',
    registrationFee: '',
    club: '',
    order: 0,
    isActive: true
};

const ManageCategories = () => {
    const { setCategories, refreshConfig } = useGlobalConfig();
    const [localCategories, setLocalCategories] = useState([]);
    const [allEvents, setAllEvents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [uploadingField, setUploadingField] = useState(null);
    const [feedback, setFeedback] = useState({ type: '', message: '' });

    // Active expanded categories & nested subcategories for tree viewing
    const [expandedCategories, setExpandedCategories] = useState({});
    const [expandedSubPaths, setExpandedSubPaths] = useState({});

    // Active Editing Category Form State
    const [editingCategory, setEditingCategory] = useState(null);
    const [categoryForm, setCategoryForm] = useState({
        name: '',
        code: '',
        description: '',
        image: '',
        order: 0,
        isActive: true,
        subcategories: []
    });

    // Subcategory / Sub-subcategory Modal State
    const [activeSubModal, setActiveSubModal] = useState({
        open: false,
        categoryId: null,
        categoryName: '',
        parentPath: [],
        parentName: '',
        editPath: null,
        subForm: { name: '', code: '', description: '', image: '', order: 0, isActive: true }
    });

    // Assigned Events Manager Modal State (integrated inside Manage Categories)
    const [eventsModal, setEventsModal] = useState({
        open: false,
        cat: null,
        trailNodes: [], // [] for Category level, [sub] for Subcategory, [sub, subSub] for Sub-subcategory
        showEventForm: false,
        eventForm: { ...EMPTY_EVENT_FORM }
    });

    const getAuthConfig = () => {
        const token = localStorage.getItem('adminToken');
        return { headers: { Authorization: `Bearer ${token}` } };
    };

    const fetchCategoriesAndEvents = async (showSpinner = true) => {
        try {
            if (showSpinner) setLoading(true);
            const [catsRes, eventsRes] = await Promise.all([
                axios.get(`${API_URL}/categories?includeInactive=true`),
                axios.get(`${API_URL}/events?includeInactive=true&t=${Date.now()}`).catch(() => ({ data: [] }))
            ]);

            if (Array.isArray(catsRes.data)) {
                setLocalCategories(catsRes.data);
                if (setCategories) {
                    const activeOnly = catsRes.data.filter(c => c.isActive !== false);
                    setCategories(activeOnly);
                }
                const exp = {};
                const expSubs = {};
                catsRes.data.forEach(c => {
                    const cid = c._id || c.code;
                    exp[cid] = true;
                    collectExpandedSubKeys(cid, c.subcategories || [], [], expSubs);
                });
                setExpandedCategories(prev => ({ ...exp, ...prev }));
                setExpandedSubPaths(prev => ({ ...expSubs, ...prev }));
            }

            if (Array.isArray(eventsRes.data)) {
                setAllEvents(eventsRes.data);
            }
        } catch (error) {
            console.error('Failed to fetch categories:', error);
            setFeedback({ type: 'error', message: 'Failed to load categories. Please refresh.' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        Promise.resolve().then(() => fetchCategoriesAndEvents(true));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Generic image upload helper (stores in backend /uploads and returns URL)
    const handleImageFileUpload = async (fieldKey, file, onSuccessUrl) => {
        if (!file) return;
        setUploadingField(fieldKey);
        const formData = new FormData();
        formData.append('image', file);
        try {
            const token = localStorage.getItem('adminToken');
            const res = await axios.post(`${API_URL}/upload/generic/file`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                    Authorization: `Bearer ${token}`
                }
            });
            if (res.data?.url) {
                onSuccessUrl(res.data.url);
            }
        } catch (error) {
            console.error('Image upload failed:', error);
            alert(error.response?.data?.message || 'Image upload failed. Please use JPG, PNG, or WebP.');
        } finally {
            setUploadingField(null);
        }
    };

    const toggleExpand = (id) => {
        setExpandedCategories(prev => ({ ...prev, [id]: !prev[id] }));
    };

    const toggleExpandSub = (catId, path) => {
        const key = `${catId}:${path.join('.')}`;
        setExpandedSubPaths(prev => ({ ...prev, [key]: prev[key] === false }));
    };

    const resetCategoryForm = () => {
        setEditingCategory(null);
        setCategoryForm({
            name: '',
            code: '',
            description: '',
            image: '',
            order: localCategories.length,
            isActive: true,
            subcategories: []
        });
    };

    const handleStartEditCategory = (cat) => {
        setEditingCategory(cat);
        setCategoryForm({
            name: cat.name,
            code: cat.code || cat.name,
            description: cat.description || '',
            image: cat.image || '',
            order: cat.order || 0,
            isActive: cat.isActive !== false,
            subcategories: Array.isArray(cat.subcategories) ? [...cat.subcategories] : []
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleSaveCategory = async (e) => {
        e.preventDefault();
        if (!categoryForm.name.trim()) {
            setFeedback({ type: 'error', message: 'Please enter a category name.' });
            return;
        }

        try {
            setSaving(true);
            setFeedback({ type: '', message: '' });

            const payload = {
                name: categoryForm.name.trim(),
                code: categoryForm.code.trim() || categoryForm.name.trim(),
                description: categoryForm.description.trim(),
                image: categoryForm.image.trim(),
                order: Number(categoryForm.order) || 0,
                isActive: categoryForm.isActive !== false,
                subcategories: categoryForm.subcategories || []
            };

            if (editingCategory && editingCategory._id) {
                const { data } = await axios.put(`${API_URL}/categories/${editingCategory._id}`, payload, getAuthConfig());
                setFeedback({
                    type: 'success',
                    message: `Category "${data.name}" updated! Changes reflected across Navbar & Event Pages.`
                });
            } else {
                const { data } = await axios.post(`${API_URL}/categories`, payload, getAuthConfig());
                setFeedback({
                    type: 'success',
                    message: `Category "${data.name}" created! Changes reflected across Navbar & Event Pages.`
                });
            }

            clearClientCaches();
            resetCategoryForm();
            await fetchCategoriesAndEvents(false);
            if (refreshConfig) await refreshConfig();
        } catch (error) {
            console.error('Save category error:', error);
            setFeedback({
                type: 'error',
                message: error.response?.data?.message || 'Failed to save category. Please check inputs.'
            });
        } finally {
            setSaving(false);
        }
    };

    const handleToggleCategoryActive = async (cat) => {
        try {
            setSaving(true);
            const nextState = cat.isActive === false;
            await axios.put(`${API_URL}/categories/${cat._id}`, { isActive: nextState }, getAuthConfig());
            clearClientCaches();
            await fetchCategoriesAndEvents(false);
            if (refreshConfig) await refreshConfig();
            setFeedback({
                type: 'success',
                message: `Category "${cat.name}" ${nextState ? 'enabled' : 'disabled'}.`
            });
        } catch (error) {
            console.error('Toggle category status failed:', error);
            alert('Failed to update category status');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteCategory = async (cat) => {
        if (!window.confirm(`Are you sure you want to delete category "${cat.name}"? Any subcategories under it will also be removed.`)) {
            return;
        }

        try {
            setSaving(true);
            await axios.delete(`${API_URL}/categories/${cat._id}`, getAuthConfig());
            clearClientCaches();
            setFeedback({
                type: 'success',
                message: `Category "${cat.name}" deleted. Website navigation updated.`
            });
            if (editingCategory && editingCategory._id === cat._id) {
                resetCategoryForm();
            }
            await fetchCategoriesAndEvents(false);
            if (refreshConfig) await refreshConfig();
        } catch (error) {
            console.error('Delete category error:', error);
            setFeedback({
                type: 'error',
                message: error.response?.data?.message || 'Failed to delete category.'
            });
        } finally {
            setSaving(false);
        }
    };

    // Subcategory / Sub-subcategory Modal Actions
    const handleOpenAddSub = (cat, parentPath = [], parentName = null) => {
        const parentNode = parentPath.length === 0
            ? { subcategories: cat.subcategories || [] }
            : getSubAtPath(cat.subcategories || [], parentPath);
        const siblingCount = Array.isArray(parentNode?.subcategories) ? parentNode.subcategories.length : 0;

        setActiveSubModal({
            open: true,
            categoryId: cat._id,
            categoryName: cat.name,
            parentPath,
            parentName: parentName || cat.name,
            editPath: null,
            subForm: {
                name: '',
                code: '',
                description: '',
                image: '',
                order: siblingCount,
                isActive: true
            }
        });
    };

    const handleOpenEditSub = (cat, subPath, parentName = null) => {
        const sub = getSubAtPath(cat.subcategories || [], subPath);
        if (!sub) return;
        const lastIdx = subPath[subPath.length - 1];

        setActiveSubModal({
            open: true,
            categoryId: cat._id,
            categoryName: cat.name,
            parentPath: subPath.slice(0, -1),
            parentName: parentName || cat.name,
            editPath: subPath,
            subForm: {
                name: sub.name,
                code: sub.code || sub.name,
                description: sub.description || '',
                image: sub.image || '',
                order: sub.order !== undefined ? sub.order : lastIdx,
                isActive: sub.isActive !== false
            }
        });
    };

    const handleSaveSubcategory = async (e) => {
        e.preventDefault();
        const { categoryId, parentPath, parentName, editPath, subForm } = activeSubModal;
        if (!subForm.name.trim()) {
            alert('Name is required');
            return;
        }

        const cat = localCategories.find(c => c._id === categoryId);
        if (!cat) return;

        const newSubObj = {
            name: subForm.name.trim(),
            code: (subForm.code && subForm.code.trim()) || subForm.name.trim(),
            description: (subForm.description || '').trim(),
            image: (subForm.image || '').trim(),
            order: Number(subForm.order) || 0,
            isActive: subForm.isActive !== false
        };

        const currentSubs = cat.subcategories || [];
        const isTechCat = (cat.name || '').toLowerCase().includes('tech') && !(cat.name || '').toLowerCase().includes('non');
        const isNewTopDept = editPath === null && (!parentPath || parentPath.length === 0) && isTechCat;
        const defaultDeptSubSubs = isNewTopDept ? [
            {
                name: 'Technical Events',
                code: 'Technical Events',
                description: 'Technical competitions, coding challenges, paper presentations, and design contests.',
                image: 'https://ik.imagekit.io/kalam/Event%20Cards/Sub-SubCategories/Technical%20Event%20Card.png',
                order: 1,
                isActive: true,
                subcategories: []
            },
            {
                name: 'Non Technical Events',
                code: 'Non Technical Events',
                description: 'Fun strategic games, quizzes, treasure hunts, and creative challenges.',
                image: 'https://ik.imagekit.io/kalam/Event%20Cards/Sub-SubCategories/Non%20Technical%20Event%20Card.png',
                order: 2,
                isActive: true,
                subcategories: []
            },
            {
                name: 'Workshop',
                code: 'Workshop',
                description: 'Hands-on expert-led technical workshops and live industry sessions.',
                image: 'https://ik.imagekit.io/kalam/Event%20Cards/Sub-SubCategories/Workshop%20Card.png',
                order: 3,
                isActive: true,
                subcategories: []
            }
        ] : [];

        const updatedSubs = editPath !== null
            ? updateSubAtPath(currentSubs, editPath, newSubObj)
            : addSubAtPath(currentSubs, parentPath || [], { ...newSubObj, subcategories: defaultDeptSubSubs });

        try {
            setSaving(true);
            await axios.put(`${API_URL}/categories/${categoryId}`, {
                subcategories: updatedSubs
            }, getAuthConfig());

            clearClientCaches();
            setActiveSubModal({
                open: false,
                categoryId: null,
                categoryName: '',
                parentPath: [],
                parentName: '',
                editPath: null,
                subForm: {}
            });
            setFeedback({
                type: 'success',
                message: `Saved "${newSubObj.name}" under "${parentName || cat.name}"! Navbar and Event Pages updated.`
            });
            await fetchCategoriesAndEvents(false);
            if (refreshConfig) await refreshConfig();
        } catch (error) {
            console.error('Save subcategory error:', error);
            alert(error.response?.data?.message || 'Failed to save subcategory');
        } finally {
            setSaving(false);
        }
    };

    const handleToggleSubActive = async (cat, subPath) => {
        const sub = getSubAtPath(cat.subcategories || [], subPath);
        if (!sub) return;
        const nextState = sub.isActive === false;
        const updatedSubs = updateSubAtPath(cat.subcategories || [], subPath, { isActive: nextState });

        try {
            setSaving(true);
            await axios.put(`${API_URL}/categories/${cat._id}`, { subcategories: updatedSubs }, getAuthConfig());
            clearClientCaches();
            await fetchCategoriesAndEvents(false);
            if (refreshConfig) await refreshConfig();
            setFeedback({
                type: 'success',
                message: `"${sub.name}" ${nextState ? 'enabled' : 'disabled'}.`
            });
        } catch (error) {
            console.error('Toggle subcategory failed:', error);
            alert('Failed to update status');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteSubcategory = async (cat, subPath, parentName = null) => {
        const sub = getSubAtPath(cat.subcategories || [], subPath);
        if (!sub) return;
        const childCount = Array.isArray(sub.subcategories) ? sub.subcategories.length : 0;
        const extraWarn = childCount > 0 ? ` and its ${childCount} nested subcategor${childCount === 1 ? 'y' : 'ies'}` : '';
        if (!window.confirm(`Delete "${sub.name}"${extraWarn} from "${parentName || cat.name}"?`)) return;

        const updatedSubs = deleteSubAtPath(cat.subcategories || [], subPath);
        try {
            setSaving(true);
            await axios.put(`${API_URL}/categories/${cat._id}`, {
                subcategories: updatedSubs
            }, getAuthConfig());

            clearClientCaches();
            setFeedback({
                type: 'success',
                message: `"${sub.name}" removed.`
            });
            await fetchCategoriesAndEvents(false);
            if (refreshConfig) await refreshConfig();
        } catch (error) {
            console.error('Delete subcategory error:', error);
            alert('Failed to delete subcategory');
        } finally {
            setSaving(false);
        }
    };

    // Integrated Assigned Events Manager Helpers
    const openEventsManager = (cat, trailNodes = []) => {
        setEventsModal({
            open: true,
            cat,
            trailNodes,
            showEventForm: false,
            eventForm: { ...EMPTY_EVENT_FORM }
        });
    };

    const openCreateAssignedEvent = () => {
        const matched = allEvents.filter(e => doesEventMatchNode(e, eventsModal.cat, eventsModal.trailNodes));
        setEventsModal(prev => ({
            ...prev,
            showEventForm: true,
            eventForm: {
                ...EMPTY_EVENT_FORM,
                order: matched.length,
                date: new Date().toISOString().substring(0, 10)
            }
        }));
    };

    const openEditAssignedEvent = (evt) => {
        const rulesArr = Array.isArray(evt.rules) ? evt.rules : (typeof evt.rules === 'string' ? evt.rules.split('\n') : []);
        let fromT = evt.fromTime || '';
        let toT = evt.toTime || '';
        if (!fromT && evt.timings && evt.timings.includes('-')) {
            const parts = evt.timings.split('-').map(p => p.trim());
            fromT = parts[0] || '';
            toT = parts[1] || '';
        }

        setEventsModal(prev => ({
            ...prev,
            showEventForm: true,
            eventForm: {
                _id: evt._id,
                title: evt.title || '',
                shortDescription: evt.shortDescription || '',
                description: evt.description || evt.eventDescription || '',
                image: evt.image || '',
                rulesText: rulesArr.filter(Boolean).join('\n'),
                date: formatDateForInput(evt.date || evt.eventDate) || '',
                fromTime: fromT,
                toTime: toT,
                venue: evt.venue || '',
                registrationFee: evt.registrationFee !== undefined ? String(evt.registrationFee) : '',
                club: evt.club || '',
                order: evt.order !== undefined ? evt.order : 0,
                isActive: evt.isActive !== false
            }
        }));
    };

    const handleSaveAssignedEvent = async (e) => {
        e.preventDefault();
        const { cat, trailNodes, eventForm } = eventsModal;
        if (!cat || !eventForm.title.trim()) return;

        const subNode = trailNodes[0] || null;
        const subSubNode = trailNodes[1] || null;
        const subVal = subNode ? (subNode.code || subNode.name) : '';
        const subSubVal = subSubNode ? (subSubNode.code || subSubNode.name) : '';

        const rules = (eventForm.rulesText || '')
            .split('\n')
            .map(r => r.trim())
            .filter(Boolean);

        const payload = {
            title: eventForm.title.trim(),
            shortDescription: (eventForm.shortDescription || '').trim(),
            description: (eventForm.description || eventForm.shortDescription || eventForm.title).trim(),
            category: cat.name,
            categoryId: cat._id ? String(cat._id) : '',
            subCategory: subVal,
            subcategoryId: subNode?._id ? String(subNode._id) : '',
            subSubCategory: subSubVal,
            subSubcategoryId: subSubNode?._id ? String(subSubNode._id) : '',
            department: subVal || '',
            image: (eventForm.image || '').trim(),
            rules,
            date: eventForm.date || new Date().toISOString().substring(0, 10),
            fromTime: (eventForm.fromTime || '').trim(),
            toTime: (eventForm.toTime || '').trim(),
            timings: eventForm.fromTime && eventForm.toTime
                ? `${eventForm.fromTime.trim()} - ${eventForm.toTime.trim()}`
                : (eventForm.fromTime || '').trim(),
            venue: (eventForm.venue || 'Campus').trim(),
            registrationFee: eventForm.registrationFee !== '' ? Number(eventForm.registrationFee) : 0,
            club: (eventForm.club || '').trim(),
            order: Number(eventForm.order) || 0,
            isActive: eventForm.isActive !== false
        };

        try {
            setSaving(true);
            if (eventForm._id) {
                await axios.put(`${API_URL}/events/${eventForm._id}`, payload, getAuthConfig());
            } else {
                await axios.post(`${API_URL}/events`, payload, getAuthConfig());
            }
            clearClientCaches();
            await fetchCategoriesAndEvents(false);
            setEventsModal(prev => ({
                ...prev,
                showEventForm: false,
                eventForm: { ...EMPTY_EVENT_FORM }
            }));
            setFeedback({
                type: 'success',
                message: `Event "${payload.title}" saved successfully!`
            });
        } catch (error) {
            console.error('Save assigned event error:', error);
            alert(error.response?.data?.message || 'Failed to save event');
        } finally {
            setSaving(false);
        }
    };

    const handleToggleAssignedEvent = async (evt) => {
        try {
            setSaving(true);
            await axios.put(`${API_URL}/events/${evt._id}`, { isActive: evt.isActive === false }, getAuthConfig());
            clearClientCaches();
            await fetchCategoriesAndEvents(false);
        } catch (error) {
            console.error('Toggle event failed:', error);
            alert('Failed to update event status');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteAssignedEvent = async (evt) => {
        if (!window.confirm(`Delete event "${evt.title}"?`)) return;
        try {
            setSaving(true);
            await axios.delete(`${API_URL}/events/${evt._id}`, getAuthConfig());
            clearClientCaches();
            await fetchCategoriesAndEvents(false);
        } catch (error) {
            console.error('Delete event error:', error);
            alert('Failed to delete event');
        } finally {
            setSaving(false);
        }
    };

    const renderSubcategoryTree = (cat, subs = [], parentPath = [], parentName = cat.name, parentTrail = []) => {
        const catKey = cat._id || cat.code;
        return (
            <div className={parentPath.length === 0 ? 'space-y-2.5' : 'ml-4 sm:ml-6 pl-3 border-l border-[#24BCE0]/25 space-y-2 mt-2'}>
                {subs.map((sub, subIdx) => {
                    const currentPath = [...parentPath, subIdx];
                    const currentTrail = [...parentTrail, sub];
                    const children = Array.isArray(sub.subcategories) ? sub.subcategories : [];
                    const expandKey = `${catKey}:${currentPath.join('.')}`;
                    const isSubExpanded = expandedSubPaths[expandKey] !== false;
                    const isDisabled = sub.isActive === false;
                    const matchedCount = allEvents.filter(e => doesEventMatchNode(e, cat, currentTrail)).length;
                    const levelLabel = parentPath.length === 0 ? 'Subcategory' : 'Sub-subcategory';

                    return (
                        <div key={sub._id || `${currentPath.join('-')}-${sub.code || sub.name}`}>
                            <div className={`bg-white/5 border rounded-xl p-3 flex flex-wrap sm:flex-nowrap items-center gap-3 group transition-colors ${isDisabled ? 'border-white/5 opacity-60' : 'border-white/10 hover:border-[#24BCE0]/40'}`}>
                                <div className="w-10 h-10 rounded-lg bg-black/40 border border-white/10 overflow-hidden shrink-0 relative">
                                    {sub.image ? (
                                        <img
                                            src={getImageUrl(sub.image)}
                                            alt={sub.name}
                                            className="w-full h-full object-cover"
                                            onError={(e) => {
                                                e.target.onerror = null;
                                                e.target.src = 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=400&q=80';
                                            }}
                                        />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center text-white/20">
                                            <Sparkles size={14} />
                                        </div>
                                    )}
                                </div>

                                <div className="flex-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <h4 className="text-xs sm:text-sm font-semibold text-white truncate" title={sub.name}>
                                            {sub.name}
                                        </h4>
                                        <span className="px-1.5 py-0.5 rounded text-[9px] font-mono uppercase bg-white/5 text-gray-400 border border-white/10">
                                            #{sub.order ?? subIdx}
                                        </span>
                                        {children.length > 0 && (
                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-[#24BCE0]/15 text-[#24BCE0] border border-[#24BCE0]/30">
                                                {children.length} {children.length === 1 ? 'Sub-sub' : 'Sub-subs'}
                                            </span>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => handleToggleSubActive(cat, currentPath)}
                                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
                                                isDisabled
                                                    ? 'bg-red-500/15 text-red-300 border-red-500/30'
                                                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                            }`}
                                            title={`Click to ${isDisabled ? 'enable' : 'disable'} ${levelLabel}`}
                                        >
                                            {isDisabled ? 'Disabled' : 'Active'}
                                        </button>
                                    </div>
                                    <span className="text-[10px] text-gray-400 font-mono block truncate">
                                        {sub.code || sub.name}
                                    </span>
                                </div>

                                <div className="flex items-center gap-1 shrink-0 flex-wrap">
                                    <button
                                        type="button"
                                        onClick={() => openEventsManager(cat, currentTrail)}
                                        className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/25 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                        title={`Manage Events under ${sub.name}`}
                                    >
                                        <Calendar size={11} />
                                        <span>Events ({matchedCount})</span>
                                    </button>
                                    {parentPath.length < 2 && (
                                        <button
                                            type="button"
                                            onClick={() => handleOpenAddSub(cat, currentPath, sub.name)}
                                            className="px-2 py-1 rounded-lg bg-[#D62C76]/15 hover:bg-[#D62C76]/30 text-[#F472B6] border border-[#D62C76]/25 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                            title={`Add sub-subcategory inside ${sub.name}`}
                                        >
                                            <Plus size={12} />
                                            <span>Sub</span>
                                        </button>
                                    )}
                                    {children.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => toggleExpandSub(catKey, currentPath)}
                                            className="p-1.5 rounded-lg bg-white/5 text-gray-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                                            title={isSubExpanded ? 'Hide nested subcategories' : 'Show nested subcategories'}
                                        >
                                            {isSubExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => handleOpenEditSub(cat, currentPath, parentName)}
                                        className="p-1.5 rounded-lg bg-white/5 text-blue-400 hover:bg-blue-500/20 transition-colors cursor-pointer"
                                        title={`Edit ${levelLabel}`}
                                    >
                                        <Pencil size={13} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteSubcategory(cat, currentPath, parentName)}
                                        className="p-1.5 rounded-lg bg-white/5 text-red-400 hover:bg-red-500/20 transition-colors cursor-pointer"
                                        title={`Delete ${levelLabel}`}
                                    >
                                        <Trash2 size={13} />
                                    </button>
                                </div>
                            </div>

                            {children.length > 0 && isSubExpanded &&
                                renderSubcategoryTree(cat, children, currentPath, sub.name, currentTrail)}
                        </div>
                    );
                })}
            </div>
        );
    };

    const modalMatchedEvents = eventsModal.open && eventsModal.cat
        ? allEvents.filter(e => doesEventMatchNode(e, eventsModal.cat, eventsModal.trailNodes))
        : [];

    const modalBreadcrumb = eventsModal.open && eventsModal.cat
        ? [eventsModal.cat.name, ...eventsModal.trailNodes.map(n => n.name)].join(' → ')
        : '';

    return (
        <div className="flex min-h-screen bg-[#14050E] text-white font-inter flex-col md:flex-row">
            <Sidebar />

            <div className="flex-1 flex flex-col lg:ml-64">
                <main className="flex-1 p-4 lg:p-8 pt-20 lg:pt-8 relative z-10 max-w-7xl w-full mx-auto">
                    {/* Header Banner */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                        <div>
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider text-[#24BCE0] bg-[#24BCE0]/10 border border-[#24BCE0]/30 mb-2">
                                <Layers size={13} />
                                <span>Event Hierarchy Architecture</span>
                            </div>
                            <h1 className="text-2xl sm:text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-[#F2D10A] via-[#F47721] to-[#D62C76]">
                                Manage Categories, Subcategories & Events
                            </h1>
                            <p className="text-xs sm:text-sm text-gray-400 mt-1 max-w-2xl">
                                Manage Categories → Subcategories → Sub-subcategories → Assigned Events from one place. Changes reflect immediately in the Navbar Mega Menu and public Event Pages.
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={resetCategoryForm}
                            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-[#24BCE0] to-[#0E94B3] text-[#0A051B] hover:opacity-90 shadow-lg shadow-[#24BCE0]/20 transition-all cursor-pointer self-start"
                        >
                            <Plus size={16} />
                            <span>Add New Category</span>
                        </button>
                    </div>

                    {/* Feedback Alert Notification */}
                    {feedback.message && (
                        <div className={`p-4 rounded-xl mb-6 flex items-start gap-3 border ${feedback.type === 'success'
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                            : 'bg-red-500/10 border-red-500/30 text-red-300'
                            } animate-fadeIn`}>
                            {feedback.type === 'success' ? (
                                <Check size={18} className="shrink-0 mt-0.5 text-emerald-400" />
                            ) : (
                                <AlertCircle size={18} className="shrink-0 mt-0.5 text-red-400" />
                            )}
                            <div className="flex-1 text-xs sm:text-sm font-medium">
                                {feedback.message}
                            </div>
                            <button
                                onClick={() => setFeedback({ type: '', message: '' })}
                                className="text-gray-400 hover:text-white"
                            >
                                <X size={16} />
                            </button>
                        </div>
                    )}

                    {loading ? (
                        <div className="flex flex-col items-center justify-center py-28 gap-4">
                            <div className="w-12 h-12 border-4 border-[#24BCE0] border-t-transparent rounded-full animate-spin" />
                            <p className="text-gray-400 text-sm">Loading category architecture...</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                            {/* Left Column: Categories List & Nested Subcategories (7 cols) */}
                            <div className="lg:col-span-7 space-y-4">
                                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                                    <h2 className="text-base font-bold text-white flex items-center gap-2">
                                        <span>Categories Hierarchy</span>
                                        <span className="px-2 py-0.5 rounded-full text-xs bg-white/10 text-white/80">
                                            {localCategories.length}
                                        </span>
                                    </h2>
                                    <span className="text-xs text-gray-400">Sorted by display order</span>
                                </div>

                                {localCategories.length === 0 ? (
                                    <div className="text-center py-16 bg-white/5 rounded-2xl border border-white/10 p-6">
                                        <Layers className="mx-auto mb-3 text-white/30" size={40} />
                                        <p className="text-base text-white/80 font-semibold">No Categories Created Yet</p>
                                        <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto">
                                            Use the form on the right to create your first category.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {localCategories.map((cat, idx) => {
                                            const subCount = (cat.subcategories || []).length;
                                            const isExpanded = !!expandedCategories[cat._id || cat.code];
                                            const isCurrentlyEditing = editingCategory && editingCategory._id === cat._id;
                                            const isCatDisabled = cat.isActive === false;
                                            const catEventCount = allEvents.filter(e => doesEventMatchCategory(e, cat)).length;

                                            return (
                                                <div
                                                    key={cat._id || cat.code || idx}
                                                    className={`rounded-2xl border transition-all duration-300 overflow-hidden ${isCurrentlyEditing
                                                        ? 'border-[#24BCE0] bg-[#180a1c] shadow-lg shadow-[#24BCE0]/10'
                                                        : isCatDisabled
                                                            ? 'border-white/5 bg-[#160613]/60 opacity-70'
                                                            : 'border-white/10 bg-[#160613]/90 hover:border-white/20'
                                                        }`}
                                                >
                                                    {/* Category Header Card */}
                                                    <div className="p-4 sm:p-5 flex items-start gap-4">
                                                        {/* Category Image Thumbnail */}
                                                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-black/40 border border-white/10 overflow-hidden shrink-0 relative">
                                                            {cat.image ? (
                                                                <img
                                                                    src={getImageUrl(cat.image)}
                                                                    alt={cat.name}
                                                                    className="w-full h-full object-cover"
                                                                    onError={(e) => {
                                                                        e.target.onerror = null;
                                                                        e.target.src = 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=400&q=80';
                                                                    }}
                                                                />
                                                            ) : (
                                                                <div className="w-full h-full flex items-center justify-center text-white/20">
                                                                    <ImageIcon size={24} />
                                                                </div>
                                                            )}
                                                            <div className="absolute top-1 left-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-black/70 text-white/90">
                                                                #{cat.order !== undefined ? cat.order : idx}
                                                            </div>
                                                        </div>

                                                        {/* Category Info */}
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex flex-wrap items-center gap-2 mb-1">
                                                                <h3 className="text-base sm:text-lg font-bold text-white truncate" title={cat.name}>
                                                                    {cat.name}
                                                                </h3>
                                                                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-white/10 text-white/70 border border-white/10">
                                                                    Code: {cat.code || cat.name}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleToggleCategoryActive(cat)}
                                                                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
                                                                        isCatDisabled
                                                                            ? 'bg-red-500/15 text-red-300 border-red-500/30'
                                                                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                                                    }`}
                                                                    title={`Click to ${isCatDisabled ? 'enable' : 'disable'} category`}
                                                                >
                                                                    {isCatDisabled ? 'Disabled' : 'Active'}
                                                                </button>
                                                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${subCount > 0
                                                                    ? 'bg-[#24BCE0]/15 text-[#24BCE0] border border-[#24BCE0]/30'
                                                                    : 'bg-white/5 text-gray-300 border border-white/10'
                                                                    }`}>
                                                                    {subCount > 0 ? `${subCount} Subcategories` : 'Direct Events'}
                                                                </span>
                                                            </div>

                                                            {cat.description ? (
                                                                <p className="text-xs text-gray-400 line-clamp-2 mb-2 font-body">
                                                                    {cat.description}
                                                                </p>
                                                            ) : (
                                                                <p className="text-xs text-gray-500 italic mb-2">
                                                                    No description added
                                                                </p>
                                                            )}

                                                            {/* Category Actions */}
                                                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleStartEditCategory(cat)}
                                                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/10 transition-colors flex items-center gap-1.5 cursor-pointer"
                                                                >
                                                                    <Pencil size={13} />
                                                                    <span>Edit</span>
                                                                </button>

                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleOpenAddSub(cat)}
                                                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#D62C76]/20 hover:bg-[#D62C76]/30 text-[#F472B6] border border-[#D62C76]/30 transition-colors flex items-center gap-1.5 cursor-pointer"
                                                                >
                                                                    <Plus size={13} />
                                                                    <span>Add Subcategory</span>
                                                                </button>

                                                                <button
                                                                    type="button"
                                                                    onClick={() => openEventsManager(cat, [])}
                                                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-colors flex items-center gap-1.5 cursor-pointer"
                                                                >
                                                                    <Calendar size={13} />
                                                                    <span>Manage Events ({catEventCount})</span>
                                                                </button>

                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDeleteCategory(cat)}
                                                                    className="p-1.5 rounded-lg text-xs text-red-400 hover:bg-red-500/20 border border-transparent hover:border-red-500/30 transition-colors cursor-pointer"
                                                                    title="Delete Category"
                                                                >
                                                                    <Trash2 size={15} />
                                                                </button>

                                                                {subCount > 0 && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => toggleExpand(cat._id || cat.code)}
                                                                        className="ml-auto text-xs text-gray-400 hover:text-white flex items-center gap-1 cursor-pointer py-1"
                                                                    >
                                                                        <span>{isExpanded ? 'Hide' : 'Show'} Tree</span>
                                                                        {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Subcategories List (Expanded, Recursive) */}
                                                    {subCount > 0 && isExpanded && (
                                                        <div className="bg-black/40 border-t border-white/10 p-4 space-y-2.5">
                                                            <div className="flex items-center justify-between text-xs text-gray-400 pb-1">
                                                                <span className="flex items-center gap-1.5 font-medium text-white/70">
                                                                    <CornerDownRight size={13} className="text-[#24BCE0]" />
                                                                    Subcategories & Sub-subcategories in {cat.name}
                                                                </span>
                                                                <span>Use + Sub for sub-subcategories</span>
                                                            </div>

                                                            {renderSubcategoryTree(cat, cat.subcategories, [], cat.name, [])}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Right Column: Category Add / Edit Form (5 cols) */}
                            <div className="lg:col-span-5">
                                <div className="bg-[#180715]/90 border border-white/10 p-6 rounded-2xl backdrop-blur-xl sticky top-8 shadow-2xl">
                                    <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-5">
                                        <div className="flex items-center gap-2">
                                            {editingCategory ? (
                                                <Pencil size={18} className="text-[#24BCE0]" />
                                            ) : (
                                                <Plus size={18} className="text-[#F2D10A]" />
                                            )}
                                            <h2 className="text-base font-bold text-white">
                                                {editingCategory ? `Edit: ${editingCategory.name}` : 'Add New Category'}
                                            </h2>
                                        </div>

                                        {editingCategory && (
                                            <button
                                                type="button"
                                                onClick={resetCategoryForm}
                                                className="text-xs text-gray-400 hover:text-white underline cursor-pointer"
                                            >
                                                Cancel Edit
                                            </button>
                                        )}
                                    </div>

                                    <form onSubmit={handleSaveCategory} className="space-y-4">
                                        {/* Category Name */}
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1.5">
                                                Category Name <span className="text-red-400">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                value={categoryForm.name}
                                                onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                                                placeholder="e.g. Technical Fest, Cultural Fest, Sports Meet"
                                                className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#24BCE0] transition-colors"
                                                required
                                            />
                                        </div>

                                        {/* Category Code */}
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1.5">
                                                Category Code / Key (Optional)
                                            </label>
                                            <input
                                                type="text"
                                                value={categoryForm.code}
                                                onChange={(e) => setCategoryForm({ ...categoryForm, code: e.target.value })}
                                                placeholder="e.g. Technical, Cultural, Sports"
                                                className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#24BCE0] transition-colors font-mono"
                                            />
                                        </div>

                                        {/* Category Image URL + Upload */}
                                        <div>
                                            <div className="flex items-center justify-between mb-1.5">
                                                <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider">
                                                    Category Card Image
                                                </label>
                                                <div className="flex items-center gap-2">
                                                    {categoryForm.image && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setCategoryForm({ ...categoryForm, image: '' })}
                                                            className="text-[11px] text-red-400 hover:text-red-300 cursor-pointer"
                                                        >
                                                            Remove
                                                        </button>
                                                    )}
                                                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer border border-white/10">
                                                        {uploadingField === 'category' ? <LoaderIcon size={12} className="animate-spin" /> : <UploadCloud size={12} />}
                                                        <span>Upload</span>
                                                        <input
                                                            type="file"
                                                            accept="image/png,image/jpeg,image/webp,image/gif"
                                                            className="hidden"
                                                            onChange={(e) => {
                                                                const f = e.target.files?.[0];
                                                                if (f) handleImageFileUpload('category', f, (url) => setCategoryForm(prev => ({ ...prev, image: url })));
                                                            }}
                                                        />
                                                    </label>
                                                </div>
                                            </div>
                                            <input
                                                type="text"
                                                value={categoryForm.image}
                                                onChange={(e) => setCategoryForm({ ...categoryForm, image: e.target.value })}
                                                placeholder="https://ik.imagekit.io/... or upload above"
                                                className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#24BCE0] transition-colors"
                                            />
                                            {categoryForm.image && (
                                                <div className="mt-2.5 aspect-video w-full rounded-xl overflow-hidden border border-white/10 relative bg-black/40">
                                                    <img
                                                        src={getImageUrl(categoryForm.image)}
                                                        alt="Preview"
                                                        className="w-full h-full object-cover"
                                                        onError={(e) => {
                                                            e.target.onerror = null;
                                                            e.target.src = 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=400&q=80';
                                                        }}
                                                    />
                                                </div>
                                            )}
                                        </div>

                                        {/* Description */}
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1.5">
                                                Description / Tagline
                                            </label>
                                            <textarea
                                                rows={2}
                                                value={categoryForm.description}
                                                onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                                                placeholder="Brief description displayed on the category card..."
                                                className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#24BCE0] transition-colors resize-none"
                                            />
                                        </div>

                                        {/* Display Order & Status */}
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1.5">
                                                    Display Order
                                                </label>
                                                <input
                                                    type="number"
                                                    value={categoryForm.order}
                                                    onChange={(e) => setCategoryForm({ ...categoryForm, order: e.target.value })}
                                                    placeholder="0, 1, 2..."
                                                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#24BCE0] transition-colors"
                                                />
                                            </div>
                                            <div className="flex flex-col justify-end">
                                                <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
                                                    <span className="text-xs font-semibold text-gray-200 flex items-center gap-1.5">
                                                        {categoryForm.isActive !== false ? <Eye size={14} className="text-emerald-400" /> : <EyeOff size={14} className="text-red-400" />}
                                                        <span>{categoryForm.isActive !== false ? 'Enabled' : 'Disabled'}</span>
                                                    </span>
                                                    <input
                                                        type="checkbox"
                                                        checked={categoryForm.isActive !== false}
                                                        onChange={(e) => setCategoryForm({ ...categoryForm, isActive: e.target.checked })}
                                                        className="w-4 h-4 accent-[#24BCE0]"
                                                    />
                                                </label>
                                            </div>
                                        </div>

                                        {/* Submit Button */}
                                        <button
                                            type="submit"
                                            disabled={saving}
                                            className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-[#24BCE0] via-[#F2D10A] to-[#D62C76] text-black hover:opacity-95 shadow-lg shadow-[#24BCE0]/20 transition-all cursor-pointer active:scale-98 disabled:opacity-50 mt-6"
                                        >
                                            {saving ? (
                                                <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                                            ) : (
                                                <Save size={18} />
                                            )}
                                            <span>
                                                {saving ? 'Saving...' : editingCategory ? 'Save & Update Category' : 'Save & Publish Category'}
                                            </span>
                                        </button>
                                    </form>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Subcategory / Sub-subcategory Add/Edit Modal */}
                    {activeSubModal.open && (
                        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn overflow-y-auto">
                            <div className="bg-[#180715] border border-white/15 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative my-auto">
                                <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-5">
                                    <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                                        <Layers size={18} className="text-[#24BCE0]" />
                                        <span>
                                            {activeSubModal.editPath !== null
                                                ? `Edit ${(activeSubModal.editPath?.length || 0) > 1 ? 'Sub-subcategory' : 'Subcategory'}`
                                                : `Add ${(activeSubModal.parentPath?.length || 0) > 0 ? 'Sub-subcategory' : 'Subcategory'}`}
                                        </span>
                                    </h3>
                                    <button
                                        type="button"
                                        onClick={() => setActiveSubModal({ open: false, categoryId: null, categoryName: '', parentPath: [], parentName: '', editPath: null, subForm: {} })}
                                        className="text-gray-400 hover:text-white"
                                    >
                                        <X size={20} />
                                    </button>
                                </div>

                                <div className="mb-4 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-gray-300">
                                    Parent: <strong className="text-[#24BCE0]">{activeSubModal.parentName || activeSubModal.categoryName}</strong>
                                    {activeSubModal.parentName && activeSubModal.parentName !== activeSubModal.categoryName && (
                                        <span className="text-gray-400"> (in {activeSubModal.categoryName})</span>
                                    )}
                                </div>

                                <form onSubmit={handleSaveSubcategory} className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1.5">
                                                Name <span className="text-red-400">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                value={activeSubModal.subForm.name || ''}
                                                onChange={(e) => setActiveSubModal({
                                                    ...activeSubModal,
                                                    subForm: { ...activeSubModal.subForm, name: e.target.value }
                                                })}
                                                placeholder="e.g. AI & Data Science"
                                                className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#24BCE0] transition-colors"
                                                required
                                                autoFocus
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1.5">
                                                Code / Key
                                            </label>
                                            <input
                                                type="text"
                                                value={activeSubModal.subForm.code || ''}
                                                onChange={(e) => setActiveSubModal({
                                                    ...activeSubModal,
                                                    subForm: { ...activeSubModal.subForm, code: e.target.value }
                                                })}
                                                placeholder="e.g. AIDS"
                                                className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#24BCE0] transition-colors font-mono"
                                            />
                                        </div>
                                    </div>

                                    {/* Image URL + Upload + Preview */}
                                    <div>
                                        <div className="flex items-center justify-between mb-1.5">
                                            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider">
                                                Card Image
                                            </label>
                                            <div className="flex items-center gap-2">
                                                {activeSubModal.subForm.image && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setActiveSubModal({
                                                            ...activeSubModal,
                                                            subForm: { ...activeSubModal.subForm, image: '' }
                                                        })}
                                                        className="text-[11px] text-red-400 hover:text-red-300 cursor-pointer"
                                                    >
                                                        Remove
                                                    </button>
                                                )}
                                                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer border border-white/10">
                                                    {uploadingField === 'sub' ? <LoaderIcon size={12} className="animate-spin" /> : <UploadCloud size={12} />}
                                                    <span>Upload</span>
                                                    <input
                                                        type="file"
                                                        accept="image/png,image/jpeg,image/webp,image/gif"
                                                        className="hidden"
                                                        onChange={(e) => {
                                                            const f = e.target.files?.[0];
                                                            if (f) handleImageFileUpload('sub', f, (url) => setActiveSubModal(prev => ({
                                                                ...prev,
                                                                subForm: { ...prev.subForm, image: url }
                                                            })));
                                                        }}
                                                    />
                                                </label>
                                            </div>
                                        </div>
                                        <input
                                            type="text"
                                            value={activeSubModal.subForm.image || ''}
                                            onChange={(e) => setActiveSubModal({
                                                ...activeSubModal,
                                                subForm: { ...activeSubModal.subForm, image: e.target.value }
                                            })}
                                            placeholder="https://ik.imagekit.io/... or upload above"
                                            className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#24BCE0] transition-colors"
                                        />
                                        {activeSubModal.subForm.image && (
                                            <div className="mt-2 h-28 w-full rounded-xl overflow-hidden border border-white/10 bg-black/40">
                                                <img
                                                    src={getImageUrl(activeSubModal.subForm.image)}
                                                    alt="Subcategory preview"
                                                    className="w-full h-full object-cover"
                                                />
                                            </div>
                                        )}
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1.5">
                                            Description
                                        </label>
                                        <textarea
                                            rows={2}
                                            value={activeSubModal.subForm.description || ''}
                                            onChange={(e) => setActiveSubModal({
                                                ...activeSubModal,
                                                subForm: { ...activeSubModal.subForm, description: e.target.value }
                                            })}
                                            placeholder="Short description..."
                                            className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#24BCE0] transition-colors resize-none"
                                        />
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1.5">
                                                Display Order
                                            </label>
                                            <input
                                                type="number"
                                                value={activeSubModal.subForm.order ?? 0}
                                                onChange={(e) => setActiveSubModal({
                                                    ...activeSubModal,
                                                    subForm: { ...activeSubModal.subForm, order: e.target.value }
                                                })}
                                                className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#24BCE0]"
                                            />
                                        </div>
                                        <div className="flex flex-col justify-end">
                                            <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
                                                <span className="text-xs font-semibold text-gray-200 flex items-center gap-1.5">
                                                    {activeSubModal.subForm.isActive !== false ? <Eye size={14} className="text-emerald-400" /> : <EyeOff size={14} className="text-red-400" />}
                                                    <span>{activeSubModal.subForm.isActive !== false ? 'Enabled' : 'Disabled'}</span>
                                                </span>
                                                <input
                                                    type="checkbox"
                                                    checked={activeSubModal.subForm.isActive !== false}
                                                    onChange={(e) => setActiveSubModal({
                                                        ...activeSubModal,
                                                        subForm: { ...activeSubModal.subForm, isActive: e.target.checked }
                                                    })}
                                                    className="w-4 h-4 accent-[#24BCE0]"
                                                />
                                            </label>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
                                        <button
                                            type="button"
                                            onClick={() => setActiveSubModal({ open: false, categoryId: null, categoryName: '', parentPath: [], parentName: '', editPath: null, subForm: {} })}
                                            className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={saving}
                                            className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#24BCE0] text-[#0A051B] hover:opacity-90 shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                                        >
                                            <Save size={15} />
                                            <span>Save</span>
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    )}

                    {/* Integrated Assigned Events Manager Modal */}
                    {eventsModal.open && eventsModal.cat && (
                        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn overflow-y-auto">
                            <div className="bg-[#180715] border border-white/15 rounded-2xl max-w-4xl w-full p-6 shadow-2xl relative my-auto max-h-[90vh] flex flex-col">
                                <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4 shrink-0">
                                    <div>
                                        <div className="text-[11px] font-mono text-[#24BCE0] uppercase tracking-wider">
                                            {modalBreadcrumb}
                                        </div>
                                        <h3 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2 mt-0.5">
                                            <Calendar size={18} className="text-[#F5A623]" />
                                            <span>Assigned Events ({modalMatchedEvents.length})</span>
                                        </h3>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {!eventsModal.showEventForm && (
                                            <button
                                                type="button"
                                                onClick={openCreateAssignedEvent}
                                                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#D62C76] to-[#F47721] text-white flex items-center gap-1.5 cursor-pointer"
                                            >
                                                <Plus size={14} /> Add Event Here
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => setEventsModal({ open: false, cat: null, trailNodes: [], showEventForm: false, eventForm: { ...EMPTY_EVENT_FORM } })}
                                            className="p-1.5 text-gray-400 hover:text-white cursor-pointer"
                                        >
                                            <X size={20} />
                                        </button>
                                    </div>
                                </div>

                                <div className="overflow-y-auto flex-1 pr-1 space-y-4">
                                    {eventsModal.showEventForm ? (
                                        <form onSubmit={handleSaveAssignedEvent} className="space-y-4">
                                            <div className="flex items-center justify-between">
                                                <h4 className="text-sm font-bold text-white">
                                                    {eventsModal.eventForm._id ? 'Edit Event' : 'New Event'} in <span className="text-[#F2D10A]">{modalBreadcrumb}</span>
                                                </h4>
                                                <button
                                                    type="button"
                                                    onClick={() => setEventsModal(prev => ({ ...prev, showEventForm: false }))}
                                                    className="text-xs text-gray-400 hover:text-white underline cursor-pointer"
                                                >
                                                    Back to Event List
                                                </button>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-300 mb-1">Event Name *</label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={eventsModal.eventForm.title}
                                                        onChange={(e) => setEventsModal(prev => ({ ...prev, eventForm: { ...prev.eventForm, title: e.target.value } }))}
                                                        placeholder="e.g. AI Hackathon"
                                                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-[#24BCE0] outline-none"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-300 mb-1">Venue *</label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={eventsModal.eventForm.venue}
                                                        onChange={(e) => setEventsModal(prev => ({ ...prev, eventForm: { ...prev.eventForm, venue: e.target.value } }))}
                                                        placeholder="e.g. Main Auditorium"
                                                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-[#24BCE0] outline-none"
                                                    />
                                                </div>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-semibold text-gray-300 mb-1">Short Description</label>
                                                <input
                                                    type="text"
                                                    value={eventsModal.eventForm.shortDescription}
                                                    onChange={(e) => setEventsModal(prev => ({ ...prev, eventForm: { ...prev.eventForm, shortDescription: e.target.value } }))}
                                                    placeholder="One-line summary shown on Event Cards"
                                                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-[#24BCE0] outline-none"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-xs font-semibold text-gray-300 mb-1">Complete Description *</label>
                                                <textarea
                                                    rows={3}
                                                    required
                                                    value={eventsModal.eventForm.description}
                                                    onChange={(e) => setEventsModal(prev => ({ ...prev, eventForm: { ...prev.eventForm, description: e.target.value } }))}
                                                    placeholder="Full event description displayed on the Event Details page..."
                                                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-[#24BCE0] outline-none"
                                                />
                                            </div>

                                            {/* Event Image URL + Upload */}
                                            <div>
                                                <div className="flex items-center justify-between mb-1">
                                                    <label className="block text-xs font-semibold text-gray-300">Event Image</label>
                                                    <div className="flex items-center gap-2">
                                                        {eventsModal.eventForm.image && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setEventsModal(prev => ({ ...prev, eventForm: { ...prev.eventForm, image: '' } }))}
                                                                className="text-[11px] text-red-400 hover:text-red-300 cursor-pointer"
                                                            >
                                                                Remove
                                                            </button>
                                                        )}
                                                        <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer border border-white/10">
                                                            {uploadingField === 'event' ? <LoaderIcon size={12} className="animate-spin" /> : <UploadCloud size={12} />}
                                                            <span>Upload Image</span>
                                                            <input
                                                                type="file"
                                                                accept="image/png,image/jpeg,image/webp,image/gif"
                                                                className="hidden"
                                                                onChange={(e) => {
                                                                    const f = e.target.files?.[0];
                                                                    if (f) handleImageFileUpload('event', f, (url) => setEventsModal(prev => ({
                                                                        ...prev,
                                                                        eventForm: { ...prev.eventForm, image: url }
                                                                    })));
                                                                }}
                                                            />
                                                        </label>
                                                    </div>
                                                </div>
                                                <input
                                                    type="text"
                                                    value={eventsModal.eventForm.image}
                                                    onChange={(e) => setEventsModal(prev => ({ ...prev, eventForm: { ...prev.eventForm, image: e.target.value } }))}
                                                    placeholder="https://... or upload image"
                                                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-[#24BCE0] outline-none"
                                                />
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-300 mb-1">Date</label>
                                                    <input
                                                        type="date"
                                                        value={eventsModal.eventForm.date}
                                                        onChange={(e) => setEventsModal(prev => ({ ...prev, eventForm: { ...prev.eventForm, date: e.target.value } }))}
                                                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-300 mb-1">From Time</label>
                                                    <input
                                                        type="text"
                                                        value={eventsModal.eventForm.fromTime}
                                                        onChange={(e) => setEventsModal(prev => ({ ...prev, eventForm: { ...prev.eventForm, fromTime: e.target.value } }))}
                                                        placeholder="10:00 AM"
                                                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-300 mb-1">To Time</label>
                                                    <input
                                                        type="text"
                                                        value={eventsModal.eventForm.toTime}
                                                        onChange={(e) => setEventsModal(prev => ({ ...prev, eventForm: { ...prev.eventForm, toTime: e.target.value } }))}
                                                        placeholder="04:00 PM"
                                                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none"
                                                    />
                                                </div>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-semibold text-gray-300 mb-1">Rules (one per line)</label>
                                                <textarea
                                                    rows={3}
                                                    value={eventsModal.eventForm.rulesText}
                                                    onChange={(e) => setEventsModal(prev => ({ ...prev, eventForm: { ...prev.eventForm, rulesText: e.target.value } }))}
                                                    placeholder={"Rule 1...\nRule 2..."}
                                                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-[#24BCE0] outline-none"
                                                />
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-300 mb-1">Registration Fee (₹)</label>
                                                    <input
                                                        type="number"
                                                        value={eventsModal.eventForm.registrationFee}
                                                        onChange={(e) => setEventsModal(prev => ({ ...prev, eventForm: { ...prev.eventForm, registrationFee: e.target.value } }))}
                                                        placeholder="0 (Free / Pass)"
                                                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-300 mb-1">Display Order</label>
                                                    <input
                                                        type="number"
                                                        value={eventsModal.eventForm.order}
                                                        onChange={(e) => setEventsModal(prev => ({ ...prev, eventForm: { ...prev.eventForm, order: e.target.value } }))}
                                                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none"
                                                    />
                                                </div>
                                                <div className="flex flex-col justify-end">
                                                    <label className="flex items-center justify-between p-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
                                                        <span className="text-xs font-semibold text-gray-200">
                                                            {eventsModal.eventForm.isActive !== false ? 'Enabled' : 'Disabled'}
                                                        </span>
                                                        <input
                                                            type="checkbox"
                                                            checked={eventsModal.eventForm.isActive !== false}
                                                            onChange={(e) => setEventsModal(prev => ({ ...prev, eventForm: { ...prev.eventForm, isActive: e.target.checked } }))}
                                                            className="w-4 h-4 accent-[#24BCE0]"
                                                        />
                                                    </label>
                                                </div>
                                            </div>

                                            <div className="flex justify-end gap-3 pt-3 border-t border-white/10">
                                                <button
                                                    type="button"
                                                    onClick={() => setEventsModal(prev => ({ ...prev, showEventForm: false }))}
                                                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    type="submit"
                                                    disabled={saving}
                                                    className="px-5 py-2 rounded-xl text-xs font-bold bg-[#24BCE0] text-[#0A051B] cursor-pointer flex items-center gap-1.5"
                                                >
                                                    <Save size={14} />
                                                    <span>{saving ? 'Saving...' : 'Save Event'}</span>
                                                </button>
                                            </div>
                                        </form>
                                    ) : modalMatchedEvents.length === 0 ? (
                                        <div className="text-center py-12 bg-white/5 rounded-2xl border border-white/10">
                                            <Calendar className="mx-auto text-white/30 mb-3" size={34} />
                                            <p className="text-sm font-semibold text-white/80">No events assigned here yet</p>
                                            <p className="text-xs text-gray-400 mt-1">Click &quot;Add Event Here&quot; to create an event directly under {modalBreadcrumb}.</p>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            {modalMatchedEvents.map((evt) => (
                                                <div key={evt._id} className={`p-3.5 rounded-xl border bg-white/5 flex gap-3 items-start ${evt.isActive === false ? 'border-white/5 opacity-60' : 'border-white/10'}`}>
                                                    <div className="w-16 h-16 rounded-lg overflow-hidden bg-black/40 border border-white/10 shrink-0">
                                                        {evt.image ? (
                                                            <img src={getImageUrl(evt.image)} alt={evt.title} className="w-full h-full object-cover" />
                                                        ) : (
                                                            <div className="w-full h-full flex items-center justify-center text-white/20">
                                                                <ImageIcon size={18} />
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            <h4 className="text-sm font-bold text-white truncate">{evt.title}</h4>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleToggleAssignedEvent(evt)}
                                                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border cursor-pointer ${
                                                                    evt.isActive === false
                                                                        ? 'bg-red-500/15 text-red-300 border-red-500/30'
                                                                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                                                }`}
                                                            >
                                                                {evt.isActive === false ? 'Disabled' : 'Active'}
                                                            </button>
                                                        </div>
                                                        <p className="text-[11px] text-gray-400 line-clamp-1 mt-0.5">
                                                            {evt.shortDescription || evt.description}
                                                        </p>
                                                        <div className="flex items-center gap-2 text-[10px] text-gray-400 mt-1.5 flex-wrap">
                                                            {evt.venue && <span className="flex items-center gap-1"><MapPin size={10} /> {evt.venue}</span>}
                                                            {(evt.timings || evt.fromTime) && <span className="flex items-center gap-1"><Clock size={10} /> {evt.timings || evt.fromTime}</span>}
                                                        </div>
                                                        <div className="flex items-center gap-1.5 mt-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditAssignedEvent(evt)}
                                                                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer flex items-center gap-1"
                                                            >
                                                                <Pencil size={11} /> Edit
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDeleteAssignedEvent(evt)}
                                                                className="px-2 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-[11px] font-semibold text-red-300 cursor-pointer flex items-center gap-1"
                                                            >
                                                                <Trash2 size={11} /> Delete
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
};

export default ManageCategories;
