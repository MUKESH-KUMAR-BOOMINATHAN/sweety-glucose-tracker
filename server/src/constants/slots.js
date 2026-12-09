// The four daily time slots. The key is what we store in the database and send over the API.
const SLOTS = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];

const SLOT_LABELS = {
  morning_fasting: 'Morning (fasting)',
  after_breakfast: 'After breakfast',
  after_lunch: 'After lunch',
  after_dinner: 'After dinner',
};

const MAX_READINGS_PER_DAY = SLOTS.length;

module.exports = { SLOTS, SLOT_LABELS, MAX_READINGS_PER_DAY };
