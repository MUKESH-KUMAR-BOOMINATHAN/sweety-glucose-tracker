const { pool } = require('../db/pool');
const AppError = require('../utils/AppError');

// The patients assigned to this doctor, with a small summary for the list page.
async function listPatients(doctorId) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email,
            COUNT(r.id)          AS reading_count,
            MAX(r.reading_date)  AS last_reading_date
     FROM doctor_patients dp
     JOIN users u ON u.id = dp.patient_id
     LEFT JOIN readings r ON r.user_id = u.id
     WHERE dp.doctor_id = $1
     GROUP BY u.id
     ORDER BY u.name`,
    [doctorId],
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    readingCount: Number(row.reading_count), // COUNT comes back as a string
    lastReadingDate: row.last_reading_date,
  }));
}

// The one place that decides whether a doctor may look at a patient. Unassigned patients get
// the same 404 as patients that do not exist, so a doctor cannot discover other accounts.
async function getAssignedPatient(doctorId, patientId) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email
     FROM doctor_patients dp JOIN users u ON u.id = dp.patient_id
     WHERE dp.doctor_id = $1 AND dp.patient_id = $2`,
    [doctorId, patientId],
  );
  if (!rows[0]) throw new AppError(404, 'Patient not found.');
  return rows[0];
}

// Assigns a patient to a doctor by email (used by the seed and the assign-doctor script).
async function assign(doctorEmail, patientEmail) {
  const { rows } = await pool.query(
    'SELECT id, email, role FROM users WHERE email = ANY($1::text[])',
    [[doctorEmail, patientEmail]],
  );
  const doctor = rows.find((u) => u.email === doctorEmail);
  const patient = rows.find((u) => u.email === patientEmail);
  if (!doctor) throw new Error(`No user with email ${doctorEmail}.`);
  if (doctor.role !== 'doctor') throw new Error(`${doctorEmail} is not a doctor account.`);
  if (!patient) throw new Error(`No user with email ${patientEmail}.`);
  if (patient.role !== 'patient') throw new Error(`${patientEmail} is not a patient account.`);

  await pool.query(
    'INSERT INTO doctor_patients (doctor_id, patient_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [doctor.id, patient.id],
  );
}

// ---- The patient's side: who may see my readings ----

async function listDoctorsOf(patientId) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, dp.created_at
     FROM doctor_patients dp JOIN users u ON u.id = dp.doctor_id
     WHERE dp.patient_id = $1
     ORDER BY dp.created_at, u.id`,
    [patientId],
  );
  return rows.map((row) => ({ id: row.id, name: row.name, email: row.email, sharedSince: row.created_at }));
}

// A patient chooses to share their readings with a doctor (consent comes from the patient, not the doctor).
async function shareWithDoctor(patientId, doctorEmail) {
  const { rows } = await pool.query("SELECT id, name, email FROM users WHERE email = $1 AND role = 'doctor'", [doctorEmail]);
  const doctor = rows[0];
  if (!doctor) throw new AppError(404, 'No doctor account was found with that email.', 'email');

  const result = await pool.query(
    'INSERT INTO doctor_patients (doctor_id, patient_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [doctor.id, patientId],
  );
  if (result.rowCount === 0) throw new AppError(409, 'You already share your readings with this doctor.', 'email');
  return { id: doctor.id, name: doctor.name, email: doctor.email };
}

// Stops sharing at once: the doctor loses access to every reading and report.
async function stopSharing(patientId, doctorId) {
  const result = await pool.query('DELETE FROM doctor_patients WHERE patient_id = $1 AND doctor_id = $2', [patientId, doctorId]);
  if (result.rowCount === 0) throw new AppError(404, 'Doctor not found.');
}

module.exports = { listPatients, getAssignedPatient, assign, listDoctorsOf, shareWithDoctor, stopSharing };
