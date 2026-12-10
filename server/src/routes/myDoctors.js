const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const config = require('../config');
const doctorService = require('../services/doctorService');
const { requireAuth, requirePatient } = require('../middleware/auth');
const { connectRequestSchema, parseOrThrow } = require('../validation/authSchemas');
const AppError = require('../utils/AppError');

// The patient manages who they are connected with.
router.use(requireAuth, requirePatient);

// Searching and requesting are throttled so nobody can sweep the list of doctors or spam requests.
// Disabled in tests.
const limiter = (limit) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    skip: () => config.env === 'test',
    message: { error: { message: 'Too many attempts. Please try again in a few minutes.' } },
  });

// GET /api/my-doctors   my connections: accepted doctors and pending requests
router.get('/', async (req, res) => {
  res.json({ data: await doctorService.listDoctorsOf(req.user.id) });
});

// GET /api/my-doctors/search?q=rao   find doctors by name or email
router.get('/search', limiter(200), async (req, res) => {
  res.json({ data: await doctorService.searchDoctors(req.user.id, req.query.q) });
});

// POST /api/my-doctors  { doctorId }   ask a doctor to connect (nothing is shared until they accept)
router.post('/', limiter(30), async (req, res) => {
  const { doctorId } = parseOrThrow(connectRequestSchema, req.body);
  res.status(201).json(await doctorService.requestConnection(req.user.id, doctorId));
});

// DELETE /api/my-doctors/:doctorId   cancel a request, or stop sharing
router.delete('/:doctorId', async (req, res) => {
  if (!/^\d+$/.test(req.params.doctorId)) throw new AppError(404, 'Doctor not found.');
  await doctorService.removeConnection(req.user.id, Number(req.params.doctorId));
  res.status(204).end();
});

module.exports = router;
