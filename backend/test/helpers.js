import request from 'supertest';
import { createApp } from '../src/app.js';
import { Admin } from '../src/models/Admin.js';
import { setOauthFetch } from '../src/services/oauth.js';
import { issueChallenge, solve } from '../src/services/captcha.js';

export const app = createApp();

export const ADMIN = { email: 'admin@example.com', password: 'correct-horse-battery', name: 'Admin' };

export async function createAdmin(overrides = {}) {
  const data = { ...ADMIN, ...overrides };
  const admin = new Admin({ name: data.name, email: data.email });
  await admin.setPassword(data.password);
  await admin.save();
  return admin;
}

/** A supertest agent holding an admin session cookie. */
export async function adminAgent() {
  await createAdmin();
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email: ADMIN.email, password: ADMIN.password });
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/**
 * Fake Google / GitHub / LinkedIn. `user` controls what the provider says about the person.
 * `id` is the provider account id (Google/LinkedIn `sub`, GitHub user id); it defaults to one
 * derived from the email so different test users are different accounts.
 * Records every request so tests can assert on PKCE and client secrets.
 */
export function mockProviders(user = {}) {
  const calls = [];
  const email = user.email ?? 'student@example.com';
  const u = { email, verified: true, name: 'Asha Rao', login: 'asha-rao', id: `id-${email}`, ...user };
  setOauthFetch(async (url, init = {}) => {
    const body = init.body ? Object.fromEntries(new URLSearchParams(String(init.body))) : null;
    calls.push({ url: String(url), body, headers: init.headers });
    if (String(url).endsWith('/token') || String(url).endsWith('/access_token') || String(url).endsWith('/accessToken')) {
      if (body.code !== 'good-code') return String(url).includes('github') ? json({ error: 'bad_verification_code' }) : json({ error: 'invalid_grant' }, 400);
      return json({ access_token: 'tok', token_type: 'bearer' });
    }
    if (url === 'https://openidconnect.googleapis.com/v1/userinfo' || url === 'https://api.linkedin.com/v2/userinfo') {
      return json({ sub: u.id, email: u.email, email_verified: u.verified, name: u.name });
    }
    if (url === 'https://api.github.com/user') return json({ id: u.id, login: u.login, name: u.name, avatar_url: 'https://avatars.example/x' });
    if (url === 'https://api.github.com/user/emails') {
      return json(u.githubEmails ?? [{ email: u.email, primary: true, verified: u.verified, visibility: 'private' }]);
    }
    return json({ message: 'unexpected ' + url }, 500);
  });
  return calls;
}

/** Runs the full redirect dance on an agent. Returns the callback response. */
export async function oauthSignIn(agent, provider = 'google', code = 'good-code', query = '?consent=1') {
  const start = await agent.get(`/api/apply/oauth/${provider}/start${query}`);
  if (start.status !== 302) return start;
  const state = new URL(start.headers.location).searchParams.get('state');
  return agent.get(`/api/apply/oauth/${provider}/callback?code=${code}&state=${state}`);
}

/** Connect an extra provider to the agent's signed-in applicant. */
export async function oauthConnect(agent, provider, user = {}) {
  mockProviders(user);
  return oauthSignIn(agent, provider, 'good-code', '?mode=connect');
}

/**
 * An agent signed in as an applicant. Defaults to GitHub, so the account already has the
 * GitHub profile an application needs.
 */
export async function applicant(email, provider = 'github', user = {}) {
  mockProviders({ email, ...user });
  const agent = request.agent(app);
  const res = await oauthSignIn(agent, provider);
  if (res.status !== 303 || !res.headers.location.startsWith('/apply')) throw new Error(`sign-in failed: ${res.headers.location}`);
  if (res.headers.location.includes('error=')) throw new Error(`sign-in failed: ${res.headers.location}`);
  return withCaptcha(agent);
}

/**
 * Wraps an applicant agent so `post('/api/apply')` automatically carries a solved captcha
 * (issued to that applicant, backdated past the minimum solve time) unless the test sends its own.
 * Tests of the captcha itself use the raw endpoints.
 */
function withCaptcha(agent) {
  const post = agent.post.bind(agent);
  agent.post = (url) => {
    if (url !== '/api/apply') return post(url);
    // Build the real request only after the async captcha prep: supertest binds its server
    // when the request object is created.
    return {
      send: async (body) => {
        if (!body || body.captcha !== undefined) return post(url).send(body);
        const me = await agent.get('/api/apply/mine');
        const { challenge, difficulty } = await issueChallenge(me.body.id);
        await backdateChallenge(challenge);
        return post(url).send({ ...body, captcha: { challenge, nonce: solve(challenge, difficulty) } });
      },
    };
  };
  return agent;
}

async function backdateChallenge(challenge) {
  const { kv } = await import('../src/lib/kv.js');
  const saved = await kv.getJson(`captcha:${challenge}`);
  await kv.setJson(`captcha:${challenge}`, { ...saved, issuedAt: saved.issuedAt - 60_000 }, 600);
}

export { request };
