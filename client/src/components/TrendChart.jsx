import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SLOTS } from '../constants/slots.js';
import { addDays, formatDate, formatDayMonth } from '../utils/dates.js';

const GRID = '#e7e7e7';
const AXIS = '#c2c2c2';
const TEXT = '#666666';
const SURFACE = '#ffffff';

// Every reading as a dot (coloured by time of day), a thin line through each day's average, and the
// target band shaded so out-of-range readings stand out. The same numbers are in the day-by-day
// grid below the chart, which is why the chart itself is described rather than read out.
export default function TrendChart({ data, from, days, targets }) {
  if (data.length === 0) {
    return <p className="empty-state">No readings in this period to chart yet.</p>;
  }

  const values = data.flatMap((row) => SLOTS.map((slot) => row[slot.key]).filter((v) => v !== undefined));
  const low = Math.min(targets.low - 10, ...values);
  const high = Math.max(targets.afterMealHigh + 20, ...values);
  const domain = [Math.floor((low - 5) / 10) * 10, Math.ceil((high + 5) / 10) * 10];

  const step = days <= 14 ? 1 : days <= 30 ? 5 : 15;
  const ticks = [];
  for (let x = 0; x < days; x += step) ticks.push(x);
  if (days - 1 - ticks[ticks.length - 1] >= step / 2) ticks.push(days - 1);

  const description =
    `Chart of ${values.length} readings from ${formatDate(from)} to ${formatDate(addDays(from, days - 1))}. ` +
    `The shaded band is the target range ${targets.low} to ${targets.afterMealHigh} mg/dl. ` +
    'The same numbers are in the day-by-day table below.';

  return (
    <div className="chart-box">
      {/* Our own legend instead of the chart library's: it wraps onto more lines on a narrow screen
          instead of overlapping the plot. */}
      <ul className="chart-legend" aria-hidden="true">
        {SLOTS.map((slot) => (
          <li key={slot.key}>
            <span className="swatch" style={{ background: slot.color }} />
            {slot.label}
          </li>
        ))}
        <li>
          <span className="swatch-line" />
          Daily average
        </li>
      </ul>
      <div role="img" aria-label={description}>
      <ResponsiveContainer width="100%" height={320}>
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          {/* The target band: from the low limit up to the after-meal target. */}
          <ReferenceArea y1={targets.low} y2={targets.afterMealHigh} fill="#12b76a" fillOpacity={0.09} ifOverflow="extendDomain" />
          <ReferenceLine y={targets.low} stroke="#b42318" strokeDasharray="4 4" />
          <ReferenceLine y={targets.afterMealHigh} stroke="#b54708" strokeDasharray="4 4" />
          <XAxis
            dataKey="x"
            type="number"
            domain={[0, Math.max(days - 1, 1)]}
            ticks={ticks}
            tickFormatter={(x) => formatDayMonth(addDays(from, x))}
            allowDecimals={false}
            stroke={AXIS}
            tick={{ fill: TEXT, fontSize: 12 }}
            tickLine={false}
            height={32}
          />
          <YAxis
            domain={domain}
            stroke={AXIS}
            tick={{ fill: TEXT, fontSize: 12 }}
            tickLine={false}
            width={44}
            label={{ value: 'mg/dl', angle: -90, position: 'insideLeft', fill: TEXT, fontSize: 12 }}
          />
          <Tooltip content={<TrendTooltip />} cursor={{ stroke: AXIS }} />
          <Line
            dataKey="dayAverage"
            name="Daily average"
            stroke="#98a2b3"
            strokeWidth={1.5}
            dot={false}
            activeDot={false}
            connectNulls
            isAnimationActive={false}
          />
          {SLOTS.map((slot) => (
            <Line
              key={slot.key}
              dataKey={slot.key}
              name={slot.label}
              stroke="none"
              dot={{ r: days > 30 ? 3 : 4, fill: slot.color, stroke: SURFACE, strokeWidth: 1.5 }}
              activeDot={{ r: 6, fill: slot.color, stroke: SURFACE, strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
      </div>
      <p className="chart-key muted">
        Shaded band: {targets.low}–{targets.afterMealHigh} mg/dl. Dashed lines mark {targets.low} (low) and{' '}
        {targets.afterMealHigh} (high after meals).
      </p>
    </div>
  );
}

function TrendTooltip({ active, payload }) {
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
        <li>
          <span>Day average</span>
          <strong>{row.dayAverage} mg/dl</strong>
        </li>
      </ul>
    </div>
  );
}
