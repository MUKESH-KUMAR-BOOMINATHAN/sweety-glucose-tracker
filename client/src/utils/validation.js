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

export function validateRegister({ name, email, password }) {
  const errors = {};

  if (!name.trim()) errors.name = 'Please enter your name.';
  else if (name.trim().length > 100) errors.name = 'Name must be 100 characters or fewer.';

  if (!email.trim()) errors.email = 'Please enter your email.';
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Please enter a valid email address.';

  if (!password) errors.password = 'Please enter a password.';
  else if (password.length < 8) errors.password = 'Password must be at least 8 characters.';
  else if (password.length > 72) errors.password = 'Password must be 72 characters or fewer.';

  return errors;
}
