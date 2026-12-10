import { Link, useParams } from 'react-router-dom';
import ReportsPage from './ReportsPage.jsx';

// One assigned patient's report. A key on patientId resets the page's state when the doctor
// moves to another patient.
export default function DoctorPatientPage() {
  const { patientId } = useParams();
  return (
    <div>
      <p className="no-print">
        <Link to="/doctor">&larr; All patients</Link>
      </p>
      <ReportsPage key={patientId} patientId={patientId} />
    </div>
  );
}
