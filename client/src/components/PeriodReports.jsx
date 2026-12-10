import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { SLOT_LABELS } from '../constants/slots.js';
import { formatDate, formatRange } from '../utils/dates.js';

// The three standard reports for one chosen date, straight from GET /api/reports:
//   Daily          the chosen date
//   Month-to-date  the 1st of that month up to the chosen date
//   Previous month the whole calendar month before it
// Each shows the highest, lowest and average (1 decimal) reading and the number of readings, or a
// friendly message when there are none. The daily report also lists every reading with its slot.
// `basePath` is the doctor's patient URL when a doctor is looking at a patient.
export default function PeriodReports({ date, basePath = '', reloadKey = 0 }) {
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let ignore = false; // a slow answer for an old date must not replace a newer one
    setLoading(true);
    setError(null);
    api
      .get(`${basePath}/reports?date=${date}`)
      .then((data) => {
        if (!ignore) setReport(data);
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [date, basePath, reloadKey, retry]);

  return (
    <section className="card" aria-labelledby="periods-title">
      <h2 id="periods-title">Daily, month-to-date and previous month</h2>
      <p className="muted report-range">
        Highest, lowest and average reading, and how many readings were logged, for the report date above.
      </p>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}{' '}
          <button type="button" className="link-button" onClick={() => setRetry((n) => n + 1)}>
            Try again
          </button>
        </div>
      )}
      {loading && !report && !error && <p className="muted">Loading reports...</p>}

      {report && (
        <div className={loading ? 'is-loading' : undefined}>
          <div className="period-grid">
            <PeriodCard title="Daily" report={report.daily} />
            <PeriodCard title="Month-to-date" report={report.monthToDate} />
            <PeriodCard title="Previous month" report={report.previousMonth} />
          </div>

          <h3 className="period-readings-title">Readings on {formatDate(report.daily.range.from)}</h3>
          {report.daily.readings.length === 0 ? (
            <p className="muted">No readings on this day.</p>
          ) : (
            <div className="table-wrap">
              <table className="readings-table">
                <thead>
                  <tr>
                    <th>Time slot</th>
                    <th>Glucose (mg/dl)</th>
                  </tr>
                </thead>
                <tbody>
                  {report.daily.readings.map((reading) => (
                    <tr key={reading.id}>
                      <td>{SLOT_LABELS[reading.slot]}</td>
                      <td>{reading.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function PeriodCard({ title, report }) {
  const { range, stats } = report;
  return (
    <article className="period-card" aria-label={title}>
      <h3>{title}</h3>
      <p className="muted period-range">{formatRange(range.from, range.to)}</p>
      {stats.count === 0 ? (
        <p className="empty-note">No readings for this period.</p>
      ) : (
        <dl className="period-stats">
          <div>
            <dt>Highest</dt>
            <dd>{stats.highest} mg/dl</dd>
          </div>
          <div>
            <dt>Lowest</dt>
            <dd>{stats.lowest} mg/dl</dd>
          </div>
          <div>
            <dt>Average</dt>
            <dd>{stats.average.toFixed(1)} mg/dl</dd>
          </div>
          <div>
            <dt>Readings</dt>
            <dd>{stats.count}</dd>
          </div>
        </dl>
      )}
    </article>
  );
}
