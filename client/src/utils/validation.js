// Quick checks run in the browser so the user gets instant feedback without a round trip.
// The messages match the server's exactly. The SERVER still validates everything again,
// because the browser can always be bypassed: these checks are for convenience, not security.

// Deliberately simple: one @, something before it, a dot in the domain. The server is stricter.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLogin({ email, password }) {
  const errors = {};
  if (!email.trim()) errors.email = 'Please enter your email.';
  if (!password) errors.password = 'Please enter your password.';
  return errors;
}

// The rules a reading must follow that the browser can check on its own (rules 1, 2 and 5).
// "One reading per slot per day" and "max 4 per day" need the saved data, so only the server
// can check those; the form shows the server's message when it answers.
export function validateReading({ date, slot, value }, today) {
  const errors = {};

  if (!date) errors.date = 'Please choose a date.';
  else if (date > today) errors.date = 'Date cannot be in the future.';

  if (!slot) errors.slot = 'Please choose a time slot.';

  const text = String(value).trim();
  if (text === '') {
    errors.value = 'Please enter a glucose value.';
  } else if (!/^\d+$/.test(text) || Number(text) < 40 || Number(text) > 600) {
    // Not a whole number (for example 145.5 or -3), or outside the allowed range.
    errors.value = 'Value must be between 40 and 600 mg/dl.';
  }

  return errors;
}

export function validateRegister({ name, email, password, role = 'patient', inviteCode = '' }) {
  const errors = {};

  if (!name.trim()) errors.name = 'Please enter your name.';
  else if (name.trim().length > 100) errors.name = 'Name must be 100 characters or fewer.';

  if (!email.trim()) errors.email = 'Please enter your email.';
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Please enter a valid email address.';

  if (!password) errors.password = 'Please enter a password.';
  else if (password.length < 8) errors.password = 'Password must be at least 8 characters.';
  else if (password.length > 72) errors.password = 'Password must be 72 characters or fewer.';

  if (role === 'doctor' && !inviteCode.trim()) errors.inviteCode = 'Please enter the doctor invite code.';

  return errors;
}

// The profile form. `rules` (allowed range and label for each number) comes from the server, so
// the limits are written in one place only. Messages match the server's exactly.
export function validateProfile(values, rules, today) {
  const errors = {};
  const numbers = {};

  if (values.birthDate) {
    const year = Number(values.birthDate.slice(0, 4));
    if (values.birthDate > today) errors.birthDate = 'Date of birth cannot be in the future.';
    else if (Number(today.slice(0, 4)) - year > 120) errors.birthDate = 'Date of birth cannot be more than 120 years ago.';
  }

  const optional = ['heightCm', 'weightKg'];
  const required = ['veryLow', 'low', 'fastingHigh', 'afterMealHigh', 'veryHigh', 'a1cGoal', 'inTargetGoal'];

  for (const key of [...optional, ...required]) {
    const rule = rules[key];
    const text = String(values[key]).trim();

    if (text === '') {
      if (required.includes(key)) errors[key] = `Please enter the ${rule.label.toLowerCase()}.`;
      continue; // height and weight may be left empty
    }

    const n = Number(text);
    const shapeOk = rule.decimal ? /^\d+(\.\d)?$/.test(text) : /^\d+$/.test(text);
    if (!shapeOk || n < rule.min || n > rule.max) {
      errors[key] = `${rule.label} must be ${rule.decimal ? 'a number' : 'a whole number'} between ${rule.min} and ${rule.max} ${rule.unit}.`;
    } else {
      numbers[key] = n;
    }
  }

  // The limits must make sense relative to each other (only checked once each one is valid).
  const order = [
    ['veryLow', 'low', (a, b) => a < b, 'Very low limit must be below the low limit.'],
    ['low', 'fastingHigh', (a, b) => a < b, 'Fasting target must be above the low limit.'],
    ['fastingHigh', 'afterMealHigh', (a, b) => a <= b, 'After-meal target cannot be below the fasting target.'],
    ['afterMealHigh', 'veryHigh', (a, b) => a < b, 'Very high limit must be above the after-meal target.'],
  ];
  for (const [lowerKey, upperKey, ok, message] of order) {
    if (lowerKey in numbers && upperKey in numbers && !errors[upperKey] && !ok(numbers[lowerKey], numbers[upperKey])) {
      errors[upperKey] = message;
    }
  }

  return errors;
}
