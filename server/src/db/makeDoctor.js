const { pool } = require('./pool');
const doctorService = require('../services/doctorService');

// Admin tool (there is no admin screen). Doctor accounts cannot be created through the public
// sign-up form, so nobody can make themselves a doctor.
//   npm run make-doctor -- doctor@example.com                      turn an existing account into a doctor
//   npm run make-doctor -- doctor@example.com patient@example.com  ...and assign that patient to them
async function main() {
  const [doctorEmail, patientEmail] = process.argv.slice(2).map((a) => a.trim().toLowerCase());
  if (!doctorEmail) throw new Error('Usage: npm run make-doctor -- <doctor-email> [<patient-email>]');

  const result = await pool.query("UPDATE users SET role = 'doctor' WHERE email = $1", [doctorEmail]);
  if (result.rowCount === 0) throw new Error(`No user with email ${doctorEmail}. Register it first.`);
  console.log(`${doctorEmail} is now a doctor.`);

  if (patientEmail) {
    await doctorService.assign(doctorEmail, patientEmail);
    console.log(`${patientEmail} is now assigned to ${doctorEmail}.`);
  }
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
