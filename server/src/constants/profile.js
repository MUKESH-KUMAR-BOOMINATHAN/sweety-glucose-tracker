// The standard glucose targets (mg/dl, plus two percentage goals) used until a user sets their own.
// This is the ONE place the defaults live: the API sends them to the browser, which shows them in
// "reset to standard values" and uses them for anything the user has not changed.
const DEFAULT_TARGETS = {
  veryLow: 54, // below this: level 2 hypoglycaemia
  low: 70, // below this: level 1 hypoglycaemia
  fastingHigh: 130, // upper end of the fasting target
  afterMealHigh: 180, // upper end of the after-meal target
  veryHigh: 250, // above this: very high
  a1cGoal: 7, // % - general adult goal
  inTargetGoal: 70, // % of readings that should be in target
};

// Allowed [min, max] for each setting, and the label used in error messages.
const TARGET_RULES = {
  veryLow: { min: 40, max: 90, label: 'Very low limit', unit: 'mg/dl' },
  low: { min: 50, max: 100, label: 'Low limit', unit: 'mg/dl' },
  fastingHigh: { min: 90, max: 200, label: 'Fasting target', unit: 'mg/dl' },
  afterMealHigh: { min: 120, max: 300, label: 'After-meal target', unit: 'mg/dl' },
  veryHigh: { min: 180, max: 400, label: 'Very high limit', unit: 'mg/dl' },
  a1cGoal: { min: 5, max: 12, label: 'A1c goal', unit: '%', decimal: true },
  inTargetGoal: { min: 1, max: 100, label: 'In-target goal', unit: '%' },
};

const BODY_RULES = {
  heightCm: { min: 50, max: 250, label: 'Height', unit: 'cm' },
  weightKg: { min: 10, max: 400, label: 'Weight', unit: 'kg', decimal: true },
};

const MAX_AGE_YEARS = 120;

module.exports = { DEFAULT_TARGETS, TARGET_RULES, BODY_RULES, MAX_AGE_YEARS };
