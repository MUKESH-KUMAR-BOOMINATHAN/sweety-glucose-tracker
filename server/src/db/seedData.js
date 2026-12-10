const { SLOTS } = require('../constants/slots');
const { eachDate } = require('../utils/dates');

// How a typical day looks for each slot: average value (mg/dl), spread, and how likely the
// patient is to record that slot. Fasting readings are lowest; readings after meals are higher.
const PROFILE = {
  morning_fasting: { mean: 105, spread: 12, chance: 0.95 },
  after_breakfast: { mean: 150, spread: 18, chance: 0.9 },
  after_lunch: { mean: 140, spread: 18, chance: 0.85 },
  after_dinner: { mean: 148, spread: 20, chance: 0.9 },
};

const SKIPPED_DAY_CHANCE = 0.08; // days with no readings at all
const HIGH_DAY_CHANCE = 0.1; // days where every reading runs high
const HIGH_DAY_EXTRA = 35;
const MIN_VALUE = 60; // stay inside the valid 40-600 range, and look like a real patient
const MAX_VALUE = 260;

// A small, seedable random number generator (mulberry32). Math.random() cannot be seeded, and
// we want the demo data to be identical on every run.
function createRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; // a number from 0 up to (not including) 1
  };
}

// Normally distributed random number (mean 0, spread 1): most values near 0, few far away.
function gaussian(random) {
  const u = 1 - random(); // 1 - random() avoids log(0)
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const clamp = (value) => Math.min(MAX_VALUE, Math.max(MIN_VALUE, value));

// Each date gets its OWN random stream, started from (seed + the date). So a given date always
// produces the same readings, whatever range it is generated in. Re-seeding next month or next
// year therefore keeps every day that is still in range exactly as it was.
function randomForDate(seed, date) {
  const random = createRandom(seed + Number(date.replace(/-/g, '')) * 7919);
  random(); // the first number from a fresh stream is not very random, so discard it
  return random;
}

// Returns [{ date, slot, value }] for every date from `from` to `to` (inclusive).
// The same inputs always give the same output.
function generateReadings(from, to, seed = 2026) {
  const readings = [];

  for (const date of eachDate(from, to)) {
    const random = randomForDate(seed, date);
    const skipDay = random() < SKIPPED_DAY_CHANCE;
    const highDay = random() < HIGH_DAY_CHANCE;

    for (const slot of SLOTS) {
      const { mean, spread, chance } = PROFILE[slot];
      const recorded = random() < chance;
      const noise = gaussian(random);

      if (skipDay || !recorded) continue;
      const value = mean + noise * spread + (highDay ? HIGH_DAY_EXTRA : 0);
      readings.push({ date, slot, value: clamp(Math.round(value)) });
    }
  }
  return readings;
}

module.exports = { generateReadings, createRandom, PROFILE };
