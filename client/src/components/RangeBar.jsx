import { CATEGORIES, categoryHints } from '../constants/targets.js';

// A single stacked bar showing what share of readings fell in each category. Used large for the
// overall picture and small inside the time-of-day table.
//
// The bar is a picture, so it gets a text description; the exact percentages are also shown as
// text next to it (legend) or in neighbouring table cells.
export default function RangeBar({ summary, compact = false }) {
  if (summary.count === 0) return <span className="muted">–</span>;

  const parts = CATEGORIES.map((category) => ({
    ...category,
    n: summary.counts[category.key],
    share: (summary.counts[category.key] / summary.count) * 100,
  }));
  const description = parts
    .filter((part) => part.n > 0)
    .map((part) => `${Math.round(part.share)}% ${part.label.toLowerCase()}`)
    .join(', ');

  return (
    <div className={compact ? 'range-bar range-bar-compact' : 'range-bar'} role="img" aria-label={description}>
      {parts
        .filter((part) => part.n > 0)
        .map((part) => (
          <span
            key={part.key}
            className="range-seg"
            style={{ width: `${part.share}%`, background: part.color, color: part.ink }}
            title={`${part.label}: ${part.n} (${Math.round(part.share)}%)`}
          >
            {!compact && part.share >= 8 ? `${Math.round(part.share)}%` : ''}
          </span>
        ))}
    </div>
  );
}

// The key for the bar: each category with its range, count and share.
export function RangeLegend({ summary, targets }) {
  const hints = categoryHints(targets);
  return (
    <ul className="range-legend">
      {CATEGORIES.map((category) => {
        const n = summary.counts[category.key];
        const share = summary.count === 0 ? 0 : Math.round((n / summary.count) * 100);
        return (
          <li key={category.key}>
            <span className="swatch swatch-square" style={{ background: category.color }} aria-hidden="true" />
            <span>
              <strong>{category.label}</strong> <span className="muted">({hints[category.key]})</span>
            </span>
            <span className="range-legend-num">
              {n} · {share}%
            </span>
          </li>
        );
      })}
    </ul>
  );
}
