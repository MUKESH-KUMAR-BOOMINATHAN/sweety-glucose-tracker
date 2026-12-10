import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SLOTS } from '../constants/slots.js';
import { formatDate, formatRange } from '../utils/dates.js';
import { buildChartData, chartDomain, chartTicks } from '../utils/report.js';

// Chart colours that are not series colours. Text keeps the normal text colours (never the line
// colour), and the grid is a faint solid hairline so it stays out of the way.
const GRID = '#e7e7e7';
const AXIS = '#c2c2c2';
const TEXT = '#666666';
const SURFACE = '#ffffff';

// A line chart of one month's readings: one line per time slot, one point per day.
// `from` and `to` are the month-to-date range, so day 1 is always the left edge.
//
// Only the line colours are NOT enough on their own (three of the four are below 3:1 contrast
// on white), so the same numbers are always available as a table underneath.
export default function MonthChart({ readings, from, to }) {
  const rows = buildChartData(readings);

  if (rows.length === 0) {
    return <p className="empty-state">No readings in this period to chart yet.</p>;
  }

  const lastDay = Number(to.slice(8, 10));
  const description =
    `Line chart of ${readings.length} readings from ${formatRange(from, to)}, ` +
    'with one line for each time slot. The same numbers are in the table below the chart.';

  return (
    <div>
      <div className="chart-box" role="img" aria-label={description}>
        <ResponsiveContainer width="100%" height={340}>
          <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis
              dataKey="day"
              type="number"
              domain={[1, Math.max(lastDay, 2)]}
              ticks={chartTicks(lastDay)}
              allowDecimals={false}
              stroke={AXIS}
              tick={{ fill: TEXT, fontSize: 12 }}
              tickLine={false}
              label={{ value: 'Day of the month', position: 'insideBottom', offset: -4, fill: TEXT, fontSize: 12 }}
              height={44}
            />
            <YAxis
              domain={chartDomain(rows)}
              stroke={AXIS}
              tick={{ fill: TEXT, fontSize: 12 }}
              tickLine={false}
              width={48}
              label={{ value: 'mg/dl', angle: -90, position: 'insideLeft', fill: TEXT, fontSize: 12 }}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ stroke: AXIS }} />
            {/* itemSorter={null} keeps the legend in the order of the day (morning first). The
                chart library would otherwise sort the entries alphabetically by name. */}
            <Legend itemSorter={null} verticalAlign="top" height={32} wrapperStyle={{ color: TEXT, fontSize: 13 }} />
            {SLOTS.map((slot) => (
              <Line
                key={slot.key}
                dataKey={slot.key}
                name={slot.label}
                type="monotone"
                stroke={slot.color}
                strokeWidth={2}
                // 8px markers with a 2px surface ring, so overlapping points stay readable
                dot={{ r: 4, fill: slot.color, stroke: SURFACE, strokeWidth: 2 }}
                activeDot={{ r: 6, fill: slot.color, stroke: SURFACE, strokeWidth: 2 }}
                connectNulls
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <details className="chart-table">
        <summary>View the chart data as a table</summary>
        <div className="table-wrap">
          <table className="readings-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                {SLOTS.map((slot) => (
                  <th key={slot.key} scope="col" className="numeric">
                    {slot.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.date}>
                  <th scope="row">{formatDate(row.date)}</th>
                  {SLOTS.map((slot) => (
                    <td key={slot.key} className="numeric">
                      {row[slot.key] ?? '–'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

// The box that appears when hovering a day. A coloured dot identifies each line, but the words
// and numbers use normal text colours.
function ChartTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;

  return (
    <div className="chart-tooltip">
      <strong>{formatDate(row.date)}</strong>
      <ul>
        {SLOTS.filter((slot) => row[slot.key] !== undefined).map((slot) => (
          <li key={slot.key}>
            <span className="swatch" style={{ background: slot.color }} aria-hidden="true" />
            <span>{slot.label}</span>
            <strong>{row[slot.key]} mg/dl</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
