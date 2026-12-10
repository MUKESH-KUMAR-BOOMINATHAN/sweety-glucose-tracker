// Previous / Next controls for a paginated list. Page numbers start at 1.
export default function Pagination({ page, totalPages, total, onPageChange }) {
  if (totalPages <= 1) return null; // everything fits on one page: nothing to show

  return (
    <nav className="pagination" aria-label="Pagination">
      <button
        type="button"
        className="button button-secondary"
        onClick={() => onPageChange(page - 1)}
        disabled={page <= 1}
      >
        Previous
      </button>
      <span aria-live="polite">
        Page {page} of {totalPages} ({total} readings)
      </span>
      <button
        type="button"
        className="button button-secondary"
        onClick={() => onPageChange(page + 1)}
        disabled={page >= totalPages}
      >
        Next
      </button>
    </nav>
  );
}
