// Fixed benchmarks the Reports page compares against. The glucose THRESHOLDS themselves (fasting
// target, low limit, and so on) are not here: they belong to each user and come from their profile
// (GET /api/profile), with the standard values supplied by the server.
export const GOALS = {
  cv: 36, // % - variability at or below this is considered stable
  coveragePct: 80, // % of the expected 4 readings a day that should be logged
  minReadingsForA1c: 20, // an estimate from fewer readings is not meaningful
  minReadingsForTrend: 5, // per period, to compare two periods
};

// The categories a reading can fall in, from lowest to highest. `color` is the fill, `ink` is the
// text colour used on top of it (both pairs meet 4.5:1 contrast).
export const CATEGORIES = [
  { key: 'very_low', label: 'Very low', color: '#912018', ink: '#ffffff', mark: '↓↓' },
  { key: 'low', label: 'Low', color: '#fda29b', ink: '#7a271a', mark: '↓' },
  { key: 'in_range', label: 'In target', color: '#abefc6', ink: '#074d31', mark: '' },
  { key: 'high', label: 'High', color: '#fedf89', ink: '#7a2e0e', mark: '↑' },
  { key: 'very_high', label: 'Very high', color: '#f79009', ink: '#4e1d09', mark: '↑↑' },
];

// What each category means in numbers, for the user's own thresholds.
export function categoryHints(t) {
  return {
    very_low: `below ${t.veryLow}`,
    low: `${t.veryLow}–${t.low - 1}`,
    in_range: `fasting up to ${t.fastingHigh}, after meals up to ${t.afterMealHigh}`,
    high: `above target, up to ${t.veryHigh}`,
    very_high: `above ${t.veryHigh}`,
  };
}
