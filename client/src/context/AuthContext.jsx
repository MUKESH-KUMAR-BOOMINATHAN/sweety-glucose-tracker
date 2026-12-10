import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler } from '../api/client.js';

export const AuthContext = createContext(null);

// Holds "who is logged in" for the whole app, so any component can ask for it with useAuth().
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // true until we know whether someone is logged in. Without it, a logged-in user who refreshes
  // the page would be sent to the login screen for a moment.
  const [loading, setLoading] = useState(true);

  // On page load, ask the server who we are. The login token is in an httpOnly cookie that
  // JavaScript cannot read, so asking the server is the only way to find out.
  useEffect(() => {
    let ignore = false; // protects against setting state after the component is gone
    api
      .get('/auth/me')
      .then((me) => {
        if (!ignore) setUser(me);
      })
      .catch(() => {
        if (!ignore) setUser(null); // 401 = not logged in; any other error also means "no user"
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  // If any later request says the session expired, drop the user so the app shows the login page.
  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (email, password) => {
    const me = await api.post('/auth/login', { email, password });
    setUser(me);
    return me;
  }, []);

  // `role` is 'patient' or 'doctor'. A doctor must also give the invite code (the server checks it).
  const register = useCallback(async (name, email, password, { role = 'patient', inviteCode } = {}) => {
    const me = await api.post('/auth/register', { name, email, password, role, inviteCode });
    setUser(me); // registering also logs the user in
    return me;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null); // even if the request failed, leave the logged-in screens
    }
  }, []);

  // useMemo keeps the same object between renders, so components that only read the context
  // are not re-rendered needlessly.
  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
