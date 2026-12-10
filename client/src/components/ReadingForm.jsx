import { useState } from 'react';
import FormField from './FormField.jsx';
import { SLOTS } from '../constants/slots.js';
import { todayLocal } from '../utils/dates.js';
import { validateReading } from '../utils/validation.js';

const FIELDS = ['date', 'slot', 'value'];

// The form for adding a reading, and (with `initial`) for editing one. The same component
// is used for both so the fields and the validation messages can never drift apart.
//
// onSubmit(values) must return a promise. If it rejects with an ApiError, the message is shown
// under the field the server names (for example "You already have an After lunch reading..."
// under the slot), or as a general message when no field is named.
export default function ReadingForm({ initial, onSubmit, onCancel }) {
  const editing = Boolean(initial);
  const today = todayLocal();

  const [values, setValues] = useState({
    date: initial?.date ?? today,
    slot: initial?.slot ?? SLOTS[0].key,
    value: initial ? String(initial.value) : '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    // Typing in a field removes that field's message. A message about the day as a whole
    // (the server reports "only 4 per day" on the date) also clears when the date or slot changes.
    setErrors((current) => ({ ...current, [name]: undefined }));
    setFormError(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const problems = validateReading(values, today);
    if (Object.keys(problems).length > 0) {
      setErrors(problems);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({ date: values.date, slot: values.slot, value: Number(values.value) });
      // Adding: clear the value ready for the next reading, but keep the date and slot.
      if (!editing) setValues((current) => ({ ...current, value: '' }));
      setErrors({});
      setFormError(null);
    } catch (err) {
      if (FIELDS.includes(err.field)) setErrors({ [err.field]: err.message });
      else setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label={editing ? 'Edit reading' : 'Add reading'}>
      {formError && (
        <div className="alert alert-error" role="alert">
          {formError}
        </div>
      )}

      <div className="form-row">
        <FormField
          id="date"
          label="Date"
          type="date"
          max={today}
          value={values.date}
          onChange={handleChange}
          error={errors.date}
        />
        <FormField
          id="slot"
          label="Time slot"
          as="select"
          value={values.slot}
          onChange={handleChange}
          error={errors.slot}
        >
          {SLOTS.map((slot) => (
            <option key={slot.key} value={slot.key}>
              {slot.label}
            </option>
          ))}
        </FormField>
        <FormField
          id="value"
          label="Glucose (mg/dl)"
          type="number"
          inputMode="numeric"
          min="40"
          max="600"
          step="1"
          value={values.value}
          onChange={handleChange}
          error={errors.value}
        />
      </div>

      <div className="form-actions">
        <button type="submit" className="button" disabled={submitting}>
          {submitting ? 'Saving...' : editing ? 'Save changes' : 'Add reading'}
        </button>
        {editing && (
          <button type="button" className="button button-secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
