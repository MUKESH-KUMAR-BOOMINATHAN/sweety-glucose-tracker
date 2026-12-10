const router = require('express').Router();
const doctorService = require('../services/doctorService');
const readingService = require('../services/readingService');
const reportService = require('../services/reportService');
const profileService = require('../services/profileService');
const { requireAuth, requireDoctor } = require('../middleware/auth');
const { parseListQuery } = require('../validation/readingSchemas');
const { parseReportQuery } = require('../validation/reportSchemas');
const { todayInTz } = require('../utils/dates');
const AppError = require('../utils/AppError');

// Doctors only. Every route is read-only: a doctor can look, never change a patient's data.
router.use(requireAuth, requireDoctor);

// Turns :patientId into a number and checks the patient is assigned to THIS doctor.
router.param('patientId', async (req, res, next, raw) => {
  if (!/^\d+$/.test(raw)) throw new AppError(404, 'Patient not found.');
  req.patient = await doctorService.getAssignedPatient(req.user.id, Number(raw));
  next();
});

// GET /api/doctor/patients
router.get('/patients', async (req, res) => {
  res.json({ data: await doctorService.listPatients(req.user.id) });
});

// GET /api/doctor/patients/:patientId  (patient details plus their own glucose targets)
router.get('/patients/:patientId', async (req, res) => {
  res.json({ patient: req.patient, profile: await profileService.get(req.patient.id) });
});

// GET /api/doctor/patients/:patientId/readings?page=&limit=&from=&to=
router.get('/patients/:patientId/readings', async (req, res) => {
  res.json(await readingService.list(req.patient.id, parseListQuery(req.query)));
});

// GET /api/doctor/patients/:patientId/reports?date=2026-10-15
router.get('/patients/:patientId/reports', async (req, res) => {
  const { date } = parseReportQuery(req.query);
  res.json(await reportService.getReport(req.patient.id, date || todayInTz()));
});

module.exports = router;
