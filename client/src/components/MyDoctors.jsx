import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import FormField from './FormField.jsx';

const MIN_SEARCH_LENGTH = 2;
const SEARCH_DELAY_MS = 300; // wait for a pause in typing, so we do not search on every key

// The patient finds a doctor by name or email, sends a connection request, and the doctor has to
// accept it. Until then nothing is shared. Accepted doctors can be removed at any time.
export default function MyDoctors() {
  const [connections, setConnections] = useState(null); // accepted doctors and pending requests
  const [loadError, setLoadError] = useState(null);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null); // null = not searched yet
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);

  const [busyId, setBusyId] = useState(null); // the doctor a request is being sent to or removed
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let ignore = false;
    api
      .get('/my-doctors')
      .then((result) => {
        if (!ignore) setConnections(result.data);
      })
      .catch((err) => {
        if (!ignore) setLoadError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, []);

  // Search while typing, after a short pause. The cleanup cancels the timer and ignores a slow answer
  // that arrives after the person has typed something else.
  useEffect(() => {
    const text = query.trim();
    if (text.length < MIN_SEARCH_LENGTH) {
      setResults(null);
      setSearching(false);
      setSearchError(null);
      return undefined;
    }

    let ignore = false;
    setSearching(true);
    const timer = setTimeout(() => {
      api
        .get(`/my-doctors/search?q=${encodeURIComponent(text)}`)
        .then((result) => {
          if (ignore) return;
          setResults(result.data);
          setSearchError(null);
        })
        .catch((err) => {
          if (!ignore) setSearchError(err.message);
        })
        .finally(() => {
          if (!ignore) setSearching(false);
        });
    }, SEARCH_DELAY_MS);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [query]);

  const setResultStatus = (doctorId, status) =>
    setResults((current) => current && current.map((d) => (d.id === doctorId ? { ...d, status } : d)));

  async function handleRequest(doctor) {
    setNotice(null);
    setSearchError(null);
    setBusyId(doctor.id);
    try {
      await api.post('/my-doctors', { doctorId: doctor.id });
      setResultStatus(doctor.id, 'pending');
      setConnections((current) => [...current, { ...doctor, status: 'pending' }]);
      setNotice(`Request sent to ${doctor.name}. They can see your readings once they accept.`);
    } catch (err) {
      setSearchError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(doctor) {
    setNotice(null);
    setBusyId(doctor.id);
    try {
      await api.del(`/my-doctors/${doctor.id}`);
      setConnections((current) => current.filter((c) => c.id !== doctor.id));
      setResultStatus(doctor.id, null);
      setNotice(
        doctor.status === 'pending'
          ? `Request to ${doctor.name} cancelled.`
          : `${doctor.name} can no longer see your readings.`,
      );
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  const connected = (connections || []).filter((c) => c.status === 'accepted');
  const pending = (connections || []).filter((c) => c.status === 'pending');

  return (
    <section className="card" aria-labelledby="doctors-title">
      <h2 id="doctors-title">My doctors</h2>
      <p className="muted">
        Search for your doctor and send a connection request. Your doctor must accept it before they can see anything. They
        can only view your readings and reports, never change them, and you can disconnect at any time.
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

      {connections === null && !loadError && <p className="muted">Loading...</p>}

      {connections && (
        <>
          <h3>Connected</h3>
          {connected.length === 0 ? (
            <p className="muted">You are not connected with any doctor yet.</p>
          ) : (
            <ul className="doctor-list" aria-label="Connected doctors">
              {connected.map((doctor) => (
                <DoctorRow key={doctor.id} doctor={doctor}>
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={busyId === doctor.id}
                    onClick={() => handleRemove(doctor)}
                    aria-label={`Stop sharing with ${doctor.name}`}
                  >
                    Stop sharing
                  </button>
                </DoctorRow>
              ))}
            </ul>
          )}

          {pending.length > 0 && (
            <>
              <h3>Waiting for the doctor to accept</h3>
              <ul className="doctor-list" aria-label="Pending requests">
                {pending.map((doctor) => (
                  <DoctorRow key={doctor.id} doctor={doctor}>
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={busyId === doctor.id}
                      onClick={() => handleRemove(doctor)}
                      aria-label={`Cancel request to ${doctor.name}`}
                    >
                      Cancel request
                    </button>
                  </DoctorRow>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <h3>Find a doctor</h3>
      <div className="share-form">
        <FormField
          id="doctorSearch"
          label="Search by name or email"
          type="search"
          autoComplete="off"
          hint={`Type at least ${MIN_SEARCH_LENGTH} letters.`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          error={searchError}
        />
      </div>

      {searching && <p className="muted">Searching...</p>}
      {!searching && results && results.length === 0 && (
        <p className="muted">No doctor found. Check the spelling, or ask your doctor to sign up on Sweety first.</p>
      )}
      {results && results.length > 0 && (
        <ul className="doctor-list" aria-label="Search results">
          {results.map((doctor) => (
            <DoctorRow key={doctor.id} doctor={doctor}>
              {doctor.status === 'accepted' && <span className="status-text">Connected</span>}
              {doctor.status === 'pending' && <span className="status-text">Request sent</span>}
              {!doctor.status && (
                <button
                  type="button"
                  className="button"
                  disabled={busyId === doctor.id}
                  onClick={() => handleRequest(doctor)}
                  aria-label={`Send request to ${doctor.name}`}
                >
                  {busyId === doctor.id ? 'Sending...' : 'Send request'}
                </button>
              )}
            </DoctorRow>
          ))}
        </ul>
      )}
    </section>
  );
}

function DoctorRow({ doctor, children }) {
  return (
    <li>
      <span>
        <strong>{doctor.name}</strong> <span className="muted">{doctor.email}</span>
      </span>
      {children}
    </li>
  );
}
