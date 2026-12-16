const Event = require('../models/Event');

/**
 * Parses user or API date input into UTC noon Date object to eliminate timezone shifting
 */
const parseDateInput = (val) => {
    if (!val) return undefined;
    const str = String(val).trim();
    const m = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (m) {
        return new Date(Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10), 12, 0, 0, 0));
    }
    return new Date(str);
};

// @desc    Get all events
// @route   GET /api/events
// @access  Public
const getEvents = async (req, res) => {
    try {
        const includeInactive = req.query.includeInactive === 'true';
        const filter = includeInactive ? {} : { isActive: { $ne: false } };
        const events = await Event.find(filter).sort({ order: 1, date: 1 }).lean();
        const formattedEvents = events.map(e => ({
            ...e,
            eventDate: e.date ? new Date(e.date).toISOString().substring(0, 10) : ''
        }));
        res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.set('Pragma', 'no-cache');
        res.set('Expires', '0');
        res.json(formattedEvents);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Get single event
// @route   GET /api/events/:id
// @access  Public
const getEventById = async (req, res) => {
    try {
        const { id } = req.params;
        let event;

        // Check if ID is a valid MongoDB ObjectId
        if (id.match(/^[0-9a-fA-F]{24}$/)) {
            event = await Event.findById(id).lean();
        }
        if (!event) {
            // Otherwise search by slug or eventId
            event = await Event.findOne({
                $or: [{ slug: id }, { eventId: id }]
            }).lean();
        }

        if (event) {
            res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.set('Pragma', 'no-cache');
            res.set('Expires', '0');
            res.json({
                ...event,
                eventDate: event.date ? new Date(event.date).toISOString().substring(0, 10) : ''
            });
        } else {
            res.status(404).json({ message: 'Event not found' });
        }
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Create an event
// @route   POST /api/events
// @access  Private/Admin
const createEvent = async (req, res) => {
    try {
        const {
            eventId, title, shortDescription, description, category, subCategory, subSubCategory, eventType, club, department,
            date, venue, image, pptTemplateUrl, registrationFee,
            coordinators, facultyCoordinators, studentCoordinators,
            artistName, timings, prize, rules, rounds,
            winnerPrize, runnerPrize, generalPrize, otherPrizes, fromTime, toTime, theme,
            resourcePerson, resourcePersonPosition, resourcePersonCompany,
            gender, teamPrice, order, isActive
        } = req.body;

        const effectiveDepartment = department || subCategory || '';
        const effectiveSubCategory = subCategory || department || '';
        const prizesList = otherPrizes || generalPrize || [];

        const parsedDate = parseDateInput(date) || new Date();

        const event = new Event({
            eventId: eventId || undefined,
            title,
            shortDescription: shortDescription || '',
            description,
            category,
            subCategory: effectiveSubCategory,
            subSubCategory: subSubCategory || '',
            eventType: eventType || 'Normal',
            club,
            theme: theme || [],
            department: effectiveDepartment,
            date: parsedDate,
            venue,
            image,
            pptTemplateUrl,
            registrationFee,
            coordinators,
            facultyCoordinators,
            studentCoordinators,
            artistName,
            timings: timings || (fromTime && toTime ? `${fromTime} - ${toTime}` : ''),
            prize,
            rules,
            rounds,
            winnerPrize,
            runnerPrize,
            generalPrize: prizesList,
            otherPrizes: prizesList,
            fromTime,
            toTime,
            resourcePerson,
            resourcePersonPosition,
            resourcePersonCompany,
            gender,
            teamPrice,
            order: order !== undefined ? Number(order) : 0,
            isActive: isActive !== false,
            createdBy: req.admin?._id
        });

        const createdEvent = await event.save();
        res.status(201).json(createdEvent);
    } catch (error) {
        console.error('Create Event Error:', error);
        res.status(400).json({ message: error.message });
    }
};

// @desc    Update an event
// @route   PUT /api/events/:id
// @access  Private/Admin
const updateEvent = async (req, res) => {
    try {
        const event = await Event.findById(req.params.id);

        if (event) {
            console.log('Update Event Body:', req.body);

            const {
                eventId, title, shortDescription, description, category, subCategory, subSubCategory, eventType, club, department,
                date, venue, image, pptTemplateUrl, registrationFee,
                coordinators, facultyCoordinators, studentCoordinators,
                artistName, timings, prize, rules, rounds,
                winnerPrize, runnerPrize, generalPrize, otherPrizes, fromTime, toTime, theme,
                resourcePerson, resourcePersonPosition, resourcePersonCompany,
                gender, teamPrice, order, isActive
            } = req.body;

            if (eventId !== undefined) event.eventId = eventId;
            event.title = title || event.title;
            if (shortDescription !== undefined) event.shortDescription = shortDescription;
            event.description = description || event.description;
            event.category = category || event.category;
            if (subCategory !== undefined) event.subCategory = subCategory;
            if (subSubCategory !== undefined) event.subSubCategory = subSubCategory;
            if (eventType) event.eventType = eventType;
            event.club = club || event.club;
            event.theme = theme !== undefined ? theme : event.theme;
            event.department = department || subCategory || event.department;
            if (order !== undefined) event.order = Number(order);
            if (isActive !== undefined) event.isActive = Boolean(isActive);
            if (date) {
                event.date = parseDateInput(date);
            }
            event.venue = venue || event.venue;
            event.image = image || event.image;
            event.pptTemplateUrl = pptTemplateUrl !== undefined ? pptTemplateUrl : event.pptTemplateUrl;
            event.registrationFee = registrationFee !== undefined ? registrationFee : event.registrationFee;
            event.coordinators = coordinators || event.coordinators;
            event.facultyCoordinators = facultyCoordinators || event.facultyCoordinators;
            event.studentCoordinators = studentCoordinators || event.studentCoordinators;
            event.artistName = artistName || event.artistName;
            event.timings = timings || event.timings;
            event.prize = prize || event.prize;
            event.rules = rules || event.rules;
            event.rounds = rounds || event.rounds;
            event.winnerPrize = winnerPrize || event.winnerPrize;
            event.runnerPrize = runnerPrize || event.runnerPrize;
            
            const prizesList = otherPrizes !== undefined ? otherPrizes : generalPrize;
            if (prizesList !== undefined) {
                event.generalPrize = prizesList;
                event.otherPrizes = prizesList;
            }
            
            event.fromTime = fromTime || event.fromTime;
            event.toTime = toTime || event.toTime;
            event.resourcePerson = resourcePerson || event.resourcePerson;
            event.resourcePersonPosition = resourcePersonPosition || event.resourcePersonPosition;
            event.resourcePersonCompany = resourcePersonCompany || event.resourcePersonCompany;
            event.gender = gender || event.gender;
            event.teamPrice = teamPrice !== undefined ? teamPrice : event.teamPrice;
            event.version = (event.version || 1) + 1;

            const updatedEvent = await event.save();
            res.json(updatedEvent);
        } else {
            res.status(404).json({ message: 'Event not found' });
        }
    } catch (error) {
        console.error('Update Event Error:', error);
        res.status(400).json({ message: error.message });
    }
};

// @desc    Delete an event
// @route   DELETE /api/events/:id
// @access  Private/Admin
const deleteEvent = async (req, res) => {
    try {
        const event = await Event.findById(req.params.id);

        if (event) {
            await event.deleteOne();
            res.json({ message: 'Event removed' });
        } else {
            res.status(404).json({ message: 'Event not found' });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: error.message });
    }
};

module.exports = {
    getEvents,
    getEventById,
    createEvent,
    updateEvent,
    deleteEvent
};
