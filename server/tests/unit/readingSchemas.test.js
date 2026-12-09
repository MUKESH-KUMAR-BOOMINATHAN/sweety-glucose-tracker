const { parseReading, parseListQuery, parseId } = require('../../src/validation/readingSchemas');

const valid = { date: '2026-10-15', slot: 'after_lunch', value: 145 };

// Helper: what error does this input produce?
function errorOf(fn) {
  try {
    fn();
  } catch (err) {
    return { status: err.status, message: err.message, field: err.field };
  }
  return null;
}

describe('parseReading: value', () => {
  test.each([40, 41, 145, 599, 600])('accepts %s', (value) => {
    expect(parseReading({ ...valid, value }).value).toBe(value);
  });

  test('accepts a digit string and converts it to a number', () => {
    expect(parseReading({ ...valid, value: '145' }).value).toBe(145);
    expect(parseReading({ ...valid, value: ' 145 ' }).value).toBe(145);
  });

  test.each([
    ['missing', undefined],
    ['null', null],
    ['an empty string', ''],
    ['spaces only', '   '],
  ])('rule 1: %s -> "Please enter a glucose value."', (_label, value) => {
    expect(errorOf(() => parseReading({ ...valid, value }))).toEqual({
      status: 400,
      message: 'Please enter a glucose value.',
      field: 'value',
    });
  });

  test.each([
    ['just below the minimum', 39],
    ['just above the maximum', 601],
    ['zero', 0],
    ['negative', -50],
    ['a decimal', 145.5],
    ['text', 'abc'],
    ['scientific notation', '1e2'],
    ['a decimal string', '145.5'],
    ['a boolean', true],
    ['an object', {}],
  ])('rule 2: %s -> "Value must be between 40 and 600 mg/dl."', (_label, value) => {
    expect(errorOf(() => parseReading({ ...valid, value }))).toEqual({
      status: 400,
      message: 'Value must be between 40 and 600 mg/dl.',
      field: 'value',
    });
  });
});

describe('parseReading: date and slot', () => {
  test('rule 5: a future date is rejected', () => {
    expect(errorOf(() => parseReading({ ...valid, date: '2999-01-01' }))).toEqual({
      status: 400,
      message: 'Date cannot be in the future.',
      field: 'date',
    });
  });

  test.each([
    ['an impossible date', '2026-02-30', 'Please choose a valid date.'],
    ['a wrong format', '15/10/2026', 'Please choose a valid date.'],
    ['missing', undefined, 'Please choose a date.'],
  ])('rejects %s', (_label, date, message) => {
    expect(errorOf(() => parseReading({ ...valid, date }))).toEqual({
      status: 400,
      message,
      field: 'date',
    });
  });

  test.each(['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'])(
    'accepts the slot %s',
    (slot) => {
      expect(parseReading({ ...valid, slot }).slot).toBe(slot);
    },
  );

  test.each([['brunch'], ['AFTER_LUNCH'], [''], [undefined]])('rejects the slot %p', (slot) => {
    expect(errorOf(() => parseReading({ ...valid, slot }))).toEqual({
      status: 400,
      message: 'Please choose a time slot.',
      field: 'slot',
    });
  });

  test('ignores extra fields such as user_id (they can never reach the database)', () => {
    const result = parseReading({ ...valid, user_id: 999, id: 5 });
    expect(result).toEqual({ date: '2026-10-15', slot: 'after_lunch', value: 145 });
  });
});

describe('parseListQuery', () => {
  test('uses defaults page=1, limit=20', () => {
    expect(parseListQuery({})).toEqual({ page: 1, limit: 20 });
  });

  test('converts strings to numbers', () => {
    expect(parseListQuery({ page: '3', limit: '50' })).toEqual({ page: 3, limit: 50 });
  });

  test.each([
    ['page=0', { page: '0' }, 'page must be a positive whole number.'],
    ['page=-1', { page: '-1' }, 'page must be a positive whole number.'],
    ['page=abc', { page: 'abc' }, 'page must be a positive whole number.'],
    ['limit=0', { limit: '0' }, 'limit must be a positive whole number.'],
    ['limit=101', { limit: '101' }, 'limit cannot be more than 100.'],
    ['an invalid from date', { from: '2026-13-01' }, 'from must be a valid date (YYYY-MM-DD).'],
    ['from after to', { from: '2026-10-20', to: '2026-10-01' }, 'from must not be after to.'],
  ])('rejects %s', (_label, query, message) => {
    expect(errorOf(() => parseListQuery(query)).message).toBe(message);
  });

  test('limit of exactly 100 is allowed', () => {
    expect(parseListQuery({ limit: '100' }).limit).toBe(100);
  });
});

describe('parseId', () => {
  test('converts a numeric string', () => {
    expect(parseId('42')).toBe(42);
  });

  test.each(['abc', '1.5', '-1', '', '1; DROP TABLE readings'])('treats %p as not found', (raw) => {
    expect(errorOf(() => parseId(raw))).toEqual({
      status: 404,
      message: 'Reading not found.',
      field: undefined,
    });
  });
});
