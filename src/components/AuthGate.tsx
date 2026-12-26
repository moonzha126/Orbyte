import React from 'react';
import {
  FileUp,
  FolderKanban,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { BrandLogo } from './ui/BrandLogo';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { ThemeSwitcher } from './ui/ThemeSwitcher';
import { LanguageSwitcher } from './ui/LanguageSwitcher';
import { useFirebase } from '../context/FirebaseContext';
import { useLanguage } from '../context/LanguageContext';

export function AuthGate() {
  const { signInWithGoogle, authLoading, authError } = useFirebase();
  const { dict, language } = useLanguage();
  const isId = language === 'id';

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5">
          <BrandLogo size="md" />
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher compact />
          <ThemeSwitcher compact />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-5xl grid grid-cols-1 gap-8 lg:grid-cols-12 items-center">
          <div className="lg:col-span-6 space-y-5">
            <h1 className="font-display text-4xl font-bold tracking-tight leading-tight md:text-5xl">
              {dict.auth.heroTitle}
            </h1>
            <p className="text-base text-[var(--text-secondary)] max-w-xl leading-relaxed">
              {dict.auth.heroSubtitle}
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-2">
              <div className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 space-y-1">
                <Layers className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
                <div className="text-sm font-semibold">{dict.auth.featDivisions}</div>
                <p className="text-xs text-[var(--text-muted)]">{dict.auth.featDivisionsDesc}</p>
              </div>
              <div className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 space-y-1">
                <FileUp className="h-4 w-4 text-[#55b9a8]" aria-hidden="true" />
                <div className="text-sm font-semibold">{dict.auth.featDrive}</div>
                <p className="text-xs text-[var(--text-muted)]">{dict.auth.featDriveDesc}</p>
              </div>
              <div className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 space-y-1">
                <FolderKanban className="h-4 w-4 text-[#ff6b9a]" aria-hidden="true" />
                <div className="text-sm font-semibold">{dict.auth.featSync}</div>
                <p className="text-xs text-[var(--text-muted)]">{dict.auth.featSyncDesc}</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <Card variant="hero" padding="none" className="overflow-hidden">
              <div className="p-6 md:p-7 space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-2xl font-bold text-[var(--bg-hero-foreground)]">
                      {dict.auth.cardTitle}
                    </h2>
                    <p className="text-sm text-[var(--bg-hero-muted)]">
                      {dict.auth.cardSubtitle}
                    </p>
                  </div>
                  <BrandLogo size="sm" className="shrink-0 hidden sm:inline-flex" />
                </div>

                <div className="rounded-[12px] border border-[#fff2e0]/20 bg-white/8 p-3.5 text-xs leading-relaxed text-[var(--bg-hero-foreground)]/90 space-y-1.5">
                  <div className="font-semibold text-[#ffd447]">
                    {isId ? 'Satu pintu masuk untuk semua peran' : 'One sign-in for every role'}
                  </div>
                  <p className="text-[var(--bg-hero-muted)]">
                    {isId
                      ? 'Setiap pengguna baru bergabung sebagai Anggota melalui kode undangan. Jika Anda ditunjuk sebagai Ketua Divisi, Ketua Pelaksana, atau Pengurus Inti, tampilan dan akses otomatis menyesuaikan.'
                      : 'Everyone joins as a Member via invite code first. Once assigned as Division Lead, Event Chair, or Core Officer, your workspace views and permissions adapt automatically.'}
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
                    ? dict.auth.signingIn
                    : isId ? 'Lanjutkan dengan Google' : 'Continue with Google'}
                </Button>

                <div className="flex items-center gap-2 text-xs text-[var(--bg-hero-muted)]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#55b9a8]" aria-hidden="true" />
                  <span>{dict.auth.securityNote}</span>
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
