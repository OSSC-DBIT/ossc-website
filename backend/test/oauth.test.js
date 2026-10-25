import { describe, expect, it } from 'vitest';
import { app, applicant, mockProviders, oauthSignIn, request } from './helpers.js';
import { DEFAULT_SETTINGS, Settings } from '../src/models/Settings.js';

describe('applicant OAuth sign-in', () => {
  it('lists configured providers on /options', async () => {
    const res = await request(app).get('/api/apply/options');
    expect(res.body.providers).toEqual(['google', 'github', 'linkedin']);
  });

  it('start redirects to Google with state, PKCE and the exact callback URL', async () => {
    const res = await request(app).get('/api/apply/oauth/google/start');
    expect(res.status).toBe(302);
    const url = new URL(res.headers.location);
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('client_id')).toBe('google-id');
    expect(url.searchParams.get('redirect_uri')).toBe('http://ossc.test/api/apply/oauth/google/callback');
    expect(url.searchParams.get('scope')).toBe('openid email profile');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')).toHaveLength(43);
    // State cookie: httpOnly, Lax (sent on the cross-site redirect back), scoped to the OAuth paths.
    expect(res.headers['set-cookie'][0]).toMatch(/ossc_oauth=.+Path=\/api\/apply\/oauth.*HttpOnly.*SameSite=Lax/i);
  });

  it('LinkedIn uses OIDC scopes and no PKCE', async () => {
    const url = new URL((await request(app).get('/api/apply/oauth/linkedin/start')).headers.location);
    expect(url.origin + url.pathname).toBe('https://www.linkedin.com/oauth/v2/authorization');
    expect(url.searchParams.get('scope')).toBe('openid profile email');
    expect(url.searchParams.has('code_challenge')).toBe(false);
  });

  it('unknown providers bounce back with an error', async () => {
    const res = await request(app).get('/api/apply/oauth/facebook/start');
    expect(res.headers.location).toBe('/apply?error=provider_unavailable');
  });

  for (const provider of ['google', 'github', 'linkedin']) {
    it(`${provider}: full flow signs the applicant in`, async () => {
      const calls = mockProviders({ email: 'Student@Example.com' });
      const agent = request.agent(app);
      const res = await oauthSignIn(agent, provider);
      expect(res.status).toBe(303);
      expect(res.headers.location).toBe('/apply');
      expect(res.headers['set-cookie'].join(';')).toMatch(/ossc_applicant=.+HttpOnly.*SameSite=Lax/i);

      const token = calls.find((c) => c.body?.grant_type === 'authorization_code');
      expect(token.body.client_secret).toBe(`${provider}-secret`);
      expect(token.body.redirect_uri).toBe(`http://ossc.test/api/apply/oauth/${provider}/callback`);
      expect(Boolean(token.body.code_verifier)).toBe(provider !== 'linkedin');

      const mine = await agent.get('/api/apply/mine');
      expect(mine.status).toBe(200);
      expect(mine.body).toMatchObject({ email: 'student@example.com', name: 'Asha Rao', application: null });
      expect(mine.body.identities.map((i) => i.provider)).toEqual([provider]);
      if (provider === 'github') expect(mine.body.identities[0]).toMatchObject({ login: 'asha-rao', profileUrl: 'https://github.com/asha-rao' });
    });
  }

  it('rejects an unverified email', async () => {
    mockProviders({ verified: false });
    const res = await oauthSignIn(request.agent(app), 'google');
    expect(res.headers.location).toBe('/apply?error=unverified_email');
    expect(String(res.headers['set-cookie'])).not.toMatch(/ossc_applicant=[^;]+;/);
  });

  it('GitHub: ignores unverified emails and prefers the primary verified one', async () => {
    mockProviders({
      githubEmails: [
        { email: 'fake@example.com', primary: true, verified: false },
        { email: '42+asha@users.noreply.github.com', primary: false, verified: true },
        { email: 'real@example.com', primary: false, verified: true },
      ],
    });
    const agent = request.agent(app);
    await oauthSignIn(agent, 'github');
    expect((await agent.get('/api/apply/mine')).body.email).toBe('real@example.com');
  });

  it('refuses a state from another browser (login CSRF)', async () => {
    mockProviders();
    const attacker = request.agent(app);
    const start = await attacker.get('/api/apply/oauth/google/start');
    const state = new URL(start.headers.location).searchParams.get('state');
    // Victim's browser has no matching ossc_oauth cookie.
    const res = await request(app).get(`/api/apply/oauth/google/callback?code=good-code&state=${state}`);
    expect(res.headers.location).toBe('/apply?error=state_mismatch');
  });

  it('state is single use', async () => {
    mockProviders();
    const agent = request.agent(app);
    const start = await agent.get('/api/apply/oauth/google/start');
    const state = new URL(start.headers.location).searchParams.get('state');
    const cookie = start.headers['set-cookie'][0].split(';')[0];
    const first = await request(app).get(`/api/apply/oauth/google/callback?code=good-code&state=${state}`).set('Cookie', cookie);
    expect(first.headers.location).toBe('/apply');
    const replay = await request(app).get(`/api/apply/oauth/google/callback?code=good-code&state=${state}`).set('Cookie', cookie);
    expect(replay.headers.location).toBe('/apply?error=expired');
  });

  it('state issued for one provider cannot be used on another', async () => {
    mockProviders();
    const agent = request.agent(app);
    const start = await agent.get('/api/apply/oauth/google/start');
    const state = new URL(start.headers.location).searchParams.get('state');
    const cookie = start.headers['set-cookie'][0].split(';')[0];
    const res = await request(app).get(`/api/apply/oauth/github/callback?code=good-code&state=${state}`).set('Cookie', cookie);
    expect(res.headers.location).toBe('/apply?error=expired');
  });

  it('a bad code (GitHub returns 200 with an error body) fails cleanly', async () => {
    mockProviders();
    const res = await oauthSignIn(request.agent(app), 'github', 'bad-code');
    expect(res.headers.location).toBe('/apply?error=token_exchange_failed');
  });

  it('the user cancelling at the provider returns to /apply', async () => {
    const res = await request(app).get('/api/apply/oauth/linkedin/callback?error=user_cancelled_login&state=x');
    expect(res.headers.location).toBe('/apply?error=cancelled');
  });

  it('the OTP endpoints are gone', async () => {
    expect((await request(app).post('/api/apply/otp').send({ email: 'a@example.com' })).status).toBe(404);
    expect((await request(app).post('/api/apply/verify').send({ email: 'a@example.com', code: '123456' })).status).toBe(404);
  });

  it('logout clears the session', async () => {
    const agent = await applicant('a@example.com');
    expect((await agent.post('/api/apply/logout')).status).toBe(204);
    expect((await agent.get('/api/apply/mine')).status).toBe(401);
  });
});
