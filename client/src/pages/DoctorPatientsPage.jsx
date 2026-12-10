import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { formatDate } from '../utils/dates.js';

// The doctor's home: patients waiting for an answer, and the patients already connected.
export default function DoctorPatientsPage() {
  const [patients, setPatients] = useState(null);
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let ignore = false;
    Promise.all([api.get('/doctor/patients'), api.get('/doctor/requests')])
      .then(([patientData, requestData]) => {
        if (ignore) return;
        setPatients(patientData.data);
        setRequests(requestData.data);
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, []);

  async function respond(request, accept) {
    setNotice(null);
    setError(null);
    setBusyId(request.id);
    try {
      await api.post(`/doctor/requests/${request.id}/${accept ? 'accept' : 'decline'}`);
      setRequests((current) => current.filter((r) => r.id !== request.id));
      if (accept) {
        // Reload the list so the new patient shows with their reading count and last reading.
        const data = await api.get('/doctor/patients');
        setPatients(data.data);
        setNotice(`${request.name} is now one of your patients.`);
      } else {
        setNotice(`Request from ${request.name} declined.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  const loading = !patients && !error;

  return (
    <div>
      <h1>My patients</h1>
      <p className="muted">
        Patients connect with you by sending a request, which you accept or decline. You can view the readings and reports of
        patients you accepted, not change them.
      </p>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      )}
      {loading && <p className="muted">Loading patients...</p>}

      {requests && requests.length > 0 && (
        <section className="card" aria-labelledby="requests-title">
          <h2 id="requests-title">Connection requests ({requests.length})</h2>
          <p className="muted">These patients want to share their readings with you. They see nothing of each other, and you see nothing of theirs until you accept.</p>
          <ul className="doctor-list request-list">
            {requests.map((request) => (
              <li key={request.id}>
                <span>
                  <strong>{request.name}</strong> <span className="muted">{request.email}</span>
                  <span className="muted"> · requested {formatDate(request.requestedAt.slice(0, 10))}</span>
                </span>
                <span className="request-actions">
                  <button
                    type="button"
                    className="button"
                    disabled={busyId === request.id}
                    onClick={() => respond(request, true)}
                    aria-label={`Accept request from ${request.name}`}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={busyId === request.id}
                    onClick={() => respond(request, false)}
                    aria-label={`Decline request from ${request.name}`}
                  >
                    Decline
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {patients && patients.length === 0 && (
        <p className="card empty-state">
          No patients yet. Ask your patients to search for you by name or email on their Profile page and send a request.
        </p>
      )}

      {patients && patients.length > 0 && (
        <div className="card table-wrap">
          <table className="readings-table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Email</th>
                <th>Readings</th>
                <th>Last reading</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {patients.map((patient) => (
                <tr key={patient.id}>
                  <td>{patient.name}</td>
                  <td>{patient.email}</td>
                  <td>{patient.readingCount}</td>
                  <td>{patient.lastReadingDate ? formatDate(patient.lastReadingDate) : 'None yet'}</td>
                  <td>
                    <Link to={`/doctor/patients/${patient.id}`}>View report</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
