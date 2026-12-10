import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import FormField from '../components/FormField.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { validateRegister } from '../utils/validation.js';

export default function RegisterPage() {
  const { user, register } = useAuth();

  const [values, setValues] = useState({ name: '', email: '', password: '', inviteCode: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isDoctor, setIsDoctor] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // "/" sends patients to Readings and doctors to My patients.
  if (user) return <Navigate to="/" replace />;

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
    setFormError(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const role = isDoctor ? 'doctor' : 'patient';
    const problems = validateRegister({ ...values, role });
    if (Object.keys(problems).length > 0) {
      setErrors(problems);
      return;
    }

    setSubmitting(true);
    try {
      await register(values.name.trim(), values.email.trim(), values.password, {
        role,
        inviteCode: isDoctor ? values.inviteCode.trim() : undefined,
      });
      // Registering also logs the user in, so the <Navigate> above takes over.
    } catch (err) {
      // The server names the field when it can (for example the email is already taken),
      // so the message appears right under the input it belongs to.
      if (err.field && err.field in values) setErrors({ [err.field]: err.message });
      else setFormError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-card">
      <h1>Create your account</h1>
      <p className="muted">Record your blood glucose readings and see how they change over time.</p>

      {formError && (
        <div className="alert alert-error" role="alert">
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <FormField
          id="name"
          label="Name"
          autoComplete="name"
          value={values.name}
          onChange={handleChange}
          error={errors.name}
        />
        <FormField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={handleChange}
          error={errors.email}
        />
        <FormField
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          value={values.password}
          onChange={handleChange}
          error={errors.password}
        />
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={isDoctor}
            onChange={(event) => {
              setIsDoctor(event.target.checked);
              setErrors((current) => ({ ...current, inviteCode: undefined }));
            }}
          />
          I am a doctor
        </label>
        {isDoctor && (
          <FormField
            id="inviteCode"
            label="Doctor invite code"
            type="password"
            autoComplete="off"
            hint="Ask the administrator of this system for the code. Patients do not need one."
            value={values.inviteCode}
            onChange={handleChange}
            error={errors.inviteCode}
          />
        )}
        <button type="submit" className="button" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Sign up'}
        </button>
      </form>

      <p className="auth-switch">
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </div>
  );
}
