// The four daily time slots. The key is what the API stores and expects; the label is what
// people see. The order here is the order of the day, so dropdowns and lists read naturally.
export const SLOTS = [
  { key: 'morning_fasting', label: 'Morning (fasting)' },
  { key: 'after_breakfast', label: 'After breakfast' },
  { key: 'after_lunch', label: 'After lunch' },
  { key: 'after_dinner', label: 'After dinner' },
];

export const SLOT_LABELS = Object.fromEntries(SLOTS.map((slot) => [slot.key, slot.label]));
