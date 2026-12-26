import mongoose from 'mongoose';
import { assertConfig, config } from './config.js';
import { createApp } from './app.js';
import { bootstrapAdmin, connectDb, seedFacultyLeads } from './db.js';
import { connectRedis, disconnectRedis } from './lib/kv.js';
import { mailConfigured, mailProviders } from './lib/mailer.js';
import { resumeMail } from './services/mail.js';
import { enabledProviders } from './services/oauth.js';
import { scheduleSync } from './services/contributions.js';

assertConfig();
await connectDb();
if (config.redisUrl) {
  await connectRedis(config.redisUrl);
  console.log('[ossc] Redis connected');
} else {
  console.warn('[ossc] REDIS_URL not set: using in-memory store (single process, dev only).');
}
await bootstrapAdmin();
await seedFacultyLeads();

const server = createApp().listen(config.port, () => {
  console.log(`[ossc] API listening on :${config.port}`);
  if (!config.github.token) console.warn('[ossc] GITHUB_TOKEN not set: GitHub API limited to 60 requests/hour.');
  scheduleSync();
  resumeMail();
  if (!mailConfigured()) console.warn('[ossc] No email provider configured (RESEND_API_KEY or SMTP_*): accept/reject decision emails will not be sent.');
  else console.log(`[ossc] Email providers, in order: ${mailProviders().join(', ')}`);
  const providers = enabledProviders();
  if (providers.length) {
    console.log(`[ossc] Applicant sign-in: ${providers.join(', ')} (callbacks at ${config.appUrl}/api/apply/oauth/<provider>/callback)`);
  } else {
    console.warn('[ossc] No OAuth provider configured: applicants cannot sign in. Set GOOGLE_*, GITHUB_OAUTH_* or LINKEDIN_*.');
  }
});

async function shutdown(signal) {
  console.log(`[ossc] ${signal} received, shutting down`);
  server.close(async () => {
    await Promise.allSettled([mongoose.disconnect(), disconnectRedis()]);
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
