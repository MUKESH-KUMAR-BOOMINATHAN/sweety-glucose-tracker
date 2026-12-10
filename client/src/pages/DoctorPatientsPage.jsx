import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { formatDate } from '../utils/dates.js';

// The doctor's home: the patients assigned to them.
export default function DoctorPatientsPage() {
  const [patients, setPatients] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let ignore = false;
    api
      .get('/doctor/patients')
      .then((data) => {
        if (!ignore) setPatients(data.data);
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <div>
      <h1>My patients</h1>
      <p className="muted">Patients assigned to you. You can view their readings and reports, not change them.</p>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {!patients && !error && <p className="muted">Loading patients...</p>}

      {patients && patients.length === 0 && (
        <p className="card empty-state">No patients are assigned to you yet.</p>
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
