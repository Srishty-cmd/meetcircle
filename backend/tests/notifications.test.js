const { request, app, connect, resetDb, disconnect, makeUser, makeEvent, auth } = require('./helpers');

let core;
let vol;
let alice;
let bob;

const inbox = (user) => request(app).get('/api/notifications').set(auth(user));

beforeAll(async () => {
  await connect();
  await resetDb();
  [core, vol, alice, bob] = [await makeUser('core'), await makeUser('volunteer'), await makeUser(), await makeUser()];
});
afterAll(disconnect);

describe('notifications', () => {
  it('requires a login', async () => {
    expect((await request(app).get('/api/notifications')).status).toBe(401);
  });

  it('tells the organiser about a volunteer application, and the volunteer about the decision', async () => {
    const ev = await makeEvent(core, { title: 'Notify event' });
    await request(app).post(`/api/events/${ev._id}/volunteer`).set(auth(vol)).send({});
    const organiser = (await inbox(core)).body;
    expect(organiser.unread).toBe(1);
    expect(organiser.items[0].message).toMatch(/applied to volunteer/);

    await request(app).patch(`/api/events/${ev._id}/registrations/${vol.id}/review`).set(auth(core)).send({ status: 'confirmed' });
    expect((await inbox(vol)).body.items[0].message).toMatch(/approved/);
  });

  it('tells registered people when an event is cancelled, but not outsiders', async () => {
    const ev = await makeEvent(core, { title: 'Doomed event' });
    await request(app).post(`/api/events/join/${ev._id}`).set(auth(alice));
    await request(app).put(`/api/events/${ev._id}`).set(auth(core)).send({ status: 'cancelled' });
    expect((await inbox(alice)).body.items[0].message).toMatch(/Doomed event.*cancelled/);
    expect((await inbox(bob)).body.items).toHaveLength(0);
  });

  it('tells a participant they were removed', async () => {
    const ev = await makeEvent(core, { title: 'Removal event' });
    await request(app).post(`/api/events/join/${ev._id}`).set(auth(bob));
    await request(app).delete(`/api/events/${ev._id}/participants/${bob.id}`).set(auth(core));
    expect((await inbox(bob)).body.items[0].message).toMatch(/removed/);
  });

  it('marks notifications read, and only your own', async () => {
    const before = (await inbox(alice)).body;
    expect(before.unread).toBeGreaterThan(0);
    const id = before.items[0]._id;
    expect((await request(app).patch(`/api/notifications/${id}/read`).set(auth(bob))).status).toBe(404);
    expect((await request(app).patch(`/api/notifications/${id}/read`).set(auth(alice))).status).toBe(200);
    expect((await request(app).patch('/api/notifications/read-all').set(auth(alice))).status).toBe(200);
    expect((await inbox(alice)).body.unread).toBe(0);
    expect((await request(app).patch('/api/notifications/bad/read').set(auth(alice))).status).toBe(400);
  });
});

describe('calendar download', () => {
  it('returns a valid .ics file for a published event, with special characters escaped', async () => {
    const ev = await makeEvent(core, { title: 'Party, games; music', location: 'Hall A' });
    const res = await request(app).get(`/api/events/${ev._id}/calendar.ics`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/calendar/);
    expect(res.text).toContain('BEGIN:VCALENDAR');
    expect(res.text).toContain('SUMMARY:Party\\, games\\; music');
    expect(res.text).toMatch(/DTSTART:\d{8}T\d{6}Z/);
    expect(res.text).toContain('END:VCALENDAR');
  });

  it('hides drafts and rejects bad ids', async () => {
    const draft = await makeEvent(core, { title: 'Hidden draft', status: 'draft' });
    expect((await request(app).get(`/api/events/${draft._id}/calendar.ics`)).status).toBe(404);
    expect((await request(app).get('/api/events/nope/calendar.ics')).status).toBe(400);
  });
});
