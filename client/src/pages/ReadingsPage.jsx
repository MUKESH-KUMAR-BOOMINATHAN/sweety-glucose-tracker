import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import Pagination from '../components/Pagination.jsx';
import ReadingForm from '../components/ReadingForm.jsx';
import ReadingList from '../components/ReadingList.jsx';

const PAGE_SIZE = 10;

export default function ReadingsPage() {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null); // { data, total, totalPages, ... } from the API
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0); // change it to fetch the list again
  const [editing, setEditing] = useState(null); // the reading being edited, or null
  const [notice, setNotice] = useState(null); // "Reading saved."
  const [actionError, setActionError] = useState(null); // a delete that failed

  // Load the current page whenever the page number changes or a reload is requested.
  useEffect(() => {
    let ignore = false; // a slow, outdated response must not overwrite a newer one
    setLoading(true);
    setLoadError(null);

    api
      .get(`/readings?page=${page}&limit=${PAGE_SIZE}`)
      .then((data) => {
        if (ignore) return;
        // We deleted the last reading on the last page: step back to the new last page.
        if (data.data.length === 0 && page > 1 && data.totalPages > 0) {
          setPage(data.totalPages);
          return;
        }
        setResult(data);
      })
      .catch((err) => {
        if (!ignore) setLoadError(err.message);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [page, reloadKey]);

  const reload = () => setReloadKey((key) => key + 1);

  async function handleCreate(values) {
    setNotice(null);
    setActionError(null);
    await api.post('/readings', values); // an error is thrown to the form, which shows it
    setNotice('Reading saved.');
    setPage(1); // newest readings are on page 1
    reload();
  }

  async function handleUpdate(values) {
    setNotice(null);
    setActionError(null);
    await api.put(`/readings/${editing.id}`, values);
    setEditing(null);
    setNotice('Reading updated.');
    reload();
  }

  async function handleDelete(reading) {
    setNotice(null);
    setActionError(null);
    try {
      await api.del(`/readings/${reading.id}`);
      if (editing?.id === reading.id) setEditing(null);
      setNotice('Reading deleted.');
      reload();
    } catch (err) {
      setActionError(err.message);
    }
  }

  function handleEdit(reading) {
    setNotice(null);
    setActionError(null);
    setEditing(reading);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const readings = result?.data ?? [];

  return (
    <div>
      <h1>Readings</h1>
      <p className="muted">Record up to 4 readings a day: one for each time slot.</p>

      <section className="card" aria-labelledby="form-heading">
        <h2 id="form-heading">{editing ? 'Edit reading' : 'Add a reading'}</h2>
        {/* key makes React start a fresh form when we switch between adding and editing */}
        <ReadingForm
          key={editing ? editing.id : 'new'}
          initial={editing}
          onSubmit={editing ? handleUpdate : handleCreate}
          onCancel={() => setEditing(null)}
        />
      </section>

      {notice && (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      )}
      {actionError && (
        <div className="alert alert-error" role="alert">
          {actionError}
        </div>
      )}

      <section className="card" aria-labelledby="list-heading">
        <h2 id="list-heading">Your readings</h2>

        {loading && !result && <p className="muted">Loading readings...</p>}

        {loadError && (
          <div className="alert alert-error" role="alert">
            {loadError}{' '}
            <button type="button" className="link-button" onClick={reload}>
              Try again
            </button>
          </div>
        )}

        {result && readings.length === 0 && !loadError && (
          <p className="empty-state">No readings yet. Add your first reading above.</p>
        )}

        {readings.length > 0 && (
          // The list stays on screen (slightly faded) while the next page loads.
          <div className={loading ? 'is-loading' : undefined}>
            <ReadingList
              readings={readings}
              editingId={editing?.id}
              onEdit={handleEdit}
              onDelete={handleDelete}
            />
            <Pagination
              page={result.page}
              totalPages={result.totalPages}
              total={result.total}
              onPageChange={setPage}
            />
          </div>
        )}
      </section>
    </div>
  );
}
