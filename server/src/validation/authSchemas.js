const { z } = require('zod');
const AppError = require('../utils/AppError');

const registerSchema = z.object({
  name: z
    .string({ message: 'Please enter your name.' })
    .trim()
    .min(1, 'Please enter your name.')
    .max(100, 'Name must be 100 characters or fewer.'),
  email: z
    .string({ message: 'Please enter your email.' })
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address.'),
  password: z
    .string({ message: 'Please enter a password.' })
    .min(8, 'Password must be at least 8 characters.')
    .max(72, 'Password must be 72 characters or fewer.'),
  // Patient unless the person says doctor AND knows the invite code (checked in authService).
  role: z.enum(['patient', 'doctor'], { message: 'Please choose an account type.' }).default('patient'),
  inviteCode: z.string().trim().max(200, 'The invite code is not valid.').optional(),
});

// The doctor a patient asks to connect with (chosen from the search results, so it is an id).
const connectRequestSchema = z.object({
  doctorId: z.coerce
    .number({ message: 'Please choose a doctor.' })
    .int('Please choose a doctor.')
    .positive('Please choose a doctor.'),
});

const loginSchema = z.object({
  email: z
    .string({ message: 'Please enter your email.' })
    .trim()
    .toLowerCase()
    .min(1, 'Please enter your email.'),
  password: z.string({ message: 'Please enter your password.' }).min(1, 'Please enter your password.'),
});

// Runs a schema and throws an AppError (400) carrying the FIRST problem found.
function parseOrThrow(schema, body) {
  const result = schema.safeParse(body ?? {});
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new AppError(400, issue.message, issue.path[0]);
  }
  return result.data;
}

module.exports = { registerSchema, loginSchema, connectRequestSchema, parseOrThrow };
