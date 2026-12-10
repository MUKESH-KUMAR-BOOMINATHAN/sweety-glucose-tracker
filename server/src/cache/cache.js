const Redis = require('ioredis');
const config = require('../config');

// A tiny cache on top of Redis. It is an optimisation only: if Redis is not configured, is down,
// or fails, every function here quietly does nothing and the caller reads the database as usual.
// The app must never break because the cache did.

const TTL_SECONDS = 60 * 60; // safety net: even a missed invalidation heals within an hour

let client = null; // created on first use
let warned = false;

function getClient() {
  if (client) return client;
  if (!config.redisUrl) return null; // caching switched off
  client = new Redis(config.redisUrl, {
    maxRetriesPerRequest: 1, // fail fast instead of making a request wait for a dead Redis
    enableOfflineQueue: false, // while disconnected, commands fail now rather than pile up
    lazyConnect: false,
  });
  // Without a listener, a connection error would crash the process.
  client.on('error', (err) => {
    if (!warned) {
      warned = true;
      console.warn(`Redis unavailable, continuing without the cache: ${err.message || err.code || "cannot connect"}`);
    }
  });
  client.on('ready', () => {
    warned = false;
  });
  return client;
}

// Tests give the module a fake client. Pass null to go back to the configured one.
function setClientForTests(fake) {
  client = fake;
}

const reportKey = (userId, date) => `report:${userId}:${date}`;

async function getReport(userId, date) {
  try {
    const redis = getClient();
    if (!redis) return null;
    const text = await redis.get(reportKey(userId, date));
    return text ? JSON.parse(text) : null;
  } catch {
    return null; // a cache miss is always a safe answer
  }
}

async function setReport(userId, date, report) {
  try {
    const redis = getClient();
    if (redis) await redis.set(reportKey(userId, date), JSON.stringify(report), 'EX', TTL_SECONDS);
  } catch {
    // ignore: the report was already computed and is returned to the caller
  }
}

// Called whenever a user's readings change: forget every cached report of that user (one per date
// that was ever viewed). Awaited by the caller, so the next read cannot see a stale report.
async function clearReports(userId) {
  try {
    const redis = getClient();
    if (!redis) return;
    let cursor = '0';
    do {
      const [next, keys] = await redis.scan(cursor, 'MATCH', reportKey(userId, '*'), 'COUNT', 100);
      cursor = next;
      if (keys.length > 0) await redis.del(...keys);
    } while (cursor !== '0');
  } catch {
    // If Redis is down there is nothing cached to clear. The TTL covers a Redis that comes back
    // holding old entries.
  }
}

// Opens the connection and waits (at most 2 seconds) until it is ready. Called at start-up and by
// the seed script, so their first cache command does not run before the connection exists.
// Never throws: with no Redis, or an unreachable one, it just returns.
async function warmUp() {
  const redis = getClient();
  if (!redis || redis.status === 'ready') return;
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, 2000);
    redis.once('ready', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function close() {
  if (client) {
    const redis = client;
    client = null;
    await redis.quit().catch(() => {});
    // quit() cannot finish on a connection that never opened, and ioredis would keep retrying it,
    // which stops a script from exiting. disconnect() ends the connection for good.
    redis.disconnect();
  }
}

module.exports = { getReport, setReport, clearReports, warmUp, close, setClientForTests };
