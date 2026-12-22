// Creates a chat group for every event and adds the confirmed registrants as members.
// Safe to run more than once. Run with: npm run sync:groups
const mongoose = require('mongoose');
const { mongoUri } = require('../config/env');
const Event = require('../models/Event');
const Group = require('../models/Group');
const Registration = require('../models/Registration');
const { ensureGroupForEvent } = require('../utils/groupService');

const run = async () => {
  await mongoose.connect(mongoUri);
  const events = await Event.find({}).lean();
  for (const event of events) {
    const group = await ensureGroupForEvent(event);
    const regs = await Registration.find({ event: event._id, status: 'confirmed' }).select('user').lean();
    await Group.updateOne(
      { _id: group._id },
      { $addToSet: { members: { $each: regs.map((r) => r.user) } }, $set: { closed: event.status === 'cancelled' } }
    );
  }
  console.log(`Synced chat groups for ${events.length} events.`);
  await mongoose.disconnect();
};

run().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
