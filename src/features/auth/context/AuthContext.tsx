import { recordActivity } from '../../../shared/services/activityService';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  loginUser,
  type AuthUser,
} from "../services/authService";

/* eslint-disable react-refresh/only-export-components */

function auditWarning(message: string) { sessionStorage.setItem('mdms.auditWarning', message); window.dispatchEvent(new Event('mdms:audit-warning')); }

const AUTH_STORAGE_KEY = "mdms.session";

interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: (reason?: string) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function getStoredUser(): AuthUser | null {
  try {
    const storedSession = localStorage.getItem(AUTH_STORAGE_KEY);

    if (!storedSession) return null;

    const parsedUser = JSON.parse(storedSession) as AuthUser;

    if (
      !parsedUser.id ||
      !parsedUser.email ||
      !parsedUser.role
    ) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }

    return parsedUser;
  } catch {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(getStoredUser);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthUser> => {
      const authenticatedUser = await loginUser(email, password);

      localStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify(authenticatedUser)
      );

      localStorage.setItem(`mdms.activity.${authenticatedUser.id}`, String(Date.now()));
      await recordActivity(authenticatedUser, 'Login').catch(() => auditWarning('Login succeeded, but its audit entry could not be saved.'));
      setUser(authenticatedUser);

      return authenticatedUser;
    },
    []
  );

  const logout = useCallback((reason = 'Logout') => {
    if (user && localStorage.getItem(AUTH_STORAGE_KEY)) void recordActivity(user, reason).catch(() => auditWarning('Sign-out completed, but its audit entry could not be saved.'));
    if (user) localStorage.removeItem(`mdms.activity.${user.id}`);
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem("mdms.role");
    localStorage.removeItem("mdms.zoneId");

    setUser(null);
  }, [user]);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      login,
      logout,
    }),
    [user, login, logout]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
