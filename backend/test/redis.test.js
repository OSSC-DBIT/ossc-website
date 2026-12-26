import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectRedis, disconnectRedis, kv } from '../src/lib/kv.js';

// Runs only when TEST_REDIS_URL points at a real Redis, e.g.
//   docker run -d --rm -p 6390:6379 --name ossc-test-redis redis:8-alpine
//   $env:TEST_REDIS_URL='redis://127.0.0.1:6390'; npx vitest run test/redis.test.js
const url = process.env.TEST_REDIS_URL;

describe.skipIf(!url)('kv against real Redis', () => {
  beforeAll(async () => {
    await connectRedis(url);
    await kv.delPrefix('t:');
  });
  afterAll(async () => {
    await kv.delPrefix('t:');
    await disconnectRedis();
  });

  it('set/get/del with TTL', async () => {
    await kv.set('t:a', 'one', 60);
    expect(await kv.get('t:a')).toBe('one');
    expect(await kv.del('t:a')).toBe(1);
    expect(await kv.get('t:a')).toBeNull();
  });

  it('incr applies TTL on first increment', async () => {
    expect(await kv.incr('t:n', 1)).toBe(1);
    expect(await kv.incr('t:n', 1)).toBe(2);
    await new Promise((r) => setTimeout(r, 1200));
    expect(await kv.get('t:n')).toBeNull();
  });

  it('take() reads and deletes atomically (OAuth state)', async () => {
    await kv.set('t:state', 'v', 60);
    expect(await kv.take('t:state')).toBe('v');
    expect(await kv.take('t:state')).toBeNull();
  });

  it('a lock has one holder, and only the holder can renew or release it', async () => {
    expect(await kv.lock('t:lock', 'a', 60)).toBe(true);
    expect(await kv.lock('t:lock', 'b', 60)).toBe(false);
    expect(await kv.renewLock('t:lock', 'b', 60)).toBe(false);
    expect(await kv.unlock('t:lock', 'b')).toBe(false);
    expect(await kv.renewLock('t:lock', 'a', 60)).toBe(true);
    expect(await kv.unlock('t:lock', 'a')).toBe(true);
    expect(await kv.lock('t:lock', 'b', 60)).toBe(true);
  });

  it('json and prefix delete', async () => {
    await kv.setJson('t:j1', { x: 1 });
    await kv.setJson('t:j2', { x: 2 });
    expect(await kv.getJson('t:j1')).toEqual({ x: 1 });
    await kv.delPrefix('t:j');
    expect(await kv.get('t:j2')).toBeNull();
    expect(await kv.ping()).toBe('PONG');
  });
});
