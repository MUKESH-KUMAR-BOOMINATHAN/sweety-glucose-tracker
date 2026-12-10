const { z } = require('zod');
const { DEFAULT_TARGETS, TARGET_RULES, BODY_RULES, MAX_AGE_YEARS } = require('../constants/profile');
const { isValidDate, isFutureDate, todayInTz } = require('../utils/dates');
const AppError = require('../utils/AppError');

// z.unknown() on its own makes zod 4 reject a key that is missing altogether. This pass-through
// step lets a missing key arrive as `undefined`, which the fields below treat as "not given".
const allowMissing = (schema) => z.preprocess((raw) => raw, schema);

const isBlank = (raw) => raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '');

// Turns a number or numeric text ("72.5") into a number; anything else becomes NaN.
const toNumber = (raw) => {
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string' && /^\d+(\.\d+)?$/.test(raw.trim())) return Number(raw.trim());
  return NaN;
};

function rangeMessage({ label, min, max, unit, decimal }) {
  return `${label} must be ${decimal ? 'a number' : 'a whole number'} between ${min} and ${max} ${unit}.`;
}

// One numeric setting. `onBlank` says what an empty value means: a default value, or null (not given).
function numberField(rule, onBlank) {
  return allowMissing(z.unknown().transform((raw, ctx) => {
    if (isBlank(raw)) return onBlank;

    const n = toNumber(raw);
    const wholeOk = rule.decimal ? Math.round(n * 10) === n * 10 : Number.isInteger(n);
    if (!Number.isFinite(n) || !wholeOk || n < rule.min || n > rule.max) {
      ctx.addIssue({ code: 'custom', message: rangeMessage(rule) });
      return z.NEVER;
    }
    return n;
  }));
}

const birthDate = allowMissing(z.unknown().transform((raw, ctx) => {
  if (isBlank(raw)) return null;
  if (typeof raw !== 'string' || !isValidDate(raw)) {
    ctx.addIssue({ code: 'custom', message: 'Please enter a valid date of birth.' });
    return z.NEVER;
  }
  if (isFutureDate(raw)) {
    ctx.addIssue({ code: 'custom', message: 'Date of birth cannot be in the future.' });
    return z.NEVER;
  }
  if (Number(todayInTz().slice(0, 4)) - Number(raw.slice(0, 4)) > MAX_AGE_YEARS) {
    ctx.addIssue({ code: 'custom', message: `Date of birth cannot be more than ${MAX_AGE_YEARS} years ago.` });
    return z.NEVER;
  }
  return raw;
}));

// A target left out falls back to the standard value, so a client may send only what it changed.
const targetShape = Object.fromEntries(
  Object.entries(TARGET_RULES).map(([key, rule]) => [key, numberField(rule, DEFAULT_TARGETS[key])]),
);

// The limits must make clinical sense relative to each other. The path says which field to flag.
const ORDER_RULES = [
  ['veryLow', 'low', (a, b) => a < b, 'Very low limit must be below the low limit.'],
  ['low', 'fastingHigh', (a, b) => a < b, 'Fasting target must be above the low limit.'],
  ['fastingHigh', 'afterMealHigh', (a, b) => a <= b, 'After-meal target cannot be below the fasting target.'],
  ['afterMealHigh', 'veryHigh', (a, b) => a < b, 'Very high limit must be above the after-meal target.'],
];

const targetsSchema = z.object(targetShape).superRefine((targets, ctx) => {
  for (const [lowerKey, upperKey, ok, message] of ORDER_RULES) {
    if (!ok(targets[lowerKey], targets[upperKey])) {
      ctx.addIssue({ code: 'custom', message, path: [upperKey] });
    }
  }
});

const profileSchema = z.object({
  birthDate,
  heightCm: numberField(BODY_RULES.heightCm, null),
  weightKg: numberField(BODY_RULES.weightKg, null),
  // `targets` may be left out entirely: every setting then takes its standard value.
  targets: z.preprocess((raw) => raw ?? {}, targetsSchema),
});

// Errors inside `targets` carry the path ['targets', 'low']; the field named in the error is the last part.
function parseProfile(body) {
  const result = profileSchema.safeParse(body ?? {});
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new AppError(400, issue.message, issue.path[issue.path.length - 1]);
  }
  return result.data;
}

module.exports = { parseProfile };
