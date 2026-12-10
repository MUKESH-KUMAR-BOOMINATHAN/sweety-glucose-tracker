const { pool } = require('../db/pool');
const AppError = require('../utils/AppError');

// A connection is a row in doctor_patients. The patient creates it as 'pending'; the doctor accepts
// it. Only 'accepted' rows ever give the doctor access to anything.

// ---- The doctor's side ----

// The doctor's accepted patients, with a small summary for the list page.
async function listPatients(doctorId) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email,
            COUNT(r.id)          AS reading_count,
            MAX(r.reading_date)  AS last_reading_date
     FROM doctor_patients dp
     JOIN users u ON u.id = dp.patient_id
     LEFT JOIN readings r ON r.user_id = u.id
     WHERE dp.doctor_id = $1 AND dp.status = 'accepted'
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

// The one place that decides whether a doctor may look at a patient: the connection must be
// accepted. Everyone else gets the same 404 as a patient who does not exist, so a doctor cannot
// discover accounts, and a pending request gives no access at all.
async function getAssignedPatient(doctorId, patientId) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email
     FROM doctor_patients dp JOIN users u ON u.id = dp.patient_id
     WHERE dp.doctor_id = $1 AND dp.patient_id = $2 AND dp.status = 'accepted'`,
    [doctorId, patientId],
  );
  if (!rows[0]) throw new AppError(404, 'Patient not found.');
  return rows[0];
}

// Requests waiting for this doctor's answer, oldest first.
async function listRequests(doctorId) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, dp.created_at
     FROM doctor_patients dp JOIN users u ON u.id = dp.patient_id
     WHERE dp.doctor_id = $1 AND dp.status = 'pending'
     ORDER BY dp.created_at, u.id`,
    [doctorId],
  );
  return rows.map((row) => ({ id: row.id, name: row.name, email: row.email, requestedAt: row.created_at }));
}

// Accept or decline. Declining deletes the request, so the patient can ask again later.
async function respondToRequest(doctorId, patientId, accept) {
  const result = accept
    ? await pool.query(
        `UPDATE doctor_patients SET status = 'accepted', responded_at = now()
         WHERE doctor_id = $1 AND patient_id = $2 AND status = 'pending'`,
        [doctorId, patientId],
      )
    : await pool.query(
        "DELETE FROM doctor_patients WHERE doctor_id = $1 AND patient_id = $2 AND status = 'pending'",
        [doctorId, patientId],
      );
  if (result.rowCount === 0) throw new AppError(404, 'Request not found.');
}

// ---- The patient's side ----

// "r***@test.com": enough to tell two doctors apart, without printing everyone's address.
function maskEmail(email) {
  const [local, domain] = email.split('@');
  return `${local[0]}***@${domain}`;
}

// Escape the characters that mean something in LIKE, so a search for "100%" finds only "100%".
const likePattern = (text) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

// Doctors whose name or email contains `query`, each with this patient's connection status.
async function searchDoctors(patientId, query) {
  const text = String(query || '').trim();
  if (text.length < 2) return [];

  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, dp.status
     FROM users u
     LEFT JOIN doctor_patients dp ON dp.doctor_id = u.id AND dp.patient_id = $1
     WHERE u.role = 'doctor' AND (u.name ILIKE $2 OR u.email ILIKE $2)
     ORDER BY u.name, u.id
     LIMIT 10`,
    [patientId, likePattern(text)],
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: maskEmail(row.email),
    status: row.status, // null (no connection), 'pending' or 'accepted'
  }));
}

// The patient's connections: accepted doctors first, then pending requests.
async function listDoctorsOf(patientId) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, dp.status, dp.created_at
     FROM doctor_patients dp JOIN users u ON u.id = dp.doctor_id
     WHERE dp.patient_id = $1
     ORDER BY (dp.status = 'accepted') DESC, dp.created_at, u.id`,
    [patientId],
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: maskEmail(row.email),
    status: row.status,
    since: row.created_at,
  }));
}

// The patient asks a doctor to connect. Nothing is shared until the doctor accepts.
async function requestConnection(patientId, doctorId) {
  const found = await pool.query("SELECT id, name FROM users WHERE id = $1 AND role = 'doctor'", [doctorId]);
  if (!found.rows[0]) throw new AppError(404, 'Doctor not found.');

  const result = await pool.query(
    "INSERT INTO doctor_patients (doctor_id, patient_id, status) VALUES ($1, $2, 'pending') ON CONFLICT DO NOTHING",
    [doctorId, patientId],
  );
  if (result.rowCount === 0) {
    const { rows } = await pool.query('SELECT status FROM doctor_patients WHERE doctor_id = $1 AND patient_id = $2', [doctorId, patientId]);
    throw new AppError(
      409,
      rows[0]?.status === 'accepted'
        ? 'You are already connected with this doctor.'
        : 'You already sent a request to this doctor.',
    );
  }
  return { id: found.rows[0].id, name: found.rows[0].name, status: 'pending' };
}

// Cancels a pending request, or ends an accepted connection: the doctor loses access at once.
async function removeConnection(patientId, doctorId) {
  const result = await pool.query('DELETE FROM doctor_patients WHERE patient_id = $1 AND doctor_id = $2', [patientId, doctorId]);
  if (result.rowCount === 0) throw new AppError(404, 'Doctor not found.');
}

// ---- Admin shortcut (npm run make-doctor): links a patient already accepted ----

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
    `INSERT INTO doctor_patients (doctor_id, patient_id, status, responded_at) VALUES ($1, $2, 'accepted', now())
     ON CONFLICT (doctor_id, patient_id) DO UPDATE SET status = 'accepted', responded_at = now()`,
    [doctor.id, patient.id],
  );
}

module.exports = {
  listPatients,
  getAssignedPatient,
  listRequests,
  respondToRequest,
  searchDoctors,
  listDoctorsOf,
  requestConnection,
  removeConnection,
  assign,
};
