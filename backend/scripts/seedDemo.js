// Fills the database with demo users and events so the app looks alive for a viva or screenshots.
//   npm run seed:demo            add demo data (safe to repeat, nothing is duplicated)
//   npm run seed:demo -- --reset remove ONLY the demo data first, then add it again
// Demo accounts all use the @demo.meetcircle.local domain and the password below.
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { mongoUri, nodeEnv } = require('../config/env');
const User = require('../models/User');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Group = require('../models/Group');
const Message = require('../models/Message');
const { ensureGroupForEvent } = require('../utils/groupService');

const DOMAIN = '@demo.meetcircle.local';
const PASSWORD = 'Demo@12345';
const DEMO_USERS = [
  { name: 'Demo Core', key: 'core', role: 'core' },
  { name: 'Demo Volunteer', key: 'volunteer', role: 'volunteer' },
  { name: 'Asha Participant', key: 'asha', role: 'participant' },
  { name: 'Ravi Participant', key: 'ravi', role: 'participant' },
  { name: 'Meera Participant', key: 'meera', role: 'participant' },
];
const daysFromNow = (n) => new Date(Date.now() + n * 864e5);
const DEMO_EVENTS = [
  { title: 'Intro to Web Development', category: 'Workshop', capacity: 30, days: 7, location: 'Lab 2', description: 'A hands-on beginner workshop covering HTML, CSS and JavaScript.' },
  { title: 'Campus Hack Night', category: 'Tech', capacity: 3, days: 14, location: 'Innovation Hub', description: 'Overnight build session. Small group, so seats go fast.' },
  { title: 'Community Clean-up Drive', category: 'Community', capacity: 50, days: 21, location: 'City Park', description: 'Join us to clean up the park. Volunteers welcome.' },
  { title: 'Cultural Evening', category: 'Cultural', capacity: 100, days: 30, location: 'Main Auditorium', description: 'Music, dance and food from across the campus.' },
];

const run = async () => {
  if (nodeEnv === 'production') {
    console.error('Refusing to seed demo data in production.');
    process.exit(1);
  }
  await mongoose.connect(mongoUri);

  const demoUsers = await User.find({ email: { $regex: `${DOMAIN.replace('.', '\\.')}$` } }).select('_id');
  const demoIds = demoUsers.map((u) => u._id);

  if (process.argv.includes('--reset')) {
    const demoEvents = await Event.find({ createdBy: { $in: demoIds } }).select('_id');
    const eventIds = demoEvents.map((e) => e._id);
    const groups = await Group.find({ event: { $in: eventIds } }).select('_id');
    await Message.deleteMany({ groupId: { $in: groups.map((g) => g._id) } });
    await Group.deleteMany({ event: { $in: eventIds } });
    await Registration.deleteMany({ $or: [{ event: { $in: eventIds } }, { user: { $in: demoIds } }] });
    await Event.deleteMany({ _id: { $in: eventIds } });
    await User.deleteMany({ _id: { $in: demoIds } });
    console.log('Removed existing demo data.');
  }

  const hash = await bcrypt.hash(PASSWORD, 10);
  const users = {};
  for (const u of DEMO_USERS) {
    const email = `${u.key}${DOMAIN}`;
    users[u.key] =
      (await User.findOne({ email })) || (await User.create({ name: u.name, email, password: hash, role: u.role }));
  }

  const events = [];
  for (const e of DEMO_EVENTS) {
    let event = await Event.findOne({ title: e.title, createdBy: users.core._id });
    if (!event) {
      event = await Event.create({
        title: e.title,
        description: e.description,
        date: daysFromNow(e.days),
        location: e.location,
        category: e.category,
        capacity: e.capacity,
        status: 'published',
        createdBy: users.core._id,
      });
    }
    await ensureGroupForEvent(event);
    events.push(event);
  }

  // Participants join the first two events; the volunteer applies to the clean-up drive.
  const join = async (event, user, extra = {}) => {
    const created = await Registration.updateOne(
      { event: event._id, user: user._id },
      { $setOnInsert: { type: 'participant', status: 'confirmed', ...extra } },
      { upsert: true }
    );
    if (created.upsertedCount) {
      if ((extra.type || 'participant') === 'participant') await Event.updateOne({ _id: event._id }, { $inc: { seatsTaken: 1 } });
      if ((extra.status || 'confirmed') === 'confirmed') {
        await Group.updateOne({ event: event._id }, { $addToSet: { members: user._id } });
      }
    }
  };
  for (const key of ['asha', 'ravi', 'meera']) await join(events[1], users[key]);
  for (const key of ['asha', 'ravi']) await join(events[0], users[key]);
  await join(events[2], users.volunteer, { type: 'volunteer', status: 'pending' });

  console.log(`Demo data ready: ${DEMO_USERS.length} users, ${events.length} events.`);
  console.log(`Log in with any of: ${DEMO_USERS.map((u) => `${u.key}${DOMAIN}`).join(', ')}`);
  console.log(`Password for all demo accounts: ${PASSWORD}`);
  await mongoose.disconnect();
};

run().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
