const { pool } = require('../db/pool');
const { DEFAULT_TARGETS } = require('../constants/profile');
const { ageOn } = require('../utils/dates');

const COLUMNS = `birth_date, height_cm, weight_kg, very_low, low, fasting_high, after_meal_high,
                 very_high, a1c_goal, in_target_goal`;

// Body mass index = kg / m^2, one decimal. null unless both height and weight are known.
function bmiOf(heightCm, weightKg) {
  if (!heightCm || !weightKg) return null;
  const metres = heightCm / 100;
  return Math.round((weightKg / (metres * metres)) * 10) / 10;
}

// Database row (snake_case, NUMERIC as text) -> API shape. With no row, everything is empty and the
// targets are the standard defaults.
function toProfile(row) {
  if (!row) {
    return { birthDate: null, age: null, heightCm: null, weightKg: null, bmi: null, targets: { ...DEFAULT_TARGETS } };
  }
  const weightKg = row.weight_kg === null ? null : Number(row.weight_kg);
  return {
    birthDate: row.birth_date, // DATE is kept as a plain 'YYYY-MM-DD' string (see db/pool.js)
    age: row.birth_date ? ageOn(row.birth_date) : null,
    heightCm: row.height_cm,
    weightKg,
    bmi: bmiOf(row.height_cm, weightKg),
    targets: {
      veryLow: row.very_low,
      low: row.low,
      fastingHigh: row.fasting_high,
      afterMealHigh: row.after_meal_high,
      veryHigh: row.very_high,
      a1cGoal: Number(row.a1c_goal),
      inTargetGoal: row.in_target_goal,
    },
  };
}

async function get(userId) {
  const { rows } = await pool.query(`SELECT ${COLUMNS} FROM user_profiles WHERE user_id = $1`, [userId]);
  return toProfile(rows[0]);
}

// Saves the whole profile (insert the first time, update after). user_id comes from the login,
// never from the request body, so nobody can write another user's profile.
async function save(userId, { birthDate, heightCm, weightKg, targets }) {
  const { rows } = await pool.query(
    `INSERT INTO user_profiles (user_id, ${COLUMNS})
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (user_id) DO UPDATE SET
       birth_date = EXCLUDED.birth_date, height_cm = EXCLUDED.height_cm, weight_kg = EXCLUDED.weight_kg,
       very_low = EXCLUDED.very_low, low = EXCLUDED.low, fasting_high = EXCLUDED.fasting_high,
       after_meal_high = EXCLUDED.after_meal_high, very_high = EXCLUDED.very_high,
       a1c_goal = EXCLUDED.a1c_goal, in_target_goal = EXCLUDED.in_target_goal, updated_at = now()
     RETURNING ${COLUMNS}`,
    [
      userId, birthDate, heightCm, weightKg,
      targets.veryLow, targets.low, targets.fastingHigh, targets.afterMealHigh,
      targets.veryHigh, targets.a1cGoal, targets.inTargetGoal,
    ],
  );
  return toProfile(rows[0]);
}

module.exports = { get, save, bmiOf, toProfile };
