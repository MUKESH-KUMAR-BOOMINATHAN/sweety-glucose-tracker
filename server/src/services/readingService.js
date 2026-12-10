const { pool } = require('../db/pool');
const cache = require('../cache/cache');
const AppError = require('../utils/AppError');
const { SLOT_LABELS, MAX_READINGS_PER_DAY } = require('../constants/slots');

// Within one day, order by time of day (morning first), not alphabetically.
const SLOT_ORDER_SQL = `CASE slot
  WHEN 'morning_fasting' THEN 1 WHEN 'after_breakfast' THEN 2
  WHEN 'after_lunch' THEN 3 WHEN 'after_dinner' THEN 4 END`;

// Database column names -> API field names.
const toReading = (row) => ({
  id: row.id,
  date: row.reading_date,
  slot: row.slot,
  value: row.value_mgdl,
});

// "an After lunch reading" / "a Morning (fasting) reading"
function duplicateSlotMessage(slot) {
  const label = SLOT_LABELS[slot];
  const article = /^[aeiou]/i.test(label) ? 'an' : 'a';
  return `You already have ${article} ${label} reading for this date.`;
}

// Rules that need to look at existing data. `excludeId` lets an edit ignore the reading
// being edited, otherwise changing only its value would clash with itself.
async function assertDayHasRoom(userId, date, slot, excludeId = null) {
  const { rows } = await pool.query(
    `SELECT slot FROM readings
     WHERE user_id = $1 AND reading_date = $2 AND ($3::int IS NULL OR id <> $3)`,
    [userId, date, excludeId],
  );

  // Checked first: with only 4 slots, a full day would otherwise always report "duplicate".
  if (rows.length >= MAX_READINGS_PER_DAY) {
    throw new AppError(409, `You can add only ${MAX_READINGS_PER_DAY} readings per day.`, 'date');
  }
  if (rows.some((row) => row.slot === slot)) {
    throw new AppError(409, duplicateSlotMessage(slot), 'slot');
  }
}

// If two requests race past the check above, the UNIQUE constraint still stops the second.
function translateUniqueViolation(err, slot) {
  if (err.code === '23505') {
    return new AppError(409, duplicateSlotMessage(slot), 'slot');
  }
  return err;
}

async function list(userId, { page, limit, from, to }) {
  const conditions = ['user_id = $1'];
  const params = [userId];
  if (from) {
    params.push(from);
    conditions.push(`reading_date >= $${params.length}`);
  }
  if (to) {
    params.push(to);
    conditions.push(`reading_date <= $${params.length}`);
  }
  const where = conditions.join(' AND ');

  const totalResult = await pool.query(`SELECT COUNT(*) AS total FROM readings WHERE ${where}`, params);
  const total = Number(totalResult.rows[0].total); // COUNT comes back as a string

  const { rows } = await pool.query(
    `SELECT id, reading_date, slot, value_mgdl FROM readings
     WHERE ${where}
     ORDER BY reading_date DESC, ${SLOT_ORDER_SQL}
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit],
  );

  return { data: rows.map(toReading), page, limit, total, totalPages: Math.ceil(total / limit) };
}

async function create(userId, { date, slot, value }) {
  await assertDayHasRoom(userId, date, slot);
  try {
    const { rows } = await pool.query(
      `INSERT INTO readings (user_id, reading_date, slot, value_mgdl)
       VALUES ($1, $2, $3, $4)
       RETURNING id, reading_date, slot, value_mgdl`,
      [userId, date, slot, value],
    );
    await cache.clearReports(userId);
    return toReading(rows[0]);
  } catch (err) {
    throw translateUniqueViolation(err, slot);
  }
}

async function update(userId, id, { date, slot, value }) {
  // user_id in the WHERE clause is what stops one user editing another user's reading.
  const existing = await pool.query('SELECT 1 FROM readings WHERE id = $1 AND user_id = $2', [id, userId]);
  if (existing.rowCount === 0) throw new AppError(404, 'Reading not found.');

  await assertDayHasRoom(userId, date, slot, id);
  try {
    const { rows } = await pool.query(
      `UPDATE readings
       SET reading_date = $3, slot = $4, value_mgdl = $5, updated_at = now()
       WHERE id = $1 AND user_id = $2
       RETURNING id, reading_date, slot, value_mgdl`,
      [id, userId, date, slot, value],
    );
    await cache.clearReports(userId);
    return toReading(rows[0]);
  } catch (err) {
    throw translateUniqueViolation(err, slot);
  }
}

async function remove(userId, id) {
  const result = await pool.query('DELETE FROM readings WHERE id = $1 AND user_id = $2', [id, userId]);
  if (result.rowCount === 0) throw new AppError(404, 'Reading not found.');
  await cache.clearReports(userId);
}

module.exports = { list, create, update, remove, toReading, SLOT_ORDER_SQL };
