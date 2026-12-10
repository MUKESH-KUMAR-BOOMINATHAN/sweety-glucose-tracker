import { CATEGORIES, GOALS } from '../constants/targets.js';
import { SLOTS, SLOT_LABELS } from '../constants/slots.js';
import { addDays, formatDate } from './dates.js';

// All the clinical calculations for the Reports page. Everything here is a pure function of the
// readings (no React, no network), so it is easy to check by hand.

const MEAL_SLOTS = SLOTS.filter((slot) => slot.key !== 'morning_fasting');

// `targets` is the user's own thresholds (their profile): { veryLow, low, fastingHigh,
// afterMealHigh, veryHigh, a1cGoal, inTargetGoal }.
export function targetHigh(slot, targets) {
  return slot === 'morning_fasting' ? targets.fastingHigh : targets.afterMealHigh;
}

// Which category one reading falls in. The upper limit depends on the slot.
export function classify(value, slot, targets) {
  if (value < targets.veryLow) return 'very_low';
  if (value < targets.low) return 'low';
  if (value <= targetHigh(slot, targets)) return 'in_range';
  if (value <= targets.veryHigh) return 'high';
  return 'very_high';
}

const round1 = (n) => Math.round(n * 10) / 10;
const pct = (part, whole) => (whole === 0 ? null : Math.round((part / whole) * 100));

// Estimated A1c from the average glucose (the ADAG formula: eAG = 28.7 x A1c - 46.7).
// It is only an estimate, and a rougher one from a few finger-prick readings than from a sensor.
export function estimateA1c(average) {
  return round1((average + 46.7) / 28.7);
}

// The numbers for one group of readings: average, spread, extremes, and how many fell in each
// category. With no readings, everything numeric is null (so the page shows a dash, not a zero).
export function summarize(readings, targets) {
  const counts = Object.fromEntries(CATEGORIES.map((category) => [category.key, 0]));
  const count = readings.length;
  if (count === 0) {
    return { count, counts, average: null, sd: null, cv: null, min: null, max: null, inTargetPct: null, lowCount: 0 };
  }

  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const reading of readings) {
    sum += reading.value;
    min = Math.min(min, reading.value);
    max = Math.max(max, reading.value);
    counts[classify(reading.value, reading.slot, targets)] += 1;
  }

  const average = sum / count;
  // Sample standard deviation (n - 1); a single reading has no spread.
  const squares = readings.reduce((total, reading) => total + (reading.value - average) ** 2, 0);
  const sd = count > 1 ? Math.sqrt(squares / (count - 1)) : 0;

  return {
    count,
    counts,
    average: round1(average),
    sd: round1(sd),
    cv: Math.round((sd / average) * 100),
    min,
    max,
    inTargetPct: pct(counts.in_range, count),
    lowCount: counts.very_low + counts.low,
  };
}

// Readings grouped by time-of-day slot, each with its own summary.
export function summarizeBySlot(readings, targets) {
  return Object.fromEntries(
    SLOTS.map((slot) => [slot.key, summarize(readings.filter((reading) => reading.slot === slot.key), targets)]),
  );
}

// One row per day, newest first, for the day-by-day grid. Days with no readings are kept (as empty
// rows) so a doctor can see the gaps in logging as well as the values.
export function buildDayRows(readings, from, to) {
  const byDate = new Map();
  for (const reading of readings) {
    if (!byDate.has(reading.date)) byDate.set(reading.date, {});
    byDate.get(reading.date)[reading.slot] = reading.value;
  }

  const rows = [];
  for (let date = to; date >= from; date = addDays(date, -1)) {
    rows.push({ date, values: byDate.get(date) ?? {} });
  }
  return rows;
}

// Daily points for the trend chart: x is the number of days since `from`, with one value per slot
// and the average of that day's readings.
export function buildTrendData(readings, from) {
  const byDate = new Map();
  for (const reading of readings) {
    if (!byDate.has(reading.date)) byDate.set(reading.date, { date: reading.date, sum: 0, n: 0 });
    const row = byDate.get(reading.date);
    row[reading.slot] = reading.value;
    row.sum += reading.value;
    row.n += 1;
  }

  return [...byDate.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ sum, n, ...row }) => ({
      ...row,
      x: daysBetween(from, row.date),
      dayAverage: Math.round(sum / n),
    }));
}

export function daysBetween(from, to) {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
}

// The window of `days` days ending on `to`, and the equal window just before it.
export function getRanges(to, days) {
  const from = addDays(to, -(days - 1));
  const previousTo = addDays(from, -1);
  return {
    current: { from, to },
    previous: { from: addDays(previousTo, -(days - 1)), to: previousTo },
  };
}

// ---------- observations ----------

const LEVEL_ORDER = { alert: 0, warn: 1, info: 2, good: 3 };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Plain-language findings, most serious first. Each is { level, title, text }.
// They describe what the numbers show; they do not diagnose or advise treatment.
function buildObservations({ readings, current, previous, slots, days, targets }) {
  const out = [];
  const add = (level, title, text) => out.push({ level, title, text });

  // --- low readings
  if (current.lowCount > 0) {
    const lows = readings.filter((r) => ['very_low', 'low'].includes(classify(r.value, r.slot, targets)));
    const perSlot = SLOTS.map((slot) => ({ slot, n: lows.filter((r) => r.slot === slot.key).length }));
    const worstSlot = perSlot.reduce((a, b) => (b.n > a.n ? b : a));
    const latest = lows.reduce((a, b) => (b.date > a.date ? b : a));
    const severe = current.counts.very_low;
    add(
      severe > 0 ? 'alert' : 'warn',
      'Low glucose readings',
      `${plural(current.lowCount, 'reading')} below ${targets.low} mg/dl` +
        (severe > 0 ? `, ${severe} of them below ${targets.veryLow}` : '') +
        `. Most often: ${SLOT_LABELS[worstSlot.slot.key]} (${worstSlot.n}). ` +
        `Most recent: ${latest.value} mg/dl, ${SLOT_LABELS[latest.slot]}, ${formatDate(latest.date)}.`,
    );
  }

  // --- very high readings
  if (current.counts.very_high > 0) {
    const peak = readings.reduce((a, b) => (b.value > a.value ? b : a));
    add(
      'warn',
      'Very high readings',
      `${plural(current.counts.very_high, 'reading')} above ${targets.veryHigh} mg/dl. ` +
        `Highest: ${peak.value} mg/dl, ${SLOT_LABELS[peak.slot]}, ${formatDate(peak.date)}.`,
    );
  }

  // --- fasting control
  const fasting = slots.morning_fasting;
  if (fasting.count >= 3) {
    const above = fasting.counts.high + fasting.counts.very_high;
    const abovePct = pct(above, fasting.count);
    if (fasting.average > targets.fastingHigh) {
      add(
        'warn',
        'Fasting glucose above target',
        `Fasting average is ${fasting.average} mg/dl (target up to ${targets.fastingHigh}); ` +
          `${abovePct}% of fasting readings were above target.`,
      );
    } else if (abovePct >= 30) {
      add(
        'info',
        'Fasting glucose often above target',
        `Fasting average is ${fasting.average} mg/dl, but ${abovePct}% of fasting readings were above ${targets.fastingHigh}.`,
      );
    } else {
      add('good', 'Fasting glucose on target', `Fasting average is ${fasting.average} mg/dl (target up to ${targets.fastingHigh}).`);
    }
  }

  // --- after-meal control: name the meal that is hardest to control
  const meals = MEAL_SLOTS.map((slot) => {
    const s = slots[slot.key];
    return { slot, s, abovePct: s.count >= 3 ? pct(s.counts.high + s.counts.very_high, s.count) : null };
  }).filter((meal) => meal.abovePct !== null);

  if (meals.length > 0) {
    const worst = meals.reduce((a, b) => (b.abovePct > a.abovePct ? b : a));
    if (worst.abovePct >= 30) {
      add(
        'warn',
        `${worst.slot.label} readings run high`,
        `${worst.abovePct}% of ${worst.slot.label.toLowerCase()} readings were above ${targets.afterMealHigh} mg/dl ` +
          `(average ${worst.s.average}, highest ${worst.s.max}).`,
      );
    } else {
      add('good', 'After-meal readings mostly on target', `No meal had more than ${worst.abovePct}% of readings above ${targets.afterMealHigh} mg/dl.`);
    }
  }

  // --- variability
  if (current.count >= 10 && current.cv > GOALS.cv) {
    add(
      'warn',
      'Glucose varies a lot',
      `Coefficient of variation is ${current.cv}% (stable is ${GOALS.cv}% or lower), ` +
        `with readings ranging from ${current.min} to ${current.max} mg/dl.`,
    );
  }

  // --- change since the previous period
  if (current.count >= GOALS.minReadingsForTrend && previous.count >= GOALS.minReadingsForTrend) {
    const change = round1(current.average - previous.average);
    const text = `Average ${previous.average} → ${current.average} mg/dl compared with the previous ${days} days.`;
    if (change >= 10) add('warn', `Average glucose up ${change} mg/dl`, text);
    else if (change <= -10) add('good', `Average glucose down ${Math.abs(change)} mg/dl`, text);
    else add('info', 'Average glucose stable', text);
  }

  // --- how much to trust the above
  const expected = days * 4;
  const coveragePct = pct(current.count, expected);
  if (coveragePct < 70) {
    add(
      coveragePct < 50 ? 'warn' : 'info',
      'Incomplete logging',
      `Only ${plural(current.count, 'reading')} of ${expected} expected (${coveragePct}%). Interpret the figures with caution.`,
    );
  }

  return out.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
}

// Everything the page needs, from the readings of the current AND previous period.
export function buildReport(readings, to, days, targets) {
  const ranges = getRanges(to, days);
  const inRange = (range) => (r) => r.date >= range.from && r.date <= range.to;

  const currentReadings = readings.filter(inRange(ranges.current));
  const previousReadings = readings.filter(inRange(ranges.previous));

  const current = summarize(currentReadings, targets);
  const previous = summarize(previousReadings, targets);
  const slots = summarizeBySlot(currentReadings, targets);
  const previousSlots = summarizeBySlot(previousReadings, targets);

  const expected = days * 4;
  const loggedDays = new Set(currentReadings.map((r) => r.date)).size;

  return {
    days,
    targets,
    ranges,
    current,
    previous,
    slots,
    previousSlots,
    estimatedA1c: current.count >= GOALS.minReadingsForA1c ? estimateA1c(current.average) : null,
    coverage: { logged: current.count, expected, pct: pct(current.count, expected), loggedDays },
    observations: buildObservations({ readings: currentReadings, current, previous, slots, days, targets }),
    dayRows: buildDayRows(currentReadings, ranges.current.from, ranges.current.to),
    trend: buildTrendData(currentReadings, ranges.current.from),
  };
}
