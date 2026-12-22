const { request, app, connect, resetDb, disconnect, makeUser, makeEvent, auth } = require('./helpers');
const User = require('../models/User');

let core;
let otherCore;
let vol;
let plain;
let event;

beforeAll(async () => {
  await connect();
  await resetDb();
  [core, otherCore, vol, plain] = [await makeUser('core'), await makeUser('core'), await makeUser('volunteer'), await makeUser()];
  event = await makeEvent(core, { capacity: 5 });
});
afterAll(disconnect);

const apply = (user, id = event._id) => request(app).post(`/api/events/${id}/volunteer`).set(auth(user)).send({});
const list = (user, id = event._id) => request(app).get(`/api/events/${id}/registrations`).set(auth(user));
const review = (user, target, status) =>
  request(app).patch(`/api/events/${event._id}/registrations/${target.id}/review`).set(auth(user)).send({ status });
const attendance = (user, target, attended) =>
  request(app).patch(`/api/events/${event._id}/registrations/${target.id}/attendance`).set(auth(user)).send({ attended });

describe('volunteer applications', () => {
  it('is only open to users with the volunteer role', async () => {
    expect((await apply(plain)).status).toBe(403);
  });

  it('creates a pending application that does not use a seat', async () => {
    expect((await apply(vol)).status).toBe(201);
    const ev = (await request(app).get(`/api/events/${event._id}`).set(auth(vol))).body;
    expect(ev.seatsLeft).toBe(5);
    expect(ev.myRegistrationType).toBe('volunteer');
    expect(ev.myRegistrationStatus).toBe('pending');
  });

  it('rejects a duplicate application', async () => {
    expect((await apply(vol)).status).toBe(400);
  });

  it('keeps the registration list private to the organiser', async () => {
    expect((await list(vol)).status).toBe(403);
    expect((await list(otherCore)).status).toBe(403);
    const res = await list(core);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).toContain(vol.email);
  });
});

describe('review and attendance', () => {
  it('only the organiser can review, and only confirmed/rejected are accepted', async () => {
    expect((await review(otherCore, vol, 'confirmed')).status).toBe(403);
    expect((await review(core, vol, 'maybe')).status).toBe(400);
    expect((await review(core, vol, 'confirmed')).status).toBe(200);
  });

  it('cannot review the same application twice', async () => {
    expect((await review(core, vol, 'rejected')).status).toBe(404);
  });

  it('marks attendance for the organiser only', async () => {
    expect((await attendance(vol, vol, true)).status).toBe(403);
    expect((await attendance(otherCore, vol, true)).status).toBe(403);
    const ok = await attendance(core, vol, true);
    expect(ok.status).toBe(200);
    expect(ok.body.attended).toBe(true);
  });

  it('refuses attendance for someone who is not registered', async () => {
    expect((await attendance(core, plain, true)).status).toBe(404);
  });
});

describe('CSV export', () => {
  it('is organiser-only and neutralises spreadsheet formulas', async () => {
    const evil = await makeUser();
    await User.updateOne({ _id: evil.id }, { name: '=HYPERLINK("http://x")' });
    const ev = await makeEvent(core, { title: 'CSV event' });
    await request(app).post(`/api/events/join/${ev._id}`).set(auth(evil));

    expect((await request(app).get(`/api/events/${ev._id}/attendees.csv`).set(auth(otherCore))).status).toBe(403);
    const res = await request(app).get(`/api/events/${ev._id}/attendees.csv`).set(auth(core));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/csv/);
    expect(res.text).toContain(evil.email);
    expect(res.text).not.toMatch(/(^|,)"?=/m);
  });
});
