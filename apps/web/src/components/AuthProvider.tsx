'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { AuthUserDTO } from '@krikbuzz/shared';
import { api, ApiClientError, setStoredToken } from '@/lib/api';
import { X, ShieldCheck, Sparkles } from 'lucide-react';

interface AuthContextValue {
  user: AuthUserDTO | null;
  loading: boolean;
  openAuthModal: (mode?: 'login' | 'register') => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateUserPoints: (points: number) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<'login' | 'register'>('login');

  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const dialogRef = useRef<HTMLDialogElement>(null);

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.getMe();
      setUser(res.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (modalOpen && !dialog.open) {
      dialog.showModal();
    } else if (!modalOpen && dialog.open) {
      dialog.close();
    }
  }, [modalOpen]);

  const openAuthModal = useCallback((initialMode: 'login' | 'register' = 'login') => {
    setMode(initialMode);
    setError(null);
    setModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setError(null);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setStoredToken(null);
      setUser(null);
    }
  }, []);

  const updateUserPoints = useCallback((points: number) => {
    setUser((prev) => (prev ? { ...prev, points } : prev));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await api.login(identifier, password);
        setStoredToken(res.token);
        setUser(res.user);
        setModalOpen(false);
      } else {
        const res = await api.register({ username, displayName, email, password });
        setStoredToken(res.token);
        setUser(res.user);
        setModalOpen(false);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Authentication failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.login('fan@krikbuzz.live', 'CricketDemo2026!');
      setStoredToken(res.token);
      setUser(res.user);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Demo sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, openAuthModal, logout, refreshUser, updateUserPoints }}
    >
      {children}

      <dialog
        ref={dialogRef}
        onCancel={(e) => {
          e.preventDefault();
          closeModal();
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) closeModal();
        }}
        aria-labelledby="auth-dialog-title"
        className="w-[min(92vw,440px)] rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 backdrop:backdrop-blur-sm"
      >
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="auth-dialog-title" className="font-display text-xl font-bold text-slate-900">
                {mode === 'login' ? 'Sign in to Krikbuzz Live' : 'Create Fan Account'}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Lock live ball predictions, earn leaderboard points, and join fan chat.
              </p>
            </div>
            <button
              type="button"
              onClick={closeModal}
              aria-label="Close sign in dialog"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'login'
                  ? 'bg-white text-electric-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'register'
                  ? 'bg-white text-electric-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Register
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            {mode === 'login' ? (
              <>
                <div>
                  <label htmlFor="auth-identifier" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Username or Email
                  </label>
                  <input
                    id="auth-identifier"
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="demo_fan or fan@krikbuzz.live"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-electric-500 focus:bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="auth-password" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-electric-500 focus:bg-white"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-username" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Username
                    </label>
                    <input
                      id="reg-username"
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="cricket_ace"
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-electric-500 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-display" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Display Name
                    </label>
                    <input
                      id="reg-display"
                      type="text"
                      required
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Aarav K."
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-electric-500 focus:bg-white"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="reg-email" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-electric-500 focus:bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="reg-password" className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Password
                  </label>
                  <span id="reg-pwd-hint" className="text-xs text-slate-500">
                    At least 8 characters.
                  </span>
                  <input
                    id="reg-password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    aria-describedby="reg-pwd-hint"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-electric-500 focus:bg-white"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-gradient-to-r from-electric-600 to-vivid-600 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-electric-600/20 transition hover:brightness-110 disabled:opacity-60"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
            </button>
          </form>

          <div className="mt-4 rounded-xl border border-electric-100 bg-electric-50/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-electric-700">
                <Sparkles className="h-4 w-4 shrink-0 text-vivid-600" />
                <span>Quick Demo Account</span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200">
                <ShieldCheck className="h-3 w-3 text-limeaccent-600" /> Standard Fan
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Email: <code className="font-mono text-slate-800">fan@krikbuzz.live</code> · Pass:{' '}
              <code className="font-mono text-slate-800">CricketDemo2026!</code>
            </p>
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={submitting}
              className="mt-2.5 w-full rounded-lg border border-electric-200 bg-white px-3 py-2 text-xs font-bold text-electric-700 transition hover:bg-electric-100/70 disabled:opacity-60"
            >
              One-Click Demo Fan Sign In
            </button>
          </div>
        </div>
      </dialog>
    </AuthContext.Provider>
  );
}
