const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const config = require('../config');
const authService = require('../services/authService');
const { requireAuth, COOKIE_NAME } = require('../middleware/auth');
const { registerSchema, loginSchema, parseOrThrow } = require('../validation/authSchemas');

// A function (not a constant) so the setting is read each time a cookie is sent.
const cookieOptions = () => ({
  httpOnly: true, // JavaScript in the page cannot read it (protects against XSS)
  sameSite: 'lax', // not sent on cross-site POSTs (protects against CSRF)
  secure: config.cookieSecure, // HTTPS only in production (see COOKIE_SECURE in config.js)
});

function setLoginCookie(res, userId) {
  res.cookie(COOKIE_NAME, authService.signToken(userId), {
    ...cookieOptions(),
    maxAge: authService.TOKEN_TTL_SECONDS * 1000,
  });
}

// Slows down password-guessing. Disabled in tests so they are not throttled.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skip: () => config.env === 'test',
  message: { error: { message: 'Too many attempts. Please try again in a few minutes.' } },
});

router.post('/register', loginLimiter, async (req, res) => {
  const input = parseOrThrow(registerSchema, req.body);
  const user = await authService.register(input);
  setLoginCookie(res, user.id);
  res.status(201).json(user);
});

router.post('/login', loginLimiter, async (req, res) => {
  const input = parseOrThrow(loginSchema, req.body);
  const user = await authService.login(input);
  setLoginCookie(res, user.id);
  res.json(user);
});

router.post('/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME, cookieOptions());
  res.status(204).end();
});

router.get('/me', requireAuth, (req, res) => {
  res.json(req.user);
});

module.exports = router;
