import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { EmptyState } from './ui/EmptyState';
import { Input, Select, Textarea } from './ui/Input';
import { ProgressBar } from './ui/ProgressBar';
import { UserAvatar } from './ui/UserAvatar';
import { useFirebase } from '../context/FirebaseContext';
import {
  createDivision,
  createDivisionNote,
  deleteDivision,
  deleteDivisionNote,
  getDivisionConfig,
  joinDivisionByCode,
  leaveDivision,
  loadDivisionWorkspace,
  removeDivisionMember,
  setOrRotateDivisionCode,
  toggleDivisionNotePin,
  updateDivision,
  updateDivisionMemberRole,
} from '../services/campusService';
import {
  isManagerRole,
  type AccentTone,
  type Division,
  type DivisionMember,
  type DivisionNote,
  type DivisionRole,
  type Organization,
  type TaskItem,
} from '../types/campus';

const TONE_META: Record<
  AccentTone,
  { bar: string; badge: 'violet' | 'mint' | 'pink' | 'yellow'; label: string }
> = {
  violet: { bar: 'bg-[#523b82]', badge: 'violet', label: 'Retro Violet' },
  mint: { bar: 'bg-[#55b9a8]', badge: 'mint', label: 'Mint' },
  pink: { bar: 'bg-[#ff6b9a]', badge: 'pink', label: 'Pop Pink' },
  yellow: { bar: 'bg-[#ffd447]', badge: 'yellow', label: 'Retro Yellow' },
};

function formatReadableError(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || !err.message) return fallback;
  const msg = err.message.trim();
  if (msg.startsWith('{') && msg.endsWith('}')) {
    try {
      const parsed = JSON.parse(msg) as { error?: string };
      if (parsed.error && /permission/i.test(parsed.error)) {
        return 'Access denied. Only verified division members can open this division workspace.';
      }
      if (parsed.error) return parsed.error;
    } catch {
      return fallback;
    }
  }
  return msg;
}

export interface DivisionsViewProps {
  organization: Organization;
  divisions: Division[];
  tasks: TaskItem[];
  selectedDivisionId: string | null;
  onSelectDivision: (id: string | null) => void;
  onDivisionsChange: (next: Division[]) => void;
}

export function DivisionsView({
  organization,
  divisions,
  tasks,
  selectedDivisionId,
  onSelectDivision,
  onDivisionsChange,
}: DivisionsViewProps) {
  const { user, profile } = useFirebase();
  const isOrgOwner = organization.currentUserRole === 'Organization Owner';
  const canManageOrgDivisions = isManagerRole(organization.currentUserRole);

  // Create/Edit Division modal state
  const [showEditor, setShowEditor] = useState(false);
  const [editingDivision, setEditingDivision] = useState<Division | null>(null);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formCoordinator, setFormCoordinator] = useState('');
  const [formTone, setFormTone] = useState<AccentTone>('violet');
  const [formCustomCode, setFormCustomCode] = useState('');
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Verification code modal for locked divisions
  const [unlockTarget, setUnlockTarget] = useState<Division | null>(null);
  const [unlockCode, setUnlockCode] = useState('');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  // Banner feedback after creating division
  const [overviewNotice, setOverviewNotice] = useState<string | null>(null);

  // Active division workspace state
  const selectedDivision = useMemo(
    () => divisions.find((d) => d.id === selectedDivisionId) ?? null,
    [divisions, selectedDivisionId],
  );
  const canAccessSelected = Boolean(
    selectedDivision && (selectedDivision.isCurrentUserMember || isOrgOwner),
  );
  const canManageSelectedCode = Boolean(
    selectedDivision &&
      (canManageOrgDivisions || selectedDivision.currentUserDivisionRole === 'Division Coordinator'),
  );

  const [wsLoading, setWsLoading] = useState(false);
  const [wsError, setWsError] = useState<string | null>(null);
  const [wsMembers, setWsMembers] = useState<DivisionMember[]>([]);
  const [wsNotes, setWsNotes] = useState<DivisionNote[]>([]);
  const [joinCodeSecret, setJoinCodeSecret] = useState<string | null>(null);
  const [codeLoading, setCodeLoading] = useState(false);
  const [customCodeInput, setCustomCodeInput] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // New note form state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteUrl, setNoteUrl] = useState('');
  const [notePinned, setNotePinned] = useState(false);
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    | { kind: 'delete-division' }
    | { kind: 'leave-division' }
    | { kind: 'delete-note'; noteId: string; noteTitle: string }
    | { kind: 'remove-member'; member: DivisionMember }
    | null
  >(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const loadWorkspace = useCallback(
    async (div: Division) => {
      if (!user) return;
      setWsLoading(true);
      setWsError(null);
      try {
        const data = await loadDivisionWorkspace(organization.id, div.id);
        setWsMembers(data.members);
        setWsNotes(data.notes);
      } catch (err) {
        setWsMembers([]);
        setWsNotes([]);
        setWsError(formatReadableError(err, 'Unable to load division workspace.'));
      } finally {
        setWsLoading(false);
      }

      if (canManageOrgDivisions || div.currentUserDivisionRole === 'Division Coordinator') {
        setCodeLoading(true);
        try {
          const cfg = await getDivisionConfig(organization.id, div.id);
          setJoinCodeSecret(cfg?.joinCode ?? null);
          setCustomCodeInput(cfg?.joinCode ?? '');
        } catch {
          setJoinCodeSecret(null);
        } finally {
          setCodeLoading(false);
        }
      } else {
        setJoinCodeSecret(null);
      }
    },
    [organization.id, user, canManageOrgDivisions],
  );

  useEffect(() => {
    if (selectedDivision && canAccessSelected) {
      void loadWorkspace(selectedDivision);
    } else {
      setWsMembers([]);
      setWsNotes([]);
      setJoinCodeSecret(null);
      setWsError(null);
    }
  }, [selectedDivision, canAccessSelected, loadWorkspace]);

  const openCreateModal = () => {
    setEditingDivision(null);
    setFormName('');
    setFormDesc('');
    setFormCoordinator(profile?.fullName || '');
    setFormTone('violet');
    setFormCustomCode('');
    setFormError(null);
    setShowEditor(true);
  };

  const openEditModal = (div: Division) => {
    setEditingDivision(div);
    setFormName(div.name);
    setFormDesc(div.description);
    setFormCoordinator(div.coordinatorName);
    setFormTone(div.accentTone);
    setFormCustomCode('');
    setFormError(null);
    setShowEditor(true);
  };

  const handleSaveDivision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setFormError(null);
    if (!formName.trim()) {
      setFormError('Enter a division name.');
      return;
    }
    setFormBusy(true);
    try {
      if (editingDivision) {
        await updateDivision(organization.id, editingDivision.id, {
          name: formName,
          description: formDesc,
          coordinatorName: formCoordinator,
          accentTone: formTone,
        });
        onDivisionsChange(
          divisions.map((d) =>
            d.id === editingDivision.id
              ? {
                  ...d,
                  name: formName.trim().slice(0, 80),
                  description: formDesc.trim().slice(0, 400),
                  coordinatorName: (formCoordinator.trim() || d.coordinatorName).slice(0, 120),
                  accentTone: formTone,
                }
              : d,
          ),
        );
        setShowEditor(false);
        setOverviewNotice(`Updated "${formName.trim()}".`);
      } else {
        const result = await createDivision(organization.id, user, profile, {
          name: formName,
          description: formDesc,
          coordinatorName: formCoordinator,
          accentTone: formTone,
          joinCode: formCustomCode.trim() || undefined,
        });
        onDivisionsChange([...divisions, result.division]);
        setShowEditor(false);
        setOverviewNotice(
          `Created "${result.division.name}". Verification code: ${result.joinCode} — share it only with members of this division.`,
        );
      }
    } catch (err) {
      setFormError(formatReadableError(err, 'Unable to save division.'));
    } finally {
      setFormBusy(false);
    }
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !unlockTarget) return;
    setUnlockError(null);
    if (!unlockCode.trim()) {
      setUnlockError('Enter the verification code for this division.');
      return;
    }
    setUnlockBusy(true);
    try {
      const member = await joinDivisionByCode(
        organization.id,
        unlockTarget.id,
        user,
        profile,
        unlockCode,
      );
      const updatedDivisions = divisions.map((d) =>
        d.id === unlockTarget.id
          ? {
              ...d,
              isCurrentUserMember: true,
              currentUserDivisionRole: member.divisionRole,
              memberCount: d.isCurrentUserMember ? d.memberCount : d.memberCount + 1,
            }
          : d,
      );
      onDivisionsChange(updatedDivisions);
      const targetId = unlockTarget.id;
      setUnlockTarget(null);
      setUnlockCode('');
      onSelectDivision(targetId);
    } catch (err) {
      setUnlockError(formatReadableError(err, 'Invalid verification code.'));
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleRotateCode = async (useCustom: boolean) => {
    if (!selectedDivision || !user) return;
    setCodeBusy(true);
    setWsError(null);
    try {
      const next = await setOrRotateDivisionCode(organization.id, selectedDivision, user, {
        customCode: useCustom ? customCodeInput : undefined,
        previousCode: joinCodeSecret ?? undefined,
      });
      setJoinCodeSecret(next);
      setCustomCodeInput(next);
      setOverviewNotice(null);
    } catch (err) {
      setWsError(formatReadableError(err, 'Unable to update verification code.'));
    } finally {
      setCodeBusy(false);
    }
  };

  const handleCopyCode = async () => {
    if (!joinCodeSecret) return;
    try {
      await navigator.clipboard.writeText(joinCodeSecret);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDivision || !user || !profile) return;
    setNoteError(null);
    if (noteTitle.trim().length < 2 || !noteContent.trim()) {
      setNoteError('Enter a title and message for the division note.');
      return;
    }
    setNoteBusy(true);
    try {
      const roleLabel =
        selectedDivision.currentUserDivisionRole ??
        (isOrgOwner ? 'Organization Owner' : 'Division Member');
      const created = await createDivisionNote(
        organization.id,
        selectedDivision.id,
        user,
        profile,
        roleLabel,
        {
          title: noteTitle,
          content: noteContent,
          resourceUrl: noteUrl,
          pinned: notePinned,
        },
      );
      setWsNotes((prev) =>
        [created, ...prev].sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.createdAt.localeCompare(a.createdAt);
        }),
      );
      setNoteTitle('');
      setNoteContent('');
      setNoteUrl('');
      setNotePinned(false);
    } catch (err) {
      setNoteError(formatReadableError(err, 'Unable to post note.'));
    } finally {
      setNoteBusy(false);
    }
  };

  const handleTogglePin = async (note: DivisionNote) => {
    if (!selectedDivision) return;
    try {
      await toggleDivisionNotePin(organization.id, selectedDivision.id, note.id, !note.pinned);
      setWsNotes((prev) =>
        prev
          .map((n) => (n.id === note.id ? { ...n, pinned: !n.pinned } : n))
          .sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return b.createdAt.localeCompare(a.createdAt);
          }),
      );
    } catch (err) {
      setWsError(formatReadableError(err, 'Unable to update pin.'));
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!selectedDivision) return;
    try {
      await deleteDivisionNote(organization.id, selectedDivision.id, noteId);
      setWsNotes((prev) => prev.filter((n) => n.id !== noteId));
    } catch (err) {
      setWsError(formatReadableError(err, 'Unable to delete note.'));
    }
  };

  const handleLeaveDivision = async () => {
    if (!selectedDivision || !user) return;
    try {
      await leaveDivision(organization.id, selectedDivision.id, user.uid);
      onDivisionsChange(
        divisions.map((d) =>
          d.id === selectedDivision.id
            ? {
                ...d,
                isCurrentUserMember: false,
                currentUserDivisionRole: null,
                memberCount: Math.max(0, d.memberCount - 1),
              }
            : d,
        ),
      );
      onSelectDivision(null);
    } catch (err) {
      setWsError(formatReadableError(err, 'Unable to leave division.'));
    }
  };

  const handleDeleteDivision = async () => {
    if (!selectedDivision || !isOrgOwner) return;
    try {
      await deleteDivision(
        organization.id,
        selectedDivision.id,
        joinCodeSecret ?? undefined,
      );
      onDivisionsChange(divisions.filter((d) => d.id !== selectedDivision.id));
      onSelectDivision(null);
    } catch (err) {
      setWsError(formatReadableError(err, 'Unable to delete division.'));
    }
  };

  const handleMemberRoleChange = async (member: DivisionMember, nextRole: DivisionRole) => {
    if (!selectedDivision) return;
    try {
      await updateDivisionMemberRole(organization.id, selectedDivision.id, member.uid, nextRole);
      setWsMembers((prev) =>
        prev.map((m) => (m.uid === member.uid ? { ...m, divisionRole: nextRole } : m)),
      );
    } catch (err) {
      setWsError(formatReadableError(err, 'Unable to update member role.'));
    }
  };

  const handleRemoveMember = async (member: DivisionMember) => {
    if (!selectedDivision) return;
    try {
      await removeDivisionMember(organization.id, selectedDivision.id, member.uid);
      setWsMembers((prev) => prev.filter((m) => m.uid !== member.uid));
    } catch (err) {
      setWsError(formatReadableError(err, 'Unable to remove member.'));
    }
  };

  const handleExecuteConfirm = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      if (confirmAction.kind === 'delete-note') {
        await handleDeleteNote(confirmAction.noteId);
      } else if (confirmAction.kind === 'leave-division') {
        await handleLeaveDivision();
      } else if (confirmAction.kind === 'delete-division') {
        await handleDeleteDivision();
      } else if (confirmAction.kind === 'remove-member') {
        await handleRemoveMember(confirmAction.member);
      }
      setConfirmAction(null);
    } catch (err) {
      setConfirmError(formatReadableError(err, 'Action could not be completed.'));
    } finally {
      setConfirmBusy(false);
    }
  };

  // --- Shared Create/Edit Modal ---
  const editorModal = showEditor ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#191720]/60 dark:bg-[#0b1020]/78 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={editingDivision ? 'Customize division' : 'Create division'}
    >
      <Card variant="default" padding="lg" className="w-full max-w-lg space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">
            {editingDivision ? 'Customize Division' : 'Create Division'}
          </h2>
          <button
            type="button"
            onClick={() => setShowEditor(false)}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-default)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSaveDivision(e)} className="space-y-3.5">
          <Input
            label="Division Name"
            placeholder="e.g. Creative & Design"
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            required
          />
          <Textarea
            label="Description"
            placeholder="What responsibilities, internal notes, and workflows live in this division?"
            value={formDesc}
            onChange={(e) => setFormDesc(e.target.value)}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Coordinator Name"
              placeholder="e.g. Nadia Putri"
              value={formCoordinator}
              onChange={(e) => setFormCoordinator(e.target.value)}
            />
            <Select
              label="Accent Color"
              value={formTone}
              onChange={(e) => setFormTone(e.target.value as AccentTone)}
              options={[
                { value: 'violet', label: 'Retro Violet' },
                { value: 'mint', label: 'Mint' },
                { value: 'pink', label: 'Pop Pink' },
                { value: 'yellow', label: 'Retro Yellow' },
              ]}
            />
          </div>
          {!editingDivision ? (
            <Input
              label="Verification Code (optional)"
              placeholder="Leave blank to auto-generate (e.g. CREATIVE26)"
              value={formCustomCode}
              onChange={(e) => setFormCustomCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
              helperText="Only members with this exact code can enter and access the division workspace."
            />
          ) : null}

          {formError ? (
            <div
              role="alert"
              className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]"
            >
              {formError}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowEditor(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={formBusy}>
              {formBusy ? 'Saving...' : editingDivision ? 'Save Changes' : 'Create Division'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  ) : null;

  // --- Non-member Verification Gate Modal ---
  const unlockModal = unlockTarget ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#191720]/60 dark:bg-[#0b1020]/78 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Verify access for ${unlockTarget.name}`}
    >
      <Card variant="default" padding="lg" className="w-full max-w-md space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border-2 border-[#25232b] bg-[#ffd447] text-[#25232b] dark:border-[#ffbd69]/50 dark:bg-[#ffbd69]/18 dark:text-[#ffbd69]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold leading-tight">
                {unlockTarget.name}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Verification code required
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setUnlockTarget(null);
              setUnlockCode('');
              setUnlockError(null);
            }}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-default)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          This division workspace is restricted to verified members only. Enter the division verification code shared by your coordinator to unlock notes, links, and the member roster.
        </p>

        <form onSubmit={(e) => void handleUnlockSubmit(e)} className="space-y-3">
          <Input
            label="Division Verification Code"
            placeholder="e.g. A7K2M9PX"
            value={unlockCode}
            onChange={(e) => setUnlockCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
            autoFocus
          />

          {unlockError ? (
            <div
              role="alert"
              className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]"
            >
              {unlockError}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setUnlockTarget(null);
                setUnlockCode('');
                setUnlockError(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={unlockBusy}>
              <Unlock className="h-3.5 w-3.5" />
              {unlockBusy ? 'Verifying...' : 'Verify & Enter'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  ) : null;

  // --- If a division is selected, check access ---
  if (selectedDivision) {
    if (!canAccessSelected) {
      return (
        <PageContainer
          meta={organization.shortName}
          title={selectedDivision.name}
          description="Restricted division workspace."
          action={
            <Button variant="outline" size="sm" onClick={() => onSelectDivision(null)}>
              <ArrowLeft className="h-3.5 w-3.5" />
              All Divisions
            </Button>
          }
        >
          <Card variant="default" padding="lg" className="max-w-lg mx-auto text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[12px] border-2 border-[#25232b] bg-[#ffd447] text-[#25232b] dark:border-[#ffbd69]/50 dark:bg-[#ffbd69]/18 dark:text-[#ffbd69]">
              <Lock className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-bold">Members Only</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                You are not a verified member of <strong>{selectedDivision.name}</strong>. Enter the division verification code to gain access.
              </p>
            </div>
            <div className="flex justify-center gap-2">
              <Button variant="outline" size="sm" onClick={() => onSelectDivision(null)}>
                Back
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setUnlockTarget(selectedDivision);
                  setUnlockCode('');
                  setUnlockError(null);
                }}
              >
                <KeyRound className="h-3.5 w-3.5" />
                Enter Code
              </Button>
            </div>
          </Card>
          {unlockModal}
        </PageContainer>
      );
    }

    const divisionTasks = tasks.filter((t) => t.divisionName === selectedDivision.name);
    const meta = TONE_META[selectedDivision.accentTone] ?? TONE_META.violet;
    const isDivLead = selectedDivision.currentUserDivisionRole === 'Division Coordinator';

    return (
      <PageContainer
        meta={`${organization.shortName} · Division Workspace`}
        title={selectedDivision.name}
        description={
          selectedDivision.description ||
          `Private workspace for verified members of ${selectedDivision.name}.`
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onSelectDivision(null)}>
              <ArrowLeft className="h-3.5 w-3.5" />
              All Divisions
            </Button>
            {canManageSelectedCode ? (
              <Button variant="secondary" size="sm" onClick={() => openEditModal(selectedDivision)}>
                <Pencil className="h-3.5 w-3.5" />
                Customize
              </Button>
            ) : null}
            {selectedDivision.isCurrentUserMember ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setConfirmError(null);
                  setConfirmAction({ kind: 'leave-division' });
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
                Leave
              </Button>
            ) : null}
            {isOrgOwner ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setConfirmError(null);
                  setConfirmAction({ kind: 'delete-division' });
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            ) : null}
          </div>
        }
      >
        <div className="space-y-6">
          {/* Status bar */}
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              tone={meta.badge}
              icon={<ShieldCheck className="h-3 w-3" />}
            >
              {selectedDivision.currentUserDivisionRole ?? 'Organization Owner Access'}
            </Badge>
            <Badge tone="neutral" icon={<Users className="h-3 w-3" />}>
              {wsMembers.length || selectedDivision.memberCount} verified members
            </Badge>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              Coordinator: {selectedDivision.coordinatorName}
            </span>
          </div>

          {wsError ? (
            <div
              role="alert"
              className="rounded-[10px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-4 py-3 text-xs text-[var(--status-high-text)]"
            >
              {wsError}
            </div>
          ) : null}

          {/* Verification code management card — ONLY for Managers / Owners / Division Leads */}
          {canManageSelectedCode ? (
            <Card variant="yellow" padding="md" className="space-y-3">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-[#25232b] dark:text-[#ffbd69]">
                    <KeyRound className="h-4 w-4" />
                    <h2 className="font-display text-base font-bold dark:text-[#f1f4ff]">
                      Division Verification Code
                    </h2>
                  </div>
                  <p className="text-xs text-[#25232b]/80 dark:text-[#aab6d1]">
                    Hidden from non-members and regular division members. Share this code only with teammates who belong in {selectedDivision.name}.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {codeLoading ? (
                    <span className="font-mono text-xs text-[#25232b] dark:text-[#aab6d1]">Loading code...</span>
                  ) : joinCodeSecret ? (
                    <>
                      <span className="rounded-[8px] border-2 border-[#25232b] bg-[#fffdf8] px-3 py-1.5 font-mono text-sm font-bold tracking-widest text-[#25232b] dark:border-[#ffbd69]/45 dark:bg-[#0f172a] dark:text-[#ffbd69]">
                        {joinCodeSecret}
                      </span>
                      <Button variant="secondary" size="sm" onClick={() => void handleCopyCode()}>
                        {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedCode ? 'Copied' : 'Copy'}
                      </Button>
                    </>
                  ) : (
                    <span className="font-mono text-xs font-semibold text-[#25232b] dark:text-[#aab6d1]">
                      No code set yet
                    </span>
                  )}
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={codeBusy}
                    onClick={() => void handleRotateCode(false)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {joinCodeSecret ? 'Rotate Code' : 'Generate Code'}
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-end border-t border-[#25232b]/20 dark:border-[#293550] pt-3">
                <div className="flex-1 max-w-xs">
                  <Input
                    label="Set Custom Code"
                    placeholder="e.g. MEDIA2027"
                    value={customCodeInput}
                    onChange={(e) => setCustomCodeInput(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                  />
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={codeBusy || customCodeInput.trim().length < 4}
                  onClick={() => void handleRotateCode(true)}
                >
                  Save Custom Code
                </Button>
              </div>
            </Card>
          ) : null}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Main Column: Private Division Notes */}
            <div className="lg:col-span-8 space-y-5">
              <Card variant="default" padding="md" className="space-y-3">
                <h2 className="font-display text-lg font-bold">Post Division Update</h2>
                <form onSubmit={(e) => void handleAddNote(e)} className="space-y-3">
                  <Input
                    label="Title"
                    placeholder="e.g. Weekly Meeting Notes / Design Brief"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                  />
                  <Textarea
                    label="Message"
                    placeholder="Write private updates, action items, or decisions visible only to division members..."
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                  />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                    <Input
                      label="Resource Link (optional)"
                      placeholder="https://..."
                      value={noteUrl}
                      onChange={(e) => setNoteUrl(e.target.value)}
                    />
                    <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] pb-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notePinned}
                        onChange={(e) => setNotePinned(e.target.checked)}
                        className="h-4 w-4 rounded accent-[var(--brand-primary)]"
                      />
                      Pin to top of division workspace
                    </label>
                  </div>
                  {noteError ? (
                    <div
                      role="alert"
                      className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]"
                    >
                      {noteError}
                    </div>
                  ) : null}
                  <div className="flex justify-end">
                    <Button type="submit" variant="primary" size="sm" disabled={noteBusy}>
                      <Plus className="h-3.5 w-3.5" />
                      {noteBusy ? 'Posting...' : 'Post to Division'}
                    </Button>
                  </div>
                </form>
              </Card>

              <div className="space-y-3">
                <h2 className="font-display text-lg font-bold">
                  Division Notes &amp; Briefs ({wsNotes.length})
                </h2>
                {wsLoading ? (
                  <Card variant="default" padding="md">
                    <p className="font-mono text-xs text-[var(--text-muted)]">
                      Loading private workspace...
                    </p>
                  </Card>
                ) : wsNotes.length === 0 ? (
                  <EmptyState
                    icon={<Layers className="h-5 w-5" />}
                    title="No division notes yet"
                    description="Post meeting notes, briefs, or resource links strictly for verified members of this division."
                  />
                ) : (
                  wsNotes.map((note) => {
                    const canModifyNote =
                      isOrgOwner || isDivLead || note.authorUid === user?.uid;
                    return (
                      <Card key={note.id} variant="default" padding="md" className="space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {note.pinned ? (
                                <Badge tone="yellow" icon={<Pin className="h-3 w-3" />}>
                                  Pinned
                                </Badge>
                              ) : null}
                              <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                                {note.title}
                              </h3>
                            </div>
                            <p className="font-mono text-[11px] text-[var(--text-muted)]">
                              {note.authorName} · {note.authorRole}
                            </p>
                          </div>
                          {canModifyNote ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <Button
                                variant="ghost"
                                size="sm"
                                title={note.pinned ? 'Unpin' : 'Pin'}
                                onClick={() => void handleTogglePin(note)}
                              >
                                <Pin className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                title="Delete note"
                                onClick={() => {
                                  setConfirmError(null);
                                  setConfirmAction({
                                    kind: 'delete-note',
                                    noteId: note.id,
                                    noteTitle: note.title,
                                  });
                                }}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : null}
                        </div>

                        <p className="text-sm leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap">
                          {note.content}
                        </p>

                        {note.resourceUrl ? (
                          <a
                            href={note.resourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] px-2.5 py-1.5 font-mono text-xs text-[var(--brand-primary)] hover:border-[var(--border-strong)]"
                          >
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate max-w-[300px]">{note.resourceUrl}</span>
                          </a>
                        ) : null}
                      </Card>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Rail: Division Member Roster & Tasks */}
            <div className="lg:col-span-4 space-y-5">
              <Card variant="default" padding="md" className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold">Verified Members</h2>
                  <span className="font-mono text-xs text-[var(--text-muted)]">
                    {wsMembers.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {wsMembers.map((member) => {
                    const canManageMember =
                      (isOrgOwner || isDivLead) && member.uid !== user?.uid;
                    return (
                      <div
                        key={member.uid}
                        className="flex items-center gap-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/50 p-2.5"
                      >
                        <UserAvatar
                          name={member.fullName}
                          initials={member.initials}
                          size="sm"
                          tone={member.divisionRole === 'Division Coordinator' ? 'violet' : 'mint'}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {member.fullName}
                          </div>
                          <div className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                            {member.divisionRole}
                          </div>
                        </div>
                        {canManageMember ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <select
                              aria-label={`Change role for ${member.fullName}`}
                              value={member.divisionRole}
                              onChange={(e) =>
                                void handleMemberRoleChange(
                                  member,
                                  e.target.value as DivisionRole,
                                )
                              }
                              className="rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-1.5 py-1 font-mono text-[10px] text-[var(--text-primary)]"
                            >
                              <option value="Division Member">Member</option>
                              <option value="Division Coordinator">Lead</option>
                            </select>
                            <button
                              type="button"
                              aria-label={`Remove ${member.fullName}`}
                              onClick={() => {
                                setConfirmError(null);
                                setConfirmAction({ kind: 'remove-member', member });
                              }}
                              className="flex h-6 w-6 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--status-high-bg)] hover:text-[var(--status-high-text)] cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </Card>

              <Card variant="default" padding="md" className="space-y-3">
                <h2 className="font-display text-base font-bold">
                  Linked Division Tasks ({divisionTasks.length})
                </h2>
                <ProgressBar
                  value={selectedDivision.completedTasks}
                  max={Math.max(1, selectedDivision.totalTasks)}
                  tone={selectedDivision.accentTone}
                  label="Completion"
                  showCount
                />
                {divisionTasks.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    Assign tasks to “{selectedDivision.name}” in My Tasks to track progress here.
                  </p>
                ) : (
                  <ul className="space-y-2 pt-1">
                    {divisionTasks.slice(0, 6).map((task) => (
                      <li
                        key={task.id}
                        className="rounded-[8px] border border-[var(--border-subtle)] px-2.5 py-2 text-xs"
                      >
                        <div className="font-medium text-[var(--text-primary)] truncate">
                          {task.title}
                        </div>
                        <div className="font-mono text-[10px] text-[var(--text-muted)] mt-0.5">
                          PIC: {task.picName} · {task.status.replace('_', ' ')}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        </div>

        {editorModal}
        {unlockModal}
        <ConfirmDialog
          open={Boolean(confirmAction)}
          title={
            confirmAction?.kind === 'delete-division'
              ? `Delete "${selectedDivision.name}"?`
              : confirmAction?.kind === 'leave-division'
              ? `Leave "${selectedDivision.name}"?`
              : confirmAction?.kind === 'delete-note'
              ? 'Delete Note?'
              : confirmAction?.kind === 'remove-member'
              ? `Remove ${confirmAction.member.fullName}?`
              : 'Confirm Action'
          }
          description={
            confirmAction?.kind === 'delete-division'
              ? 'This permanently removes the division workspace, access rules, and verification code.'
              : confirmAction?.kind === 'leave-division'
              ? 'You will need the verification code again to rejoin this division workspace.'
              : confirmAction?.kind === 'delete-note'
              ? `"${confirmAction.noteTitle}" will be permanently deleted from this division.`
              : confirmAction?.kind === 'remove-member'
              ? `${confirmAction.member.fullName} will lose access to ${selectedDivision.name} until they re-verify with the code.`
              : ''
          }
          confirmLabel={
            confirmAction?.kind === 'delete-division'
              ? 'Delete Division'
              : confirmAction?.kind === 'leave-division'
              ? 'Leave Division'
              : confirmAction?.kind === 'delete-note'
              ? 'Delete Note'
              : 'Remove Member'
          }
          tone={confirmAction?.kind === 'leave-division' ? 'warning' : 'danger'}
          busy={confirmBusy}
          error={confirmError}
          onConfirm={() => void handleExecuteConfirm()}
          onCancel={() => {
            if (!confirmBusy) setConfirmAction(null);
          }}
        />
      </PageContainer>
    );
  }

  // --- Overview Grid of All Divisions ---
  return (
    <PageContainer
      meta={`${organization.shortName} · Protected Spaces`}
      title="Divisions"
      description="Create custom organization divisions guarded by verification codes. Only verified division members can open and collaborate inside each division workspace."
      action={
        canManageOrgDivisions ? (
          <Button variant="primary" size="sm" onClick={openCreateModal}>
            <Plus className="h-3.5 w-3.5" />
            Create Division
          </Button>
        ) : null
      }
    >
      <div className="space-y-5">
        {overviewNotice ? (
          <div
            role="status"
            className="flex items-start justify-between gap-3 rounded-[10px] border border-[var(--status-done-border)] bg-[var(--status-done-bg)] px-4 py-3 text-xs text-[var(--status-done-text)]"
          >
            <span className="font-medium">{overviewNotice}</span>
            <button
              type="button"
              onClick={() => setOverviewNotice(null)}
              aria-label="Dismiss notice"
              className="shrink-0 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {divisions.length === 0 ? (
          <EmptyState
            icon={<Layers className="h-5 w-5" />}
            title="No divisions yet"
            description={
              canManageOrgDivisions
                ? 'Create your first customizable division with a private verification code so members can join securely.'
                : 'Ask your organization manager to create divisions and share your verification code.'
            }
            actionLabel={canManageOrgDivisions ? 'Create Division' : undefined}
            onAction={canManageOrgDivisions ? openCreateModal : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {divisions.map((div) => {
              const meta = TONE_META[div.accentTone] ?? TONE_META.violet;
              const unlocked = div.isCurrentUserMember || isOrgOwner;
              return (
                <Card
                  key={div.id}
                  variant={
                    div.accentTone === 'mint'
                      ? 'mint'
                      : div.accentTone === 'pink'
                      ? 'pink'
                      : div.accentTone === 'yellow'
                      ? 'blue'
                      : 'violet'
                  }
                  padding="none"
                  className="overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className={`h-1.5 w-full ${meta.bar}`} aria-hidden="true" />
                    <div className="p-5 sm:p-6 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-display text-xl sm:text-[22px] font-bold leading-snug tracking-[-0.02em] text-[var(--text-primary)]">
                          {div.name}
                        </h2>
                        {div.isCurrentUserMember ? (
                          <Badge tone="mint" icon={<ShieldCheck className="h-3 w-3" />}>
                            Joined
                          </Badge>
                        ) : isOrgOwner ? (
                          <Badge tone="violet" icon={<Unlock className="h-3 w-3" />}>
                            Owner
                          </Badge>
                        ) : (
                          <Badge tone="neutral" icon={<Lock className="h-3 w-3" />}>
                            Locked
                          </Badge>
                        )}
                      </div>

                      <p className="text-sm leading-relaxed text-[var(--text-secondary)] line-clamp-2 min-h-[42px]">
                        {div.description ||
                          'Private division workspace guarded by a verification code.'}
                      </p>

                      <div className="flex items-center justify-between text-xs text-[var(--text-muted)] font-mono">
                        <span className="truncate">Lead: {div.coordinatorName}</span>
                        <span className="shrink-0">{div.memberCount} members</span>
                      </div>

                      <ProgressBar
                        value={div.completedTasks}
                        max={Math.max(1, div.totalTasks)}
                        tone={div.accentTone}
                        label="Org tasks"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/40 px-5 py-3">
                    {canManageOrgDivisions ? (
                      <Button variant="ghost" size="sm" onClick={() => openEditModal(div)}>
                        <Pencil className="h-3.5 w-3.5" />
                        Customize
                      </Button>
                    ) : (
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        {unlocked ? 'Verified access' : 'Code required'}
                      </span>
                    )}

                    {unlocked ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => onSelectDivision(div.id)}
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Open Space
                      </Button>
                    ) : (
                      <Button
                        variant="accent"
                        size="sm"
                        onClick={() => {
                          setUnlockTarget(div);
                          setUnlockCode('');
                          setUnlockError(null);
                        }}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Enter Code
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {editorModal}
      {unlockModal}
    </PageContainer>
  );
}
