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

  const regs = await Registration.find({ event: { $in: ids }, status: 'confirmed' })
    .populate('user', 'name email role')
    .lean();

  const byEvent = new Map();
  regs.forEach((r) => {
    if (!r.user) return;
    const key = String(r.event);
    if (!byEvent.has(key)) byEvent.set(key, []);
    byEvent.get(key).push({ ...r.user, registrationType: r.type, attended: r.attended });
  });

  let mine = new Map();
  if (currentUser) {
    const myRegs = await Registration.find({ event: { $in: ids }, user: currentUser._id }).lean();
    mine = new Map(myRegs.map((r) => [String(r.event), r.status]));
  }

  return events.map((e) => ({
    ...e,
    participants: byEvent.get(String(e._id)) || [],
    seatsLeft: Math.max(0, e.capacity - e.seatsTaken),
    myRegistrationStatus: mine.get(String(e._id)) || null,
  }));
};

module.exports = { canManage, attachRegistrants };
