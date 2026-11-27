import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, setAccessToken } from '../services/api';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  isDark: boolean;
  toggleTheme: () => void;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: { name: string; email: string; phone?: string; password: string }) => Promise<{ user: User; verificationTokenPreview?: string }>;
  bootstrapAdmin: (payload: { name: string; email: string; password: string }) => Promise<User>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return document.documentElement.classList.contains('dark');
  });
  const queryClient = useQueryClient();

  const toggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      return next;
    });
  }, []);

  const restoreSession = useCallback(async () => {
    try {
      const res = await api.post('/auth/refresh');
      const token = res.data?.data?.accessToken;
      const usr = res.data?.data?.user;
      if (token && usr) {
        setAccessToken(token);
        setUser(usr);
      } else {
        setAccessToken(null);
        setUser(null);
      }
    } catch {
      setAccessToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  const login = useCallback(
    async (email: string, password: string): Promise<User> => {
      const res = await api.post('/auth/login', { email, password });
      const { accessToken, user: usr } = res.data.data;
      setAccessToken(accessToken);
      setUser(usr);
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      queryClient.invalidateQueries({ queryKey: ['wishlist'] });
      return usr;
    },
    [queryClient]
  );

  const register = useCallback(
    async (payload: { name: string; email: string; phone?: string; password: string }) => {
      const res = await api.post('/auth/register', payload);
      const { accessToken, user: usr, verificationTokenPreview } = res.data.data;
      setAccessToken(accessToken);
      setUser(usr);
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      return { user: usr, verificationTokenPreview };
    },
    [queryClient]
  );

  const bootstrapAdmin = useCallback(
    async (payload: { name: string; email: string; password: string }): Promise<User> => {
      const res = await api.post('/auth/admin-bootstrap', payload);
      const { accessToken, user: usr } = res.data.data;
      setAccessToken(accessToken);
      setUser(usr);
      return usr;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setAccessToken(null);
      setUser(null);
      queryClient.clear();
    }
  }, [queryClient]);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.data);
    } catch {
      // ignore
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isDark,
        toggleTheme,
        login,
        register,
        bootstrapAdmin,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
