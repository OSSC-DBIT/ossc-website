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
