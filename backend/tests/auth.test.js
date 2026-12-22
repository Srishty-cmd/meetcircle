const { request, app, connect, resetDb, disconnect, makeUser, auth, PASSWORD } = require('./helpers');

beforeAll(async () => {
  await connect();
  await resetDb();
});
afterAll(disconnect);

describe('registration and login', () => {
  const body = { name: 'Asha Rao', email: 'asha@test.local', password: PASSWORD };

  it('always creates a participant, even if the client asks for core', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...body, role: 'core' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('participant');
  });

  it('rejects a duplicate email', async () => {
    const res = await request(app).post('/api/auth/register').send(body);
    expect(res.status).toBe(400);
  });

  it.each([
    ['a weak password', { ...body, email: 'b@test.local', password: 'password' }],
    ['an invalid email', { ...body, email: 'not-an-email' }],
    ['a missing name', { ...body, email: 'c@test.local', name: '' }],
  ])('rejects %s', async (_label, payload) => {
    const res = await request(app).post('/api/auth/register').send(payload);
    expect(res.status).toBe(400);
    expect(res.body.message).toBeTruthy();
  });

  it('logs in with the right password and returns a token', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: body.email, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ email: body.email, role: 'participant' });
    expect(res.body.user.password).toBeUndefined();
  });

  it('refuses a wrong password with the same message as an unknown email', async () => {
    const wrong = await request(app).post('/api/auth/login').send({ email: body.email, password: 'Wrong1234!' });
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@test.local', password: PASSWORD });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });
});

describe('token guard', () => {
  it('rejects requests without a token', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
  });

  it('rejects a garbage token', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer garbage');
    expect(res.status).toBe(401);
  });

  it('returns the profile for a valid token', async () => {
    const user = await makeUser();
    const res = await request(app).get('/api/auth/me').set(auth(user));
    expect(res.status).toBe(200);
    expect(res.body.email).toBe(user.email);
  });
});

describe('password change', () => {
  it('needs the current password and a strong new one', async () => {
    const user = await makeUser();
    const wrong = await request(app).put('/api/auth/password').set(auth(user)).send({ currentPassword: 'nope', newPassword: 'NewPassw0rd!' });
    expect(wrong.status).toBe(400);
    const weak = await request(app).put('/api/auth/password').set(auth(user)).send({ currentPassword: PASSWORD, newPassword: 'weak' });
    expect(weak.status).toBe(400);
    const ok = await request(app).put('/api/auth/password').set(auth(user)).send({ currentPassword: PASSWORD, newPassword: 'NewPassw0rd!' });
    expect(ok.status).toBe(200);
    const login = await request(app).post('/api/auth/login').send({ email: user.email, password: 'NewPassw0rd!' });
    expect(login.status).toBe(200);
  });
});

describe('admin role management', () => {
  it('blocks non-admins from the user list', async () => {
    const core = await makeUser('core');
    expect((await request(app).get('/api/admin/users').set(auth(core))).status).toBe(403);
  });

  it('lets the admin promote a user, but not change their own role', async () => {
    const admin = await makeUser('admin');
    const user = await makeUser();
    const promote = await request(app).patch(`/api/admin/users/${user.id}/role`).set(auth(admin)).send({ role: 'volunteer' });
    expect(promote.status).toBe(200);
    expect(promote.body.role).toBe('volunteer');
    const self = await request(app).patch(`/api/admin/users/${admin.id}/role`).set(auth(admin)).send({ role: 'participant' });
    expect(self.status).toBe(400);
    const bad = await request(app).patch(`/api/admin/users/${user.id}/role`).set(auth(admin)).send({ role: 'superuser' });
    expect(bad.status).toBe(400);
  });
});
