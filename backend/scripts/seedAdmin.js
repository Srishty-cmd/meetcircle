// Creates (or promotes) the admin account from ADMIN_EMAIL / ADMIN_PASSWORD in .env.
// Run once with: npm run seed:admin
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { mongoUri } = require('../config/env');
const User = require('../models/User');

const run = async () => {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';

  if (!email || !password) {
    console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env first.');
    process.exit(1);
  }

  await mongoose.connect(mongoUri);

  const existing = await User.findOne({ email });
  if (existing) {
    existing.role = 'admin';
    await existing.save();
    console.log(`Existing user ${email} is now an admin.`);
  } else {
    await User.create({
      name: 'Administrator',
      email,
      password: await bcrypt.hash(password, 10),
      role: 'admin',
    });
    console.log(`Admin account created for ${email}.`);
  }

  await mongoose.disconnect();
};

run().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
