const mongoose = require('mongoose');
const User = require('../models/User');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const asyncHandler = require('../utils/asyncHandler');

const ROLES = ['participant', 'volunteer', 'core', 'admin'];

const listUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role && ROLES.includes(req.query.role)) filter.role = req.query.role;
  if (req.query.search) {
    const term = String(req.query.search).slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ name: new RegExp(term, 'i') }, { email: new RegExp(term, 'i') }];
  }

  const users = await User.find(filter).select('-password').sort({ createdAt: -1 });
  res.status(200).json(users);
});

const updateUserRole = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { role } = req.body;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: 'Invalid user id' });
  }
  if (!ROLES.includes(role)) {
    return res.status(400).json({ message: `Role must be one of: ${ROLES.join(', ')}` });
  }
  if (String(req.user._id) === id) {
    return res.status(400).json({ message: 'You cannot change your own role' });
  }

  const user = await User.findById(id);
  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }

  user.role = role;
  await user.save();

  res.status(200).json({
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
  });
});

// GET /api/admin/stats  - numbers for the admin dashboard.
const getStats = asyncHandler(async (req, res) => {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [roleRows, statusRows, seatRows, regRows, upcoming, newUsers, organiserRows] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Event.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Event.aggregate([
      { $match: { status: 'published' } },
      { $group: { _id: null, capacity: { $sum: '$capacity' }, taken: { $sum: '$seatsTaken' } } },
    ]),
    Registration.aggregate([{ $group: { _id: { type: '$type', status: '$status' }, count: { $sum: 1 } } }]),
    Event.countDocuments({ status: 'published', date: { $gte: now } }),
    User.countDocuments({ createdAt: { $gte: weekAgo } }),
    Event.aggregate([
      { $group: { _id: '$createdBy', events: { $sum: 1 }, seatsTaken: { $sum: '$seatsTaken' } } },
      { $sort: { events: -1, seatsTaken: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
      { $unwind: '$user' },
      { $project: { _id: 0, id: '$_id', name: '$user.name', events: 1, seatsTaken: 1 } },
    ]),
  ]);

  const users = { participant: 0, volunteer: 0, core: 0, admin: 0 };
  roleRows.forEach((r) => { users[r._id] = r.count; });
  const events = { draft: 0, published: 0, completed: 0, cancelled: 0 };
  statusRows.forEach((r) => { events[r._id] = r.count; });
  const count = (type, status) => regRows.find((r) => r._id.type === type && r._id.status === status)?.count || 0;
  const seats = seatRows[0] || { capacity: 0, taken: 0 };

  res.status(200).json({
    users: { ...users, total: Object.values(users).reduce((a, b) => a + b, 0), newThisWeek: newUsers },
    events: { ...events, total: Object.values(events).reduce((a, b) => a + b, 0), upcoming },
    seats: { capacity: seats.capacity, taken: seats.taken },
    registrations: {
      participantsConfirmed: count('participant', 'confirmed'),
      volunteersConfirmed: count('volunteer', 'confirmed'),
      volunteersPending: count('volunteer', 'pending'),
    },
    topOrganisers: organiserRows,
  });
});

module.exports = { listUsers, updateUserRole, getStats };
