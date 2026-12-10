import { SLOTS } from '../constants/slots.js';

// The report API gives the average as a number (for example 137.5, or 110 for a whole number).
// Always show exactly one decimal so "110" and "110.0" never look like different precisions.
export function formatAverage(average) {
  return average.toFixed(1);
}

// Turns a list of readings into one row per DAY, which is the shape the line chart needs:
//   [{ day: 1, date: '2026-12-01', morning_fasting: 110, after_lunch: 140 }, ...]
// A slot with no reading that day simply has no key, so the chart can skip it.
export function buildChartData(readings) {
  const byDate = new Map();

  for (const reading of readings) {
    if (!byDate.has(reading.date)) {
      byDate.set(reading.date, { day: Number(reading.date.slice(8, 10)), date: reading.date });
    }
    byDate.get(reading.date)[reading.slot] = reading.value;
  }

  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// Y-axis range with a little room above and below, rounded to tens (for example 80-222 -> 70-230).
export function chartDomain(rows) {
  const values = rows.flatMap((row) => SLOTS.map((slot) => row[slot.key]).filter((v) => v !== undefined));
  if (values.length === 0) return [0, 100];
  return [Math.floor((Math.min(...values) - 10) / 10) * 10, Math.ceil((Math.max(...values) + 10) / 10) * 10];
}

// Which day numbers to label on the x-axis, so a long month does not become a wall of numbers.
export function chartTicks(lastDay) {
  const step = lastDay > 20 ? 5 : lastDay > 10 ? 2 : 1;
  const ticks = [];
  for (let day = 1; day <= lastDay; day += step) ticks.push(day);
  if (ticks[ticks.length - 1] !== lastDay && lastDay - ticks[ticks.length - 1] >= step / 2) ticks.push(lastDay);
  return ticks;
}
