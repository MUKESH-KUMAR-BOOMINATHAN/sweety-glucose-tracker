import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import FormField from './FormField.jsx';

// The patient decides who can see their readings: add a doctor by email, remove them at any time.
export default function MyDoctors() {
  const [doctors, setDoctors] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let ignore = false;
    api
      .get('/my-doctors')
      .then((result) => {
        if (!ignore) setDoctors(result.data);
      })
      .catch((err) => {
        if (!ignore) setLoadError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, []);

  async function handleAdd(event) {
    event.preventDefault();
    setNotice(null);
    if (!email.trim()) {
      setEmailError("Please enter the doctor's email.");
      return;
    }

    setAdding(true);
    try {
      const doctor = await api.post('/my-doctors', { email: email.trim() });
      setDoctors((current) => [...current, doctor]);
      setEmail('');
      setEmailError(null);
      setNotice(`${doctor.name} can now see your readings and reports.`);
    } catch (err) {
      setEmailError(err.message);
    } finally {
      setAdding(false);
    }
  }

  async function handleRemove(doctor) {
    setNotice(null);
    try {
      await api.del(`/my-doctors/${doctor.id}`);
      setDoctors((current) => current.filter((d) => d.id !== doctor.id));
      setNotice(`${doctor.name} can no longer see your readings.`);
    } catch (err) {
      setLoadError(err.message);
    }
  }

  return (
    <section className="card" aria-labelledby="doctors-title">
      <h2 id="doctors-title">My doctors</h2>
      <p className="muted">
        Share your readings and reports with your doctor. They can only view them, never change them, and you can stop
        sharing at any time. Your doctor needs a doctor account on Sweety.
      </p>

      {loadError && (
        <div className="alert alert-error" role="alert">
          {loadError}
        </div>
      )}
      {notice && (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      )}

      {doctors === null && !loadError && <p className="muted">Loading...</p>}
      {doctors && doctors.length === 0 && <p className="muted">You are not sharing your readings with anyone.</p>}
      {doctors && doctors.length > 0 && (
        <ul className="doctor-list">
          {doctors.map((doctor) => (
            <li key={doctor.id}>
              <span>
                <strong>{doctor.name}</strong> <span className="muted">{doctor.email}</span>
              </span>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => handleRemove(doctor)}
                aria-label={`Stop sharing with ${doctor.name}`}
              >
                Stop sharing
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleAdd} noValidate aria-label="Share with a doctor" className="share-form">
        <FormField
          id="doctorEmail"
          label="Doctor's email"
          type="email"
          autoComplete="off"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setEmailError(null);
          }}
          error={emailError}
        />
        <button type="submit" className="button" disabled={adding}>
          {adding ? 'Sharing...' : 'Share with this doctor'}
        </button>
      </form>
    </section>
  );
}
