// The four daily time slots. The key is what the API stores and expects; the label is what
// people see. The order here is the order of the day, so dropdowns and lists read naturally.
// `color` is the chart line colour. Colour follows the slot (never its position in a list), so
// "After lunch" is the same colour whatever else is showing. These four are the first four
// slots of a colour-blind-safe palette; they were checked with a palette validator.
export const SLOTS = [
  { key: 'morning_fasting', label: 'Morning (fasting)', color: '#257de0' },
  { key: 'after_breakfast', label: 'After breakfast', color: '#f47230' },
  { key: 'after_lunch', label: 'After lunch', color: '#00b894' },
  { key: 'after_dinner', label: 'After dinner', color: '#f2a600' },
];

export const SLOT_LABELS = Object.fromEntries(SLOTS.map((slot) => [slot.key, slot.label]));
