import React, { useState } from 'react';
import { KeyRound, LogOut, Plus, Sparkles } from 'lucide-react';
import { BrandLogo } from './ui/BrandLogo';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Input, Select, Textarea } from './ui/Input';
import { ThemeSwitcher } from './ui/ThemeSwitcher';
import { LOGIN_ROLE_LABELS, useFirebase } from '../context/FirebaseContext';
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

function formatOnboardingError(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || !err.message) return fallback;
  const msg = err.message.trim();
  if (msg.startsWith('{') && msg.endsWith('}')) {
    try {
      const parsed = JSON.parse(msg) as { error?: string };
      if (parsed.error && /permission/i.test(parsed.error)) {
        return 'Permission denied while accessing the organization. Confirm the invite code is active and that you are signed in with a verified Google account.';
      }
      if (parsed.error) return parsed.error;
    } catch {
      return fallback;
    }
  }
  return msg;
}

export function OnboardingView({
  onJoined,
  allowCancel = false,
  onCancel,
}: OnboardingViewProps) {
  const { user, profile, preferredRole, signOutUser } = useFirebase();
  const [mode, setMode] = useState<'choose' | 'join' | 'create'>(
    preferredRole === 'org-owner' ? 'choose' : 'choose',
  );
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

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!inviteCode.trim()) {
      setError('Enter the invite code shared by your organization.');
      return;
    }
    setBusy(true);
    try {
      const membership = await joinOrganizationByCode(user, profile, inviteCode);
      onJoined(membership);
    } catch (err) {
      setError(formatOnboardingError(err, 'Unable to join organization.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (orgName.trim().length < 2 || shortName.trim().length < 1) {
      setError('Enter both an organization name and a short name.');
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
      setError(formatOnboardingError(err, 'Unable to create organization.'));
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
      setError(formatOnboardingError(err, 'Unable to initialize starter workspace.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5">
          <BrandLogo size="sm" />
        </div>

        <div className="flex items-center gap-3">
          <ThemeSwitcher compact />
          {allowCancel && onCancel ? (
            <Button variant="outline" size="sm" onClick={onCancel}>
              Back to Workspace
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => void signOutUser()}>
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </Button>
          )}
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-3xl space-y-6">
          <div className="space-y-2 text-center">
            <p className="font-mono text-xs font-medium text-[var(--brand-primary)]">
              Signed in as {LOGIN_ROLE_LABELS[preferredRole]}
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight">
              Welcome, {profile.fullName.split(' ')[0]}
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              {preferredRole === 'org-owner'
                ? 'Create a new organization workspace with divisions and shared files, or join an existing one with an invite code.'
                : 'Join an existing organization workspace with an invite code, then unlock your division with its verification code.'}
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
                  <div className="flex h-9 w-9 items-center justify-center rounded-[8px] border-2 border-[#25232b] bg-[#fffdf8] text-[#25232b] dark:border-[#ffbd69]/50 dark:bg-[#ffbd69]/18 dark:text-[#ffbd69]">
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <h2 className="font-display text-lg font-bold text-[#25232b] dark:text-[#f1f4ff]">Join with Code</h2>
                  <p className="text-xs text-[#25232b]/85 dark:text-[#aab6d1] leading-relaxed">
                    Have an invite code from your organization owner? Join the team and access shared files immediately.
                  </p>
                </div>
                <Button variant="primary" size="sm" onClick={() => setMode('join')}>
                  Enter Code
                </Button>
              </Card>

              <Card variant="default" padding="md" className="flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface-muted)]">
                    <Plus className="h-4 w-4" />
                  </div>
                  <h2 className="font-display text-lg font-bold">Create Organization</h2>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Start a fresh workspace with its own private Drive, tasks, programs, events, and invite code.
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => setMode('create')}>
                  Create Workspace
                </Button>
              </Card>

              <Card variant="default" padding="md" className="flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-strong)] bg-[#ddf1dc] text-[#1b4b38]">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <h2 className="font-display text-lg font-bold">Starter Workspace</h2>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Initialize a ready-to-use HMPS Informatika workspace with sample divisions, program, event, and tasks.
                  </p>
                </div>
                <Button variant="outline" size="sm" disabled={busy} onClick={() => void handleSeed()}>
                  {busy ? 'Setting up...' : 'Load Starter'}
                </Button>
              </Card>
            </div>
          ) : null}

          {mode === 'join' ? (
            <Card variant="default" padding="lg" className="max-w-md mx-auto">
              <form onSubmit={(e) => void handleJoin(e)} className="space-y-4">
                <h2 className="font-display text-xl font-bold">Join Organization</h2>
                <Input
                  label="Invite Code"
                  placeholder="e.g. X7K9M2P4QW"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  helperText="Ask your organization owner to copy the invite code from Members."
                />
                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => { setMode('choose'); setError(null); }}>
                    Back
                  </Button>
                  <Button type="submit" variant="primary" size="sm" disabled={busy}>
                    {busy ? 'Joining...' : 'Join Workspace'}
                  </Button>
                </div>
              </form>
            </Card>
          ) : null}

          {mode === 'create' ? (
            <Card variant="default" padding="lg" className="max-w-lg mx-auto">
              <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
                <h2 className="font-display text-xl font-bold">Create Organization Workspace</h2>
                <Input
                  label="Organization Name"
                  placeholder="e.g. Robotics Student Club"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Short Name"
                    placeholder="e.g. RSC"
                    value={shortName}
                    onChange={(e) => setShortName(e.target.value)}
                  />
                  <Input
                    label="Active Period"
                    placeholder="2026 / 2027"
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Organization Type"
                    value={orgType}
                    onChange={(e) => setOrgType(e.target.value)}
                  />
                  <Select
                    label="Accent Tone"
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
                  label="Description"
                  placeholder="What does this organization manage and store here?"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => { setMode('choose'); setError(null); }}>
                    Back
                  </Button>
                  <Button type="submit" variant="primary" size="sm" disabled={busy}>
                    {busy ? 'Creating...' : 'Create Workspace'}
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
