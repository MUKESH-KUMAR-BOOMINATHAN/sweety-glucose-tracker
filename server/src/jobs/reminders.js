const { Queue, Worker } = require('bullmq');
const { pool } = require('../db/pool');
const config = require('../config');
const { todayInTz } = require('../utils/dates');
const { MAX_READINGS_PER_DAY } = require('../constants/slots');

const QUEUE_NAME = 'reminders';
const SCHEDULER_ID = 'daily-reading-reminder';

// Patients who have logged fewer than 4 readings on `date` (including those with none).
// Doctors are skipped: they do not log readings of their own.
async function findUsersToRemind(date) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, COUNT(r.id) AS reading_count
     FROM users u
     LEFT JOIN readings r ON r.user_id = u.id AND r.reading_date = $1
     WHERE u.role = 'patient'
     GROUP BY u.id
     HAVING COUNT(r.id) < $2
     ORDER BY u.name`,
    [date, MAX_READINGS_PER_DAY],
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    readingCount: Number(row.reading_count), // COUNT comes back as a string
  }));
}

// The job itself. The assignment only asks for a log line, so that is all a "reminder" is: a real
// version would send an email or push notification here instead.
async function runReminderJob({ date = todayInTz(), log = console.log } = {}) {
  const users = await findUsersToRemind(date);
  for (const user of users) {
    log(`[reminder] ${date}: ${user.name} <${user.email}> has ${user.readingCount}/${MAX_READINGS_PER_DAY} readings today.`);
  }
  log(`[reminder] ${date}: ${users.length} user(s) reminded.`);
  return users;
}

// BullMQ opens its own Redis connections from these options. A Worker needs
// maxRetriesPerRequest: null (it waits for Redis instead of failing a blocking command).
function connectionOptions(url) {
  const { hostname, port, password, username, protocol } = new URL(url);
  return {
    host: hostname,
    port: Number(port) || 6379,
    username: username || undefined,
    password: password || undefined,
    tls: protocol === 'rediss:' ? {} : undefined,
    maxRetriesPerRequest: null,
  };
}

// Registers the repeating job and starts the worker that runs it. Returns a function that stops
// both, or null when Redis is not configured (the app then simply has no reminders).
async function startReminders() {
  if (!config.redisUrl) return null;

  const connection = connectionOptions(config.redisUrl);
  const queue = new Queue(QUEUE_NAME, { connection });
  const worker = new Worker(QUEUE_NAME, () => runReminderJob(), { connection });

  // Without these listeners an unreachable Redis would crash the process with an unhandled error.
  for (const emitter of [queue, worker]) {
    emitter.on('error', (err) => console.warn(`Reminder job: Redis problem: ${err.message}`));
  }
  worker.on('failed', (job, err) => console.error(`Reminder job failed: ${err.message}`));

  // upsert = create or update by id, so restarting the server (or running several copies) keeps
  // exactly ONE daily schedule instead of adding another each time.
  await queue.upsertJobScheduler(
    SCHEDULER_ID,
    { pattern: config.reminderCron, tz: config.timezone },
    { name: 'send-reminders' },
  );
  console.log(`Daily reminder job scheduled (${config.reminderCron}, ${config.timezone}).`);

  return async function stop() {
    await worker.close();
    await queue.close();
  };
}

module.exports = { findUsersToRemind, runReminderJob, startReminders, connectionOptions };
