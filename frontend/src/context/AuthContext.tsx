import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getStoredToken, setStoredToken } from "../lib/api";
import type { NarrativeMode, User } from "../types";

export type ProfileUpdatePayload = Partial<{
  display_name: string;
  avatar_url: string;
  bio: string;
  show_nsfw: boolean;
  default_narrative_mode: NarrativeMode;
}>;

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  signup: (username: string, email: string, password: string, displayName?: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  updateProfile: (payload: ProfileUpdatePayload) => Promise<User>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const USER_CACHE_KEY = "fablecast_user_cache";

function readCachedUser(): User | null {
  try {
    if (!getStoredToken()) return null;
    const raw = localStorage.getItem(USER_CACHE_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function writeCachedUser(u: User | null) {
  try {
    if (u) {
      localStorage.setItem(USER_CACHE_KEY, JSON.stringify(u));
    } else {
      localStorage.removeItem(USER_CACHE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const initialUser = readCachedUser();
  const [user, setUser] = useState<User | null>(initialUser);
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()) && !initialUser);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      writeCachedUser(null);
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api.me();
      writeCachedUser(me);
      setUser(me);
    } catch {
      setStoredToken(null);
      writeCachedUser(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = async (identifier: string, password: string) => {
    const res = await api.login({ identifier, password });
    setStoredToken(res.access_token);
    writeCachedUser(res.user);
    setUser(res.user);
  };

  const signup = async (username: string, email: string, password: string, displayName?: string) => {
    const res = await api.signup({
      username,
      email,
      password,
      display_name: displayName || username,
    });
    setStoredToken(res.access_token);
    writeCachedUser(res.user);
    setUser(res.user);
  };

  const updateProfile = async (payload: ProfileUpdatePayload) => {
    const updated = await api.updateProfile(payload);
    writeCachedUser(updated);
    setUser(updated);
    return updated;
  };

  const logout = () => {
    setStoredToken(null);
    writeCachedUser(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, signup, logout, refreshUser, updateProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
