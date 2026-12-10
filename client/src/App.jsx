// Temporary placeholder: proves the build, the dev server and the API proxy work.
// The real app (routes, login, pages) replaces this in the next commits.
import { useEffect, useState } from 'react';

export default function App() {
  const [status, setStatus] = useState('checking...');

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => setStatus(`API says: ${data.status}`))
      .catch(() => setStatus('Cannot reach the API. Is the server running?'));
  }, []);

  return (
    <main className="page">
      <h1>Sweety</h1>
      <p>{status}</p>
    </main>
  );
}
