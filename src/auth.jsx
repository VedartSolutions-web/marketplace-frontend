import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setToken, getToken } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileComplete, setProfileComplete] = useState(false);
  const [loading, setLoading] = useState(Boolean(getToken()));

  const applySession = useCallback((data) => {
    setUser(data.user);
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
          setToken(null);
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

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setProfile(null);
    setProfileComplete(false);
  }, []);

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
      login,
      logout,
      refresh,
      updateProfileState,
    }),
    [user, profile, profileComplete, loading, login, logout, refresh, updateProfileState],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
