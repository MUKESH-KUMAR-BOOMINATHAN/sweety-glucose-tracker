import { lazy, Suspense, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { fetchAllReadings } from '../api/readings.js';
import FormField from '../components/FormField.jsx';
import ReportCard from '../components/ReportCard.jsx';
import { formatRange, todayLocal } from '../utils/dates.js';

// The chart library is large and only this page needs it, so load it on demand instead of
// making every visitor download it up front.
const MonthChart = lazy(() => import('../components/MonthChart.jsx'));

export default function ReportsPage() {
  const today = todayLocal();
  const [date, setDate] = useState(today);
  const [report, setReport] = useState(null); // the three reports from the API
  const [monthReadings, setMonthReadings] = useState([]); // for the chart
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Mistakes in the date box are caught here, so we never ask the server about them.
  let dateError = null;
  if (!date) dateError = 'Please choose a date.';
  else if (date > today) dateError = 'Date cannot be in the future.';

  useEffect(() => {
    if (dateError) return undefined;

    let ignore = false; // a slow response for an old date must not replace a newer one
    setLoading(true);
    setLoadError(null);

    // The chart shows the month-to-date: the 1st of the month up to the selected date.
    const monthStart = `${date.slice(0, 8)}01`;

    // The report and the chart's readings do not depend on each other, so fetch both at once.
    Promise.all([api.get(`/reports?date=${date}`), fetchAllReadings({ from: monthStart, to: date })])
      .then(([reportData, readings]) => {
        if (ignore) return;
        setReport(reportData);
        setMonthReadings(readings);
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
  }, [date, dateError, reloadKey]);

  return (
    <div>
      <h1>Reports</h1>
      <p className="muted">
        Choose a date to see its daily report, the month so far, and the whole previous month.
      </p>

      {/* One filter row above everything it controls. */}
      <div className="card filter-row">
        <FormField
          id="reportDate"
          label="Report date"
          type="date"
          max={today}
          value={date}
          onChange={(event) => setDate(event.target.value)}
          error={dateError}
        />
        <button
          type="button"
          className="button button-secondary"
          onClick={() => setDate(today)}
          disabled={date === today}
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

      {loading && !report && <p className="muted">Loading reports...</p>}

      {report && (
        // While a new date loads, the old report stays visible but faded: no flash, no jump.
        <div className={loading ? 'is-loading' : undefined}>
          <div className="report-grid">
            <ReportCard
              id="daily"
              title="Daily"
              rangeText={formatRange(report.daily.range.from, report.daily.range.to)}
              stats={report.daily.stats}
              readings={report.daily.readings}
              emptyText="No readings on this day yet."
            />
            <ReportCard
              id="month-to-date"
              title="Month to date"
              rangeText={formatRange(report.monthToDate.range.from, report.monthToDate.range.to)}
              stats={report.monthToDate.stats}
              emptyText="No readings so far this month."
            />
            <ReportCard
              id="previous-month"
              title="Previous month"
              rangeText={formatRange(report.previousMonth.range.from, report.previousMonth.range.to)}
              stats={report.previousMonth.stats}
              emptyText="No readings in the previous month."
            />
          </div>

          <section className="card" aria-labelledby="chart-title">
            <h2 id="chart-title">Readings this month</h2>
            <p className="muted report-range">
              {formatRange(report.monthToDate.range.from, report.monthToDate.range.to)}
            </p>
            <Suspense fallback={<p className="muted">Loading chart...</p>}>
              <MonthChart
                readings={monthReadings}
                from={report.monthToDate.range.from}
                to={report.monthToDate.range.to}
              />
            </Suspense>
          </section>
        </div>
      )}
    </div>
  );
}
