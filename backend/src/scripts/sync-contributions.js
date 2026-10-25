// One-off contributions sync. Usage (in Docker):
//   docker compose run --rm -e GITHUB_TOKEN=<token> backend npm run sync-contributions
// The token must be able to read the org's member list (read:org) when memberships are private.
import mongoose from 'mongoose';
import { config } from '../config.js';
import { connectDb } from '../db.js';
import { connectRedis, disconnectRedis } from '../lib/kv.js';
import { syncAll } from '../services/contributions.js';

await connectDb();
if (config.redisUrl) await connectRedis(config.redisUrl);
const summary = await syncAll();
console.log(JSON.stringify(summary, null, 2));
await disconnectRedis();
await mongoose.disconnect();
