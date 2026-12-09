const router = require('express').Router();
const readingService = require('../services/readingService');
const { requireAuth } = require('../middleware/auth');
const { parseReading, parseListQuery, parseId } = require('../validation/readingSchemas');

// Every route below needs a logged-in user. The user id always comes from the verified
// cookie (req.user), never from the request body or URL.
router.use(requireAuth);

router.get('/', async (req, res) => {
  const query = parseListQuery(req.query);
  res.json(await readingService.list(req.user.id, query));
});

router.post('/', async (req, res) => {
  const input = parseReading(req.body);
  const reading = await readingService.create(req.user.id, input);
  res.status(201).json(reading);
});

router.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const input = parseReading(req.body);
  res.json(await readingService.update(req.user.id, id, input));
});

router.delete('/:id', async (req, res) => {
  await readingService.remove(req.user.id, parseId(req.params.id));
  res.status(204).end();
});

module.exports = router;
