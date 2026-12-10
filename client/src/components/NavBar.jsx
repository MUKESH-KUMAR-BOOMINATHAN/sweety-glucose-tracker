import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function NavBar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <NavLink to="/" className="brand">
          Sweety
        </NavLink>

        {user ? (
          <nav aria-label="Main">
            {user.role === 'doctor' ? (
              <>
                <NavLink to="/doctor">My patients</NavLink>
                <span className="navbar-user">{user.name}</span>
              </>
            ) : (
              <>
                <NavLink to="/readings">Readings</NavLink>
                <NavLink to="/reports">Reports</NavLink>
                <NavLink to="/profile" className="navbar-user" title="Your profile and glucose targets">
                  {user.name}
                </NavLink>
              </>
            )}
            <button type="button" className="button button-secondary" onClick={handleLogout}>
              Log out
            </button>
          </nav>
        ) : (
          <nav aria-label="Main">
            <NavLink to="/login">Log in</NavLink>
            <NavLink to="/register">Sign up</NavLink>
          </nav>
        )}
      </div>
    </header>
  );
}
