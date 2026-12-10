const { z } = require('zod');
const AppError = require('../utils/AppError');
const { SLOTS } = require('../constants/slots');
const { isValidDate, isFutureDate } = require('../utils/dates');
const { parseOrThrow } = require('./authSchemas');

const VALUE_REQUIRED = 'Please enter a glucose value.';
const VALUE_RANGE = 'Value must be between 40 and 600 mg/dl.';

const date = z
  .string({ message: 'Please choose a date.' })
  .superRefine((value, ctx) => {
    if (!isValidDate(value)) {
      ctx.addIssue({ code: 'custom', message: 'Please choose a valid date.' });
    } else if (isFutureDate(value)) {
      ctx.addIssue({ code: 'custom', message: 'Date cannot be in the future.' });
    }
  });

// Rule 1 (required) and rule 2 (whole number 40-600) need different messages, so the value
// is checked by hand. Numbers and plain digit strings like "145" are accepted.
const value = z.unknown().transform((raw, ctx) => {
  const isBlank = raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '');
  if (isBlank) {
    ctx.addIssue({ code: 'custom', message: VALUE_REQUIRED });
    return z.NEVER;
  }

  const trimmed = typeof raw === 'string' ? raw.trim() : raw;
  const number = typeof trimmed === 'string' && /^\d+$/.test(trimmed) ? Number(trimmed) : trimmed;

  if (!Number.isInteger(number) || number < 40 || number > 600) {
    ctx.addIssue({ code: 'custom', message: VALUE_RANGE });
    return z.NEVER;
  }
  return number;
});

const readingSchema = z.object({
  date,
  slot: z.enum(SLOTS, { message: 'Please choose a time slot.' }),
  value,
});

// Query-string values are always strings, so check them before converting.
const positiveInt = (label) =>
  z
    .string()
    .regex(/^\d+$/, `${label} must be a positive whole number.`)
    .transform(Number)
    .refine((n) => n >= 1, `${label} must be a positive whole number.`);

const listQuerySchema = z
  .object({
    // An absurd page number would overflow the database's number type (a 500), so cap it.
    page: positiveInt('page')
      .refine((n) => n <= 1_000_000, 'page is too large.')
      .default(1),
    limit: positiveInt('limit')
      .refine((n) => n <= 100, 'limit cannot be more than 100.')
      .default(20),
    from: z.string().refine(isValidDate, 'from must be a valid date (YYYY-MM-DD).').optional(),
    to: z.string().refine(isValidDate, 'to must be a valid date (YYYY-MM-DD).').optional(),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: 'from must not be after to.',
    path: ['from'],
  });

const parseReading = (body) => parseOrThrow(readingSchema, body);
const parseListQuery = (query) => parseOrThrow(listQuerySchema, query);

// A reading id from the URL. Anything that is not a plain number cannot exist -> 404.
function parseId(raw) {
  if (!/^\d+$/.test(String(raw))) throw new AppError(404, 'Reading not found.');
  return Number(raw);
}

module.exports = { parseReading, parseListQuery, parseId, dateField: date };
