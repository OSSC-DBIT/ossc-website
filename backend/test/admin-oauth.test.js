import { describe, expect, it } from 'vitest';
import { ADMIN, adminAgent, app, mockProviders, oauthSignIn, request } from './helpers.js';
import { Admin } from '../src/models/Admin.js';
import { Applicant } from '../src/models/Applicant.js';

const go = (agent, provider, mode) => oauthSignIn(agent, provider, 'good-code', `?mode=${mode}`);
const isIn = async (agent) => (await agent.get('/api/auth/me')).status === 200;

describe('admin sign-in with a provider', () => {
  it('signs in an admin by verified email, and keeps working when that email changes', async () => {
    await adminAgent();
    mockProviders({ email: ADMIN.email, id: 'g-1' });
    const agent = request.agent(app);
    const res = await go(agent, 'google', 'admin');
    expect(res.headers.location).toBe('/admin');
    const me = (await agent.get('/api/auth/me')).body.admin;
    expect(me.identities).toMatchObject([{ provider: 'google', email: ADMIN.email }]);
    expect(JSON.stringify(me)).not.toContain('g-1');
    expect(await Applicant.countDocuments()).toBe(0);

    mockProviders({ email: 'moved@example.com', id: 'g-1' });
    const again = request.agent(app);
    expect((await go(again, 'google', 'admin')).headers.location).toBe('/admin');
  });

  it('refuses everyone else', async () => {
    await adminAgent();
    const agent = request.agent(app);
    mockProviders({ email: 'student@example.com' });
    expect((await go(agent, 'google', 'admin')).headers.location).toBe('/admin/login?error=not_admin');
    mockProviders({ email: ADMIN.email, verified: false });
    expect((await go(agent, 'google', 'admin')).headers.location).toBe('/admin/login?error=unverified_email');
    expect(await isIn(agent)).toBe(false);
    // An applicant sign-in with the admin's email is not an admin session.
    mockProviders({ email: ADMIN.email });
    await oauthSignIn(agent, 'google');
    expect(await isIn(agent)).toBe(false);
  });

  it('does not accept a second account of a provider by email', async () => {
    await adminAgent();
    mockProviders({ email: ADMIN.email, id: 'g-1' });
    await go(request.agent(app), 'google', 'admin');
    mockProviders({ email: ADMIN.email, id: 'g-2' });
    expect((await go(request.agent(app), 'google', 'admin')).headers.location).toBe('/admin/login?error=not_admin');
  });

  it('connects an account with another email from the account page, and disconnects it', async () => {
    const admin = await adminAgent();
    mockProviders({ email: 'personal@example.com', id: 'gh-1' });
    expect((await go(admin, 'github', 'admin-connect')).headers.location).toBe('/admin/account?connected=github');
    const agent = request.agent(app);
    expect((await go(agent, 'github', 'admin')).headers.location).toBe('/admin');
    expect((await admin.get('/api/audit')).body.items).toEqual(expect.arrayContaining([expect.objectContaining({ method: 'CONNECT', path: 'github' })]));

    expect((await admin.delete('/api/auth/identities/github')).status).toBe(200);
    expect((await go(request.agent(app), 'github', 'admin')).headers.location).toBe('/admin/login?error=not_admin');
  });

  it('connecting needs a session that is still valid at the callback', async () => {
    mockProviders({ email: 'x@example.com' });
    const out = await request(app).get('/api/apply/oauth/github/start?mode=admin-connect');
    expect(out.headers.location).toBe('/admin/login?error=session_expired');

    const admin = await adminAgent();
    const start = await admin.get('/api/apply/oauth/github/start?mode=admin-connect');
    const state = new URL(start.headers.location).searchParams.get('state');
    await Admin.updateOne({ email: ADMIN.email }, { $inc: { sessionVersion: 1 } });
    const res = await admin.get(`/api/apply/oauth/github/callback?code=good-code&state=${state}`);
    expect(res.headers.location).toBe('/admin/account?error=session_expired');
    expect((await Admin.findOne()).identities).toHaveLength(0);
  });

  it('one account cannot belong to two admins; cancelling returns to the admin login', async () => {
    const admin = await adminAgent();
    await admin.post('/api/admins').send({ name: 'Two', email: 'two@example.com', password: '' });
    mockProviders({ email: 'two@example.com', id: 'g-2' });
    await go(request.agent(app), 'google', 'admin');
    expect((await go(admin, 'google', 'admin-connect')).headers.location).toBe('/admin/account?error=account_in_use');

    const agent = request.agent(app);
    const start = await agent.get('/api/apply/oauth/google/start?mode=admin');
    const state = new URL(start.headers.location).searchParams.get('state');
    expect((await agent.get(`/api/apply/oauth/google/callback?error=access_denied&state=${state}`)).headers.location).toBe('/admin/login?error=cancelled');
  });

  it('an admin added without a password signs in with a provider and can set one', async () => {
    const admin = await adminAgent();
    expect((await admin.post('/api/admins').send({ name: 'Two', email: 'Two@example.com' })).status).toBe(201);
    expect((await admin.post('/api/admins').send({ name: 'x', email: 'x@example.com', password: 'short' })).status).toBe(400);
    expect((await request(app).post('/api/auth/login').send({ email: 'two@example.com', password: '' })).status).not.toBe(200);
    mockProviders({ email: 'two@example.com' });
    const two = request.agent(app);
    await go(two, 'google', 'admin');
    expect((await two.delete('/api/auth/identities/google')).status).toBe(400);
    expect((await two.post('/api/auth/password').send({ newPassword: 'a-new-long-password' })).status).toBe(204);
    expect((await two.delete('/api/auth/identities/google')).status).toBe(200);
    // With a password set, the current one is required again.
    expect((await two.post('/api/auth/password').send({ newPassword: 'another-long-password' })).status).toBe(400);
    expect((await request(app).post('/api/auth/login').send({ email: 'two@example.com', password: 'a-new-long-password' })).status).toBe(200);
  });
});
