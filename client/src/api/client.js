// The ONE place the app talks to the server. Pages call api.get / post / put / del and get back
// parsed JSON, or an ApiError whose message is safe to show to the user.

export class ApiError extends Error {
  constructor(message, status, field) {
    super(message);
    this.name = 'ApiError';
    this.status = status; // HTTP status, or 0 when the server could not be reached
    this.field = field; // which form field the problem belongs to, when the server says so
  }
}

let onUnauthorized = null;

// Called when a logged-in request comes back 401 (the session expired).
// AuthProvider uses it to log the user out of the UI.
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'include', // send the login cookie with every request
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    // fetch only rejects when the network request itself fails (server down, offline).
    throw new ApiError('Cannot reach the server. Please check your connection and try again.', 0);
  }

  if (res.status === 204) return null; // success with no body (logout, delete)

  // The body is normally JSON. If it is not (a proxy error page), fall back to an empty object.
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    // A 401 on /auth/* is expected (wrong password, or "not logged in" on page load).
    // Anywhere else it means the session expired.
    if (res.status === 401 && !path.startsWith('/auth/') && onUnauthorized) {
      onUnauthorized();
    }
    throw new ApiError(data.error?.message || 'Something went wrong. Please try again.', res.status, data.error?.field);
  }
  return data;
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body ?? {}),
  put: (path, body) => request('PUT', path, body),
  del: (path) => request('DELETE', path),
};
