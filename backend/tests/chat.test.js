const { io: connectClient } = require('socket.io-client');
const { request, app, server, connect, resetDb, disconnect, makeUser, makeEvent, auth } = require('./helpers');

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
let admin;
let core;
let member;
let outsider;
let event;
let group;
let port;
const sockets = [];

const open = (token) =>
  new Promise((resolve, reject) => {
    const s = connectClient(`http://localhost:${port}`, { auth: { token }, transports: ['websocket'], reconnection: false });
    sockets.push(s);
    s.on('connect', () => resolve(s));
    s.on('connect_error', (e) => reject(e));
  });
const emitAck = (s, name, payload) => new Promise((resolve) => s.emit(name, payload, resolve));
const nextMessage = (s) => new Promise((resolve) => s.once('message', resolve));

const groupFor = async (user) => {
  const res = await request(app).get('/api/groups').set(auth(user));
  return res.body.find((g) => String(g.event?._id) === String(event._id));
};

beforeAll(async () => {
  await connect();
  await resetDb();
  await new Promise((resolve) => server.listen(0, resolve));
  port = server.address().port;
  [admin, core, member, outsider] = [await makeUser('admin'), await makeUser('core'), await makeUser(), await makeUser()];
  event = await makeEvent(core);
  await request(app).post(`/api/events/join/${event._id}`).set(auth(member));
  group = await groupFor(member);
});
afterAll(async () => {
  sockets.forEach((s) => s.close());
  await disconnect();
});

describe('group access over REST', () => {
  it('creates one group per event with the right members', async () => {
    expect(group).toBeTruthy();
    expect(group.canModerate).toBe(false);
    expect((await groupFor(core)).canModerate).toBe(true);
  });

  it('hides the group from people who did not join', async () => {
    expect(await groupFor(outsider)).toBeUndefined();
    expect((await request(app).get(`/api/groups/${group._id}/messages`).set(auth(outsider))).status).toBe(403);
  });

  it('requires a login', async () => {
    expect((await request(app).get('/api/groups')).status).toBe(401);
  });
});

describe('realtime chat', () => {
  it('rejects a socket without a valid token', async () => {
    await expect(open('garbage')).rejects.toThrow(/Unauthorized/);
  });

  it('keeps non-members out of the room', async () => {
    const s = await open(outsider.token);
    const res = await emitAck(s, 'joinRoom', group._id);
    expect(res.ok).toBe(false);
  });

  it('refuses to send before joining', async () => {
    const s = await open(member.token);
    const res = await emitAck(s, 'sendMessage', { groupId: group._id, text: 'hi' });
    expect(res.ok).toBe(false);
  });

  it('delivers a message to members with the real sender, and stores it', async () => {
    const a = await open(member.token);
    const b = await open(core.token);
    expect((await emitAck(a, 'joinRoom', group._id)).ok).toBe(true);
    expect((await emitAck(b, 'joinRoom', group._id)).ok).toBe(true);

    const received = nextMessage(b);
    // A forged sender field must be ignored.
    const res = await emitAck(a, 'sendMessage', { groupId: group._id, text: '  hello team  ', sender: outsider.id });
    expect(res.ok).toBe(true);
    const msg = await received;
    expect(msg.text).toBe('hello team');
    expect(msg.sender._id).toBe(member.id);

    const history = await request(app).get(`/api/groups/${group._id}/messages`).set(auth(member));
    expect(history.body.map((m) => m.text)).toContain('hello team');
  });

  it('rejects empty and oversized messages', async () => {
    const a = await open(member.token);
    await emitAck(a, 'joinRoom', group._id);
    expect((await emitAck(a, 'sendMessage', { groupId: group._id, text: '   ' })).ok).toBe(false);
    expect((await emitAck(a, 'sendMessage', { groupId: group._id, text: 'x'.repeat(2001) })).ok).toBe(false);
  });

  it('rate limits a flood', async () => {
    const flooder = await makeUser();
    await request(app).post(`/api/events/join/${event._id}`).set(auth(flooder));
    const s = await open(flooder.token);
    await emitAck(s, 'joinRoom', group._id);
    const results = [];
    for (let i = 0; i < 10; i += 1) results.push(await emitAck(s, 'sendMessage', { groupId: group._id, text: `m${i}` }));
    expect(results.filter((r) => r.ok)).toHaveLength(8);
    expect(results[9].ok).toBe(false);
  });
});

describe('files and moderation', () => {
  let fileMessage;

  it('accepts an image by content and rejects a fake one', async () => {
    const ok = await request(app).post(`/api/groups/${group._id}/messages/upload`).set(auth(member)).attach('file', PNG, 'pic.png');
    expect(ok.status).toBe(201);
    expect(ok.body.fileType).toBe('image');
    fileMessage = ok.body;

    const fake = await request(app).post(`/api/groups/${group._id}/messages/upload`).set(auth(member))
      .attach('file', Buffer.from('<script>alert(1)</script>'), { filename: 'evil.png', contentType: 'image/png' });
    expect(fake.status).toBe(400);
  });

  it('serves the file to members only, and blocks path tricks', async () => {
    expect((await request(app).get(fileMessage.fileUrl).set(auth(member))).status).toBe(200);
    expect((await request(app).get(fileMessage.fileUrl).set(auth(outsider))).status).toBe(403);
    expect((await request(app).get(fileMessage.fileUrl)).status).toBe(401);
    const trick = await request(app).get(`/api/groups/${group._id}/files/..%2F..%2Fpackage.json`).set(auth(member));
    expect(trick.status).toBe(400);
  });

  it('lets only the event owner or an admin delete a message', async () => {
    const url = `/api/groups/${group._id}/messages/${fileMessage._id}`;
    expect((await request(app).delete(url).set(auth(member))).status).toBe(403);
    expect((await request(app).delete(url).set(auth(core))).status).toBe(200);
    expect((await request(app).get(fileMessage.fileUrl).set(auth(member))).status).toBe(404);
    expect((await request(app).delete(url).set(auth(admin))).status).toBe(404);
  });
});

describe('lifecycle', () => {
  it('stops new messages when the event is cancelled', async () => {
    const ev = await makeEvent(core, { title: 'Cancel me' });
    await request(app).post(`/api/events/join/${ev._id}`).set(auth(member));
    const g = (await request(app).get('/api/groups').set(auth(member))).body.find((x) => String(x.event?._id) === ev._id);
    const s = await open(member.token);
    await emitAck(s, 'joinRoom', g._id);
    await request(app).put(`/api/events/${ev._id}`).set(auth(core)).send({ status: 'cancelled' });
    const res = await emitAck(s, 'sendMessage', { groupId: g._id, text: 'anyone there?' });
    expect(res.ok).toBe(false);
    expect(res.message).toMatch(/closed/i);
  });

  it('removes a participant from the chat when they leave the event', async () => {
    const leaver = await makeUser();
    await request(app).post(`/api/events/join/${event._id}`).set(auth(leaver));
    expect(await groupFor(leaver)).toBeTruthy();
    await request(app).delete(`/api/events/${event._id}/registration`).set(auth(leaver));
    expect(await groupFor(leaver)).toBeUndefined();
  });

  it('deletes the group when the event is deleted', async () => {
    const ev = await makeEvent(core, { title: 'Delete me' });
    await request(app).delete(`/api/events/${ev._id}`).set(auth(core));
    const groups = (await request(app).get('/api/groups').set(auth(admin))).body;
    expect(groups.find((x) => String(x.event?._id) === ev._id)).toBeUndefined();
  });
});
