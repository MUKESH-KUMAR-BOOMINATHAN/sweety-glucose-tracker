const { Pool, types } = require('pg');
const config = require('../config');

// Postgres DATE has type id 1082. By default pg converts it to a JS Date at local
// midnight, which can shift the calendar day. Keep it as a plain 'YYYY-MM-DD' string.
types.setTypeParser(1082, (value) => value);

const pool = new Pool({ connectionString: config.databaseUrl });

module.exports = { pool };
