// Sliding-window rate limiter. In memory for one instance; with Redis it is shared across
// instances (a sorted set per key), so 5 msgs / 10 s holds no matter which instance you hit.
export function createRateLimiter(redis) {
  const mem = new Map();
  let sweeps = 0;

  async function hitMemory(key, limit, windowMs) {
    const now = Date.now();
    const arr = (mem.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= limit) {
      mem.set(key, arr);
      return { allowed: false, retryAfterMs: windowMs - (now - arr[0]) };
    }
    arr.push(now);
    mem.set(key, arr);
    if (++sweeps % 1000 === 0) for (const [k, v] of mem) if (!v.length || now - v[v.length - 1] > 60_000) mem.delete(k);
    return { allowed: true, remaining: limit - arr.length };
  }

  async function hitRedis(key, limit, windowMs) {
    const now = Date.now();
    const k = `kb:rl:${key}`;
    const res = await redis.multi()
      .zremrangebyscore(k, 0, now - windowMs)
      .zcard(k)
      .zrange(k, 0, 0, 'WITHSCORES')
      .exec();
    const count = res[1][1];
    if (count >= limit) {
      const oldest = Number(res[2][1][1] || now);
      return { allowed: false, retryAfterMs: Math.max(0, windowMs - (now - oldest)) };
    }
    await redis.multi().zadd(k, now, `${now}-${Math.random()}`).pexpire(k, windowMs).exec();
    return { allowed: true, remaining: limit - count - 1 };
  }

  return {
    hit: (key, limit, windowMs) => (redis ? hitRedis(key, limit, windowMs) : hitMemory(key, limit, windowMs)),
  };
}
