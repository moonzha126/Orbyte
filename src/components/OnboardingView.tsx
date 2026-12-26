import React, { useState } from 'react';
import { KeyRound, LogOut, Plus, Sparkles } from 'lucide-react';
import { BrandLogo } from './ui/BrandLogo';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Input, Select, Textarea } from './ui/Input';
import { ThemeSwitcher } from './ui/ThemeSwitcher';
import { LanguageSwitcher } from './ui/LanguageSwitcher';
import { useFirebase } from '../context/FirebaseContext';
import { useLanguage } from '../context/LanguageContext';
import {
  createOrganization,
  joinOrganizationByCode,
  seedStarterWorkspace,
} from '../services/campusService';
import type { UserMembership } from '../types/campus';

export interface OnboardingViewProps {
  onJoined: (membership: UserMembership) => void;
  allowCancel?: boolean;
  onCancel?: () => void;
}

export function OnboardingView({
  onJoined,
  allowCancel = false,
  onCancel,
}: OnboardingViewProps) {
  const { user, profile, signOutUser } = useFirebase();
  const { dict, fmt, language } = useLanguage();
  const isId = language === 'id';
  const [mode, setMode] = useState<'choose' | 'join' | 'create'>('choose');
  const [inviteCode, setInviteCode] = useState('');
  const [orgName, setOrgName] = useState('');
  const [shortName, setShortName] = useState('');
  const [orgType, setOrgType] = useState('Student Organization');
  const [period, setPeriod] = useState('2026 / 2027');
  const [description, setDescription] = useState('');
  const [accentTone, setAccentTone] = useState<'violet' | 'pink' | 'mint'>('violet');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user || !profile) return null;

  const formatOnboardingError = (err: unknown, fallback: string): string => {
    if (!(err instanceof Error) || !err.message) return fallback;
    const msg = err.message.trim();
    if (msg.startsWith('{') && msg.endsWith('}')) {
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed.error && /permission/i.test(parsed.error)) {
          return dict.onboarding.errJoinPermission;
        }
        if (parsed.error) return parsed.error;
      } catch {
        return fallback;
      }
    }
    return msg;
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!inviteCode.trim()) {
      setError(dict.onboarding.errEnterInvite);
      return;
    }
    setBusy(true);
    try {
      const membership = await joinOrganizationByCode(user, profile, inviteCode);
      onJoined(membership);
    } catch (err) {
      setError(formatOnboardingError(err, dict.onboarding.errJoinFallback));
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (orgName.trim().length < 2 || shortName.trim().length < 1) {
      setError(dict.onboarding.errEnterOrgNames);
      return;
    }
    setBusy(true);
    try {
      const membership = await createOrganization(user, profile, {
        name: orgName,
        shortName,
        type: orgType,
        period,
        description,
        accentTone,
      });
      onJoined(membership);
    } catch (err) {
      setError(formatOnboardingError(err, dict.onboarding.errCreateFallback));
    } finally {
      setBusy(false);
    }
  };

  const handleSeed = async () => {
    setError(null);
    setBusy(true);
    try {
      const membership = await seedStarterWorkspace(user, profile);
      onJoined(membership);
    } catch (err) {
      setError(formatOnboardingError(err, dict.onboarding.errSeedFallback));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5">
          <BrandLogo size="sm" />
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <LanguageSwitcher compact />
          <ThemeSwitcher compact />
          {allowCancel && onCancel ? (
            <Button variant="outline" size="sm" onClick={onCancel}>
              {dict.onboarding.backToWorkspace}
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => void signOutUser()}>
              <LogOut className="h-3.5 w-3.5" />
              {dict.common.signOut}
            </Button>
          )}
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-3xl space-y-6">
          <div className="space-y-2 text-center">
            <p className="font-mono text-xs font-medium text-[var(--brand-primary)]">
              {isId ? 'Mulai Ruang Kerja Orbyte' : 'Start Your Orbyte Workspace'}
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight">
              {fmt(dict.onboarding.welcome, { name: profile.fullName.split(' ')[0] })}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-xl mx-auto">
              {isId
                ? 'Gabung sebagai Anggota menggunakan kode undangan organisasi, atau buat ruang kerja baru sebagai Pemilik. Pengurus dapat menyesuaikan peran Anda kapan saja.'
                : 'Join as a Member using an organization invite code, or create a new workspace as Owner. Officers can adjust your role anytime.'}
            </p>
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-[10px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-4 py-3 text-xs text-[var(--status-high-text)]"
            >
              {error}
            </div>
          ) : null}

          {mode === 'choose' ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Card variant="yellow" padding="md" className="flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-[8px] border-2 border-[#25232b] bg-[#fffdf8] text-[#25232b] dark:border-[#ffe44d]/65 dark:bg-[#ffe44d]/20 dark:text-[#ffef66]">
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <h2 className="font-display text-lg font-bold text-[#25232b] dark:text-[#f1f4ff]">{dict.onboarding.joinTitle}</h2>
                  <p className="text-xs text-[#25232b]/85 dark:text-[#d5def2] leading-relaxed">
                    {dict.onboarding.joinDesc}
                  </p>
                </div>
                <Button variant="primary" size="sm" onClick={() => setMode('join')}>
                  {dict.onboarding.enterCode}
                </Button>
              </Card>

              <Card variant="default" padding="md" className="flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface-muted)]">
                    <Plus className="h-4 w-4" />
                  </div>
                  <h2 className="font-display text-lg font-bold">{dict.onboarding.createTitle}</h2>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {dict.onboarding.createDesc}
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => setMode('create')}>
                  {dict.onboarding.createWorkspace}
                </Button>
              </Card>

              <Card variant="default" padding="md" className="flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-strong)] bg-[#ddf1dc] text-[#1b4b38]">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <h2 className="font-display text-lg font-bold">{dict.onboarding.starterTitle}</h2>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {dict.onboarding.starterDesc}
                  </p>
                </div>
                <Button variant="outline" size="sm" disabled={busy} onClick={() => void handleSeed()}>
                  {busy ? dict.onboarding.settingUp : dict.onboarding.loadStarter}
                </Button>
              </Card>
            </div>
          ) : null}

          {mode === 'join' ? (
            <Card variant="default" padding="lg" className="max-w-md mx-auto">
              <form onSubmit={(e) => void handleJoin(e)} className="space-y-4">
                <h2 className="font-display text-xl font-bold">{dict.onboarding.joinHeading}</h2>
                <Input
                  label={dict.onboarding.inviteCode}
                  placeholder="e.g. X7K9M2P4QW"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  helperText={dict.onboarding.inviteCodeHelper}
                />
                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => { setMode('choose'); setError(null); }}>
                    {dict.common.back}
                  </Button>
                  <Button type="submit" variant="primary" size="sm" disabled={busy}>
                    {busy ? dict.onboarding.joining : dict.onboarding.joinWorkspace}
                  </Button>
                </div>
              </form>
            </Card>
          ) : null}

          {mode === 'create' ? (
            <Card variant="default" padding="lg" className="max-w-lg mx-auto">
              <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
                <h2 className="font-display text-xl font-bold">{dict.onboarding.createHeading}</h2>
                <Input
                  label={dict.onboarding.orgName}
                  placeholder="e.g. Robotics Student Club"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label={dict.onboarding.shortName}
                    placeholder="e.g. RSC"
                    value={shortName}
                    onChange={(e) => setShortName(e.target.value)}
                  />
                  <Input
                    label={dict.onboarding.activePeriod}
                    placeholder="2026 / 2027"
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label={dict.onboarding.orgType}
                    value={orgType}
                    onChange={(e) => setOrgType(e.target.value)}
                  />
                  <Select
                    label={dict.onboarding.accentTone}
                    value={accentTone}
                    onChange={(e) => setAccentTone(e.target.value as 'violet' | 'pink' | 'mint')}
                    options={[
                      { value: 'violet', label: 'Retro Violet' },
                      { value: 'mint', label: 'Mint' },
                      { value: 'pink', label: 'Pop Pink' },
                    ]}
                  />
                </div>
                <Textarea
                  label={dict.common.description}
                  placeholder={dict.onboarding.orgDescPlaceholder}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => { setMode('choose'); setError(null); }}>
                    {dict.common.back}
                  </Button>
                  <Button type="submit" variant="primary" size="sm" disabled={busy}>
                    {busy ? dict.common.creating : dict.onboarding.createWorkspace}
                  </Button>
                </div>
              </form>
            </Card>
          ) : null}
        </div>
      </main>
    </div>
  );
}
