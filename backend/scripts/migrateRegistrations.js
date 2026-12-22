// One-time migration from the old Event.participants array to the Registration collection.
// Also gives old events a capacity, seat count, status and a valid category.
// Safe to run more than once. Run with: npm run migrate:registrations
const mongoose = require('mongoose');
const { mongoUri } = require('../config/env');
const Registration = require('../models/Registration');
const User = require('../models/User');
const { EVENT_CATEGORIES } = require('../utils/constants');

const run = async () => {
  await mongoose.connect(mongoUri);
  const events = mongoose.connection.collection('events');
  const all = await events.find({}).toArray();

  let regCount = 0;
  for (const ev of all) {
    const oldParticipants = Array.isArray(ev.participants) ? ev.participants : [];
    let seats = 0;

    for (const userId of oldParticipants) {
      const user = await User.findById(userId).select('role').lean();
      if (!user) continue;
      const type = user.role === 'participant' ? 'participant' : 'volunteer';
      const result = await Registration.updateOne(
        { event: ev._id, user: userId },
        { $setOnInsert: { type, status: 'confirmed', attended: false } },
        { upsert: true }
      );
      if (result.upsertedCount) regCount += 1;
    }

    seats = await Registration.countDocuments({
      event: ev._id,
      status: 'confirmed',
      type: 'participant',
    });

    const category = EVENT_CATEGORIES.includes(ev.category) ? ev.category : 'Other';
    const capacity = Math.max(ev.capacity || 100, seats, 1);

    await events.updateOne(
      { _id: ev._id },
      {
        $set: { seatsTaken: seats, capacity, category, status: ev.status || 'published' },
        $unset: { participants: '' },
      }
    );
  }

  console.log(`Migrated ${all.length} events and created ${regCount} registrations.`);
  await mongoose.disconnect();
};

run().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
