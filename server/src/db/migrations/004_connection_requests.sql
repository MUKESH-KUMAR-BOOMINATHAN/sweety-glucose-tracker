-- A patient now REQUESTS a connection and the doctor accepts it. Only 'accepted' rows give the doctor
-- access. Rows that already exist (from the seed or make-doctor) were created on purpose, so they
-- count as accepted: that is what the DEFAULT does for them.
ALTER TABLE doctor_patients
  ADD COLUMN status       TEXT NOT NULL DEFAULT 'accepted' CHECK (status IN ('pending', 'accepted')),
  ADD COLUMN responded_at TIMESTAMPTZ;

CREATE INDEX idx_doctor_patients_doctor_status ON doctor_patients (doctor_id, status);
