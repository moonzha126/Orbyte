import React from 'react';
import {
  Crown,
  FileUp,
  FolderKanban,
  Layers,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { BrandLogo } from './ui/BrandLogo';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { ThemeSwitcher } from './ui/ThemeSwitcher';
import { useFirebase, type LoginRoleOption } from '../context/FirebaseContext';

const ROLE_OPTIONS: {
  id: LoginRoleOption;
  label: string;
  hint: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'member',
    label: 'Member',
    hint: 'Join org & divisions',
    icon: <Users className="h-4 w-4" />,
  },
  {
    id: 'division-coordinator',
    label: 'Division Lead',
    hint: 'Lead a division team',
    icon: <Layers className="h-4 w-4" />,
  },
  {
    id: 'core-officer',
    label: 'Core Officer',
    hint: 'Chair / Sec / Treasurer',
    icon: <UserCheck className="h-4 w-4" />,
  },
  {
    id: 'org-owner',
    label: 'Org Owner',
    hint: 'Create & manage org',
    icon: <Crown className="h-4 w-4" />,
  },
];

export function AuthGate() {
  const { signInWithGoogle, authLoading, authError, preferredRole, setPreferredRole } =
    useFirebase();

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5">
          <BrandLogo size="md" />
        </div>
        <ThemeSwitcher />
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-5xl grid grid-cols-1 gap-8 lg:grid-cols-12 items-center">
          <div className="lg:col-span-6 space-y-5">
            <h1 className="font-display text-4xl font-bold tracking-tight leading-tight md:text-5xl">
              One Workspace for Every Organization, Division, and Event.
            </h1>
            <p className="text-base text-[var(--text-secondary)] max-w-xl leading-relaxed">
              Sign in with Google to collaborate inside your organization, unlock private division workspaces with verification codes, and manage shared files in one place.
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-2">
              <div className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 space-y-1">
                <Layers className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
                <div className="text-sm font-semibold">Locked Divisions</div>
                <p className="text-xs text-[var(--text-muted)]">Code-gated team spaces strictly for division members.</p>
              </div>
              <div className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 space-y-1">
                <FileUp className="h-4 w-4 text-[#55b9a8]" aria-hidden="true" />
                <div className="text-sm font-semibold">Shared File Drive</div>
                <p className="text-xs text-[var(--text-muted)]">Upload, preview, and download files safely.</p>
              </div>
              <div className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 space-y-1">
                <FolderKanban className="h-4 w-4 text-[#ff6b9a]" aria-hidden="true" />
                <div className="text-sm font-semibold">Live Sync</div>
                <p className="text-xs text-[var(--text-muted)]">Tasks, events, and notices backed by Firestore.</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <Card variant="hero" padding="none" className="overflow-hidden">
              <div className="p-6 md:p-7 space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-2xl font-bold text-[var(--bg-hero-foreground)]">
                      Sign in to Orbyte
                    </h2>
                    <p className="text-sm text-[var(--bg-hero-muted)]">
                      Choose your role below, then continue with your Google account.
                    </p>
                  </div>
                  <BrandLogo size="sm" className="shrink-0 hidden sm:inline-flex" />
                </div>

                {/* Role selector */}
                <div className="space-y-2" role="radiogroup" aria-label="Select your role">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--bg-hero-muted)]">
                      Select Role
                    </span>
                    <span className="font-mono text-[10px] text-[var(--bg-hero-muted)]">
                      Required before sign in
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {ROLE_OPTIONS.map((role) => {
                      const active = preferredRole === role.id;
                      return (
                        <button
                          key={role.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setPreferredRole(role.id)}
                          className={`flex items-start gap-2.5 rounded-[12px] border-2 px-3 py-2.5 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-[#ffd447] bg-[#ffd447] text-[#25232b] shadow-[2px_2px_0px_0px_#25232b]'
                              : 'border-[#fff2e0]/25 bg-white/8 text-[var(--bg-hero-foreground)] hover:border-[#fff2e0]/60 hover:bg-white/14'
                          }`}
                        >
                          <span
                            className={`mt-0.5 shrink-0 ${active ? 'text-[#25232b]' : 'text-[#ffd447]'}`}
                            aria-hidden="true"
                          >
                            {role.icon}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-bold leading-tight truncate">
                              {role.label}
                            </span>
                            <span
                              className={`block text-[11px] leading-tight mt-0.5 truncate ${
                                active ? 'text-[#25232b]/80' : 'text-[var(--bg-hero-muted)]'
                              }`}
                            >
                              {role.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[var(--bg-hero-muted)] leading-snug">
                    Your selection tailors onboarding. Official org &amp; division permissions are verified via invite codes and workspace owners.
                  </p>
                </div>

                {authError ? (
                  <div
                    role="alert"
                    className="rounded-[10px] border border-[#ff6b9a] bg-[#4a2030] px-3.5 py-2.5 text-xs text-[#ffb3cb]"
                  >
                    {authError}
                  </div>
                ) : null}

                <Button
                  type="button"
                  variant="accent"
                  size="lg"
                  className="w-full justify-center"
                  disabled={authLoading}
                  onClick={() => void signInWithGoogle()}
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#25232b"
                      d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.44-1.64 4.22-5.51 4.22-3.32 0-6.03-2.75-6.03-6.15s2.71-6.15 6.03-6.15c1.89 0 3.16.81 3.88 1.5l2.64-2.54C16.99 3.12 14.8 2.15 12.17 2.15 6.72 2.15 2.3 6.57 2.3 12s4.42 9.85 9.87 9.85c5.7 0 9.48-4 9.48-9.64 0-.65-.07-1.15-.3-1.11z"
                    />
                  </svg>
                  {authLoading
                    ? 'Signing in...'
                    : `Continue with Google as ${ROLE_OPTIONS.find((r) => r.id === preferredRole)?.label ?? 'Member'}`}
                </Button>

                <div className="flex items-center gap-2 text-xs text-[var(--bg-hero-muted)]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#55b9a8]" aria-hidden="true" />
                  <span>Protected by verified Google authentication and division-level rules.</span>
                </div>
              </div>
              <div className="retro-checker-bar h-2.5 w-full" aria-hidden="true" />
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
