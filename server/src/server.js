const app = require('./app');
const config = require('./config');
const cache = require('./cache/cache');
const { startReminders } = require('./jobs/reminders');

cache.warmUp(); // connect to Redis now, so the first requests already use the cache

const server = app.listen(config.port, () => {
  console.log(`Sweety API listening on http://localhost:${config.port}`);
});

// The daily reminder job runs inside this process and needs Redis (it is skipped when REDIS_URL is
// empty). If it cannot start, the API must still work.
let stopReminders = null;
startReminders()
  .then((stop) => {
    stopReminders = stop;
  })
  .catch((err) => console.warn(`Reminder job not started: ${err.message}`));

// Stop cleanly on Ctrl+C / docker stop, so the worker finishes its current job first.
async function shutdown() {
  server.close();
  if (stopReminders) await stopReminders();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
