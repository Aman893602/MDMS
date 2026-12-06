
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

const AUTH_STORAGE_KEY = "mdms.session";

interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => void;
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

      setUser(authenticatedUser);

      return authenticatedUser;
    },
    []
  );

  const logout = useCallback(() => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem("mdms.role");
    localStorage.removeItem("mdms.zoneId");

    setUser(null);
  }, []);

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
