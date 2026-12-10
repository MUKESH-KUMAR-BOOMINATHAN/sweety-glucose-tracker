import { CATEGORIES } from '../constants/targets.js';
import { SLOTS } from '../constants/slots.js';
import { formatDate } from '../utils/dates.js';
import { classify } from '../utils/insights.js';

const BY_KEY = Object.fromEntries(CATEGORIES.map((category) => [category.key, category]));

// Every day in the period as a row, every slot as a column. Each cell shows the number AND is
// shaded by category (with an arrow for out-of-target values), so a pattern such as "always high
// after lunch" or "nothing logged at weekends" is visible without reading each figure.
export default function DayGrid({ rows, targets }) {
  return (
    <div className="table-wrap day-grid-wrap">
      <table className="readings-table day-grid">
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
              {SLOTS.map((slot) => {
                const value = row.values[slot.key];
                if (value === undefined) {
                  return (
                    <td key={slot.key} className="numeric cell-empty">
                      <span aria-hidden="true">·</span>
                      <span className="visually-hidden">not logged</span>
                    </td>
                  );
                }
                const category = BY_KEY[classify(value, slot.key, targets)];
                return (
                  <td key={slot.key} className="numeric">
                    <span className="cell-value" style={{ background: category.color, color: category.ink }}>
                      {value}
                      {category.mark && (
                        <span aria-hidden="true"> {category.mark}</span>
                      )}
                      {category.mark && <span className="visually-hidden"> ({category.label.toLowerCase()})</span>}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
