const authService = require('../services/authService');
const AppError = require('../utils/AppError');

const COOKIE_NAME = 'token';

// Runs before protected routes. Trusts only the signed cookie, never the request body,
// to decide who the user is.
async function requireAuth(req, res, next) {
  const token = req.cookies[COOKIE_NAME];
  if (!token) throw new AppError(401, 'Please log in.');

  let userId;
  try {
    userId = authService.verifyToken(token);
  } catch {
    throw new AppError(401, 'Your session has expired. Please log in again.');
  }

  const user = await authService.findById(userId);
  if (!user) throw new AppError(401, 'Please log in.');

  req.user = user; // later handlers use req.user.id
  next();
}

module.exports = { requireAuth, COOKIE_NAME };
