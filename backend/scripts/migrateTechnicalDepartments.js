/**
 * Idempotent Migration Script: Seed 11 Departments & 33 Predefined Sub-Subcategories under "Technical Fest"
 * Usage: node scripts/migrateTechnicalDepartments.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Category = require('../models/Category');
const { syncToFrontend } = require('../services/frontendSyncService');

const PREDEFINED_SUB_SUBCATEGORIES = [
    {
        name: 'Technical Events',
        code: 'Technical Events',
        description: 'Competitions, coding battles, paper presentations, design challenges, and engineering contests.',
        image: 'https://ik.imagekit.io/kalam/Event%20Cards/Sub-SubCategories/Technical%20Event%20Card.png',
        order: 1,
        isActive: true
    },
    {
        name: 'Non Technical Events',
        code: 'Non Technical Events',
        description: 'Fun strategic games, quizzes, treasure hunts, and quick-thinking challenges.',
        image: 'https://ik.imagekit.io/kalam/Event%20Cards/Sub-SubCategories/Non%20Technical%20Event%20Card.png',
        order: 2,
        isActive: true
    },
    {
        name: 'Workshop',
        code: 'Workshop',
        description: 'Hands-on expert-led technical workshops and live industry demonstrations.',
        image: 'https://ik.imagekit.io/kalam/Event%20Cards/Sub-SubCategories/Workshop%20Card.png',
        order: 3,
        isActive: true
    }
];

const TECHNICAL_DEPARTMENTS = [
    {
        name: 'Artificial Intelligence & Data Science',
        code: 'AIDS',
        description: 'Explore machine learning, generative AI, predictive analytics, and intelligent systems.',
        image: 'https://images.unsplash.com/photo-1677442136019-21780ecad995?auto=format&fit=crop&w=800&q=80',
        order: 1
    },
    {
        name: 'Computer Science & Engineering (Cyber Security)',
        code: 'CSE-CS',
        description: 'Dive into ethical hacking, network defense, cryptography, and CTF challenges.',
        image: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=800&q=80',
        order: 2
    },
    {
        name: 'Information Technology',
        code: 'IT',
        description: 'Full-stack software engineering, cloud architectures, rapid prototyping, and web tech.',
        image: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=800&q=80',
        order: 3
    },
    {
        name: 'Civil Engineering',
        code: 'CIVIL',
        description: 'Structural modeling, smart urban design, surveying, and sustainable infrastructure.',
        image: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=800&q=80',
        order: 4
    },
    {
        name: 'Computer Science and Design & Technology',
        code: 'CSD',
        description: 'UI/UX design thinking, interactive digital media, AR/VR, and creative engineering.',
        image: 'https://images.unsplash.com/photo-1561070791-2526d30994b5?auto=format&fit=crop&w=800&q=80',
        order: 5
    },
    {
        name: 'Electronics & Communication Engineering',
        code: 'ECE',
        description: 'Embedded systems, IoT innovations, signal processing, and robotics.',
        image: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=800&q=80',
        order: 6
    },
    {
        name: 'Electrical & Electronics Engineering',
        code: 'EEE',
        description: 'Power electronics, smart grids, electric mobility, and automation circuits.',
        image: 'https://images.unsplash.com/photo-1473341304170-971dccb5ac1e?auto=format&fit=crop&w=800&q=80',
        order: 7
    },
    {
        name: 'Electronics & Telecommunication Engineering & VLSI',
        code: 'ETE-VLSI',
        description: 'ASIC design, FPGA architecture, wireless networks, and semiconductor engineering.',
        image: 'https://images.unsplash.com/photo-1555664424-778a1e5e1b48?auto=format&fit=crop&w=800&q=80',
        order: 8
    },
    {
        name: 'Mechanical Engineering',
        code: 'MECH',
        description: 'CAD/CAM fabrication, thermal systems, robotics mechanisms, and industrial design.',
        image: 'https://images.unsplash.com/photo-1537462715879-360eeb61a0ad?auto=format&fit=crop&w=800&q=80',
        order: 9
    },
    {
        name: 'Management Studies',
        code: 'MBA',
        description: 'Business strategy pitch, financial simulations, marketing war rooms, and leadership.',
        image: 'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=800&q=80',
        order: 10
    },
    {
        name: 'Computer Applications',
        code: 'MCA',
        description: 'Applied software development, database engineering, algorithms, and app innovation.',
        image: 'https://images.unsplash.com/photo-1504639725590-34d0984388bd?auto=format&fit=crop&w=800&q=80',
        order: 11
    }
];

const norm = (val) => String(val || '').toLowerCase().replace(/[^a-z0-9]/g, '');

async function migrateTechnicalDepartments() {
    await connectDB();

    let techCat = await Category.findOne({
        $or: [{ name: /^Technical Fest$/i }, { code: /^Technical$/i }]
    });

    if (!techCat) {
        techCat = await Category.create({
            name: 'Technical Fest',
            code: 'Technical',
            description: 'Hands-on workshops, coding hackathons, paper presentations, and engineering challenges.',
            image: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=800&q=80',
            order: 1,
            isActive: true,
            subcategories: []
        });
    }

    const existingSubs = Array.isArray(techCat.subcategories) ? techCat.subcategories.map(s => (s.toObject ? s.toObject() : s)) : [];
    const nextSubs = [];

    for (const deptSpec of TECHNICAL_DEPARTMENTS) {
        const matchedExisting = existingSubs.find(s =>
            norm(s.name) === norm(deptSpec.name) ||
            (s.code && norm(s.code) === norm(deptSpec.code))
        );

        const existingChildren = Array.isArray(matchedExisting?.subcategories) ? matchedExisting.subcategories : [];
        const nextChildren = [...existingChildren];

        for (const subSubSpec of PREDEFINED_SUB_SUBCATEGORIES) {
            const existingIdx = nextChildren.findIndex(c =>
                norm(c.name) === norm(subSubSpec.name) ||
                norm(c.code) === norm(subSubSpec.code)
            );
            if (existingIdx === -1) {
                nextChildren.push({
                    _id: new mongoose.Types.ObjectId(),
                    name: subSubSpec.name,
                    code: subSubSpec.code,
                    description: subSubSpec.description,
                    image: subSubSpec.image,
                    order: subSubSpec.order,
                    isActive: true,
                    subcategories: []
                });
            } else {
                nextChildren[existingIdx] = {
                    ...nextChildren[existingIdx],
                    image: subSubSpec.image
                };
            }
        }

        nextSubs.push({
            _id: matchedExisting?._id || new mongoose.Types.ObjectId(),
            name: deptSpec.name,
            code: matchedExisting?.code || deptSpec.code,
            description: matchedExisting?.description ? matchedExisting.description : deptSpec.description,
            image: matchedExisting?.image ? matchedExisting.image : deptSpec.image,
            order: matchedExisting?.order !== undefined && matchedExisting.order !== 0 ? matchedExisting.order : deptSpec.order,
            isActive: matchedExisting?.isActive !== undefined ? matchedExisting.isActive : true,
            subcategories: nextChildren
        });
    }

    techCat.subcategories = nextSubs;
    await techCat.save();

    // Also update matching sub-subcategories across all other categories if any exist
    const allCats = await Category.find({ _id: { $ne: techCat._id } });
    for (const catDoc of allCats) {
        let modified = false;
        const updateNestedImages = (subs = []) => subs.map(s => {
            if (Array.isArray(s.subcategories) && s.subcategories.length > 0) {
                s.subcategories = s.subcategories.map(child => {
                    const matchedSpec = PREDEFINED_SUB_SUBCATEGORIES.find(spec =>
                        norm(child.name).includes(norm(spec.name).replace(/s$/, '')) ||
                        norm(child.code).includes(norm(spec.code).replace(/s$/, ''))
                    );
                    if (matchedSpec && child.image !== matchedSpec.image) {
                        // Exact Non Technical check before Technical substring check
                        const targetSpec = norm(child.name).includes('nontech') || norm(child.code).includes('nontech')
                            ? PREDEFINED_SUB_SUBCATEGORIES[1]
                            : norm(child.name).includes('workshop') || norm(child.code).includes('workshop')
                                ? PREDEFINED_SUB_SUBCATEGORIES[2]
                                : PREDEFINED_SUB_SUBCATEGORIES[0];
                        child.image = targetSpec.image;
                        modified = true;
                    }
                    return child;
                });
                updateNestedImages(s.subcategories);
            }
            return s;
        });
        updateNestedImages(catDoc.subcategories);
        if (modified) await catDoc.save();
    }

    const updated = await Category.findById(techCat._id).lean();
    const deptCount = (updated.subcategories || []).length;
    const subSubCount = (updated.subcategories || []).reduce((acc, d) => acc + ((d.subcategories || []).length), 0);

    console.log(`Migration complete for "${updated.name}": ${deptCount} departments, ${subSubCount} sub-subcategories.`);

    try {
        await syncToFrontend();
        console.log('Frontend datasets synced cleanly.');
    } catch (syncErr) {
        console.warn('Non-fatal frontend sync warning:', syncErr.message);
    }
}

if (require.main === module) {
    migrateTechnicalDepartments()
        .then(() => process.exit(0))
        .catch(err => {
            console.error('Migration failed:', err);
            process.exit(1);
        });
}

module.exports = { migrateTechnicalDepartments, TECHNICAL_DEPARTMENTS, PREDEFINED_SUB_SUBCATEGORIES };

