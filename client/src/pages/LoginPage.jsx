import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import FormField from '../components/FormField.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { validateLogin } from '../utils/validation.js';

export default function LoginPage() {
  const { user, login } = useAuth();
  const location = useLocation();

  const [values, setValues] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({}); // problems with a specific field
  const [formError, setFormError] = useState(null); // a problem with the form as a whole
  const [submitting, setSubmitting] = useState(false);

  // Where to go after logging in: the page they were sent away from, or the readings page.
  const redirectTo = location.state?.from || (user?.role === 'doctor' ? '/doctor' : '/readings');

  // Already logged in (or just logged in): leave this page.
  if (user) return <Navigate to={redirectTo} replace />;

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined })); // typing clears that field's error
    setFormError(null);
  }

  async function handleSubmit(event) {
    event.preventDefault(); // stop the browser reloading the page

    const problems = validateLogin(values);
    if (Object.keys(problems).length > 0) {
      setErrors(problems);
      return;
    }

    setSubmitting(true);
    try {
      await login(values.email.trim(), values.password);
      // Success: `user` is now set, so the <Navigate> above sends them on.
    } catch (err) {
      if (err.field && err.field in values) setErrors({ [err.field]: err.message });
      else setFormError(err.message); // e.g. "Invalid email or password."
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-card">
      <h1>Log in</h1>
      <p className="muted">Welcome back. Log in to see your readings and reports.</p>

      {formError && (
        <div className="alert alert-error" role="alert">
          {formError}
        </div>
      )}

      {/* noValidate turns off the browser's own pop-up messages so ours are shown instead */}
      <form onSubmit={handleSubmit} noValidate>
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
          autoComplete="current-password"
          value={values.password}
          onChange={handleChange}
          error={errors.password}
        />
        <button type="submit" className="button" disabled={submitting}>
          {submitting ? 'Logging in...' : 'Log in'}
        </button>
      </form>

      <p className="auth-switch">
        New here? <Link to="/register">Create an account</Link>
      </p>
    </div>
  );
}
