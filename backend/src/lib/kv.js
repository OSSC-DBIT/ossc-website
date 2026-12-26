import { createClient } from 'redis';

// Small key-value facade over Redis. Without REDIS_URL (tests, quick local runs) it falls
// back to an in-process Map, which is fine for one process but not for multiple replicas.

let client = null;
const memory = new Map();
let resolveReady;
// Resolves with the connected client; lets modules built at import time (rate limiters)
// send commands once startup has connected.
const ready = new Promise((resolve) => {
  resolveReady = resolve;
});

export function whenRedisReady() {
  return ready;
}

export async function connectRedis(url) {
  client = createClient({ url });
  client.on('error', (err) => console.error('[redis]', err.message));
  await client.connect();
  resolveReady(client);
  return client;
}

export async function disconnectRedis() {
  if (client) await client.close().catch(() => client.destroy());
  client = null;
}

export function redisClient() {
  return client;
}

export function resetMemoryStore() {
  memory.clear();
}

function memGet(key) {
  const entry = memory.get(key);
  if (!entry) return null;
  if (entry.exp && entry.exp <= Date.now()) {
    memory.delete(key);
    return null;
  }
  return entry;
}

// Compare and act in one step, so a holder whose lock expired cannot touch the next holder's.
const RENEW_LOCK = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('expire', KEYS[1], ARGV[2]) else return 0 end";
const RELEASE_LOCK = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";

export const kv = {
  async get(key) {
    if (client) return client.get(key);
    return memGet(key)?.value ?? null;
  },

  async set(key, value, ttlSeconds) {
    if (client) return ttlSeconds ? client.set(key, String(value), { EX: ttlSeconds }) : client.set(key, String(value));
    memory.set(key, { value: String(value), exp: ttlSeconds ? Date.now() + ttlSeconds * 1000 : 0 });
    return 'OK';
  },

  async del(key) {
    if (client) return client.del(key);
    return memory.delete(key) ? 1 : 0;
  },

  /** Read and delete atomically (single-use values such as OAuth state). */
  async take(key) {
    if (client) return client.sendCommand(['GETDEL', key]);
    const value = memGet(key)?.value ?? null;
    memory.delete(key);
    return value;
  },

  /** Take a lock: true when acquired. `token` identifies the holder. */
  async lock(key, token, ttlSeconds) {
    if (client) return (await client.set(key, token, { NX: true, EX: ttlSeconds })) === 'OK';
    if (memGet(key)) return false;
    await this.set(key, token, ttlSeconds);
    return true;
  },

  /** Extend a lock, only while `token` still holds it. */
  async renewLock(key, token, ttlSeconds) {
    if (client) return (await client.eval(RENEW_LOCK, { keys: [key], arguments: [token, String(ttlSeconds)] })) === 1;
    if (memGet(key)?.value !== token) return false;
    await this.set(key, token, ttlSeconds);
    return true;
  },

  /** Release a lock, only if `token` still holds it. */
  async unlock(key, token) {
    if (client) return (await client.eval(RELEASE_LOCK, { keys: [key], arguments: [token] })) === 1;
    return memGet(key)?.value === token ? memory.delete(key) : false;
  },

  /** Increment a counter; the TTL is applied when the counter is created. */
  async incr(key, ttlSeconds) {
    if (client) {
      const n = await client.incr(key);
      if (n === 1 && ttlSeconds) await client.expire(key, ttlSeconds);
      return n;
    }
    const entry = memGet(key);
    const n = (entry ? Number(entry.value) : 0) + 1;
    memory.set(key, { value: String(n), exp: entry?.exp || (ttlSeconds ? Date.now() + ttlSeconds * 1000 : 0) });
    return n;
  },

  async getJson(key) {
    const raw = await this.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  async setJson(key, value, ttlSeconds) {
    return this.set(key, JSON.stringify(value), ttlSeconds);
  },

  async delPrefix(prefix) {
    if (client) {
      for await (const keys of client.scanIterator({ MATCH: `${prefix}*`, COUNT: 100 })) {
        if (keys.length) await client.del(keys);
      }
      return;
    }
    for (const key of memory.keys()) if (key.startsWith(prefix)) memory.delete(key);
  },

  async ping() {
    if (!client) return 'memory';
    return client.ping();
  },
};
