import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

// "/" sends each kind of account to its own first page.
export default function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <p className="page-message">Loading...</p>;
  return <Navigate to={user?.role === 'doctor' ? '/doctor' : '/readings'} replace />;
}
