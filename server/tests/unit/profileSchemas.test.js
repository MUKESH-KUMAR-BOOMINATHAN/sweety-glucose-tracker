const { parseProfile } = require('../../src/validation/profileSchemas');
const { DEFAULT_TARGETS } = require('../../src/constants/profile');
const { ageOn } = require('../../src/utils/dates');
const { bmiOf } = require('../../src/services/profileService');

const fails = (body) => {
  try {
    parseProfile(body);
  } catch (err) {
    return err;
  }
  throw new Error('expected parseProfile to throw');
};

describe('parseProfile', () => {
  test('an empty body is valid: nothing given, standard targets', () => {
    expect(parseProfile({})).toEqual({ birthDate: null, heightCm: null, weightKg: null, targets: DEFAULT_TARGETS });
  });

  test('accepts full details, including numbers sent as text', () => {
    const out = parseProfile({ birthDate: '1980-05-17', heightCm: '172', weightKg: 70.5, targets: { fastingHigh: 120 } });
    expect(out).toMatchObject({ birthDate: '1980-05-17', heightCm: 172, weightKg: 70.5 });
    expect(out.targets).toEqual({ ...DEFAULT_TARGETS, fastingHigh: 120 });
  });

  test.each([
    [{ birthDate: '2999-01-01' }, 'birthDate', 'Date of birth cannot be in the future.'],
    [{ birthDate: '1800-01-01' }, 'birthDate', 'Date of birth cannot be more than 120 years ago.'],
    [{ birthDate: '2020-02-30' }, 'birthDate', 'Please enter a valid date of birth.'],
    [{ heightCm: 10 }, 'heightCm', 'Height must be a whole number between 50 and 250 cm.'],
    [{ heightCm: 170.5 }, 'heightCm', 'Height must be a whole number between 50 and 250 cm.'],
    [{ weightKg: 'abc' }, 'weightKg', 'Weight must be a number between 10 and 400 kg.'],
    [{ weightKg: 70.55 }, 'weightKg', 'Weight must be a number between 10 and 400 kg.'],
    [{ targets: { low: 20 } }, 'low', 'Low limit must be a whole number between 50 and 100 mg/dl.'],
  ])('rejects %j', (body, field, message) => {
    const err = fails(body);
    expect(err.status).toBe(400);
    expect(err.field).toBe(field);
    expect(err.message).toBe(message);
  });

  test.each([
    [{ veryLow: 80, low: 70 }, 'low', 'Very low limit must be below the low limit.'],
    [{ low: 100, fastingHigh: 100 }, 'fastingHigh', 'Fasting target must be above the low limit.'],
    [{ fastingHigh: 160, afterMealHigh: 150 }, 'afterMealHigh', 'After-meal target cannot be below the fasting target.'],
    [{ afterMealHigh: 250, veryHigh: 250 }, 'veryHigh', 'Very high limit must be above the after-meal target.'],
  ])('rejects targets that contradict each other: %j', (targets, field, message) => {
    const err = fails({ targets });
    expect(err.field).toBe(field);
    expect(err.message).toBe(message);
  });
});

describe('ageOn', () => {
  test('the birthday counts on the day itself', () => {
    expect(ageOn('2000-03-10', '2026-03-09')).toBe(25);
    expect(ageOn('2000-03-10', '2026-03-10')).toBe(26);
  });
});

describe('bmiOf', () => {
  test('kg / m^2 to one decimal, and null when either is missing', () => {
    expect(bmiOf(170, 72)).toBe(24.9);
    expect(bmiOf(null, 72)).toBeNull();
    expect(bmiOf(170, null)).toBeNull();
  });
});
