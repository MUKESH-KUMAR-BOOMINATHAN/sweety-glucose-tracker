import { SLOT_LABELS } from '../constants/slots.js';
import { formatAverage } from '../utils/report.js';

// One report: its title, its date range, and the four numbers (highest, lowest, average, count).
// With no readings the API sends count 0 and null numbers, and we show a friendly message
// instead of a row of misleading zeros.
//
// `readings` (optional) adds a list under the numbers; the Daily report uses it to show each
// reading with its slot.
export default function ReportCard({ id, title, rangeText, stats, emptyText, readings }) {
  const empty = stats.count === 0;

  return (
    <section className="card report-card" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      <p className="muted report-range">{rangeText}</p>

      {empty ? (
        <p className="empty-state">{emptyText}</p>
      ) : (
        <dl className="stats">
          <Stat label="Highest" value={stats.highest} />
          <Stat label="Lowest" value={stats.lowest} />
          <Stat label="Average" value={formatAverage(stats.average)} />
          <Stat label="Readings" value={stats.count} unit="" />
        </dl>
      )}

      {readings && readings.length > 0 && (
        <ul className="daily-list" aria-label="Readings on this day">
          {readings.map((reading) => (
            <li key={reading.id}>
              <span>{SLOT_LABELS[reading.slot]}</span>
              <strong>{reading.value} mg/dl</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Stat({ label, value, unit = 'mg/dl' }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd>
        <span className="stat-value">{value}</span>
        {unit && <span className="stat-unit"> {unit}</span>}
      </dd>
    </div>
  );
}
