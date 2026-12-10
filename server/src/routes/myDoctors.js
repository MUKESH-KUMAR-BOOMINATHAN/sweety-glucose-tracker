const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const config = require('../config');
const doctorService = require('../services/doctorService');
const { requireAuth, requirePatient } = require('../middleware/auth');
const { shareWithDoctorSchema, parseOrThrow } = require('../validation/authSchemas');
const AppError = require('../utils/AppError');

// The patient controls who can see their readings.
router.use(requireAuth, requirePatient);

// Stops someone guessing doctor emails one after another. Disabled in tests.
const shareLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  skip: () => config.env === 'test',
  message: { error: { message: 'Too many attempts. Please try again in a few minutes.' } },
});

// GET /api/my-doctors
router.get('/', async (req, res) => {
  res.json({ data: await doctorService.listDoctorsOf(req.user.id) });
});

// POST /api/my-doctors  { email }   share my readings with this doctor
router.post('/', shareLimiter, async (req, res) => {
  const { email } = parseOrThrow(shareWithDoctorSchema, req.body);
  res.status(201).json(await doctorService.shareWithDoctor(req.user.id, email));
});

// DELETE /api/my-doctors/:doctorId   stop sharing
router.delete('/:doctorId', async (req, res) => {
  if (!/^\d+$/.test(req.params.doctorId)) throw new AppError(404, 'Doctor not found.');
  await doctorService.stopSharing(req.user.id, Number(req.params.doctorId));
  res.status(204).end();
});

module.exports = router;
