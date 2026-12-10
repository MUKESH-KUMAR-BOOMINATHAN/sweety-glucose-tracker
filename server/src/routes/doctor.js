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

// Doctors only. A doctor can look at a patient's data, never change it; the only thing they can change
// is their answer to a connection request.
router.use(requireAuth, requireDoctor);

// Connection requests from patients. A request gives the doctor no access until they accept it.
// (The id is named :requesterId, not :patientId, because :patientId below also checks the connection.)
const requesterId = (raw) => {
  if (!/^\d+$/.test(raw)) throw new AppError(404, 'Request not found.');
  return Number(raw);
};

// GET /api/doctor/requests
router.get('/requests', async (req, res) => {
  res.json({ data: await doctorService.listRequests(req.user.id) });
});

// POST /api/doctor/requests/:requesterId/accept
router.post('/requests/:requesterId/accept', async (req, res) => {
  await doctorService.respondToRequest(req.user.id, requesterId(req.params.requesterId), true);
  res.status(204).end();
});

// POST /api/doctor/requests/:requesterId/decline
router.post('/requests/:requesterId/decline', async (req, res) => {
  await doctorService.respondToRequest(req.user.id, requesterId(req.params.requesterId), false);
  res.status(204).end();
});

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
