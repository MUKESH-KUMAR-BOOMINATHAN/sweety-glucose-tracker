import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import FormField from '../components/FormField.jsx';
import MyDoctors from '../components/MyDoctors.jsx';
import { ageOn, todayLocal } from '../utils/dates.js';
import { validateProfile } from '../utils/validation.js';

const BODY_KEYS = ['birthDate', 'heightCm', 'weightKg'];
const TARGET_KEYS = ['fastingHigh', 'afterMealHigh', 'low', 'veryLow', 'veryHigh', 'a1cGoal', 'inTargetGoal'];
const FIELD_IDS = [...BODY_KEYS, ...TARGET_KEYS];

// What the form shows next to each target. The label and allowed range come from the server.
const TARGET_HELP = {
  fastingHigh: 'Highest fasting (morning) value that counts as in target.',
  afterMealHigh: 'Highest value after breakfast, lunch or dinner that counts as in target.',
  low: 'Below this is treated as low (hypoglycaemia).',
  veryLow: 'Below this is treated as very low and flagged as needing attention.',
  veryHigh: 'Above this is treated as very high.',
  a1cGoal: 'Estimated A1c is compared with this goal.',
  inTargetGoal: 'Share of readings that should fall in target.',
};

// Everything in the form is text while typing; numbers are made only when saving.
const toForm = (profile) => ({
  birthDate: profile.birthDate ?? '',
  heightCm: profile.heightCm === null ? '' : String(profile.heightCm),
  weightKg: profile.weightKg === null ? '' : String(profile.weightKg),
  ...Object.fromEntries(TARGET_KEYS.map((key) => [key, String(profile.targets[key])])),
});

const toBody = (values) => ({
  birthDate: values.birthDate || null,
  heightCm: values.heightCm.trim() === '' ? null : Number(values.heightCm),
  weightKg: values.weightKg.trim() === '' ? null : Number(values.weightKg),
  targets: Object.fromEntries(TARGET_KEYS.map((key) => [key, Number(values[key])])),
});

export default function ProfilePage() {
  const today = todayLocal();
  const [meta, setMeta] = useState(null); // { defaults, rules } from the server
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false;
    setLoadError(null);
    api
      .get('/profile')
      .then((data) => {
        if (ignore) return;
        setMeta({ defaults: data.defaults, rules: data.rules });
        setValues(toForm(data.profile));
      })
      .catch((err) => {
        if (!ignore) setLoadError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  if (loadError) {
    return (
      <div className="alert alert-error" role="alert">
        {loadError}{' '}
        <button type="button" className="link-button" onClick={() => setReloadKey((key) => key + 1)}>
          Try again
        </button>
      </div>
    );
  }
  if (!values) return <p className="muted">Loading profile...</p>;

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
    setFormError(null);
    setSaved(false);
  }

  function resetTargets() {
    setValues((current) => ({
      ...current,
      ...Object.fromEntries(TARGET_KEYS.map((key) => [key, String(meta.defaults[key])])),
    }));
    setErrors({});
    setSaved(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const problems = validateProfile(values, meta.rules, today);
    if (Object.keys(problems).length > 0) {
      setErrors(problems);
      return;
    }

    setSaving(true);
    try {
      const data = await api.put('/profile', toBody(values));
      setValues(toForm(data.profile)); // show exactly what was stored
      setErrors({});
      setFormError(null);
      setSaved(true);
    } catch (err) {
      setSaved(false);
      if (FIELD_IDS.includes(err.field)) setErrors({ [err.field]: err.message });
      else setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // Live preview, worked out from what is typed (only when the typed values are usable).
  const age = values.birthDate && values.birthDate <= today ? ageOn(values.birthDate, today) : null;
  const height = Number(values.heightCm);
  const weight = Number(values.weightKg);
  const bmi = height >= 50 && weight > 0 ? Math.round((weight / (height / 100) ** 2) * 10) / 10 : null;

  const hint = (key) => `${TARGET_HELP[key]} Standard: ${meta.defaults[key]}. Allowed: ${meta.rules[key].min}–${meta.rules[key].max}.`;

  return (
    <div>
      <h1>Profile</h1>
      <p className="muted">
        Your basic details and glucose targets. The Reports page uses them to decide what counts as low, in
        target or high, and shows your details at the top so a doctor sees who the readings belong to.
      </p>

      <form onSubmit={handleSubmit} noValidate aria-label="Profile">
        {formError && (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        )}
        {saved && (
          <div className="alert alert-success" role="status">
            Profile saved.
          </div>
        )}

        <section className="card" aria-labelledby="about-title">
          <h2 id="about-title">About you</h2>
          <div className="form-row">
            <FormField
              id="birthDate"
              label="Date of birth"
              type="date"
              max={today}
              value={values.birthDate}
              onChange={handleChange}
              error={errors.birthDate}
            />
            <FormField
              id="heightCm"
              label="Height (cm)"
              type="number"
              inputMode="numeric"
              step="1"
              value={values.heightCm}
              onChange={handleChange}
              error={errors.heightCm}
            />
            <FormField
              id="weightKg"
              label="Weight (kg)"
              type="number"
              inputMode="decimal"
              step="0.1"
              value={values.weightKg}
              onChange={handleChange}
              error={errors.weightKg}
            />
          </div>
          <p className="muted profile-preview" aria-live="polite">
            {age !== null || bmi !== null
              ? [age !== null && `Age ${age}`, bmi !== null && `BMI ${bmi}`].filter(Boolean).join(' · ')
              : 'All of these are optional. Age and BMI are worked out for you.'}
          </p>
        </section>

        <section className="card" aria-labelledby="targets-title">
          <div className="section-head">
            <h2 id="targets-title">Glucose targets</h2>
            <button type="button" className="button button-secondary" onClick={resetTargets}>
              Reset to standard values
            </button>
          </div>
          <p className="muted report-range">
            All glucose values are in mg/dl. The standard values follow common adult guidance; if your doctor has
            given you different targets, enter them here.
          </p>
          <div className="targets-grid">
            {TARGET_KEYS.map((key) => (
              <FormField
                key={key}
                id={key}
                label={`${meta.rules[key].label} (${meta.rules[key].unit})`}
                type="number"
                inputMode={meta.rules[key].decimal ? 'decimal' : 'numeric'}
                step={meta.rules[key].decimal ? '0.1' : '1'}
                value={values[key]}
                onChange={handleChange}
                error={errors[key]}
                hint={hint(key)}
              />
            ))}
          </div>
        </section>

        <div className="form-actions">
          <button type="submit" className="button" disabled={saving}>
            {saving ? 'Saving...' : 'Save profile'}
          </button>
        </div>
      </form>

      <MyDoctors />
    </div>
  );
}
