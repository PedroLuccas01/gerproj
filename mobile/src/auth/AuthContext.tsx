import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";
import {
  ApiError,
  apiRequest,
  getToken,
  loginRequest,
  setCashUnlockToken,
  setToken,
  setUnauthorizedHandler,
  signupRequest,
} from "../api/client";
import type { AuthUser } from "./types";

type AuthContextValue = {
  hydrated: boolean;
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<string | null>;
  signup: (name: string, email: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const refresh = useCallback(async () => {
    const token = await getToken();
    if (!token) {
      setUser(null);
      return;
    }
    try {
      const data = await apiRequest<{ user: AuthUser | null }>("/api/auth/me", { token });
      if (!data.user || data.user.status !== "active") {
        await setToken(null);
        setUser(null);
        return;
      }
      setUser(data.user);
    } catch (error) {
      // So desloga quando a sessao e invalida; falha de rede mantem o token.
      if (error instanceof ApiError && error.status === 401) {
        await setToken(null);
        setUser(null);
      }
    }
  }, []);

  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  // Sessao vencida em qualquer tela: volta para o login.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      void (async () => {
        await setToken(null);
        await setCashUnlockToken(null);
        setUser(null);
      })();
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Revalida a sessao ao voltar para o app.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshRef.current();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await refresh();
      if (!cancelled) setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const data = await loginRequest(email, password);
      const authUser = data.user as AuthUser | undefined;
      if (!authUser) return "Resposta de login invalida.";
      if (authUser.status !== "active") {
        return "Seu cadastro ainda nao foi aprovado.";
      }
      if (!data.token) {
        return "Nao foi possivel obter a sessao. Tente de novo em instantes.";
      }
      await setCashUnlockToken(null);
      await setToken(data.token);
      setUser(authUser);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Nao foi possivel autenticar.";
    }
  }, []);

  const signup = useCallback(async (name: string, email: string, password: string) => {
    try {
      const data = await signupRequest(name, email, password);
      const authUser = data.user as AuthUser | undefined;
      if (!authUser) return "Resposta de cadastro invalida.";
      if (authUser.status !== "active") {
        return "Cadastro enviado. Aguarde a aprovacao da gestao para entrar.";
      }
      if (!data.token) {
        return "Nao foi possivel obter a sessao. Tente de novo em instantes.";
      }
      await setToken(data.token);
      setUser(authUser);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Nao foi possivel cadastrar.";
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      const { unregisterRemotePushToken } = await import("../lib/register-push");
      await unregisterRemotePushToken();
    } catch {
      /* ignore */
    }
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    await setToken(null);
    await setCashUnlockToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ hydrated, user, login, signup, logout, refresh }),
    [hydrated, user, login, signup, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth deve ser usado dentro de AuthProvider");
  return ctx;
}
