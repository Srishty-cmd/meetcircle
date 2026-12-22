const Event = require('../models/Event');
const Registration = require('../models/Registration');
const asyncHandler = require('../utils/asyncHandler');
const { canManage, attachRegistrants } = require('../utils/eventHelpers');
const groups = require('../utils/groupService');
const { notify } = require('../utils/notify');

const DAY_MS = 24 * 60 * 60 * 1000;

// Status changes an owner is allowed to make.
const NEXT_STATUS = {
  draft: ['published', 'cancelled'],
  published: ['cancelled'],
  completed: [],
  cancelled: [],
};

const escapeRegex = (text) => String(text).slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Published events whose end (or start + 1 day when there is no end) has passed become completed.
const completeFinishedEvents = async () => {
  const now = new Date();
  await Event.updateMany(
    {
      status: 'published',
      $or: [
        { endDate: { $lt: now } },
        { endDate: { $exists: false }, date: { $lt: new Date(now - DAY_MS) } },
        { endDate: null, date: { $lt: new Date(now - DAY_MS) } },
      ],
    },
    { $set: { status: 'completed' } }
  );
};

const populateEvent = (query) => query.populate('createdBy', 'name email role').lean();

const loadOne = async (id, user) => {
  const event = await populateEvent(Event.findById(id));
  if (!event) return null;
  const [withInfo] = await attachRegistrants([event], user);
  return withInfo;
};

const releaseSeat = (eventId) =>
  Event.updateOne({ _id: eventId, seatsTaken: { $gt: 0 } }, { $inc: { seatsTaken: -1 } });

// GET /api/events  (public; ?q=&category=&status=&from=&to=&upcoming=true&page=&limit=)
const getEvents = asyncHandler(async (req, res) => {
  await completeFinishedEvents();

  const { q, category, from, to, upcoming } = req.query;
  const filter = {};

  const status = ['published', 'completed', 'cancelled', 'draft'].includes(req.query.status)
    ? req.query.status
    : 'published';
  filter.status = status;
  if (status === 'draft') {
    // Drafts are visible only to their creator, or to an admin.
    if (!req.user) return res.status(200).json([]);
    if (req.user.role !== 'admin') filter.createdBy = req.user._id;
  }

  if (q) {
    const term = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: term }, { location: term }, { description: term }];
  }
  if (category) filter.category = category;

  const dateFilter = {};
  if (from && !Number.isNaN(Date.parse(from))) dateFilter.$gte = new Date(from);
  if (to && !Number.isNaN(Date.parse(to))) dateFilter.$lte = new Date(to);
  if (upcoming === 'true') dateFilter.$gte = new Date(Date.now() - DAY_MS);
  if (Object.keys(dateFilter).length) filter.date = dateFilter;

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 100);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const total = await Event.countDocuments(filter);

  const events = await populateEvent(
    Event.find(filter)
      .sort(upcoming === 'true' ? { date: 1 } : { createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
  );

  res.set('X-Total-Count', String(total));
  res.set('X-Page', String(page));
  res.set('X-Total-Pages', String(Math.max(1, Math.ceil(total / limit))));
  res.status(200).json(await attachRegistrants(events, req.user));
});

// GET /api/events/:id
const getEventById = asyncHandler(async (req, res) => {
  await completeFinishedEvents();
  const event = await loadOne(req.params.id, req.user);
  if (!event || (event.status === 'draft' && !canManage(req.user, event))) {
    return res.status(404).json({ message: 'Event not found' });
  }
  res.status(200).json(event);
});

const createEvent = asyncHandler(async (req, res) => {
  const { title, description, date, endDate, location, category, capacity, status } = req.body;

  const event = await Event.create({
    title,
    description,
    date,
    endDate: endDate || undefined,
    location,
    category,
    capacity: capacity || 100,
    status: status === 'draft' ? 'draft' : 'published',
    createdBy: req.user._id,
  });

  await groups.ensureGroupForEvent(event);

  res.status(201).json(await loadOne(event._id, req.user));
});

// POST /api/events/join/:eventId  (also POST /api/events/:eventId/register)
const joinEvent = asyncHandler(async (req, res) => {
  const { eventId } = req.params;

  const event = await Event.findById(eventId).lean();
  if (!event) return res.status(404).json({ message: 'Event not found' });
  if (event.status !== 'published') {
    return res.status(400).json({ message: 'Registration is closed for this event' });
  }
  if (event.date < new Date(Date.now() - DAY_MS)) {
    return res.status(400).json({ message: 'This event has already happened' });
  }

  const existing = await Registration.findOne({ event: eventId, user: req.user._id });
  if (existing && ['confirmed', 'pending'].includes(existing.status)) {
    return res.status(400).json({ message: 'You have already joined this event' });
  }

  // Take a seat atomically: the update only matches while a seat is free,
  // so two simultaneous requests can never both take the last seat.
  const claimed = await Event.findOneAndUpdate(
    { _id: eventId, status: 'published', $expr: { $lt: ['$seatsTaken', '$capacity'] } },
    { $inc: { seatsTaken: 1 } }
  );
  if (!claimed) {
    return res.status(400).json({ message: 'This event is full' });
  }

  try {
    if (existing) {
      // Re-joining after leaving (or after being rejected) reuses the old record.
      const revived = await Registration.findOneAndUpdate(
        { _id: existing._id, status: { $in: ['cancelled', 'rejected'] } },
        { status: 'confirmed', type: 'participant', attended: false }
      );
      if (!revived) throw Object.assign(new Error('dup'), { code: 11000 });
    } else {
      await Registration.create({
        event: eventId,
        user: req.user._id,
        type: 'participant',
        status: 'confirmed',
      });
    }
  } catch (err) {
    await releaseSeat(eventId);
    if (err.code === 11000) {
      return res.status(400).json({ message: 'You have already joined this event' });
    }
    throw err;
  }

  await groups.addMemberToEventGroup(event, req.user._id);

  res.status(200).json({ message: 'Joined event successfully' });
});

// DELETE /api/events/:id/registration  (leave an event)
const leaveEvent = asyncHandler(async (req, res) => {
  const reg = await Registration.findOneAndUpdate(
    { event: req.params.id, user: req.user._id, status: { $in: ['confirmed', 'pending'] } },
    { status: 'cancelled' }
  );
  if (!reg) return res.status(404).json({ message: 'You are not registered for this event' });

  if (reg.type === 'participant' && reg.status === 'confirmed') await releaseSeat(req.params.id);
  await groups.removeMemberFromEventGroup(req.params.id, req.user._id);
  res.status(200).json({ message: 'You have left the event' });
});

const getMyEvents = asyncHandler(async (req, res) => {
  await completeFinishedEvents();
  const events = await populateEvent(Event.find({ createdBy: req.user._id }).sort({ createdAt: -1 }));
  res.status(200).json(await attachRegistrants(events, req.user));
});

// Events a core member manages: their own. An admin manages every event.
const getManagedEvents = asyncHandler(async (req, res) => {
  await completeFinishedEvents();
  const filter = req.user.role === 'admin' ? {} : { createdBy: req.user._id };
  const events = await populateEvent(Event.find(filter).sort({ date: -1 }));
  res.status(200).json(await attachRegistrants(events, req.user));
});

const getJoinedEvents = asyncHandler(async (req, res) => {
  await completeFinishedEvents();
  const regs = await Registration.find({ user: req.user._id, status: { $in: ['confirmed', 'pending'] } }).lean();
  const events = await populateEvent(
    Event.find({ _id: { $in: regs.map((r) => r.event) } }).sort({ date: 1 })
  );
  res.status(200).json(await attachRegistrants(events, req.user));
});

const updateEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ message: 'Event not found' });
  if (!canManage(req.user, event)) {
    return res.status(403).json({ message: 'Only the event creator or an admin can edit this event' });
  }
  if (['completed', 'cancelled'].includes(event.status)) {
    return res.status(400).json({ message: `A ${event.status} event cannot be edited` });
  }

  const { title, description, date, endDate, location, category, capacity, status } = req.body;

  if (capacity !== undefined && capacity < event.seatsTaken) {
    return res.status(400).json({
      message: `Capacity cannot be lower than the ${event.seatsTaken} seats already taken`,
    });
  }
  if (status !== undefined && status !== event.status) {
    if (!NEXT_STATUS[event.status].includes(status)) {
      return res.status(400).json({ message: `Cannot change status from ${event.status} to ${status}` });
    }
    event.status = status;
  }

  if (title !== undefined) event.title = title;
  if (description !== undefined) event.description = description;
  if (date !== undefined) event.date = date;
  if (endDate !== undefined) event.endDate = endDate || undefined;
  if (location !== undefined) event.location = location;
  if (category !== undefined) event.category = category;
  if (capacity !== undefined) event.capacity = capacity;

  const wasCancelled = event.isModified('status') && event.status === 'cancelled';
  await event.save();
  if (event.status === 'cancelled') await groups.closeEventGroup(event._id);
  if (wasCancelled) {
    const regs = await Registration.find({ event: event._id, status: { $in: ['confirmed', 'pending'] } }).select('user').lean();
    await notify(regs.map((r) => r.user), `The event "${event.title}" was cancelled.`, event._id);
  }
  res.status(200).json(await loadOne(event._id, req.user));
});

// GET /api/events/:id/calendar.ics  - lets people add a published event to their calendar.
const icsEscape = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const icsDate = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const downloadCalendar = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id).lean();
  if (!event || event.status === 'draft') return res.status(404).json({ message: 'Event not found' });
  const start = new Date(event.date);
  const end = event.endDate ? new Date(event.endDate) : new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MeetCircle//Events//EN',
    'BEGIN:VEVENT',
    `UID:${event._id}@meetcircle`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsEscape(event.title)}`,
    `DESCRIPTION:${icsEscape(event.description)}`,
    `LOCATION:${icsEscape(event.location)}`,
    event.status === 'cancelled' ? 'STATUS:CANCELLED' : 'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  res.set('Content-Type', 'text/calendar; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="event.ics"');
  res.status(200).send(lines.join('\r\n') + '\r\n');
});

const deleteEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) return res.status(404).json({ message: 'Event not found' });
  if (!canManage(req.user, event)) {
    return res.status(403).json({ message: 'Only the event creator or an admin can delete this event' });
  }

  await groups.deleteEventGroup(event._id);
  await Registration.deleteMany({ event: event._id });
  await event.deleteOne();
  res.status(200).json({ message: 'Event deleted successfully' });
});

const removeParticipant = asyncHandler(async (req, res) => {
  const { eventId, participantId } = req.params;

  const event = await Event.findById(eventId);
  if (!event) return res.status(404).json({ message: 'Event not found' });
  if (!canManage(req.user, event)) {
    return res.status(403).json({ message: 'Only the event creator or an admin can manage participants' });
  }

  const reg = await Registration.findOneAndUpdate(
    { event: eventId, user: participantId, status: 'confirmed' },
    { status: 'cancelled' }
  );
  if (reg && reg.type === 'participant') await releaseSeat(eventId);
  if (reg) {
    await groups.removeMemberFromEventGroup(eventId, participantId);
    await notify(participantId, `You were removed from "${event.title}" by the organiser.`, event._id);
  }

  res.status(200).json(await loadOne(eventId, req.user));
});

module.exports = {
  downloadCalendar,
  getEvents,
  getEventById,
  createEvent,
  joinEvent,
  leaveEvent,
  getMyEvents,
  getManagedEvents,
  getJoinedEvents,
  updateEvent,
  deleteEvent,
  removeParticipant,
};
