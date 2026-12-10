-- Doctor role. Every user is a 'patient' unless made a doctor, so existing accounts need no backfill.
ALTER TABLE users
  ADD COLUMN role TEXT NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'doctor'));

-- Which patients a doctor may view. A doctor sees ONLY the patients listed here.
CREATE TABLE doctor_patients (
  doctor_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (doctor_id, patient_id),
  CHECK (doctor_id <> patient_id)
);

CREATE INDEX idx_doctor_patients_patient ON doctor_patients (patient_id);
