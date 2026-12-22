const mongoose = require('mongoose');
const request = require('supertest');
const { app, server, io } = require('../app');
const User = require('../models/User');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Group = require('../models/Group');
const Message = require('../models/Message');
const EventPrep = require('../models/EventPrep');
const Notification = require('../models/Notification');

const PASSWORD = 'Passw0rd!';
let counter = 0;

const connect = async () => {
  // Jest cannot run the driver's dynamic import('os'), so the os module is handed over directly.
  await mongoose.connect(process.env.MONGO_URI, { runtimeAdapters: { os: require('os') } });
};

// Empties the test database and rebuilds the unique indexes the app relies on.
const resetDb = async () => {
  if (!/test$/.test(mongoose.connection.name)) throw new Error('Refusing to reset a non-test database');
  await mongoose.connection.dropDatabase();
  await Promise.all([User, Event, Registration, Group, Message, EventPrep, Notification].map((m) => m.syncIndexes()));
};

const disconnect = async () => {
  io.close();
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
};

// Registers through the real API, then sets the role directly (role changes are tested separately).
const makeUser = async (role = 'participant') => {
  counter += 1;
  const email = `user${counter}@test.local`;
  const name = `${role}${counter}`;
  const reg = await request(app).post('/api/auth/register').send({ name, email, password: PASSWORD });
  if (role !== 'participant') await User.updateOne({ email }, { role });
  const login = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
  return { id: reg.body.user.id, name, email, token: login.body.token };
};

const auth = (user) => ({ Authorization: `Bearer ${user.token}` });

const futureDate = (days = 5) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);

const makeEvent = async (owner, overrides = {}) => {
  const res = await request(app)
    .post('/api/events/create')
    .set(auth(owner))
    .send({ title: 'Test Event', description: 'About it', date: futureDate(), location: 'Hall', category: 'Tech', capacity: 10, ...overrides });
  if (res.status !== 201) throw new Error(`makeEvent failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};

module.exports = { app, server, io, request, connect, resetDb, disconnect, makeUser, makeEvent, auth, futureDate, PASSWORD };
