import crypto from 'node:crypto';
import { config } from '../config.js';

// Applicant sign-in with Google, GitHub or LinkedIn (authorization code flow, server side).
// Endpoints checked against each provider's docs (Oct 2026):
//   Google   https://accounts.google.com/.well-known/openid-configuration
//   GitHub   https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps
//   LinkedIn https://learn.microsoft.com/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2

let fetchImpl = (...args) => fetch(...args);
/** Test hook. */
export function setOauthFetch(fn) {
  fetchImpl = fn;
}

export class OAuthError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}

const PROVIDERS = {
  google: {
    label: 'Google',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scope: 'openid email profile',
    pkce: true,
    extraAuthParams: { prompt: 'select_account' },
    async profile(token) {
      const u = await getJson('https://openidconnect.googleapis.com/v1/userinfo', token);
      if (!u.email || u.email_verified !== true) throw new OAuthError('unverified_email');
      return { email: u.email, name: u.name || '', providerId: String(u.sub) };
    },
  },
  github: {
    label: 'GitHub',
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scope: 'read:user user:email',
    pkce: true,
    extraAuthParams: { allow_signup: 'true' },
    async profile(token) {
      const [user, emails] = await Promise.all([
        getJson('https://api.github.com/user', token, githubHeaders),
        getJson('https://api.github.com/user/emails', token, githubHeaders),
      ]);
      // Only a verified address counts; prefer the primary one.
      const verified = (Array.isArray(emails) ? emails : []).filter((e) => e.verified && e.email);
      const pick = verified.find((e) => e.primary) || verified.find((e) => !/noreply\.github\.com$/i.test(e.email)) || verified[0];
      if (!pick) throw new OAuthError('unverified_email');
      return { email: pick.email, name: user.name || user.login || '', providerId: String(user.id), githubLogin: user.login || '', avatarUrl: user.avatar_url || '' };
    },
  },
  linkedin: {
    label: 'LinkedIn',
    authorizeUrl: 'https://www.linkedin.com/oauth/v2/authorization',
    tokenUrl: 'https://www.linkedin.com/oauth/v2/accessToken',
    scope: 'openid profile email',
    // LinkedIn's web flow is a confidential client with a secret; PKCE is for native apps.
    pkce: false,
    extraAuthParams: {},
    async profile(token) {
      const u = await getJson('https://api.linkedin.com/v2/userinfo', token);
      if (!u.email || u.email_verified !== true) throw new OAuthError('unverified_email');
      return { email: u.email, name: u.name || [u.given_name, u.family_name].filter(Boolean).join(' '), providerId: String(u.sub) };
    },
  },
};

const githubHeaders = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'ossc-website' };

async function getJson(url, token, headers = {}) {
  const res = await fetchImpl(url, {
    headers: { Accept: 'application/json', ...headers, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new OAuthError('provider_error', `${url} returned ${res.status}`);
  return res.json();
}

function credentials(name) {
  return config.oauth[name] || {};
}

export function isProvider(name) {
  return Object.hasOwn(PROVIDERS, name);
}

export function enabledProviders() {
  return Object.keys(PROVIDERS).filter((p) => credentials(p).clientId && credentials(p).clientSecret);
}

export function redirectUri(name) {
  return `${config.appUrl}/api/apply/oauth/${name}/callback`;
}

const b64url = (buf) => buf.toString('base64url');

/** Builds the provider URL and the secrets to keep server-side until the callback. */
export function beginAuth(name) {
  const p = PROVIDERS[name];
  const state = b64url(crypto.randomBytes(32));
  const verifier = p.pkce ? b64url(crypto.randomBytes(48)) : '';
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: credentials(name).clientId,
    redirect_uri: redirectUri(name),
    scope: p.scope,
    state,
    ...p.extraAuthParams,
  });
  if (p.pkce) {
    params.set('code_challenge', b64url(crypto.createHash('sha256').update(verifier).digest()));
    params.set('code_challenge_method', 'S256');
  }
  return { url: `${p.authorizeUrl}?${params}`, state, verifier };
}

/** Exchanges the code and returns { email, name, providerId, githubLogin? }. */
export async function completeAuth(name, code, verifier) {
  const p = PROVIDERS[name];
  const { clientId, clientSecret } = credentials(name);
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(name),
    client_id: clientId,
    client_secret: clientSecret,
  });
  if (p.pkce) body.set('code_verifier', verifier);

  const res = await fetchImpl(p.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  const data = await res.json().catch(() => ({}));
  // GitHub answers 200 with { error } on a bad code, so check the body as well as the status.
  if (!res.ok || !data.access_token) throw new OAuthError('token_exchange_failed', data.error || `status ${res.status}`);

  const profile = await p.profile(data.access_token);
  return { ...profile, email: profile.email.trim().toLowerCase(), provider: name };
}

export function providerLabel(name) {
  return PROVIDERS[name]?.label || name;
}
