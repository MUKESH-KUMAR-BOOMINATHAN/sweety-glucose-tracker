import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

// Wraps the pages that need a login. Logged in: show the page (<Outlet />). Not logged in:
// send the visitor to /login, remembering where they wanted to go.
//
// NOTE: this only improves the experience. Real security is on the server: every protected API
// route checks the cookie, so hiding a page here protects nothing by itself.
export default function ProtectedRoute({ role = null }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  // Do not redirect while we are still finding out whether the user is logged in.
  if (loading) return <p className="page-message">Loading...</p>;

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  // Wrong kind of account (a patient opening a doctor page, or the reverse): go to their own home.
  if (role && user.role !== role) return <Navigate to="/" replace />;
  if (!role && user.role === 'doctor') return <Navigate to="/" replace />;

  return <Outlet />;
}
