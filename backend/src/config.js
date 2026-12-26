// Central place for environment configuration. Fails fast on unsafe production settings.

const env = process.env;
const isProd = env.NODE_ENV === 'production';

function list(value) {
  return (value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

export const config = {
  isProd,
  isTest: env.NODE_ENV === 'test',
  port: Number(env.PORT) || 4000,
  mongoUri: env.MONGO_URI || 'mongodb://127.0.0.1:27017/ossc',
  jwtSecret: env.JWT_SECRET || (isProd ? '' : 'dev-only-insecure-secret-change-me-please-32+'),
  jwtTtl: env.JWT_TTL || '7d',
  // Set COOKIE_SECURE=true once the site is served over HTTPS.
  cookieSecure: env.COOKIE_SECURE === 'true',
  // Origins allowed to send state-changing requests (CSRF defence on top of SameSite cookies).
  // The request's own host and APP_URL are always allowed.
  allowedOrigins: [
    ...new Set([
      ...(env.ALLOWED_ORIGINS
        ? list(env.ALLOWED_ORIGINS)
        : isProd
          ? []
          : ['http://localhost:3000', 'http://127.0.0.1:3000']),
      ...(env.APP_URL ? [originOf(env.APP_URL)] : []),
    ]),
  ].filter(Boolean),
  uploadDir: env.UPLOAD_DIR || './uploads',
  maxUploadMb: Number(env.MAX_UPLOAD_MB) || 5,
  // Empty in tests: an in-memory store is used instead (single process only).
  redisUrl: env.REDIS_URL || '',
  // Public URL of the site, used in emails.
  appUrl: (env.APP_URL || 'http://localhost').replace(/\/+$/, ''),
  // Email providers, tried in order: Resend (HTTPS API) first, then SMTP as the fallback.
  resend: {
    apiKey: env.RESEND_API_KEY || '',
    // Sender for Resend; must be on a domain verified in Resend. Falls back to SMTP_FROM.
    from: env.RESEND_FROM || env.SMTP_FROM || '',
  },
  smtp: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT) || 587,
    secure: env.SMTP_SECURE === 'true',
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.SMTP_FROM || '',
  },
  // Applicant sign-in. A provider shows up on /apply only when both values are set.
  // GITHUB_OAUTH_* is a separate OAuth App, not the GITHUB_TOKEN used for org stats.
  oauth: {
    google: { clientId: env.GOOGLE_CLIENT_ID || '', clientSecret: env.GOOGLE_CLIENT_SECRET || '' },
    github: { clientId: env.GITHUB_OAUTH_CLIENT_ID || '', clientSecret: env.GITHUB_OAUTH_CLIENT_SECRET || '' },
    linkedin: { clientId: env.LINKEDIN_CLIENT_ID || '', clientSecret: env.LINKEDIN_CLIENT_SECRET || '' },
  },
  // Self-hosted proof-of-work captcha on the application form (services/captcha.js).
  // Each extra bit doubles the browser's work; 18 is about 1-2 s on a mid-range phone.
  captcha: {
    difficulty: Math.min(Math.max(Number(env.CAPTCHA_DIFFICULTY) || 18, 8), 24),
  },
  // Bump when the Privacy Policy or Terms change materially; stored with each consent.
  policyVersion: env.POLICY_VERSION || '2026-12-26',
  github: {
    token: env.GITHUB_TOKEN || '',
    org: env.GITHUB_ORG || 'OSSC-DBIT',
    cacheTtlMs: (Number(env.GITHUB_CACHE_MINUTES) || 15) * 60 * 1000,
    // Contributors are aggregated across this many most recently pushed repos.
    contributorRepoLimit: Number(env.GITHUB_CONTRIBUTOR_REPOS) || 30,
    // Org members who are not tracked as contributors (faculty coordinator, bot accounts).
    // Comma separated GitHub logins, case-insensitive.
    excludeMembers: list(env.GITHUB_EXCLUDE_MEMBERS || 'dijju,osscdbit').map((s) => s.toLowerCase()),
    // Hours between automatic contribution syncs (0 disables the background job).
    contributionsSyncHours: env.CONTRIBUTIONS_SYNC_HOURS === undefined ? 12 : Number(env.CONTRIBUTIONS_SYNC_HOURS),
  },
  bootstrapAdmin: {
    email: env.ADMIN_EMAIL || '',
    password: env.ADMIN_PASSWORD || '',
    name: env.ADMIN_NAME || 'Administrator',
  },
};

export function assertConfig() {
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be set and at least 32 characters long.');
  }
  if (config.isProd && !config.redisUrl) {
    throw new Error('REDIS_URL must be set in production (sign-in state and rate limits live in Redis).');
  }
}
