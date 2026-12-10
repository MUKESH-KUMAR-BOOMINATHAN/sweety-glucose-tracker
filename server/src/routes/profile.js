const router = require('express').Router();
const profileService = require('../services/profileService');
const { requireAuth } = require('../middleware/auth');
const { parseProfile } = require('../validation/profileSchemas');
const { DEFAULT_TARGETS, TARGET_RULES, BODY_RULES } = require('../constants/profile');

router.use(requireAuth);

// The standard values and allowed ranges travel with every answer, so the browser never has its
// own copy to keep in step.
const withMeta = (profile) => ({ profile, defaults: DEFAULT_TARGETS, rules: { ...TARGET_RULES, ...BODY_RULES } });

// GET /api/profile
router.get('/', async (req, res) => {
  res.json(withMeta(await profileService.get(req.user.id)));
});

// PUT /api/profile  { birthDate, heightCm, weightKg, targets: { veryLow, low, ... } }
router.put('/', async (req, res) => {
  const input = parseProfile(req.body);
  res.json(withMeta(await profileService.save(req.user.id, input)));
});

module.exports = router;
