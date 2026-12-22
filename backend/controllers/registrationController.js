const Event = require('../models/Event');
const Registration = require('../models/Registration');
const asyncHandler = require('../utils/asyncHandler');
const { canManage } = require('../utils/eventHelpers');
const groups = require('../utils/groupService');
const { notify } = require('../utils/notify');

const DAY_MS = 24 * 60 * 60 * 1000;

// Loads the event and checks that the caller may manage it (creator or admin).
const loadManagedEvent = async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) {
    res.status(404).json({ message: 'Event not found' });
    return null;
  }
  if (!canManage(req.user, event)) {
    res.status(403).json({ message: 'Only the event creator or an admin can do that' });
    return null;
  }
  return event;
};

// POST /api/events/:id/volunteer  (volunteers only) - creates a pending application.
// Volunteer applications never use a participant seat.
const applyVolunteer = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id).lean();
  if (!event) return res.status(404).json({ message: 'Event not found' });
  if (event.status !== 'published') {
    return res.status(400).json({ message: 'Applications are closed for this event' });
  }
  if (event.date < new Date(Date.now() - DAY_MS)) {
    return res.status(400).json({ message: 'This event has already happened' });
  }

  const existing = await Registration.findOne({ event: event._id, user: req.user._id });
  if (existing && ['confirmed', 'pending'].includes(existing.status)) {
    return res.status(400).json({
      message:
        existing.status === 'pending'
          ? 'Your volunteer application is already pending'
          : 'You are already registered for this event',
    });
  }

  try {
    if (existing) {
      const revived = await Registration.findOneAndUpdate(
        { _id: existing._id, status: { $in: ['cancelled', 'rejected'] } },
        { status: 'pending', type: 'volunteer', attended: false }
      );
      if (!revived) throw Object.assign(new Error('dup'), { code: 11000 });
    } else {
      await Registration.create({
        event: event._id,
        user: req.user._id,
        type: 'volunteer',
        status: 'pending',
      });
    }
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: 'You already have a registration for this event' });
    }
    throw err;
  }

  await notify(event.createdBy, `${req.user.name} applied to volunteer for "${event.title}".`, event._id);
  res.status(201).json({ message: 'Application sent. The organiser will review it.' });
});

// GET /api/events/:id/registrations?type=&status=  (event manager)
const listRegistrations = asyncHandler(async (req, res) => {
  const event = await loadManagedEvent(req, res);
  if (!event) return;

  const filter = { event: event._id };
  if (['participant', 'volunteer'].includes(req.query.type)) filter.type = req.query.type;
  if (['pending', 'confirmed', 'rejected', 'cancelled'].includes(req.query.status)) {
    filter.status = req.query.status;
  }

  const regs = await Registration.find(filter)
    .populate('user', 'name email role')
    .sort({ createdAt: 1 })
    .lean();

  res.status(200).json(regs.filter((r) => r.user));
});

// PATCH /api/events/:id/registrations/:userId/review  body: { status: 'confirmed' | 'rejected' }
// Only pending volunteer applications can be reviewed.
const reviewVolunteer = asyncHandler(async (req, res) => {
  const event = await loadManagedEvent(req, res);
  if (!event) return;

  const { status } = req.body;
  const reg = await Registration.findOneAndUpdate(
    { event: event._id, user: req.params.userId, type: 'volunteer', status: 'pending' },
    { status }
  );
  if (!reg) {
    return res.status(404).json({ message: 'No pending volunteer application found for that user' });
  }

  if (status === 'confirmed') await groups.addMemberToEventGroup(event, req.params.userId);
  await notify(
    req.params.userId,
    status === 'confirmed'
      ? `You were approved as a volunteer for "${event.title}".`
      : `Your volunteer application for "${event.title}" was not accepted.`,
    event._id
  );

  res.status(200).json({ message: status === 'confirmed' ? 'Volunteer approved' : 'Application rejected' });
});

// PATCH /api/events/:id/registrations/:userId/attendance  body: { attended: boolean }
const markAttendance = asyncHandler(async (req, res) => {
  const event = await loadManagedEvent(req, res);
  if (!event) return;

  const reg = await Registration.findOneAndUpdate(
    { event: event._id, user: req.params.userId, status: 'confirmed' },
    { attended: req.body.attended }
  );
  if (!reg) return res.status(404).json({ message: 'No confirmed registration found for that user' });

  res.status(200).json({ message: 'Attendance updated', attended: req.body.attended });
});

// Spreadsheet programs run text starting with = + - @ as a formula, so neutralise it.
const csvCell = (value) => {
  let text = value === undefined || value === null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

// GET /api/events/:id/attendees.csv  (event manager)
const exportCsv = asyncHandler(async (req, res) => {
  const event = await loadManagedEvent(req, res);
  if (!event) return;

  const regs = await Registration.find({ event: event._id, status: { $in: ['confirmed', 'pending'] } })
    .populate('user', 'name email role')
    .sort({ type: 1, createdAt: 1 })
    .lean();

  const header = ['Name', 'Email', 'Account role', 'Registered as', 'Status', 'Attended', 'Registered on'];
  const rows = regs
    .filter((r) => r.user)
    .map((r) => [
      r.user.name,
      r.user.email,
      r.user.role,
      r.type,
      r.status,
      r.attended ? 'Yes' : 'No',
      r.createdAt.toISOString().slice(0, 10),
    ]);

  const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  const safeName = event.title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 40) || 'event';

  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${safeName}-attendees.csv"`);
  res.status(200).send(`\uFEFF${csv}`);
});

module.exports = { applyVolunteer, listRegistrations, reviewVolunteer, markAttendance, exportCsv };
