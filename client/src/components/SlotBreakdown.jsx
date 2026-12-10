import { SLOTS } from '../constants/slots.js';
import { targetHigh } from '../utils/insights.js';
import RangeBar from './RangeBar.jsx';

// Which time of day is the problem? One row per slot, so a doctor can see at a glance whether
// the trouble is fasting (basal) or after a particular meal.
export default function SlotBreakdown({ slots, previousSlots, targets }) {
  return (
    <div className="table-wrap">
      <table className="readings-table slot-table">
        <thead>
          <tr>
            <th scope="col">Time of day</th>
            <th scope="col" className="numeric">Target</th>
            <th scope="col" className="numeric">Readings</th>
            <th scope="col" className="numeric">Average</th>
            <th scope="col" className="numeric">Lowest – highest</th>
            <th scope="col" className="numeric">In target</th>
            <th scope="col">Spread of readings</th>
          </tr>
        </thead>
        <tbody>
          {SLOTS.map((slot) => {
            const s = slots[slot.key];
            const before = previousSlots[slot.key];
            const diff = s.average !== null && before.average !== null ? Math.round((s.average - before.average) * 10) / 10 : null;

            return (
              <tr key={slot.key}>
                <th scope="row">
                  <span className="swatch" style={{ background: slot.color }} aria-hidden="true" /> {slot.label}
                </th>
                <td className="numeric" data-label="Target">≤ {targetHigh(slot.key, targets)}</td>
                <td className="numeric" data-label="Readings">{s.count}</td>
                <td className="numeric" data-label="Average">
                  <span>
                  {s.average ?? '–'}
                  {diff !== null && diff !== 0 && (
                    <span className="delta" title="Change from the previous period">
                      {' '}
                      {diff > 0 ? '▲' : '▼'}
                      {Math.abs(diff)}
                    </span>
                  )}
                  </span>
                </td>
                <td className="numeric" data-label="Lowest – highest">{s.count === 0 ? '–' : `${s.min} – ${s.max}`}</td>
                <td className="numeric" data-label="In target">{s.inTargetPct === null ? '–' : `${s.inTargetPct}%`}</td>
                <td className="bar-cell" data-label="Spread">
                  <RangeBar summary={s} compact />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
