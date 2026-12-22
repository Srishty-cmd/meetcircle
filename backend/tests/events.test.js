const { request, app, connect, resetDb, disconnect, makeUser, makeEvent, auth, futureDate } = require('./helpers');

let admin;
let core;
let otherCore;
let alice;
let bob;

beforeAll(async () => {
  await connect();
  await resetDb();
  [admin, core, otherCore, alice, bob] = [
    await makeUser('admin'),
    await makeUser('core'),
    await makeUser('core'),
    await makeUser(),
    await makeUser(),
  ];
});
afterAll(disconnect);

const join = (user, id) => request(app).post(`/api/events/join/${id}`).set(auth(user));
const getEvent = (id, user) => request(app).get(`/api/events/${id}`).set(user ? auth(user) : {});

describe('creating events', () => {
  it('is limited to core and admin', async () => {
    const res = await request(app).post('/api/events/create').set(auth(alice)).send({ title: 'Nope', description: 'd', date: futureDate(), location: 'x', category: 'Tech' });
    expect(res.status).toBe(403);
  });

  it('creates an event with seats and a status', async () => {
    const ev = await makeEvent(core, { capacity: 4 });
    expect(ev).toMatchObject({ capacity: 4, seatsLeft: 4, status: 'published' });
  });

  it.each([
    ['a past date', { date: '2020-01-01' }],
    ['an unknown category', { category: 'Nonsense' }],
    ['a short title', { title: 'ab' }],
    ['zero capacity', { capacity: 0 }],
    ['an end date before the start', { endDate: '2020-01-01' }],
  ])('rejects %s', async (_label, patch) => {
    const res = await request(app).post('/api/events/create').set(auth(core))
      .send({ title: 'Valid title', description: 'd', date: futureDate(), location: 'x', category: 'Tech', ...patch });
    expect(res.status).toBe(400);
  });
});

describe('joining and leaving', () => {
  it('takes a seat, rejects a double join, and frees the seat on leave', async () => {
    const ev = await makeEvent(core, { capacity: 3 });
    expect((await join(alice, ev._id)).status).toBe(200);
    expect((await join(alice, ev._id)).status).toBe(400);
    expect((await getEvent(ev._id, alice)).body).toMatchObject({ seatsLeft: 2, myRegistrationStatus: 'confirmed' });

    expect((await request(app).delete(`/api/events/${ev._id}/registration`).set(auth(alice))).status).toBe(200);
    expect((await getEvent(ev._id)).body.seatsLeft).toBe(3);
    expect((await join(alice, ev._id)).status).toBe(200); // can rejoin
  });

  it('refuses to join a full event', async () => {
    const ev = await makeEvent(core, { capacity: 1 });
    expect((await join(alice, ev._id)).status).toBe(200);
    const res = await join(bob, ev._id);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/full/i);
  });

  it('never oversells the last seat under simultaneous requests', async () => {
    const ev = await makeEvent(core, { capacity: 1 });
    const crowd = await Promise.all([makeUser(), makeUser(), makeUser(), makeUser(), makeUser()]);
    const results = await Promise.all(crowd.map((u) => join(u, ev._id)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    const after = (await getEvent(ev._id)).body;
    expect(after.seatsLeft).toBe(0);
    expect(after.participants).toHaveLength(1);
  });

  it('counts a user once when they click twice at the same time', async () => {
    const ev = await makeEvent(core, { capacity: 10 });
    const user = await makeUser();
    const results = await Promise.all([1, 2, 3, 4].map(() => join(user, ev._id)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect((await getEvent(ev._id)).body.seatsLeft).toBe(9);
  });

  it('closes registration when the event is cancelled', async () => {
    const ev = await makeEvent(core);
    await request(app).put(`/api/events/${ev._id}`).set(auth(core)).send({ status: 'cancelled' });
    expect((await join(bob, ev._id)).status).toBe(400);
  });
});

describe('ownership', () => {
  it('lets only the creator or an admin edit', async () => {
    const ev = await makeEvent(core);
    expect((await request(app).put(`/api/events/${ev._id}`).set(auth(otherCore)).send({ title: 'Hijacked' })).status).toBe(403);
    expect((await request(app).put(`/api/events/${ev._id}`).set(auth(core)).send({ title: 'Renamed event' })).status).toBe(200);
    expect((await request(app).put(`/api/events/${ev._id}`).set(auth(admin)).send({ title: 'Admin edit' })).status).toBe(200);
  });

  it('will not shrink capacity below the seats already taken', async () => {
    const ev = await makeEvent(core, { capacity: 5 });
    await join(alice, ev._id);
    await join(bob, ev._id);
    const res = await request(app).put(`/api/events/${ev._id}`).set(auth(core)).send({ capacity: 1 });
    expect(res.status).toBe(400);
  });

  it('lets the creator remove a participant but not another core member', async () => {
    const ev = await makeEvent(core, { capacity: 5 });
    await join(alice, ev._id);
    const denied = await request(app).delete(`/api/events/${ev._id}/participants/${alice.id}`).set(auth(otherCore));
    expect(denied.status).toBe(403);
    const ok = await request(app).delete(`/api/events/${ev._id}/participants/${alice.id}`).set(auth(core));
    expect(ok.status).toBe(200);
    expect(ok.body.seatsLeft).toBe(5);
  });

  it('only lets the creator or an admin delete', async () => {
    const ev = await makeEvent(core);
    expect((await request(app).delete(`/api/events/${ev._id}`).set(auth(otherCore))).status).toBe(403);
    expect((await request(app).delete(`/api/events/${ev._id}`).set(auth(admin))).status).toBe(200);
    expect((await getEvent(ev._id)).status).toBe(404);
  });
});

describe('listing', () => {
  it('hides drafts from the public but shows them to the owner', async () => {
    const draft = await makeEvent(core, { title: 'Secret draft', status: 'draft' });
    const list = await request(app).get('/api/events');
    expect(list.body.some((e) => e._id === draft._id)).toBe(false);
    expect((await getEvent(draft._id)).status).toBe(404);
    expect((await getEvent(draft._id, core)).status).toBe(200);
  });

  it('filters by search text and category, and paginates', async () => {
    await makeEvent(core, { title: 'Quantum workshop', category: 'Workshop' });
    const found = await request(app).get('/api/events').query({ q: 'quantum', category: 'Workshop' });
    expect(found.body).toHaveLength(1);
    const page = await request(app).get('/api/events').query({ limit: 2, page: 1 });
    expect(page.body.length).toBeLessThanOrEqual(2);
    expect(Number(page.headers['x-total-count'])).toBeGreaterThan(2);
  });

  it('returns 400 for a malformed id', async () => {
    expect((await getEvent('not-an-id')).status).toBe(400);
  });

  it('shows core members only their own events on the dashboard, and admins everything', async () => {
    await makeEvent(otherCore, { title: 'Other core event' });
    const mine = await request(app).get('/api/events/managed').set(auth(otherCore));
    expect(mine.body.length).toBeGreaterThan(0);
    expect(mine.body.every((e) => e.createdBy._id === otherCore.id)).toBe(true);
    const all = await request(app).get('/api/events/managed').set(auth(admin));
    expect(all.body.length).toBeGreaterThan(mine.body.length);
    expect((await request(app).get('/api/events/managed').set(auth(alice))).status).toBe(403);
  });
});
