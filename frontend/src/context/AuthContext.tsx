import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { login, register, me } from "../services/api";
import type { UserOut } from "../types";

interface AuthContextType {
  user: UserOut | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserOut | null>(null);
  const [loading, setLoading] = useState(true);

  // При загрузке приложения восстанавливаем сессию по JWT в localStorage
  useEffect(() => {
    const token = localStorage.getItem("usi_token");
    if (token) {
      me()
        .then(setUser)
        .catch(() => localStorage.removeItem("usi_token"))
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const doLogin = async (email: string, password: string) => {
    const { access_token } = await login({ email, password });
    localStorage.setItem("usi_token", access_token);
    setUser(await me());
  };

  const doRegister = async (email: string, password: string) => {
    await register({ email, password });
    await doLogin(email, password);
  };

  const doLogout = () => {
    localStorage.removeItem("usi_token");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token: localStorage.getItem("usi_token"), loading, login: doLogin, register: doRegister, logout: doLogout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
