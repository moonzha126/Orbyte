import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { ensureUserProfile } from '../services/campusService';
import type { UserProfile } from '../types/campus';

export type LoginRoleOption =
  | 'member'
  | 'division-coordinator'
  | 'core-officer'
  | 'org-owner';

export const LOGIN_ROLE_LABELS: Record<LoginRoleOption, string> = {
  member: 'Member',
  'division-coordinator': 'Division Lead',
  'core-officer': 'Core Officer',
  'org-owner': 'Org Owner',
};

const LOGIN_ROLE_STORAGE_KEY = 'orbyte-login-role';

function readStoredLoginRole(): LoginRoleOption {
  try {
    const raw = localStorage.getItem(LOGIN_ROLE_STORAGE_KEY);
    if (
      raw === 'member' ||
      raw === 'division-coordinator' ||
      raw === 'core-officer' ||
      raw === 'org-owner'
    ) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'member';
}

export type WorkspaceViewMode = 'auto' | 'member';

const VIEW_MODE_STORAGE_KEY = 'orbyte-workspace-view-mode';

function readStoredViewMode(): WorkspaceViewMode {
  try {
    const raw = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (raw === 'member' || raw === 'auto') return raw;
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

interface FirebaseContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  authLoading: boolean;
  authError: string | null;
  preferredRole: LoginRoleOption;
  setPreferredRole: (role: LoginRoleOption) => void;
  viewMode: WorkspaceViewMode;
  setViewMode: (mode: WorkspaceViewMode) => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshProfile: (next: UserProfile) => void;
  getIdToken: () => Promise<string>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [preferredRole, setPreferredRoleState] = useState<LoginRoleOption>(() =>
    readStoredLoginRole(),
  );
  const [viewMode, setViewModeState] = useState<WorkspaceViewMode>(() =>
    readStoredViewMode(),
  );

  const setPreferredRole = useCallback((role: LoginRoleOption) => {
    setPreferredRoleState(role);
    try {
      localStorage.setItem(LOGIN_ROLE_STORAGE_KEY, role);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setViewMode = useCallback((mode: WorkspaceViewMode) => {
    setViewModeState(mode);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);
      if (nextUser) {
        try {
          const synced = await ensureUserProfile(nextUser);
          setProfile(synced);
        } catch (err) {
          console.error('Failed to sync user profile:', err);
          setAuthError('Could not load your Orbyte profile. Please try signing in again.');
          setProfile(null);
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Pop-up was blocked by your browser. Allow pop-ups for this site and try again.');
      } else {
        setAuthError('Google Sign-In failed. Please try again.');
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setProfile(null);
    } catch {
      setAuthError('Unable to sign out right now.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const getIdToken = useCallback(async (): Promise<string> => {
    const current = auth.currentUser;
    if (!current) {
      throw new Error('Please sign in with Google first.');
    }
    return current.getIdToken();
  }, []);

  const refreshProfile = useCallback((next: UserProfile) => {
    setProfile(next);
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        authReady,
        user,
        profile,
        authLoading,
        authError,
        preferredRole,
        setPreferredRole,
        viewMode,
        setViewMode,
        signInWithGoogle,
        signOutUser,
        refreshProfile,
        getIdToken,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
