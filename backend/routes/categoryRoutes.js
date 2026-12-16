const express = require('express');
const router = express.Router();
const Category = require('../models/Category');
const Event = require('../models/Event');
const Department = require('../models/Department');
const CulturalSubcategory = require('../models/CulturalSubcategory');
const { protect, admin } = require('../middlewares/authMiddleware');

// Helper to auto-seed initial categories if database has none
const seedDefaultCategoriesIfEmpty = async () => {
    const count = await Category.countDocuments();
    if (count > 0) return;

    // Fetch existing depts and cultural subs if any
    const existingDepts = await Department.find({}).sort({ order: 1 }).lean();
    const existingCulturals = await CulturalSubcategory.find({}).sort({ order: 1 }).lean();

    const techSubs = existingDepts.length > 0 ? existingDepts.map(d => ({
        name: d.name,
        code: d.code,
        image: d.image || '',
        description: '',
        order: d.order || 0
    })) : [
        { name: 'Hackathon', code: 'HACK', image: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=800&q=80', description: '', order: 0 },
        { name: 'Paper Presentation', code: 'PAPER', image: 'https://learn.kce.ac.in/wp-content/uploads/2026/10/ieee-day-celeb-819x1024.jpg', description: '', order: 1 },
        { name: 'Project Expo', code: 'PROJECT', image: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=800&q=80', description: '', order: 2 },
        { name: 'Workshop', code: 'WORK', image: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=800&q=80', description: '', order: 3 }
    ];

    const cultSubs = existingCulturals.length > 0 ? existingCulturals.map(c => ({
        name: c.name,
        code: c.code,
        image: c.image || '',
        description: c.tagline || '',
        order: c.order || 0
    })) : [
        { name: 'On Stage Events', code: 'OnStage', image: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=800&q=80', description: 'Dance, Music, Fashion Walk & Theatrics', order: 0 },
        { name: 'Off Stage Events', code: 'OffStage', image: 'https://images.unsplash.com/photo-1460661419201-fd4cecdf8a8b?auto=format&fit=crop&w=800&q=80', description: 'Fine Arts, Photography, Short Film & Quiz', order: 1 }
    ];

    const initialCategories = [
        {
            name: 'Technical',
            code: 'Technical',
            description: 'Hands-on workshops, coding hackathons, paper presentations, and engineering challenges.',
            image: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=800&q=80',
            order: 0,
            subcategories: techSubs
        },
        {
            name: 'Non Technical',
            code: 'Non Technical',
            description: 'Exciting fun challenges, managerial simulations, gaming and quizzes.',
            image: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=800&q=80',
            order: 1,
            subcategories: []
        },
        {
            name: 'Cultural Fest',
            code: 'Cultural',
            description: 'High-voltage dance face-offs, live music band battles, theatrical acts, fashion parades, and fine arts.',
            image: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=800&q=80',
            order: 2,
            subcategories: cultSubs
        }
    ];

    await Category.insertMany(initialCategories);
};

// Recursively filter out disabled subcategories for public consumers
const filterActiveSubcategories = (subs) => {
    if (!Array.isArray(subs)) return [];
    return subs
        .filter(s => s && s.isActive !== false)
        .sort((a, b) => (a.order || 0) - (b.order || 0))
        .map(s => ({
            ...s,
            subcategories: filterActiveSubcategories(s.subcategories)
        }));
};

// @desc    Get all categories with subcategories
// @route   GET /api/categories
// @access  Public
router.get('/', async (req, res) => {
    try {
        await seedDefaultCategoriesIfEmpty();
        const includeInactive = req.query.includeInactive === 'true';
        const query = includeInactive ? {} : { isActive: { $ne: false } };
        const rawCategories = await Category.find(query).sort({ order: 1, name: 1 }).lean();
        const categories = includeInactive
            ? rawCategories
            : rawCategories.map(cat => ({
                ...cat,
                subcategories: filterActiveSubcategories(cat.subcategories)
            }));
        res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.json(categories);
    } catch (error) {
        console.error('Error fetching categories:', error);
        res.status(500).json({ message: error.message });
    }
});

// Normalization & strict hierarchy matching helpers for accurate MongoDB Atlas counts
const normCountToken = (val) => String(val || '').toLowerCase().replace(/[\s_-]+/g, '');

const countMatchesCategory = (evt, cat) => {
    if (!evt || !cat) return false;
    if (cat._id && evt.categoryId && String(evt.categoryId) === String(cat._id)) return true;
    const catName = normCountToken(cat.name);
    const catCode = normCountToken(cat.code);
    const evtCat = normCountToken(evt.category);
    if (!evtCat) return false;
    if (catName.includes('nontech') || catCode.includes('nontech')) return evtCat.includes('nontech');
    if (evtCat === catName || evtCat === catCode) return true;
    if (catName.includes('cultur') && evtCat.includes('cultur')) return true;
    if ((catName.includes('technical') || catCode.includes('technical')) &&
        !evtCat.includes('nontech') &&
        (evtCat === 'technical' || evtCat === 'technicalfest' || evtCat === 'workshop')) {
        return true;
    }
    return false;
};

const countMatchesSubNode = (evt, node, parentNode = null) => {
    if (!evt || !node) return false;
    const nodeTerms = [normCountToken(node.code), normCountToken(node.name)].filter(Boolean);
    const evtSubSub = normCountToken(evt.subSubCategory);
    const evtSub = normCountToken(evt.subCategory || evt.department || evt.eventType);

    if (parentNode) {
        const parentTerms = [normCountToken(parentNode.code), normCountToken(parentNode.name)].filter(Boolean);
        const matchesParent =
            (parentNode._id && evt.subcategoryId && String(evt.subcategoryId) === String(parentNode._id)) ||
            parentTerms.some(pt => evtSub === pt);
        if (!matchesParent) return false;

        return (node._id && evt.subSubcategoryId && String(evt.subSubcategoryId) === String(node._id)) ||
            nodeTerms.some(t => evtSubSub === t);
    }

    if (node._id && evt.subcategoryId && String(evt.subcategoryId) === String(node._id)) return true;
    return nodeTerms.some(t =>
        evtSub === t ||
        (t.includes('onstage') && evtSub.includes('stage') && !evtSub.includes('offstage'))
    );
};

// @desc    Get dynamic per-category, per-subcategory, and per-sub-subcategory event counts from MongoDB Atlas
// @route   GET /api/categories/counts
// @access  Public
router.get('/counts', async (req, res) => {
    try {
        const [rawCategories, activeEvents, culturalSubsFallback] = await Promise.all([
            Category.find({ isActive: { $ne: false } }).sort({ order: 1, name: 1 }).lean(),
            Event.find(
                { isActive: { $ne: false } },
                {
                    _id: 1,
                    category: 1,
                    categoryId: 1,
                    subCategory: 1,
                    subcategoryId: 1,
                    subSubCategory: 1,
                    subSubcategoryId: 1,
                    department: 1,
                    eventType: 1
                }
            ).lean(),
            CulturalSubcategory.find({ isActive: { $ne: false } }).sort({ order: 1 }).lean()
        ]);

        // Ensure unique event documents
        const seenEventIds = new Set();
        const uniqueEvents = [];
        for (const evt of activeEvents) {
            const key = String(evt._id);
            if (!seenEventIds.has(key)) {
                seenEventIds.add(key);
                uniqueEvents.push(evt);
            }
        }

        const countsSummary = rawCategories.map(cat => {
            const catEvents = uniqueEvents.filter(e => countMatchesCategory(e, cat));
            let activeSubs = filterActiveSubcategories(cat.subcategories);

            if (activeSubs.length === 0 && (cat.name || '').toLowerCase().includes('cultur') && culturalSubsFallback.length > 0) {
                activeSubs = culturalSubsFallback.map(c => ({
                    _id: c._id,
                    name: c.name,
                    code: c.code || c.name,
                    isActive: true,
                    subcategories: []
                }));
            }

            const subcategories = activeSubs.map(sub => {
                const subEvents = catEvents.filter(e => countMatchesSubNode(e, sub, null));
                const activeChildren = Array.isArray(sub.subcategories) ? sub.subcategories : [];

                const eventCounts = activeChildren.map(child => {
                    const childMatches = subEvents.filter(e => countMatchesSubNode(e, child, sub));
                    return {
                        subSubcategoryId: child._id ? String(child._id) : '',
                        name: child.name,
                        code: child.code || child.name,
                        count: childMatches.length
                    };
                });

                return {
                    subcategoryId: sub._id ? String(sub._id) : '',
                    subcategory: sub.name,
                    code: sub.code || sub.name,
                    eventCounts,
                    totalEvents: subEvents.length
                };
            });

            return {
                categoryId: String(cat._id),
                category: cat.name,
                code: cat.code || cat.name,
                totalEvents: catEvents.length,
                subcategories
            };
        });

        res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.json(countsSummary);
    } catch (error) {
        console.error('Error computing category event counts:', error);
        res.status(500).json({ message: 'Failed to retrieve event counts.' });
    }
});

// Recursive helper to sanitize nested subcategories while preserving existing IDs
const sanitizeSubcategories = (subs) => {
    if (!Array.isArray(subs)) return [];
    return subs
        .filter(s => s && s.name && s.name.trim())
        .map((s, idx) => ({
            ...(s._id ? { _id: s._id } : {}),
            name: s.name.trim(),
            code: (s.code && s.code.trim()) || s.name.trim(),
            image: s.image || '',
            description: s.description || '',
            order: s.order !== undefined ? Number(s.order) : idx,
            isActive: s.isActive !== false,
            subcategories: sanitizeSubcategories(s.subcategories)
        }));
};

// @desc    Create a category
// @route   POST /api/categories
// @access  Private/Admin
router.post('/', protect, admin, async (req, res) => {
    try {
        const { name, code, image, description, order, isActive, subcategories } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ message: 'Category name is required' });
        }

        const effectiveCode = (code && code.trim()) || name.trim();

        // Check if category name or code already exists
        const existing = await Category.findOne({
            $or: [
                { name: { $regex: new RegExp(`^${name.trim()}$`, 'i') } },
                { code: { $regex: new RegExp(`^${effectiveCode}$`, 'i') } }
            ]
        });

        if (existing) {
            return res.status(400).json({ message: 'A category with this name or code already exists' });
        }

        // Clean subcategories array (including nested subcategories) if provided
        const cleanedSubs = sanitizeSubcategories(subcategories);

        const category = await Category.create({
            name: name.trim(),
            code: effectiveCode,
            image: image || '',
            description: description || '',
            order: order !== undefined ? Number(order) : 0,
            isActive: isActive !== false,
            subcategories: cleanedSubs
        });

        res.status(201).json(category);
    } catch (error) {
        console.error('Error creating category:', error);
        res.status(400).json({ message: error.message });
    }
});

// @desc    Update a category (including adding/editing/removing its subcategories)
// @route   PUT /api/categories/:id
// @access  Private/Admin
router.put('/:id', protect, admin, async (req, res) => {
    try {
        const { name, code, image, description, order, isActive, subcategories } = req.body;
        const category = await Category.findById(req.params.id);

        if (!category) {
            return res.status(404).json({ message: 'Category not found' });
        }

        if (name && name.trim()) {
            // Check uniqueness if name changed
            if (name.trim().toLowerCase() !== category.name.toLowerCase()) {
                const dup = await Category.findOne({
                    _id: { $ne: category._id },
                    name: { $regex: new RegExp(`^${name.trim()}$`, 'i') }
                });
                if (dup) {
                    return res.status(400).json({ message: 'Another category with this name already exists' });
                }
            }
            category.name = name.trim();
        }

        if (code !== undefined) {
            category.code = code.trim() || category.name;
        }

        if (image !== undefined) category.image = image;
        if (description !== undefined) category.description = description;
        if (order !== undefined) category.order = Number(order);
        if (isActive !== undefined) category.isActive = Boolean(isActive);

        if (Array.isArray(subcategories)) {
            category.subcategories = sanitizeSubcategories(subcategories);
        }

        const updated = await category.save();
        res.json(updated);
    } catch (error) {
        console.error('Error updating category:', error);
        res.status(400).json({ message: error.message });
    }
});

// @desc    Delete a category
// @route   DELETE /api/categories/:id
// @access  Private/Admin
router.delete('/:id', protect, admin, async (req, res) => {
    try {
        const category = await Category.findById(req.params.id);
        if (!category) {
            return res.status(404).json({ message: 'Category not found' });
        }

        await Category.findByIdAndDelete(req.params.id);
        res.json({ message: 'Category deleted successfully' });
    } catch (error) {
        console.error('Error deleting category:', error);
        res.status(500).json({ message: error.message });
    }
});

// @desc    Reorder categories
// @route   POST /api/categories/reorder
// @access  Private/Admin
router.post('/reorder', protect, admin, async (req, res) => {
    try {
        const { orderedIds } = req.body;
        if (Array.isArray(orderedIds)) {
            const updates = orderedIds.map((id, index) =>
                Category.findByIdAndUpdate(id, { order: index })
            );
            await Promise.all(updates);
        }
        const categories = await Category.find({}).sort({ order: 1, name: 1 });
        res.json(categories);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

router.seedDefaultCategoriesIfEmpty = seedDefaultCategoriesIfEmpty;
router.filterActiveSubcategories = filterActiveSubcategories;

module.exports = router;
