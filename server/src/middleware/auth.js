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

// Use after requireAuth. Patients get 403 on doctor-only routes.
function requireDoctor(req, res, next) {
  if (req.user.role !== 'doctor') throw new AppError(403, 'Only doctors can do this.');
  next();
}

// Use after requireAuth. Doctors get 403 on patient-only routes.
function requirePatient(req, res, next) {
  if (req.user.role !== 'patient') throw new AppError(403, 'Only patients can do this.');
  next();
}

module.exports = { requireAuth, requireDoctor, requirePatient, COOKIE_NAME };
