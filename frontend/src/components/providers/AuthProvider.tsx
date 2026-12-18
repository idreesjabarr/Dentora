"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { authApi, profileApi } from "@/lib/api";
import type { User } from "@/lib/types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  refresh: () => Promise<User | null>;
  setUser: (user: User | null) => void;
  logout: () => Promise<void>;
  updateLanguage: (locale: User["locale"]) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const next = await authApi.me();
      setUser(next);
      return next;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Initial session restoration on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Even if the session already expired, clear local state.
    }
    // Lets AuthGuard send an explicit sign-out to the landing page while
    // still sending unauthenticated visits to /sign-in.
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("dentora_explicit_logout", "1");
    }
    setUser(null);
  }, []);

  const updateLanguage = useCallback(async (locale: User["locale"]) => {
    await profileApi.updateLanguage(locale);
    setUser((current) => (current ? { ...current, locale } : current));
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, refresh, setUser, logout, updateLanguage }),
    [user, loading, refresh, logout, updateLanguage],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
