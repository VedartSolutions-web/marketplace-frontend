import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setToken, getToken, getAdminToken, setAdminToken, SESSION_ENDED_EVENT } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileComplete, setProfileComplete] = useState(false);
  const [loading, setLoading] = useState(Boolean(getToken()));
  // Set when an admin is using this seller's panel ("log in as seller").
  const [impersonatedBy, setImpersonatedBy] = useState(null);

  const applySession = useCallback((data) => {
    setUser(data.user);
    setImpersonatedBy(data.impersonated_by || null);
    setProfile(data.profile || null);
    setProfileComplete(Boolean(data.profileComplete));
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!getToken()) {
      setLoading(false);
      return () => {};
    }
    api('/auth/me')
      .then((data) => {
        if (!cancelled) applySession(data);
      })
      .catch(() => {
        if (!cancelled) {
          // An expired admin-as-seller session falls back to the admin's own login.
          const adminToken = getAdminToken();
          setAdminToken(null);
          setToken(adminToken || null);
          if (adminToken) window.location.assign('/admin/sellers');
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applySession]);

  const login = useCallback(
    async (email, password) => {
      const data = await api('/auth/login', { method: 'POST', body: { email, password } });
      setToken(data.token);
      applySession(data);
      return data;
    },
    [applySession],
  );

  /** Start a session from a response that already signed the user in (invite sign-up). */
  const acceptSession = useCallback(
    (data) => {
      setToken(data.token);
      applySession(data);
    },
    [applySession],
  );

  /** Admin: open a seller's panel. The admin session is kept for "Back to admin". */
  const loginAsSeller = useCallback(async (sellerId) => {
    const data = await api(`/admin/sellers/${sellerId}/login-as`, { method: 'POST' });
    if (!getAdminToken()) setAdminToken(getToken());
    setToken(data.token);
    window.location.assign('/dashboard');
  }, []);

  /** Leave the seller's panel and return to the admin's own session. */
  const backToAdmin = useCallback(() => {
    const adminToken = getAdminToken();
    setAdminToken(null);
    setToken(adminToken || null);
    window.location.assign(adminToken ? '/admin/sellers' : '/login');
  }, []);

  const logout = useCallback(() => {
    setAdminToken(null);
    setImpersonatedBy(null);
    setToken(null);
    setUser(null);
    setProfile(null);
    setProfileComplete(false);
  }, []);

  // The server no longer accepts this sign-in (expired, signed out elsewhere):
  // go to the login page, and come back to this page after signing in. An
  // admin viewing a seller's panel returns to their own admin session.
  useEffect(() => {
    const onEnded = () => {
      const adminToken = getAdminToken();
      if (adminToken && impersonatedBy) {
        setAdminToken(null);
        setToken(adminToken);
        window.location.assign('/admin/sellers');
        return;
      }
      logout();
      const here = `${window.location.pathname}${window.location.search}`;
      if (window.location.pathname.startsWith('/login')) return;
      window.location.assign(`/login?expired=1&next=${encodeURIComponent(here)}`);
    };
    window.addEventListener(SESSION_ENDED_EVENT, onEnded);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, onEnded);
  }, [impersonatedBy, logout]);

  const updateProfileState = useCallback((nextProfile) => {
    if (!nextProfile) return;
    setProfile(nextProfile);
    setProfileComplete(nextProfile.status === 'complete');
  }, []);

  const refresh = useCallback(async () => {
    const data = await api('/auth/me');
    applySession(data);
    return data;
  }, [applySession]);

  const value = useMemo(
    () => ({
      user,
      profile,
      profileComplete,
      loading,
      isAdmin: user?.role === 'admin',
      impersonatedBy,
      login,
      acceptSession,
      loginAsSeller,
      backToAdmin,
      logout,
      refresh,
      updateProfileState,
    }),
    [user, profile, profileComplete, loading, impersonatedBy, login, acceptSession, loginAsSeller, backToAdmin, logout, refresh, updateProfileState],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}