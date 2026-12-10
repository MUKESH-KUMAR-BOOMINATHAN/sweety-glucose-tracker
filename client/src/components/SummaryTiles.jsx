import { GOALS } from '../constants/targets.js';

// The headline numbers a doctor looks at first. Each tile has a big value, a status word (never
// colour alone), and how it compares with the previous period.
export default function SummaryTiles({ report }) {
  const { current, previous, estimatedA1c, coverage, days, targets } = report;
  const vs = `vs previous ${days} days`;

  const tiles = [
    {
      label: 'Estimated A1c',
      value: estimatedA1c === null ? '–' : estimatedA1c,
      unit: estimatedA1c === null ? '' : '%',
      status:
        estimatedA1c === null
          ? { level: 'none', text: `Needs ${GOALS.minReadingsForA1c}+ readings` }
          : estimatedA1c < targets.a1cGoal
            ? { level: 'good', text: `Below ${targets.a1cGoal}% goal` }
            : estimatedA1c < targets.a1cGoal + 1
              ? { level: 'warn', text: `Above ${targets.a1cGoal}% goal` }
              : { level: 'alert', text: 'Well above goal' },
      note: estimatedA1c === null ? null : 'Estimate from average glucose',
    },
    {
      label: 'Average glucose',
      value: current.average ?? '–',
      unit: current.average === null ? '' : 'mg/dl',
      status: null,
      note: change(current.average, previous.average, 'mg/dl', vs),
    },
    {
      label: 'Readings in target',
      value: current.inTargetPct ?? '–',
      unit: current.inTargetPct === null ? '' : '%',
      status:
        current.inTargetPct === null
          ? null
          : current.inTargetPct >= targets.inTargetGoal
            ? { level: 'good', text: `Meets ${targets.inTargetGoal}% goal` }
            : current.inTargetPct >= 50
              ? { level: 'warn', text: `Below ${targets.inTargetGoal}% goal` }
              : { level: 'alert', text: 'Under half in target' },
      note: change(current.inTargetPct, previous.inTargetPct, 'points', vs),
    },
    {
      label: 'Variability (CV)',
      value: current.cv ?? '–',
      unit: current.cv === null ? '' : '%',
      status:
        current.cv === null || current.count < 10
          ? null
          : current.cv <= GOALS.cv
            ? { level: 'good', text: 'Stable' }
            : { level: 'warn', text: `Above ${GOALS.cv}%` },
      note: current.sd === null ? null : `Standard deviation ${current.sd} mg/dl`,
    },
    {
      label: `Low readings (<${targets.low})`,
      value: current.count === 0 ? '–' : current.lowCount,
      unit: current.count === 0 ? '' : current.lowCount === 1 ? 'reading' : 'readings',
      status:
        current.count === 0
          ? null
          : current.counts.very_low > 0
            ? { level: 'alert', text: `${current.counts.very_low} below ${targets.veryLow}` }
            : current.lowCount > 0
              ? { level: 'warn', text: 'Hypoglycaemia' }
              : { level: 'good', text: 'None' },
      note: null,
    },
    {
      label: 'Logging coverage',
      value: coverage.pct ?? '–',
      unit: '%',
      status:
        coverage.pct >= GOALS.coveragePct
          ? { level: 'good', text: 'Complete' }
          : coverage.pct >= 50
            ? { level: 'warn', text: 'Gaps in data' }
            : { level: 'alert', text: 'Mostly missing' },
      note: `${coverage.logged} of ${coverage.expected} readings, ${coverage.loggedDays} of ${days} days`,
    },
  ];

  return (
    <div className="tiles">
      {tiles.map((tile) => (
        <section key={tile.label} className="card tile" aria-label={tile.label}>
          <h3>{tile.label}</h3>
          <p className="tile-value">
            <span>{tile.value}</span>
            {tile.unit && <span className="stat-unit"> {tile.unit}</span>}
          </p>
          {tile.status && <span className={`status status-${tile.status.level}`}>{tile.status.text}</span>}
          {tile.note && <p className="tile-note">{tile.note}</p>}
        </section>
      ))}
    </div>
  );
}

// "▲ 4.2 mg/dl vs previous 30 days". Neutral wording: a higher or lower average is not always
// good or bad, so this only states the direction.
function change(now, before, unit, vs) {
  if (now === null || before === null) return null;
  const diff = Math.round((now - before) * 10) / 10;
  if (diff === 0) return `No change ${vs}`;
  return `${diff > 0 ? '▲' : '▼'} ${Math.abs(diff)} ${unit} ${vs}`;
}
