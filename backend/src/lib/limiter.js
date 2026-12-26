import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { config } from '../config.js';
import { whenRedisReady } from './kv.js';

/**
 * Rate limiter backed by Redis when REDIS_URL is set (shared across processes and restarts),
 * otherwise by express-rate-limit's memory store. Created at import time as the library
 * requires; Redis commands wait until server.js has connected.
 * Counts per IP unless `keyGenerator` returns something else (e.g. the signed-in applicant).
 */
export function limiter({ name, windowMs, limit, message, keyGenerator }) {
  return rateLimit({
    windowMs,
    limit: config.isTest ? 10_000 : limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    ...(keyGenerator ? { keyGenerator } : {}),
    message: { error: message || 'Too many requests. Try again later.' },
    ...(config.redisUrl
      ? {
          store: new RedisStore({
            prefix: `rl:${name}:`,
            sendCommand: async (...args) => (await whenRedisReady()).sendCommand(args),
          }),
        }
      : {}),
  });
}
