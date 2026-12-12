import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import { apiFetchJson } from '../config/api';
import { clearPersistedProjectStorage } from './ProjectContext';

/**
 * Demo-only role authentication context for BriefReady hackathon showcase.
 *
 * SECURITY NOTE:
 * Demo credentials (admin/123, user/123) are verified by FastAPI (/api/auth/login)
 * which issues an HMAC-signed token used to authorize admin backend endpoints.
 * Replace demo credentials with database-backed users and password hashing
 * before deploying publicly with real user data.
 */

const AUTH_STORAGE_KEY = 'briefready_demo_auth_session';

export function getHomeRouteForRole(role) {
  if (role === 'admin') return '/admin';
  if (role === 'user') return '/';
  return '/login';
}

export function getStoredAuthToken() {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed?.token === 'string' && parsed.token ? parsed.token : null;
  } catch {
    return null;
  }
}

function loadStoredSession() {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      (parsed.role === 'admin' || parsed.role === 'user') &&
      typeof parsed.username === 'string' &&
      typeof parsed.token === 'string' &&
      parsed.token.length > 0
    ) {
      return {
        username: parsed.username,
        role: parsed.role,
        displayName: parsed.role === 'admin' ? 'Admin' : 'User',
        token: parsed.token,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredSession(session) {
  try {
    if (!session) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      return;
    }
    // Store only non-sensitive role/token metadata; never store passwords or API keys.
    window.localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({
        username: session.username,
        role: session.role,
        token: session.token,
        loggedInAt: new Date().toISOString(),
      })
    );
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => loadStoredSession());

  const login = useCallback(async (usernameInput, passwordInput) => {
    const normalizedUsername = String(usernameInput || '').trim().toLowerCase();
    const rawPassword = String(passwordInput || '');

    if (!normalizedUsername || !rawPassword) {
      return {
        ok: false,
        error: 'Please enter both username and password.',
      };
    }

    try {
      const data = await apiFetchJson('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: normalizedUsername,
          password: rawPassword,
        }),
      });

      const sessionUser = {
        username: data.username,
        role: data.role,
        displayName: data.display_name || (data.role === 'admin' ? 'Admin' : 'User'),
        token: data.token,
      };

      // Clear any leftover project workflow state so each login starts fresh.
      clearPersistedProjectStorage();
      setUser(sessionUser);
      saveStoredSession(sessionUser);

      return {
        ok: true,
        user: sessionUser,
        role: sessionUser.role,
        redirectTo: getHomeRouteForRole(sessionUser.role),
      };
    } catch (err) {
      return {
        ok: false,
        error: err?.message || 'Invalid username or password.',
      };
    }
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    saveStoredSession(null);
    clearPersistedProjectStorage();
  }, []);

  const value = useMemo(
    () => ({
      user,
      role: user?.role || null,
      token: user?.token || null,
      isAuthenticated: Boolean(user),
      login,
      logout,
      getHomeRouteForRole,
    }),
    [user, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
}
