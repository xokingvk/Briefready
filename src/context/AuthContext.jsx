import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';

/**
 * Demo-only client authentication context for BriefReady hackathon showcase.
 *
 * SECURITY NOTE:
 * These hardcoded credentials and localStorage session state are temporary
 * demo scaffolding only and do not provide real security. Before public
 * deployment with real user data, replace this with server-side authentication,
 * password hashing, and backend role-based authorization.
 */

const AUTH_STORAGE_KEY = 'briefready_demo_auth_session';

const DEMO_ACCOUNTS = {
  admin: {
    username: 'admin',
    password: '123',
    role: 'admin',
    displayName: 'Admin',
  },
  user: {
    username: 'user',
    password: '123',
    role: 'user',
    displayName: 'User',
  },
};

export function getHomeRouteForRole(role) {
  if (role === 'admin') return '/admin';
  if (role === 'user') return '/';
  return '/login';
}

function loadStoredSession() {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      (parsed.role === 'admin' || parsed.role === 'user') &&
      typeof parsed.username === 'string'
    ) {
      return {
        username: parsed.username,
        role: parsed.role,
        displayName: parsed.role === 'admin' ? 'Admin' : 'User',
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
    // Store only non-sensitive role/display metadata; never store passwords or API keys.
    window.localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({
        username: session.username,
        role: session.role,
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

  const login = useCallback((usernameInput, passwordInput) => {
    const normalizedUsername = String(usernameInput || '').trim().toLowerCase();
    const rawPassword = String(passwordInput || '');

    if (!normalizedUsername || !rawPassword) {
      return {
        ok: false,
        error: 'Please enter both username and password.',
      };
    }

    const matchedAccount = DEMO_ACCOUNTS[normalizedUsername];
    if (!matchedAccount || matchedAccount.password !== rawPassword) {
      return {
        ok: false,
        error: 'Invalid username or password.',
      };
    }

    const sessionUser = {
      username: matchedAccount.username,
      role: matchedAccount.role,
      displayName: matchedAccount.displayName,
    };

    setUser(sessionUser);
    saveStoredSession(sessionUser);

    return {
      ok: true,
      user: sessionUser,
      role: sessionUser.role,
      redirectTo: getHomeRouteForRole(sessionUser.role),
    };
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    saveStoredSession(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      role: user?.role || null,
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

