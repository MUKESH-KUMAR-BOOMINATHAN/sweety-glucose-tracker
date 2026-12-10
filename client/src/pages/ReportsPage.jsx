import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { fetchAllReadings } from '../api/readings.js';
import DayGrid from '../components/DayGrid.jsx';
import FormField from '../components/FormField.jsx';
import Observations from '../components/Observations.jsx';
import PeriodReports from '../components/PeriodReports.jsx';
import RangeBar, { RangeLegend } from '../components/RangeBar.jsx';
import SlotBreakdown from '../components/SlotBreakdown.jsx';
import SummaryTiles from '../components/SummaryTiles.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDate, formatRange, todayLocal } from '../utils/dates.js';
import { buildReport, getRanges } from '../utils/insights.js';

// The chart library is large and only this page needs it, so load it on demand instead of
// making every visitor download it up front.
const TrendChart = lazy(() => import('../components/TrendChart.jsx'));

const PERIODS = [
  { days: 14, label: 'Last 14 days' },
  { days: 30, label: 'Last 30 days' },
  { days: 90, label: 'Last 90 days' },
];

// A clinical summary of the patient's glucose readings, laid out for a doctor: headline measures,
// plain-language findings, the time of day that is the problem, the trend, and every reading.
// With `patientId` (a doctor viewing an assigned patient) it reads that patient's data through the
// read-only doctor API; without it, it shows the logged-in user's own report.
export default function ReportsPage({ patientId = null }) {
  const { user } = useAuth();
  const [patientName, setPatientName] = useState(null);
  const base = patientId ? `/doctor/patients/${patientId}` : null;
  const today = todayLocal();
  const [endDate, setEndDate] = useState(today);
  const [days, setDays] = useState(30);
  const [readings, setReadings] = useState(null); // current period AND the one before it
  const [profile, setProfile] = useState(null); // body details + this user's glucose targets
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Mistakes in the date box are caught here, so we never ask the server about them.
  let dateError = null;
  if (!endDate) dateError = 'Please choose a date.';
  else if (endDate > today) dateError = 'Date cannot be in the future.';

  // The profile only changes when the user saves it on the Profile page, so once per visit is enough.
  useEffect(() => {
    let ignore = false;
    api
      .get(base || '/profile')
      .then((data) => {
        if (ignore) return;
        setProfile(data.profile);
        if (data.patient) setPatientName(data.patient.name);
      })
      .catch((err) => {
        if (!ignore) setLoadError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, [base, reloadKey]);

  useEffect(() => {
    if (dateError) return undefined;

    let ignore = false; // a slow response for old settings must not replace a newer one
    setLoading(true);
    setLoadError(null);

    // Fetch the previous period as well, so every figure can be compared with it.
    const { current, previous } = getRanges(endDate, days);
    fetchAllReadings({ from: previous.from, to: current.to, basePath: base ? `${base}/readings` : '/readings' })
      .then((data) => {
        if (!ignore) setReadings({ data, endDate, days });
      })
      .catch((err) => {
        if (!ignore) setLoadError(err.message);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [endDate, days, dateError, reloadKey, base]);

  // Recalculate only when new readings arrive, not on every render. The report is built from the
  // settings the readings were fetched with, so the page never mixes old data with new settings.
  const report = useMemo(
    () => (readings && profile ? buildReport(readings.data, readings.endDate, readings.days, profile.targets) : null),
    [readings, profile],
  );

  return (
    <div className="report-page">
      <div className="report-heading">
        <div>
          <h1>Glucose report</h1>
          <p className="muted print-only-line">
            {report && `${formatRange(report.ranges.current.from, report.ranges.current.to)} · `}Printed {formatDate(today)}
          </p>
          <p className="muted no-print">A summary of blood-glucose readings for review with a doctor.</p>
          {profile && <PatientStrip name={patientId ? patientName : user?.name} profile={profile} isOwn={!patientId} />}
        </div>
        <button type="button" className="button button-secondary no-print" onClick={() => window.print()} disabled={!report}>
          Print / save as PDF
        </button>
      </div>

      <div className="card filter-row no-print">
        <FormField
          id="period"
          label="Period"
          as="select"
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
        >
          {PERIODS.map((period) => (
            <option key={period.days} value={period.days}>
              {period.label}
            </option>
          ))}
        </FormField>
        <FormField
          id="reportDate"
          label="Report date"
          type="date"
          max={today}
          value={endDate}
          onChange={(event) => setEndDate(event.target.value)}
          error={dateError}
        />
        <button
          type="button"
          className="button button-secondary"
          onClick={() => setEndDate(today)}
          disabled={endDate === today}
        >
          Today
        </button>
      </div>

      {loadError && (
        <div className="alert alert-error" role="alert">
          {loadError}{' '}
          <button type="button" className="link-button" onClick={() => setReloadKey((key) => key + 1)}>
            Try again
          </button>
        </div>
      )}

      {/* The three standard reports for the chosen date (daily, month-to-date, previous month). */}
      {!dateError && <PeriodReports date={endDate} basePath={base || ''} reloadKey={reloadKey} />}

      {loading && !report && <p className="muted">Loading report...</p>}

      {report && (
        // While new settings load, the old report stays visible but faded: no flash, no jump.
        <div className={loading ? 'is-loading' : undefined}>
          <p className="report-period">
            <strong>{formatRange(report.ranges.current.from, report.ranges.current.to)}</strong>
            <span className="muted">
              {' '}
              · compared with {formatRange(report.ranges.previous.from, report.ranges.previous.to)}
            </span>
          </p>

          {report.current.count === 0 ? (
            <p className="card empty-state">No readings in this period.</p>
          ) : (
            <>
              <SummaryTiles report={report} />

              <section className="card" aria-labelledby="findings-title">
                <h2 id="findings-title">Key findings</h2>
                <Observations items={report.observations} />
              </section>

              <section className="card" aria-labelledby="range-title">
                <h2 id="range-title">Where the readings fall</h2>
                <RangeBar summary={report.current} />
                <RangeLegend summary={report.current} targets={report.targets} />
              </section>

              <section className="card" aria-labelledby="slots-title">
                <h2 id="slots-title">By time of day</h2>
                <p className="muted report-range">
                  Shows whether the problem is fasting or after a particular meal. ▲▼ is the change in average
                  from the previous period.
                </p>
                <SlotBreakdown slots={report.slots} previousSlots={report.previousSlots} targets={report.targets} />
              </section>

              <section className="card" aria-labelledby="trend-title">
                <h2 id="trend-title">Trend</h2>
                <Suspense fallback={<p className="muted">Loading chart...</p>}>
                  <TrendChart data={report.trend} from={report.ranges.current.from} days={report.days} targets={report.targets} />
                </Suspense>
              </section>

              <section className="card" aria-labelledby="days-title">
                <h2 id="days-title">Day by day</h2>
                <p className="muted report-range">
                  Every reading, newest first. A dot (·) means nothing was logged.
                </p>
                <DayGrid rows={report.dayRows} targets={report.targets} />
              </section>

              <p className="report-footnote muted">
                Targets used (set in the patient's profile): fasting up to {report.targets.fastingHigh} mg/dl, after
                meals up to {report.targets.afterMealHigh} mg/dl; low below {report.targets.low}, very low below{' '}
                {report.targets.veryLow}, very high above {report.targets.veryHigh}; A1c goal{' '}
                {report.targets.a1cGoal}%. Estimated A1c is calculated from the average glucose (eAG = 28.7 × A1c −
                46.7) and, from a few finger-prick readings a day, is only an approximation of a laboratory A1c. This
                page summarises logged readings and is not a diagnosis.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// "Demo Patient · 45 yrs · 170 cm · 72 kg · BMI 24.9". Shown on screen and in print so a doctor
// sees who the readings belong to. With no details yet, it points to the Profile page instead.
function PatientStrip({ name, profile, isOwn }) {
  const details = [
    profile.age !== null && `${profile.age} yrs`,
    profile.heightCm !== null && `${profile.heightCm} cm`,
    profile.weightKg !== null && `${profile.weightKg} kg`,
    profile.bmi !== null && `BMI ${profile.bmi}`,
  ].filter(Boolean);

  return (
    <p className="patient-strip">
      <strong>{name}</strong>
      {details.length > 0 ? (
        <span> · {details.join(' · ')}</span>
      ) : isOwn ? (
        <span className="no-print muted">
          {' '}
          · <Link to="/profile">Add age, height and weight</Link> so the doctor sees them here
        </span>
      ) : null}
    </p>
  );
}
