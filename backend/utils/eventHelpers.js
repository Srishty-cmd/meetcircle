const Registration = require('../models/Registration');

// The creator of an event, or an admin, may manage it.
const canManage = (user, event) =>
  Boolean(user) && (user.role === 'admin' || String(event.createdBy?._id || event.createdBy) === String(user._id));

// Adds registrant info to plain event objects:
//   participants: users with a confirmed registration (kept for the existing screens)
//   seatsLeft, myRegistrationStatus
const attachRegistrants = async (events, currentUser) => {
  if (events.length === 0) return events;
  const ids = events.map((e) => e._id);

  const regs = await Registration.find({ event: { $in: ids }, status: { $in: ['confirmed', 'pending'] } })
    .populate('user', 'name email role')
    .lean();

  const byEvent = new Map();
  const pending = new Map();
  regs.forEach((r) => {
    if (!r.user) return;
    const key = String(r.event);
    if (r.status === 'pending') {
      pending.set(key, (pending.get(key) || 0) + 1);
      return;
    }
    if (!byEvent.has(key)) byEvent.set(key, []);
    byEvent.get(key).push({ ...r.user, registrationType: r.type, attended: r.attended });
  });

  let mine = new Map();
  if (currentUser) {
    const myRegs = await Registration.find({ event: { $in: ids }, user: currentUser._id }).lean();
    mine = new Map(myRegs.map((r) => [String(r.event), r]));
  }

  return events.map((e) => ({
    ...e,
    participants: byEvent.get(String(e._id)) || [],
    seatsLeft: Math.max(0, e.capacity - e.seatsTaken),
    pendingVolunteers: pending.get(String(e._id)) || 0,
    myRegistrationStatus: mine.get(String(e._id))?.status || null,
    myRegistrationType: mine.get(String(e._id))?.type || null,
  }));
};

module.exports = { canManage, attachRegistrants };
