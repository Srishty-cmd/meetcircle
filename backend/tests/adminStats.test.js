const { request, app, connect, resetDb, disconnect, makeUser, makeEvent, auth } = require('./helpers');

let admin;
let core;
let otherCore;
let vol;
let alice;

beforeAll(async () => {
  await connect();
  await resetDb();
  [admin, core, otherCore, vol, alice] = [
    await makeUser('admin'),
    await makeUser('core'),
    await makeUser('core'),
    await makeUser('volunteer'),
    await makeUser(),
  ];
});
afterAll(disconnect);

const stats = (user) => request(app).get('/api/admin/stats').set(auth(user));

describe('admin stats', () => {
  it('is for admins only', async () => {
    expect((await request(app).get('/api/admin/stats')).status).toBe(401);
    expect((await stats(core)).status).toBe(403);
    expect((await stats(alice)).status).toBe(403);
  });

  it('starts with zero events and counts users by role', async () => {
    const res = await stats(admin);
    expect(res.status).toBe(200);
    expect(res.body.users).toMatchObject({ admin: 1, core: 2, volunteer: 1, participant: 1, total: 5 });
    expect(res.body.events.total).toBe(0);
    expect(res.body.topOrganisers).toEqual([]);
  });

  it('counts events, seats, registrations and volunteer applications', async () => {
    const one = await makeEvent(core, { title: 'Stats event one', capacity: 10 });
    const two = await makeEvent(core, { title: 'Stats event two', capacity: 5 });
    await makeEvent(otherCore, { title: 'Stats draft', status: 'draft' });
    await request(app).post(`/api/events/join/${one._id}`).set(auth(alice));
    await request(app).post(`/api/events/${two._id}/volunteer`).set(auth(vol)).send({});
    await request(app).put(`/api/events/${two._id}`).set(auth(core)).send({ status: 'cancelled' });

    const s = (await stats(admin)).body;
    expect(s.events).toMatchObject({ published: 1, draft: 1, cancelled: 1, total: 3, upcoming: 1 });
    expect(s.seats).toEqual({ capacity: 10, taken: 1 });
    expect(s.registrations).toMatchObject({ participantsConfirmed: 1, volunteersPending: 1, volunteersConfirmed: 0 });
    expect(s.users.newThisWeek).toBe(5);
  });

  it('lists the busiest organisers first', async () => {
    const { topOrganisers } = (await stats(admin)).body;
    expect(topOrganisers[0]).toMatchObject({ name: core.name, events: 2 });
    expect(topOrganisers[1]).toMatchObject({ name: otherCore.name, events: 1 });
  });
});

describe('dashboard scope', () => {
  it('shows the admin every organiser\u2019s events with the organiser name', async () => {
    const res = await request(app).get('/api/events/managed').set(auth(admin));
    expect(res.body).toHaveLength(3);
    expect(res.body.every((e) => e.createdBy.name)).toBe(true);
  });
});
