const { pool } = require('../db/pool');
const { runReminderJob } = require('./reminders');

// Runs the reminder check once, right now, without Redis or waiting for the schedule:
//   npm run remind-now
runReminderJob()
  .catch((err) => {
    console.error('Reminder run failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
