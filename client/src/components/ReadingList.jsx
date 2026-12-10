import { useState } from 'react';
import { SLOT_LABELS } from '../constants/slots.js';
import { formatDate } from '../utils/dates.js';

// The table of readings. Each row has Edit and Delete. Delete asks "are you sure?" inside the
// row (no browser pop-up), so a mis-click cannot remove a reading.
//
// onDelete(reading) must return a promise; if it rejects, the row goes back to normal and the
// page shows the error.
export default function ReadingList({ readings, editingId, onEdit, onDelete }) {
  const [confirmingId, setConfirmingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  async function confirmDelete(reading) {
    setDeletingId(reading.id);
    try {
      await onDelete(reading);
    } finally {
      setDeletingId(null);
      setConfirmingId(null);
    }
  }

  return (
    <div className="table-wrap">
      <table className="readings-table">
        <caption className="visually-hidden">Your glucose readings, newest first</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Time slot</th>
            <th scope="col" className="numeric">
              mg/dl
            </th>
            <th scope="col">
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {readings.map((reading) => {
            const confirming = confirmingId === reading.id;
            const deleting = deletingId === reading.id;
            return (
              <tr key={reading.id} className={editingId === reading.id ? 'row-editing' : undefined}>
                <td>{formatDate(reading.date)}</td>
                <td>{SLOT_LABELS[reading.slot]}</td>
                <td className="numeric">
                  <strong>{reading.value}</strong>
                </td>
                <td className="actions-cell">
                  {/* The flex layout lives on this inner div: a table cell must stay a table cell. */}
                  <div className="actions">
                  {confirming ? (
                    <>
                      <span className="confirm-text">Delete this reading?</span>
                      <button
                        type="button"
                        className="button button-danger"
                        onClick={() => confirmDelete(reading)}
                        disabled={deleting}
                      >
                        {deleting ? 'Deleting...' : 'Yes, delete'}
                      </button>
                      <button
                        type="button"
                        className="button button-secondary"
                        onClick={() => setConfirmingId(null)}
                        disabled={deleting}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="button button-secondary"
                        onClick={() => onEdit(reading)}
                        aria-label={`Edit reading from ${formatDate(reading.date)}, ${SLOT_LABELS[reading.slot]}`}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="button button-secondary"
                        onClick={() => setConfirmingId(reading.id)}
                        aria-label={`Delete reading from ${formatDate(reading.date)}, ${SLOT_LABELS[reading.slot]}`}
                      >
                        Delete
                      </button>
                    </>
                  )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
