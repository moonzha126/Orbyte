import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  FileAudio,
  FileText,
  FileVideo,
  FolderKanban,
  LayoutDashboard,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Users,
  Video,
  Wand2,
} from 'lucide-react';
import { useFirebase } from '../../context/FirebaseContext';
import { useLanguage } from '../../context/LanguageContext';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { InfographicCanvas } from './InfographicCanvas';
import { formatBytes, formatDuration } from '../../lib/infographicExport';
import { addLocalDaysIso, getLocalDateIso } from '../../lib/dateAndRelations';
import {
  bindMeetingMedia,
  createMeetingRecord,
  deleteMeetingRecord,
  fetchMeetingAiStatus,
  fetchMeetingMediaBlobUrl,
  listMeetings,
  requestMeetingInfographic,
  requestMeetingSummary,
  requestMeetingTranscription,
  updateMeetingRecord,
  uploadMeetingMedia,
} from '../../services/meetingService';
import { createTask } from '../../services/campusService';
import {
  isManagerRole,
  type CampusEvent,
  type Division,
  type InfographicFormat,
  type MeetingAiStatus,
  type MeetingCategory,
  type MeetingInfographic,
  type MeetingLanguage,
  type MeetingRecord,
  type MeetingSummary,
  type MeetingVisibility,
  type Organization,
  type OrganizationMember,
  type Program,
  type TaskContextType,
  type TaskItem,
  type TaskPriority,
  type TranscriptSegment,
} from '../../types/campus';

type WorkspaceTab = 'dashboard' | 'new' | 'archive' | 'detail';
type DetailTab = 'overview' | 'transcript' | 'summary' | 'infographic';

const MEETING_CATEGORIES: MeetingCategory[] = [
  'Org Meeting',
  'Division Sync',
  'Event Committee',
  'Class / Lecture',
  'Workshop',
  'Other',
];

const STATUS_STYLE: Record<MeetingRecord['status'], { className: string }> = {
  draft: {
    className: 'border-[var(--border-default)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]',
  },
  uploading: {
    className: 'border-[#45b8ff]/40 bg-[#45b8ff]/12 text-[#1e6fa8] dark:text-[#7ed0ff]',
  },
  transcribing: {
    className: 'border-[#9b7bff]/45 bg-[#9b7bff]/14 text-[#5e3fd1] dark:text-[#cab9ff]',
  },
  summarizing: {
    className: 'border-[#ffbd69]/45 bg-[#ffbd69]/15 text-[#8c530b] dark:text-[#ffd293]',
  },
  ready: {
    className: 'border-[#43e6d1]/45 bg-[#43e6d1]/14 text-[#116466] dark:text-[#6ef2e0]',
  },
  error: {
    className: 'border-[#ff718a]/45 bg-[#ff718a]/14 text-[#96223c] dark:text-[#ff9cb0]',
  },
};

function summaryToMarkdown(meeting: MeetingRecord): string {
  const s = meeting.summary;
  if (!s) return '';
  const lines: string[] = [
    `# ${meeting.title}`,
    `- **Date:** ${meeting.meetingDate}`,
    `- **Category:** ${meeting.category}`,
    `- **Visibility:** ${meeting.visibility}`,
    meeting.linkedProgramName ? `- **Program:** ${meeting.linkedProgramName}` : '',
    meeting.linkedEventName ? `- **Event:** ${meeting.linkedEventName}` : '',
    '',
    '## Executive Summary',
    s.executiveSummary || '_Not specified_',
    '',
    '## Key Discussion Points',
    ...(s.keyPoints.length ? s.keyPoints.map((p) => `- ${p}`) : ['_None recorded._']),
    '',
    '## Important Topics',
    ...(s.importantTopics.length
      ? s.importantTopics.map((t) => `- **${t.topic}:** ${t.detail}`)
      : ['_None recorded._']),
    '',
    '## Decisions & Agreements',
    ...(s.decisions.length ? s.decisions.map((d) => `- ${d}`) : ['_No explicit decisions recorded._']),
    '',
    '## Action Items',
    ...(s.actionItems.length
      ? [
          '| Task | PIC | Deadline |',
          '| --- | --- | --- |',
          ...s.actionItems.map((a) => `| ${a.task} | ${a.pic} | ${a.deadline} |`),
        ]
      : ['_No action items explicitly mentioned._']),
    '',
    '## Important Questions',
    ...(s.importantQuestions.length ? s.importantQuestions.map((q) => `- ${q}`) : ['_None recorded._']),
    '',
    '## Follow-up Recommendations',
    ...(s.followUpRecommendations.length
      ? s.followUpRecommendations.map((r) => `- ${r}`)
      : ['_None recorded._']),
  ];
  return lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');
}

function parseManualTranscript(text: string): TranscriptSegment[] {
  const lines = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const re = /^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*(?:[-–—]\s*)?(?:([^:]{1,40}):\s*)?(.+)$/;
  return lines.slice(0, 300).map((line, idx) => {
    const match = line.match(re);
    if (match) {
      return {
        id: `manual-${idx + 1}`,
        timestamp: match[1].length === 4 ? `0${match[1]}` : match[1],
        speaker: (match[2] || '').trim() || 'Speaker',
        text: (match[3] || '').trim(),
      };
    }
    const spkMatch = line.match(/^([A-Za-z][A-Za-z0-9\s._-]{0,32}):\s+(.+)$/);
    if (spkMatch && !/^https?$/i.test(spkMatch[1])) {
      return {
        id: `manual-${idx + 1}`,
        timestamp: '00:00',
        speaker: spkMatch[1].trim(),
        text: spkMatch[2].trim(),
      };
    }
    return {
      id: `manual-${idx + 1}`,
      timestamp: '00:00',
      speaker: 'Speaker',
      text: line,
    };
  });
}

function pickSupportedMime(kind: 'audio' | 'video'): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates =
    kind === 'video'
      ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
      : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function normalizeTaskTitle(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseTimestampToSeconds(raw: string): number | null {
  const cleaned = raw.trim().replace(/^\[|\]$/g, '');
  const parts = cleaned.split(':').map((p) => p.trim());
  if (parts.length < 2 || parts.length > 3) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (nums.length === 2) {
    return nums[0] * 60 + nums[1];
  }
  return nums[0] * 3600 + nums[1] * 60 + nums[2];
}

function resolveDefaultDueDate(rawDeadline?: string): string {
  if (rawDeadline) {
    const iso = rawDeadline.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    if (iso) return iso[1];
  }
  return addLocalDaysIso(7);
}

function matchMemberByPicName(
  picName: string,
  members: OrganizationMember[],
  fallbackUid: string,
): OrganizationMember | undefined {
  const target = picName.trim().toLowerCase();
  if (target && target !== '-' && target !== 'tbd' && target !== 'unassigned') {
    const exact = members.find((m) => m.fullName.toLowerCase() === target);
    if (exact) return exact;
    const partial = members.find(
      (m) =>
        m.fullName.toLowerCase().includes(target) ||
        target.includes(m.fullName.toLowerCase().split(' ')[0]),
    );
    if (partial) return partial;
  }
  return members.find((m) => m.id === fallbackUid) || members[0];
}

export interface MeetingIntelligenceModuleProps {
  organization: Organization;
  programs: Program[];
  events: CampusEvent[];
  members?: OrganizationMember[];
  divisions?: Division[];
  existingTasks?: TaskItem[];
  currentUid: string;
  onTaskCreated?: (task: TaskItem) => void;
}

export function MeetingIntelligenceModule({
  organization,
  programs,
  events,
  members = [],
  divisions = [],
  existingTasks = [],
  currentUid,
  onTaskCreated,
}: MeetingIntelligenceModuleProps) {
  const { user, profile, getIdToken } = useFirebase();
  const { dict, language, fmt, translateStatus, translateCategory } = useLanguage();
  const isId = language === 'id';

  const visibilityOptions = useMemo<Array<{ value: MeetingVisibility; label: string; hint: string }>>(
    () => [
      {
        value: 'All Members',
        label: translateCategory('All Members'),
        hint: isId ? 'Dapat dilihat oleh semua anggota organisasi' : 'Visible to everyone in this organization',
      },
      {
        value: 'Coordinators & Core',
        label: translateCategory('Coordinators & Core'),
        hint: isId
          ? 'Terbatas untuk pemilik, pengurus inti, dan koordinator'
          : 'Restricted to owner, core officers, and coordinators',
      },
      {
        value: 'Private (Host Only)',
        label: translateCategory('Private (Host Only)'),
        hint: isId ? 'Hanya terlihat oleh Anda dan pengelola ruang kerja' : 'Visible only to you and workspace managers',
      },
    ],
    [isId, translateCategory],
  );

  const languageOptions = useMemo<Array<{ value: MeetingLanguage; label: string }>>(
    () => [
      { value: 'id', label: dict.meetings.langId },
      { value: 'en', label: dict.meetings.langEn },
      { value: 'mixed', label: dict.meetings.langMixed },
    ],
    [dict.meetings.langEn, dict.meetings.langId, dict.meetings.langMixed],
  );

  const [tab, setTab] = useState<WorkspaceTab>('dashboard');
  const [detailTab, setDetailTab] = useState<DetailTab>('overview');
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<MeetingAiStatus | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Archive filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterVisibility, setFilterVisibility] = useState<string>('all');
  const [filterLink, setFilterLink] = useState<string>('all');
  const [filterDate, setFilterDate] = useState<string>('');

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<MeetingRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // New Meeting / Recording / Upload state
  const [captureMode, setCaptureMode] = useState<'record' | 'upload'>('record');
  const [recordKind, setRecordKind] = useState<'audio' | 'video'>('audio');
  const [consentChecked, setConsentChecked] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formDate, setFormDate] = useState(() => getLocalDateIso());
  const [formCategory, setFormCategory] = useState<MeetingCategory>('Org Meeting');
  const [formLanguage, setFormLanguage] = useState<MeetingLanguage>('id');
  const [formVisibility, setFormVisibility] = useState<MeetingVisibility>('All Members');
  const [formParticipants, setFormParticipants] = useState('');
  const [formProgramId, setFormProgramId] = useState('');
  const [formEventId, setFormEventId] = useState('');
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [stagedPreviewUrl, setStagedPreviewUrl] = useState<string | null>(null);
  const [stagedDuration, setStagedDuration] = useState(0);
  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [pipelineStep, setPipelineStep] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordSecondsRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Detail Studio state
  const [playerUrl, setPlayerUrl] = useState<string | null>(null);
  const [playerLoading, setPlayerLoading] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [processingAction, setProcessingAction] = useState<'transcribe' | 'summary' | 'infographic' | 'full' | null>(null);
  const [transcriptSearch, setTranscriptSearch] = useState('');
  const [transcriptDraft, setTranscriptDraft] = useState<TranscriptSegment[]>([]);
  const [transcriptDirty, setTranscriptDirty] = useState(false);
  const [savingTranscript, setSavingTranscript] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const transcriptPlayerRef = useRef<HTMLMediaElement | null>(null);
  const [activeSeekSegmentId, setActiveSeekSegmentId] = useState<string | null>(null);

  const handleSeekToTimestamp = useCallback((segId: string, timestamp: string) => {
    const secs = parseTimestampToSeconds(timestamp);
    if (secs === null) return;
    setActiveSeekSegmentId(segId);
    const el = transcriptPlayerRef.current;
    if (!el) return;
    try {
      el.currentTime = secs;
      void el.play().catch(() => {
        // Autoplay may be blocked by browser policy; seek still succeeds.
      });
    } catch {
      // Ignore media seek error before metadata loads
    }
  }, []);

  // Quick-convert Action Item -> Orbyte Task state
  const [taskDraft, setTaskDraft] = useState<{
    index: number;
    title: string;
    picUid: string;
    dueDate: string;
    priority: TaskPriority;
    divisionName: string;
  } | null>(null);
  const [creatingTask, setCreatingTask] = useState(false);
  const [addedTaskKeys, setAddedTaskKeys] = useState<string[]>([]);

  const existingTaskTitleSet = useMemo(() => {
    const set = new Set<string>();
    for (const t of existingTasks) {
      set.add(normalizeTaskTitle(t.title));
    }
    for (const k of addedTaskKeys) {
      set.add(k);
    }
    return set;
  }, [existingTasks, addedTaskKeys]);

  const selectedMeeting = useMemo(
    () => meetings.find((m) => m.id === selectedId) || null,
    [meetings, selectedId],
  );

  const canEditMeeting = useCallback(
    (m: MeetingRecord | null) => {
      if (!m) return false;
      return isManagerRole(organization.currentUserRole) || m.createdBy === currentUid;
    },
    [currentUid, organization.currentUserRole],
  );

  const openTaskDraftForAction = (idx: number, taskText: string, picHint: string, deadlineHint: string) => {
    const matched = matchMemberByPicName(picHint, members, currentUid);
    const defaultDivision =
      (matched?.divisionName && matched.divisionName.trim()) ||
      divisions[0]?.name ||
      'General';
    setTaskDraft({
      index: idx,
      title: taskText.slice(0, 160),
      picUid: matched?.id || currentUid,
      dueDate: resolveDefaultDueDate(deadlineHint),
      priority: 'medium',
      divisionName: defaultDivision.slice(0, 80),
    });
  };

  const handleConfirmCreateTask = async () => {
    if (!taskDraft || !selectedMeeting || !user) return;
    const trimmedTitle = taskDraft.title.trim();
    if (trimmedTitle.length < 2) {
      setNotice({
        tone: 'error',
        message: isId ? 'Judul tugas minimal 2 karakter.' : 'Task title must be at least 2 characters.',
      });
      return;
    }
    setCreatingTask(true);
    try {
      const picMember = members.find((m) => m.id === taskDraft.picUid);
      const picName = picMember?.fullName || profile?.fullName || 'Member';
      const picInitials = (picMember?.initials || profile?.initials || 'MB').slice(0, 4);

      const contextType: TaskContextType = selectedMeeting.linkedEventId
        ? 'event'
        : selectedMeeting.linkedProgramId
          ? 'program'
          : 'organization';
      const contextName =
        (selectedMeeting.linkedEventId && selectedMeeting.linkedEventName) ||
        (selectedMeeting.linkedProgramId && selectedMeeting.linkedProgramName) ||
        organization.name;

      const sourceAction = selectedMeeting.summary?.actionItems[taskDraft.index];
      const descParts = [
        isId
          ? `Tindak lanjut dari rapat: ${selectedMeeting.title} (${selectedMeeting.meetingDate})`
          : `Action item from meeting: ${selectedMeeting.title} (${selectedMeeting.meetingDate})`,
      ];
      if (sourceAction?.pic) {
        descParts.push(`PIC (${isId ? 'ringkasan' : 'summary'}): ${sourceAction.pic}`);
      }
      if (sourceAction?.deadline) {
        descParts.push(`${isId ? 'Catatan tenggat' : 'Deadline note'}: ${sourceAction.deadline}`);
      }

      const matchedDivision = divisions.find(
        (d) => d.name === (taskDraft.divisionName || 'General'),
      );
      const created = await createTask(organization.id, user, {
        title: trimmedTitle.slice(0, 160),
        description: descParts.join('\n').slice(0, 1200),
        picUid: taskDraft.picUid || currentUid,
        picName: picName.slice(0, 120),
        picInitials,
        priority: taskDraft.priority,
        status: 'todo',
        dueDate: taskDraft.dueDate || resolveDefaultDueDate(),
        contextType,
        contextName: contextName.slice(0, 140),
        divisionName: (taskDraft.divisionName || 'General').slice(0, 80),
        divisionId: matchedDivision?.id,
        programId: selectedMeeting.linkedProgramId || undefined,
        eventId: selectedMeeting.linkedEventId || undefined,
      });

      setAddedTaskKeys((prev) => [...prev, normalizeTaskTitle(trimmedTitle), normalizeTaskTitle(sourceAction?.task || '')].filter(Boolean));
      onTaskCreated?.(created);
      setTaskDraft(null);
      setNotice({
        tone: 'success',
        message: isId
          ? `Tugas "${created.title}" ditambahkan ke papan Tugas.`
          : `Task "${created.title}" added to the Task board.`,
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        message: err instanceof Error ? err.message : isId ? 'Gagal menambahkan tugas.' : 'Failed to create task.',
      });
    } finally {
      setCreatingTask(false);
    }
  };

  const stopTracksAndTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopTracksAndTimer();
    };
  }, [stopTracksAndTimer]);

  useEffect(() => {
    return () => {
      if (stagedPreviewUrl) URL.revokeObjectURL(stagedPreviewUrl);
    };
  }, [stagedPreviewUrl]);

  useEffect(() => {
    return () => {
      if (playerUrl) URL.revokeObjectURL(playerUrl);
    };
  }, [playerUrl]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [list, token] = await Promise.all([
        listMeetings(organization.id, currentUid, organization.currentUserRole),
        getIdToken(),
      ]);
      setMeetings(list);
      if (token) {
        try {
          const status = await fetchMeetingAiStatus(token);
          setAiStatus(status);
        } catch {
          setAiStatus(null);
        }
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load meeting records.');
    } finally {
      setLoading(false);
    }
  }, [currentUid, getIdToken, organization.currentUserRole, organization.id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Sync transcript draft & authenticated media playback URL when selected meeting changes
  useEffect(() => {
    if (!selectedMeeting) {
      setTranscriptDraft([]);
      setTranscriptDirty(false);
      setPlayerUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setPlayerError(null);
      return;
    }
    setTranscriptDraft(selectedMeeting.transcriptSegments || []);
    setTranscriptDirty(false);
    setShowPasteBox(false);
    setPasteText('');

    if (!selectedMeeting.mediaFileId) {
      setPlayerUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setPlayerError(null);
      return;
    }

    let cancelled = false;
    setPlayerLoading(true);
    setPlayerError(null);

    void (async () => {
      try {
        const token = await getIdToken();
        if (!token) throw new Error('Please sign in again to play recordings.');
        const blobUrl = await fetchMeetingMediaBlobUrl(
          organization.id,
          selectedMeeting.mediaFileId!,
          token,
          selectedMeeting.id,
        );
        if (cancelled) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        setPlayerUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return blobUrl;
        });
      } catch (err) {
        if (!cancelled) {
          setPlayerError(err instanceof Error ? err.message : 'Recording unavailable.');
        }
      } finally {
        if (!cancelled) setPlayerLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [getIdToken, organization.id, selectedMeeting?.id, selectedMeeting?.mediaFileId]);

  const patchMeetingLocal = useCallback((id: string, patch: Partial<MeetingRecord>) => {
    setMeetings((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...patch, updatedAt: new Date().toISOString() } : m)),
    );
  }, []);

  // ==================== Recording Handlers ====================

  const startRecording = async () => {
    if (!consentChecked) {
      setNotice({ tone: 'error', message: dict.meetings.errConsent });
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setNotice({
        tone: 'error',
        message: isId
          ? 'Browser Anda tidak mendukung perekaman langsung. Gunakan unggah file.'
          : 'Your browser does not support in-app media recording. Use File Upload instead.',
      });
      return;
    }

    setNotice(null);
    if (stagedPreviewUrl) {
      URL.revokeObjectURL(stagedPreviewUrl);
      setStagedPreviewUrl(null);
    }
    setStagedFile(null);
    setStagedDuration(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: recordKind === 'video' ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
      });
      mediaStreamRef.current = stream;
      if (recordKind === 'video' && liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        await liveVideoRef.current.play().catch(() => {});
      }

      const mimeType = pickSupportedMime(recordKind);
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recordSecondsRef.current = 0;
      setRecordingSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || (recordKind === 'video' ? 'video/webm' : 'audio/webm');
        const ext = finalMime.includes('mp4') ? '.mp4' : finalMime.includes('ogg') ? '.ogg' : '.webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const file = new File([blob], `orbyte-${recordKind}-${stamp}${ext}`, { type: finalMime });
        const url = URL.createObjectURL(blob);
        setStagedFile(file);
        setStagedPreviewUrl(url);
        setStagedDuration(recordSecondsRef.current);
        setRecordingState('idle');
        stopTracksAndTimer();
      };

      recorder.start(1000);
      mediaRecorderRef.current = recorder;
      setRecordingState('recording');

      timerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordingSeconds(recordSecondsRef.current);
      }, 1000);
    } catch (err) {
      stopTracksAndTimer();
      setNotice({
        tone: 'error',
        message: err instanceof Error ? `Microphone/camera permission error: ${err.message}` : 'Unable to start recording.',
      });
    }
  };

  const pauseOrResumeRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (recordingState === 'recording' && rec.state === 'recording') {
      rec.pause();
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setRecordingState('paused');
    } else if (recordingState === 'paused' && rec.state === 'paused') {
      rec.resume();
      timerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordingSeconds(recordSecondsRef.current);
      }, 1000);
      setRecordingState('recording');
    }
  };

  const stopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      stopTracksAndTimer();
      setRecordingState('idle');
    }
  };

  const handleFilePicked = (file: File | null) => {
    if (!file) return;
    const maxBytes = (aiStatus?.maxUploadMb || 100) * 1024 * 1024;
    if (file.size > maxBytes) {
      setNotice({
        tone: 'error',
        message: `File is ${formatBytes(file.size)}, exceeding the ${aiStatus?.maxUploadMb || 100} MB upload limit.`,
      });
      return;
    }
    if (stagedPreviewUrl) URL.revokeObjectURL(stagedPreviewUrl);
    const url = URL.createObjectURL(file);
    setStagedFile(file);
    setStagedPreviewUrl(url);
    setStagedDuration(0);
    if (!formTitle.trim()) {
      setFormTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 120));
    }

    // Read duration metadata asynchronously from browser media element
    const probe = document.createElement(file.type.startsWith('video/') ? 'video' : 'audio');
    probe.preload = 'metadata';
    probe.src = url;
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        setStagedDuration(Math.round(probe.duration));
      }
    };
  };

  const resetForm = () => {
    stopRecording();
    if (stagedPreviewUrl) URL.revokeObjectURL(stagedPreviewUrl);
    setStagedFile(null);
    setStagedPreviewUrl(null);
    setStagedDuration(0);
    setFormTitle('');
    setFormParticipants('');
    setFormProgramId('');
    setFormEventId('');
    setConsentChecked(false);
    setRecordingSeconds(0);
    setPipelineStep(null);
  };

  // ==================== AI Pipeline Actions ====================

  const runTranscribeOnMeeting = async (
    meeting: MeetingRecord,
    token: string,
  ): Promise<TranscriptSegment[]> => {
    if (!meeting.mediaFileId) {
      throw new Error('No audio/video recording is attached to this meeting.');
    }
    await updateMeetingRecord(organization.id, meeting.id, {
      status: 'transcribing',
      statusMessage: 'Transcribing recording with Gemini AI…',
    });
    patchMeetingLocal(meeting.id, {
      status: 'transcribing',
      statusMessage: 'Transcribing recording with Gemini AI…',
    });

    const result = await requestMeetingTranscription(
      {
        orgId: organization.id,
        meetingId: meeting.id,
        fileId: meeting.mediaFileId,
        language: meeting.language,
        title: meeting.title,
      },
      token,
    );

    await updateMeetingRecord(organization.id, meeting.id, {
      transcriptSegments: result.segments,
      transcriptEdited: false,
      transcriptionModel: result.modelUsed,
      status: 'draft',
      statusMessage: `Transcribed ${result.segmentCount} segments (${result.modelUsed}). Ready for summary.`,
    });
    patchMeetingLocal(meeting.id, {
      transcriptSegments: result.segments,
      transcriptEdited: false,
      transcriptionModel: result.modelUsed,
      status: 'draft',
      statusMessage: `Transcribed ${result.segmentCount} segments (${result.modelUsed}). Ready for summary.`,
    });
    setTranscriptDraft(result.segments);
    setTranscriptDirty(false);
    return result.segments;
  };

  const runSummaryOnMeeting = async (
    meeting: MeetingRecord,
    segments: TranscriptSegment[],
    token: string,
  ): Promise<MeetingSummary> => {
    if (!segments || segments.length === 0) {
      throw new Error('Add or generate a transcript before creating an AI summary.');
    }
    await updateMeetingRecord(organization.id, meeting.id, {
      status: 'summarizing',
      statusMessage: 'Generating structured meeting summary with Gemini AI…',
    });
    patchMeetingLocal(meeting.id, {
      status: 'summarizing',
      statusMessage: 'Generating structured meeting summary with Gemini AI…',
    });

    const result = await requestMeetingSummary(
      {
        orgId: organization.id,
        meetingId: meeting.id,
        title: meeting.title,
        category: meeting.category,
        language: meeting.language,
        segments,
      },
      token,
    );

    await updateMeetingRecord(organization.id, meeting.id, {
      summary: result.summary,
      summaryModel: result.modelUsed,
      status: 'ready',
      statusMessage: `Summary ready (${result.modelUsed}).`,
    });
    patchMeetingLocal(meeting.id, {
      summary: result.summary,
      summaryModel: result.modelUsed,
      status: 'ready',
      statusMessage: `Summary ready (${result.modelUsed}).`,
    });
    return result.summary;
  };

  const handleSaveNewMeeting = async (runAiPipeline: boolean) => {
    if (!consentChecked) {
      setNotice({ tone: 'error', message: dict.meetings.errConsent });
      return;
    }
    if (formTitle.trim().length < 2) {
      setNotice({ tone: 'error', message: dict.meetings.errTitleLen });
      return;
    }
    if (recordingState !== 'idle') {
      setNotice({ tone: 'error', message: dict.meetings.errStopFirst });
      return;
    }

    setSubmitting(true);
    setNotice(null);
    setPipelineStep('Preparing meeting record…');

    try {
      const token = await getIdToken();
      if (!token) throw new Error('Your sign-in session expired. Please sign in again.');

      let mediaFileId: string | undefined;
      let mediaName: string | undefined;
      let mediaMimeType: string | undefined;
      let mediaKind: 'audio' | 'video' | 'none' = 'none';
      let mediaSizeBytes = 0;
      let inlineAiSupported = false;

      if (stagedFile) {
        setPipelineStep(`Uploading ${stagedFile.name} (${formatBytes(stagedFile.size)})…`);
        const uploaded = await uploadMeetingMedia(organization.id, stagedFile, token);
        mediaFileId = uploaded.fileId;
        mediaName = uploaded.originalName;
        mediaMimeType = uploaded.mimeType;
        mediaKind = uploaded.mediaKind;
        mediaSizeBytes = uploaded.sizeBytes;
        inlineAiSupported = uploaded.inlineAiSupported;
      }

      const linkedProgram = programs.find((p) => p.id === formProgramId);
      const linkedEvent = events.find((e) => e.id === formEventId);

      setPipelineStep('Saving meeting record to archive…');
      const created = await createMeetingRecord({
        organizationId: organization.id,
        title: formTitle.trim(),
        category: formCategory,
        meetingDate: formDate,
        language: formLanguage,
        visibility: formVisibility,
        consentConfirmed: true,
        consentConfirmedAt: new Date().toISOString(),
        participantsNote: formParticipants.trim() || undefined,
        linkedProgramId: linkedProgram?.id,
        linkedProgramName: linkedProgram?.name,
        linkedEventId: linkedEvent?.id,
        linkedEventName: linkedEvent?.name,
        mediaFileId,
        mediaName,
        mediaMimeType,
        mediaKind,
        mediaSizeBytes,
        durationSeconds: stagedDuration,
        status: 'draft',
        statusMessage: mediaFileId
          ? inlineAiSupported
            ? 'Recording saved. Ready for AI transcription.'
            : `Saved (${formatBytes(mediaSizeBytes)}). Larger than direct AI limit — paste transcript manually.`
          : 'Draft saved without recording.',
        createdBy: currentUid,
        createdByName: profile?.fullName || 'Member',
      });

      if (mediaFileId) {
        await bindMeetingMedia(organization.id, mediaFileId, created.id, token).catch(() => undefined);
      }

      setMeetings((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setTab('detail');
      setDetailTab('overview');
      resetForm();

      if (runAiPipeline && mediaFileId && inlineAiSupported) {
        setProcessingAction('full');
        try {
          setPipelineStep('Transcribing with Gemini AI…');
          const segments = await runTranscribeOnMeeting(created, token);
          if (segments.length > 0) {
            setPipelineStep('Generating structured AI summary…');
            await runSummaryOnMeeting({ ...created, transcriptSegments: segments }, segments, token);
            setDetailTab('summary');
            setNotice({ tone: 'success', message: dict.meetings.noticePipelineOk });
          }
        } catch (aiErr) {
          const msg = aiErr instanceof Error ? aiErr.message : isId ? 'Pemrosesan AI gagal.' : 'AI processing failed.';
          await updateMeetingRecord(organization.id, created.id, { status: 'error', statusMessage: msg }).catch(() => {});
          patchMeetingLocal(created.id, { status: 'error', statusMessage: msg });
          setNotice({
            tone: 'error',
            message: isId ? `Rapat tersimpan, tetapi pemrosesan AI gagal: ${msg}` : `Meeting saved, but AI processing failed: ${msg}`,
          });
        } finally {
          setProcessingAction(null);
        }
      } else if (runAiPipeline && mediaFileId && !inlineAiSupported) {
        setNotice({
          tone: 'info',
          message: isId
            ? `Rekaman tersimpan. Karena melebihi ${aiStatus?.maxInlineTranscribeMb || 18} MB, tempel transkrip manual di tab Transkrip untuk membuat ringkasan AI.`
            : `Recording saved safely. Because it exceeds ${aiStatus?.maxInlineTranscribeMb || 18} MB, paste a transcript manually in the Transcript tab to run AI summarization.`,
        });
      } else {
        setNotice({ tone: 'success', message: dict.meetings.noticeSaved });
      }
    } catch (err) {
      setNotice({
        tone: 'error',
        message: err instanceof Error ? err.message : isId ? 'Gagal menyimpan rapat.' : 'Failed to save meeting.',
      });
    } finally {
      setSubmitting(false);
      setPipelineStep(null);
    }
  };

  const handleTriggerTranscribe = async () => {
    if (!selectedMeeting) return;
    setProcessingAction('transcribe');
    setNotice(null);
    try {
      const token = await getIdToken();
      if (!token) throw new Error(isId ? 'Silakan masuk kembali.' : 'Please sign in again.');
      await runTranscribeOnMeeting(selectedMeeting, token);
      setDetailTab('transcript');
      setNotice({ tone: 'success', message: dict.meetings.noticeTranscribed });
    } catch (err) {
      const msg = err instanceof Error ? err.message : isId ? 'Transkripsi gagal.' : 'Transcription failed.';
      await updateMeetingRecord(organization.id, selectedMeeting.id, { status: 'error', statusMessage: msg }).catch(() => {});
      patchMeetingLocal(selectedMeeting.id, { status: 'error', statusMessage: msg });
      setNotice({ tone: 'error', message: msg });
    } finally {
      setProcessingAction(null);
    }
  };

  const handleTriggerSummary = async () => {
    if (!selectedMeeting) return;
    const segments = transcriptDirty ? transcriptDraft : selectedMeeting.transcriptSegments;
    setProcessingAction('summary');
    setNotice(null);
    try {
      const token = await getIdToken();
      if (!token) throw new Error(isId ? 'Silakan masuk kembali.' : 'Please sign in again.');
      if (transcriptDirty) {
        await updateMeetingRecord(organization.id, selectedMeeting.id, {
          transcriptSegments: segments,
          transcriptEdited: true,
        });
        patchMeetingLocal(selectedMeeting.id, {
          transcriptSegments: segments,
          transcriptEdited: true,
        });
        setTranscriptDirty(false);
      }
      await runSummaryOnMeeting(selectedMeeting, segments, token);
      setDetailTab('summary');
      setNotice({ tone: 'success', message: dict.meetings.noticeSummaryOk });
    } catch (err) {
      const msg = err instanceof Error ? err.message : isId ? 'Ringkasan gagal.' : 'Summarization failed.';
      await updateMeetingRecord(organization.id, selectedMeeting.id, { status: 'error', statusMessage: msg }).catch(() => {});
      patchMeetingLocal(selectedMeeting.id, { status: 'error', statusMessage: msg });
      setNotice({ tone: 'error', message: msg });
    } finally {
      setProcessingAction(null);
    }
  };

  const handleSaveTranscript = async () => {
    if (!selectedMeeting) return;
    setSavingTranscript(true);
    setNotice(null);
    try {
      await updateMeetingRecord(organization.id, selectedMeeting.id, {
        transcriptSegments: transcriptDraft,
        transcriptEdited: true,
      });
      patchMeetingLocal(selectedMeeting.id, {
        transcriptSegments: transcriptDraft,
        transcriptEdited: true,
      });
      setTranscriptDirty(false);
      setNotice({ tone: 'success', message: dict.meetings.noticeTranscriptSaved });
    } catch (err) {
      setNotice({ tone: 'error', message: err instanceof Error ? err.message : isId ? 'Gagal menyimpan transkrip.' : 'Failed to save transcript.' });
    } finally {
      setSavingTranscript(false);
    }
  };

  const handleGenerateInfographic = async (format: InfographicFormat) => {
    if (!selectedMeeting || !selectedMeeting.summary) return;
    setProcessingAction('infographic');
    setNotice(null);
    try {
      const token = await getIdToken();
      if (!token) throw new Error(isId ? 'Silakan masuk kembali.' : 'Please sign in again.');
      const res = await requestMeetingInfographic(
        {
          orgId: organization.id,
          meetingId: selectedMeeting.id,
          title: selectedMeeting.title,
          format,
          language: selectedMeeting.language,
          summary: selectedMeeting.summary,
        },
        token,
      );
      await updateMeetingRecord(organization.id, selectedMeeting.id, { infographic: res.infographic });
      patchMeetingLocal(selectedMeeting.id, { infographic: res.infographic });
      setNotice({ tone: 'success', message: dict.meetings.noticeInfographicOk });
    } catch (err) {
      setNotice({ tone: 'error', message: err instanceof Error ? err.message : isId ? 'Gagal membuat infografis.' : 'Failed to generate infographic.' });
    } finally {
      setProcessingAction(null);
    }
  };

  const handleSaveInfographic = async (next: MeetingInfographic) => {
    if (!selectedMeeting) return;
    await updateMeetingRecord(organization.id, selectedMeeting.id, { infographic: next });
    patchMeetingLocal(selectedMeeting.id, { infographic: next });
    setNotice({ tone: 'success', message: dict.meetings.noticeInfographicSaved });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const token = await getIdToken();
      await deleteMeetingRecord(organization.id, deleteTarget.id, deleteTarget.mediaFileId, token);
      setMeetings((prev) => prev.filter((m) => m.id !== deleteTarget.id));
      if (selectedId === deleteTarget.id) {
        setSelectedId(null);
        setTab('archive');
      }
      setNotice({ tone: 'success', message: fmt(dict.meetings.noticeDeleted, { title: deleteTarget.title }) });
      setDeleteTarget(null);
    } catch (err) {
      setNotice({ tone: 'error', message: err instanceof Error ? err.message : isId ? 'Gagal menghapus rapat.' : 'Failed to delete meeting.' });
    } finally {
      setDeleting(false);
    }
  };

  // ==================== Computed Metrics & Filters ====================

  const stats = useMemo(() => {
    const transcribed = meetings.filter((m) => m.transcriptSegments.length > 0).length;
    const summarized = meetings.filter((m) => Boolean(m.summary)).length;
    const infographics = meetings.filter((m) => Boolean(m.infographic)).length;
    return { total: meetings.length, transcribed, summarized, infographics };
  }, [meetings]);

  const filteredArchive = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return meetings.filter((m) => {
      if (filterCategory !== 'all' && m.category !== filterCategory) return false;
      if (filterVisibility !== 'all' && m.visibility !== filterVisibility) return false;
      if (filterDate && m.meetingDate !== filterDate) return false;
      if (filterLink !== 'all') {
        const [kind, id] = filterLink.split(':');
        if (kind === 'program' && m.linkedProgramId !== id) return false;
        if (kind === 'event' && m.linkedEventId !== id) return false;
      }
      if (q) {
        const hay = [
          m.title,
          m.category,
          m.participantsNote || '',
          m.linkedProgramName || '',
          m.linkedEventName || '',
          m.createdByName,
          m.summary?.executiveSummary || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filterCategory, filterDate, filterLink, filterVisibility, meetings, searchQuery]);

  const filteredSegments = useMemo(() => {
    const q = transcriptSearch.trim().toLowerCase();
    if (!q) return transcriptDraft.map((s, idx) => ({ seg: s, idx }));
    return transcriptDraft
      .map((seg, idx) => ({ seg, idx }))
      .filter(
        ({ seg }) =>
          seg.text.toLowerCase().includes(q) ||
          seg.speaker.toLowerCase().includes(q) ||
          seg.timestamp.toLowerCase().includes(q),
      );
  }, [transcriptDraft, transcriptSearch]);

  const openMeeting = (meeting: MeetingRecord, nextDetailTab: DetailTab = 'overview') => {
    setSelectedId(meeting.id);
    setDetailTab(nextDetailTab);
    setTab('detail');
    setNotice(null);
  };

  // ==================== Render ====================

  return (
    <div className="w-full max-w-full min-w-0 space-y-5 sm:space-y-6 overflow-x-clip">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-[24px] border border-[var(--border-default)] bg-gradient-to-br from-[#202847] via-[#1c2344] to-[#281e4a] dark:border-[#293550] dark:from-[#0f172a] dark:via-[#131b30] dark:to-[#1d183b] p-4 sm:p-6 text-[#f1f4ff] shadow-[var(--shadow-card)]">
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full border border-[#9b7bff]/25"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -right-6 -top-6 h-36 w-36 rounded-full border border-[#43e6d1]/20"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between min-w-0">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#b9c6ff]">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#43e6d1]" />
              <span className="truncate">{dict.meetings.eyebrow}</span>
            </div>
            <h1 className="font-display text-xl sm:text-[26px] font-bold tracking-[-0.02em] text-white break-words">
              {dict.meetings.tagline}
            </h1>
            <p className="max-w-2xl text-xs sm:text-sm text-[#c4cde6]">
              {dict.meetings.heroSubtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setTab('new');
                setNotice(null);
              }}
            >
              <Mic className="h-3.5 w-3.5" />
              {dict.meetings.newRecordingBtn}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="border-white/25 bg-white/10 text-white hover:bg-white/18"
              onClick={() => void loadAll()}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              {dict.common.refresh}
            </Button>
          </div>
        </div>
      </section>

      {/* AI Configuration Transparency Banner */}
      {aiStatus && !aiStatus.aiConfigured ? (
        <div className="flex items-start gap-3 rounded-[16px] border border-[#ffbd69]/45 bg-[#ffbd69]/12 px-4 py-3 text-xs text-[#7c4907] dark:text-[#ffd293]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{dict.meetings.aiKeyMissing}</p>
        </div>
      ) : null}

      {/* Feedback Notice */}
      {notice ? (
        <div
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-3 rounded-[14px] border px-4 py-3 text-xs ${
            notice.tone === 'error'
              ? 'border-[#ff718a]/45 bg-[#ff718a]/12 text-[#8f1f3a] dark:text-[#ff9fb2]'
              : notice.tone === 'success'
                ? 'border-[#43e6d1]/45 bg-[#43e6d1]/12 text-[#115e60] dark:text-[#7ff5e4]'
                : 'border-[#45b8ff]/45 bg-[#45b8ff]/12 text-[#1e5c8c] dark:text-[#91d7ff]'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            {notice.message}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            {dict.common.dismiss}
          </button>
        </div>
      ) : null}

      {/* Workspace Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 border-b border-[var(--border-subtle)] pb-3 min-w-0">
        {(
          [
            { id: 'dashboard', label: dict.meetings.tabDashboard, icon: <LayoutDashboard className="h-3.5 w-3.5 shrink-0" /> },
            { id: 'new', label: dict.meetings.tabNew, icon: <Mic className="h-3.5 w-3.5 shrink-0" /> },
            { id: 'archive', label: fmt(dict.meetings.tabArchive, { count: meetings.length }), icon: <Archive className="h-3.5 w-3.5 shrink-0" /> },
          ] as Array<{ id: WorkspaceTab; label: string; icon: React.ReactNode }>
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-[12px] border px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'border-[#9b7bff]/60 bg-[#9b7bff]/15 text-[#4c30b8] dark:border-[#ffe44d]/65 dark:bg-[#1e2646] dark:text-[#fff275]'
                  : 'border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          );
        })}

        {selectedMeeting ? (
          <button
            type="button"
            onClick={() => setTab('detail')}
            className={`inline-flex items-center gap-1.5 rounded-[12px] border px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-semibold transition-all cursor-pointer max-w-full sm:max-w-[260px] min-w-0 ${
              tab === 'detail'
                ? 'border-[#43e6d1]/55 bg-[#43e6d1]/14 text-[#116466] dark:text-[#6ef2e0]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
            }`}
          >
            <FileAudio className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{selectedMeeting.title}</span>
          </button>
        ) : null}
      </div>

      {/* Loading / Error State */}
      {loading ? (
        <div className="flex items-center justify-center rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface)] py-16">
          <Loader2 className="h-6 w-6 animate-spin text-[#9b7bff]" />
          <span className="ml-2.5 text-sm text-[var(--text-secondary)]">{dict.meetings.loadingWorkspace}</span>
        </div>
      ) : loadError ? (
        <div className="rounded-[20px] border border-[#ff718a]/40 bg-[#ff718a]/10 p-6 text-center space-y-3">
          <p className="text-sm font-medium text-[#8f1f3a] dark:text-[#ff9fb2]">{loadError}</p>
          <Button variant="outline" size="sm" onClick={() => void loadAll()}>
            {dict.common.retry}
          </Button>
        </div>
      ) : null}

      {/* ==================== TAB 1: DASHBOARD ==================== */}
      {!loading && !loadError && tab === 'dashboard' ? (
        <div className="space-y-5 sm:space-y-6 min-w-0">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[
              { label: dict.meetings.kpiArchived, value: stats.total, accent: 'text-[#6c4ae6] dark:text-[#9b7bff]', ring: 'border-[#9b7bff]/35' },
              { label: dict.meetings.kpiTranscribed, value: stats.transcribed, accent: 'text-[#1c70b0] dark:text-[#45b8ff]', ring: 'border-[#45b8ff]/35' },
              { label: dict.meetings.kpiSummaries, value: stats.summarized, accent: 'text-[#14746e] dark:text-[#43e6d1]', ring: 'border-[#43e6d1]/35' },
              { label: dict.meetings.kpiInfographics, value: stats.infographics, accent: 'text-[#a16207] dark:text-[#ffef66]', ring: 'border-[#ffe44d]/50' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className={`min-w-0 rounded-[18px] border ${kpi.ring} bg-[var(--bg-surface)] dark:bg-[#131b30] p-3.5 sm:p-4 shadow-[var(--shadow-card-sm)]`}
              >
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)] break-words">
                  {kpi.label}
                </div>
                <div className={`mt-2 font-display text-2xl sm:text-3xl font-bold ${kpi.accent}`}>
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
            <div className="min-w-0 lg:col-span-2 rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-4 sm:p-5 shadow-[var(--shadow-card-sm)] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  {dict.meetings.recentMeetings}
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('archive')}
                  className="text-xs font-semibold text-[var(--brand-primary)] hover:underline cursor-pointer"
                >
                  {dict.meetings.openArchive}
                </button>
              </div>

              {meetings.length === 0 ? (
                <div className="rounded-[16px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-muted)] p-8 text-center space-y-3">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#9b7bff]/15 text-[#7c5bf2] dark:text-[#c7b6ff]">
                    <Mic className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{dict.meetings.noMeetingsTitle}</p>
                  <p className="mx-auto max-w-sm text-xs text-[var(--text-secondary)]">
                    {dict.meetings.noMeetingsDesc}
                  </p>
                  <Button variant="primary" size="sm" onClick={() => setTab('new')}>
                    <Plus className="h-3.5 w-3.5" />
                    {dict.meetings.recordOrUploadCta}
                  </Button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {meetings.slice(0, 6).map((m) => {
                    const st = STATUS_STYLE[m.status];
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => openMeeting(m, m.summary ? 'summary' : 'overview')}
                        className="w-full rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/80 dark:border-[#293550] dark:bg-[#19243c]/75 p-3.5 text-left transition-all hover:border-[#9b7bff]/55 hover:bg-[var(--surface-hover)] cursor-pointer"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              {m.mediaKind === 'video' ? (
                                <FileVideo className="h-4 w-4 shrink-0 text-[#45b8ff]" />
                              ) : (
                                <FileAudio className="h-4 w-4 shrink-0 text-[#9b7bff]" />
                              )}
                              <span className="truncate font-display text-sm font-bold text-[var(--text-primary)]">
                                {m.title}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
                              <span className="inline-flex items-center gap-1">
                                <CalendarDays className="h-3 w-3" />
                                {m.meetingDate}
                              </span>
                              <span>{translateCategory(m.category)}</span>
                              {m.durationSeconds > 0 ? (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {formatDuration(m.durationSeconds)}
                                </span>
                              ) : null}
                              {m.linkedProgramName ? (
                                <span className="inline-flex items-center gap-1 text-[#6c4ae6] dark:text-[#c7b6ff]">
                                  <FolderKanban className="h-3 w-3" />
                                  {m.linkedProgramName}
                                </span>
                              ) : null}
                              {m.linkedEventName ? (
                                <span className="inline-flex items-center gap-1 text-[#1c70b0] dark:text-[#7ed0ff]">
                                  <CalendarDays className="h-3 w-3" />
                                  {m.linkedEventName}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${st.className}`}>
                            {translateStatus(m.status)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Workflow & Privacy Card */}
            <div className="min-w-0 rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-4 sm:p-5 shadow-[var(--shadow-card-sm)] space-y-4">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                {dict.meetings.pipelineTitle}
              </h2>
              <ol className="space-y-3 text-xs text-[var(--text-secondary)]">
                {[
                  { icon: <ShieldCheck className="h-4 w-4 text-[#43e6d1]" />, title: dict.meetings.step1Title, desc: dict.meetings.step1Desc },
                  { icon: <Mic className="h-4 w-4 text-[#9b7bff]" />, title: dict.meetings.step2Title, desc: dict.meetings.step2Desc },
                  { icon: <Wand2 className="h-4 w-4 text-[#45b8ff]" />, title: dict.meetings.step3Title, desc: dict.meetings.step3Desc },
                  { icon: <Sparkles className="h-4 w-4 text-[#ffbd69]" />, title: dict.meetings.step4Title, desc: dict.meetings.step4Desc },
                ].map((step) => (
                  <li key={step.title} className="flex items-start gap-3">
                    <span className="mt-0.5 shrink-0">{step.icon}</span>
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">{step.title}</div>
                      <p className="text-[var(--text-muted)]">{step.desc}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3 text-[11px] text-[var(--text-secondary)]">
                <div className="font-semibold text-[var(--text-primary)] mb-1 flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-[#9b7bff]" />
                  {dict.meetings.limitsTitle}
                </div>
                <p>
                  {fmt(dict.meetings.limitsDesc, {
                    maxUpload: aiStatus?.maxUploadMb || 100,
                    maxInline: aiStatus?.maxInlineTranscribeMb || 18,
                  })}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* ==================== TAB 2: NEW RECORDING / UPLOAD ==================== */}
      {!loading && !loadError && tab === 'new' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 min-w-0">
          {/* Capture / Upload Panel */}
          <div className="min-w-0 lg:col-span-7 rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-4 sm:p-5 shadow-[var(--shadow-card-sm)] space-y-4 sm:space-y-5">
            {/* Mandatory Consent Box */}
            <label className="flex items-start gap-3 rounded-[14px] border border-[#43e6d1]/45 bg-[#43e6d1]/10 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#9b7bff]"
              />
              <span className="text-xs leading-relaxed text-[var(--text-primary)]">
                {dict.meetings.consentLabel}
              </span>
            </label>

            {/* Capture Mode Switch */}
            <div className="grid grid-cols-2 gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1.5">
              <button
                type="button"
                onClick={() => setCaptureMode('record')}
                className={`inline-flex items-center justify-center gap-2 rounded-[10px] py-2 text-xs font-semibold cursor-pointer transition-all ${
                  captureMode === 'record'
                    ? 'bg-[var(--bg-surface-solid)] dark:bg-[#202d48] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <Mic className="h-3.5 w-3.5" />
                {dict.meetings.modeLive}
              </button>
              <button
                type="button"
                onClick={() => setCaptureMode('upload')}
                className={`inline-flex items-center justify-center gap-2 rounded-[10px] py-2 text-xs font-semibold cursor-pointer transition-all ${
                  captureMode === 'upload'
                    ? 'bg-[var(--bg-surface-solid)] dark:bg-[#202d48] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                {dict.meetings.modeUpload}
              </button>
            </div>

            {captureMode === 'record' ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={recordingState !== 'idle'}
                    onClick={() => setRecordKind('audio')}
                    className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                      recordKind === 'audio'
                        ? 'border-[#9b7bff] bg-[#9b7bff]/15 text-[#5c3cd1] dark:text-[#d6c8ff]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Mic className="h-3.5 w-3.5" />
                    {dict.meetings.audioOnly}
                  </button>
                  <button
                    type="button"
                    disabled={recordingState !== 'idle'}
                    onClick={() => setRecordKind('video')}
                    className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                      recordKind === 'video'
                        ? 'border-[#45b8ff] bg-[#45b8ff]/15 text-[#1b649c] dark:text-[#88d4ff]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Video className="h-3.5 w-3.5" />
                    {dict.meetings.videoAudio}
                  </button>
                </div>

                {/* Live Recording Stage */}
                <div className="relative overflow-hidden rounded-[18px] border border-[#293550] bg-[#0b1020] p-4 sm:p-6 text-center text-[#f1f4ff]">
                  {recordKind === 'video' && recordingState !== 'idle' ? (
                    <video
                      ref={liveVideoRef}
                      muted
                      playsInline
                      className="mx-auto mb-4 max-h-64 w-full rounded-[12px] bg-black object-cover"
                    />
                  ) : (
                    <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full border border-[#9b7bff]/40 bg-[#19243c] relative">
                      {recordingState === 'recording' ? (
                        <span className="absolute inset-0 rounded-full border-2 border-[#ff718a]/60 animate-ping" />
                      ) : null}
                      {recordingState === 'idle' ? (
                        <MicOff className="h-7 w-7 text-[#7f8ba8]" />
                      ) : (
                        <Mic className="h-7 w-7 text-[#ff718a]" />
                      )}
                    </div>
                  )}

                  <div className="font-mono text-3xl font-bold tracking-wider">
                    {formatDuration(recordingSeconds)}
                  </div>
                  <p className="mt-1 text-xs text-[#aab6d1]">
                    {recordingState === 'recording'
                      ? dict.meetings.recordingInProgress
                      : recordingState === 'paused'
                        ? dict.meetings.recordingPaused
                        : stagedFile
                          ? `${dict.status.ready}: ${stagedFile.name} (${formatBytes(stagedFile.size)})`
                          : consentChecked
                            ? dict.meetings.readyToCapture
                            : dict.meetings.confirmConsentFirst}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    {recordingState === 'idle' ? (
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={!consentChecked || submitting}
                        onClick={() => void startRecording()}
                      >
                        <Mic className="h-3.5 w-3.5" />
                        {dict.meetings.startRecording}
                      </Button>
                    ) : (
                      <>
                        <Button variant="secondary" size="sm" onClick={pauseOrResumeRecording}>
                          {recordingState === 'recording' ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          {recordingState === 'recording' ? dict.meetings.pause : dict.meetings.resume}
                        </Button>
                        <Button variant="danger" size="sm" onClick={stopRecording}>
                          <Square className="h-3.5 w-3.5" />
                          {dict.meetings.stopRecording}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!consentChecked) {
                    setNotice({ tone: 'error', message: dict.meetings.errConsent });
                    return;
                  }
                  const file = e.dataTransfer.files?.[0] || null;
                  handleFilePicked(file);
                }}
                className="rounded-[18px] border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-muted)] p-5 sm:p-8 text-center space-y-3"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,video/*,.mp3,.wav,.m4a,.aac,.ogg,.opus,.flac,.webm,.mp4,.mov,.mkv"
                  className="hidden"
                  onChange={(e) => handleFilePicked(e.target.files?.[0] || null)}
                />
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#45b8ff]/15 text-[#1b649c] dark:text-[#7ed0ff]">
                  <Upload className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {dict.meetings.dropFileTitle}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {fmt(dict.meetings.dropFileHint, {
                      maxUpload: aiStatus?.maxUploadMb || 100,
                      maxInline: aiStatus?.maxInlineTranscribeMb || 18,
                    })}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!consentChecked || submitting}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {dict.meetings.chooseFile}
                </Button>
              </div>
            )}

            {/* Staged Media Preview */}
            {stagedFile && stagedPreviewUrl ? (
              <div className="rounded-[14px] border border-[var(--border-default)] bg-[var(--surface-elevated)] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {stagedFile.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {formatBytes(stagedFile.size)}
                      {stagedDuration > 0 ? ` · ${formatDuration(stagedDuration)}` : ''}
                      {stagedFile.size > (aiStatus?.maxInlineTranscribeMb || 18) * 1024 * 1024 ? (
                        <span className="ml-2 font-semibold text-[#d98218] dark:text-[#ffef66]">
                          {dict.meetings.exceedsAiLimit}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (stagedPreviewUrl) URL.revokeObjectURL(stagedPreviewUrl);
                      setStagedFile(null);
                      setStagedPreviewUrl(null);
                      setStagedDuration(0);
                    }}
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[#ff718a] cursor-pointer"
                    aria-label={dict.common.delete}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {stagedFile.type.startsWith('video/') ? (
                  <video src={stagedPreviewUrl} controls className="w-full max-h-60 rounded-[10px] bg-black" />
                ) : (
                  <audio src={stagedPreviewUrl} controls className="w-full" />
                )}
              </div>
            ) : null}
          </div>

          {/* Metadata Form */}
          <div className="min-w-0 lg:col-span-5 rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-4 sm:p-5 shadow-[var(--shadow-card-sm)] space-y-4">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              {dict.meetings.detailsHeading}
            </h2>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">{dict.meetings.meetingTitleLabel}</span>
              <input
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder={dict.meetings.meetingTitlePlaceholder}
                className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs min-w-0">
                <span className="font-semibold text-[var(--text-secondary)]">{dict.common.date}</span>
                <input
                  type="date"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full min-w-0 rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                />
              </label>
              <label className="block space-y-1 text-xs min-w-0">
                <span className="font-semibold text-[var(--text-secondary)]">{dict.meetings.languageLabel}</span>
                <select
                  value={formLanguage}
                  onChange={(e) => setFormLanguage(e.target.value as MeetingLanguage)}
                  className="w-full min-w-0 rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                >
                  {languageOptions.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">{dict.common.category}</span>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as MeetingCategory)}
                  className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                >
                  {MEETING_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {translateCategory(c)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">{dict.meetings.privacyLabel}</span>
                <select
                  value={formVisibility}
                  onChange={(e) => setFormVisibility(e.target.value as MeetingVisibility)}
                  className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                >
                  {visibilityOptions.map((v) => (
                    <option key={v.value} value={v.value}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <p className="text-[11px] text-[var(--text-muted)]">
              {visibilityOptions.find((v) => v.value === formVisibility)?.hint}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">{dict.meetings.linkProgram}</span>
                <select
                  value={formProgramId}
                  onChange={(e) => setFormProgramId(e.target.value)}
                  className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                >
                  <option value="">{dict.common.none}</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">{dict.meetings.linkEvent}</span>
                <select
                  value={formEventId}
                  onChange={(e) => setFormEventId(e.target.value)}
                  className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                >
                  <option value="">{dict.common.none}</option>
                  {events.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">{dict.meetings.participantsNote}</span>
              <input
                value={formParticipants}
                onChange={(e) => setFormParticipants(e.target.value)}
                placeholder={dict.meetings.participantsPlaceholder}
                className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
              />
            </label>

            {pipelineStep ? (
              <div className="flex items-center gap-2 rounded-[10px] border border-[#9b7bff]/40 bg-[#9b7bff]/12 px-3 py-2 text-xs text-[var(--text-primary)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9b7bff]" />
                {pipelineStep}
              </div>
            ) : null}

            <div className="flex flex-col gap-2 pt-2">
              <Button
                variant="primary"
                disabled={submitting || !consentChecked || recordingState !== 'idle' || !stagedFile || !aiStatus?.aiConfigured}
                onClick={() => void handleSaveNewMeeting(true)}
              >
                <Sparkles className="h-4 w-4" />
                {submitting ? dict.common.processing : dict.meetings.saveAndProcess}
              </Button>
              <Button
                variant="outline"
                disabled={submitting || !consentChecked || recordingState !== 'idle'}
                onClick={() => void handleSaveNewMeeting(false)}
              >
                <Save className="h-4 w-4" />
                {dict.meetings.saveArchiveOnly}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ==================== TAB 3: ARCHIVE ==================== */}
      {!loading && !loadError && tab === 'archive' ? (
        <div className="space-y-4 min-w-0">
          <div className="min-w-0 rounded-[18px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-5 gap-3">
            <label className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={dict.meetings.searchArchive}
                className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] pl-9 pr-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
              />
            </label>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
            >
              <option value="all">{dict.meetings.allCategories}</option>
              {MEETING_CATEGORIES.map((c) => (
                <option key={c} value={c}>{translateCategory(c)}</option>
              ))}
            </select>
            <select
              value={filterLink}
              onChange={(e) => setFilterLink(e.target.value)}
              className="rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
            >
              <option value="all">{dict.meetings.allLinks}</option>
              {programs.map((p) => (
                <option key={`p-${p.id}`} value={`program:${p.id}`}>{dict.common.program}: {p.name}</option>
              ))}
              {events.map((e) => (
                <option key={`e-${e.id}`} value={`event:${e.id}`}>{dict.common.event}: {e.name}</option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="flex-1 min-w-0 rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
              />
              {filterDate ? (
                <button
                  type="button"
                  onClick={() => setFilterDate('')}
                  className="rounded-[10px] border border-[var(--border-default)] px-2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {dict.common.clear}
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[var(--text-muted)] font-medium">{dict.meetings.privacyFilter}</span>
            {['all', 'All Members', 'Coordinators & Core', 'Private (Host Only)'].map((vis) => (
              <button
                key={vis}
                type="button"
                onClick={() => setFilterVisibility(vis)}
                className={`rounded-md border px-2.5 py-1 font-semibold cursor-pointer ${
                  filterVisibility === vis
                    ? 'border-[#9b7bff] bg-[#9b7bff]/15 text-[#5c3cd1] dark:text-[#d6c8ff]'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {vis === 'all' ? dict.meetings.allVisible : translateCategory(vis)}
              </button>
            ))}
          </div>

          {filteredArchive.length === 0 ? (
            <div className="rounded-[18px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-muted)] p-10 text-center text-xs text-[var(--text-secondary)]">
              {dict.meetings.noArchiveMatch}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
              {filteredArchive.map((m) => {
                const st = STATUS_STYLE[m.status];
                return (
                  <div
                    key={m.id}
                    className="min-w-0 rounded-[18px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-4 shadow-[var(--shadow-card-sm)] flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-3 min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          {m.mediaKind === 'video' ? (
                            <FileVideo className="h-4 w-4 shrink-0 text-[#45b8ff]" />
                          ) : (
                            <FileAudio className="h-4 w-4 shrink-0 text-[#9b7bff]" />
                          )}
                          <h3 className="break-words sm:truncate font-display text-sm font-bold text-[var(--text-primary)]">
                            {m.title}
                          </h3>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                          <span>{m.meetingDate}</span>
                          <span>·</span>
                          <span>{translateCategory(m.category)}</span>
                          <span>·</span>
                          <span>{translateCategory(m.visibility)}</span>
                        </div>
                      </div>
                      <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${st.className}`}>
                        {translateStatus(m.status)}
                      </span>
                    </div>

                    <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">
                      {m.summary?.executiveSummary || m.statusMessage || dict.meetings.noSummaryTitle}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      <span>{fmt(dict.meetings.segmentsCount, { count: m.transcriptSegments.length })}</span>
                      {m.summary ? <span className="text-[#14746e] dark:text-[#43e6d1]">· {dict.meetings.summaryReadyTag}</span> : null}
                      {m.infographic ? <span className="text-[#a16207] dark:text-[#ffef66]">· {dict.meetings.infographicSavedTag}</span> : null}
                      {m.linkedProgramName ? <span>· {dict.common.program}: {m.linkedProgramName}</span> : null}
                      {m.linkedEventName ? <span>· {dict.common.event}: {m.linkedEventName}</span> : null}
                    </div>

                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                      <Button variant="primary" size="sm" onClick={() => openMeeting(m, 'overview')}>
                        {dict.meetings.openStudio}
                      </Button>
                      {canEditMeeting(m) ? (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(m)}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[#ff718a]/12 hover:text-[#ff718a] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {dict.common.delete}
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* ==================== TAB 4: MEETING STUDIO DETAIL ==================== */}
      {!loading && !loadError && tab === 'detail' && selectedMeeting ? (
        <div className="space-y-4 min-w-0">
          <div className="min-w-0 rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-4 sm:p-5 shadow-[var(--shadow-card-sm)] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
              <div className="space-y-1 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setTab('archive')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {dict.meetings.backToArchive}
                </button>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)] break-words">
                  {selectedMeeting.title}
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                  <span>{selectedMeeting.meetingDate}</span>
                  <span>·</span>
                  <span>{translateCategory(selectedMeeting.category)}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Lock className="h-3 w-3" />
                    {translateCategory(selectedMeeting.visibility)}
                  </span>
                  {selectedMeeting.consentConfirmed ? (
                    <span className="inline-flex items-center gap-1 text-[#14746e] dark:text-[#43e6d1]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {dict.meetings.consentRecorded}
                    </span>
                  ) : null}
                </div>
              </div>
              <span className={`shrink-0 self-start rounded-md border px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[selectedMeeting.status].className}`}>
                {translateStatus(selectedMeeting.status)}
              </span>
            </div>

            {/* Studio Sub-tabs */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 border-t border-[var(--border-subtle)] pt-3">
              {(
                [
                  { id: 'overview', label: dict.meetings.subOverview, icon: <Play className="h-3.5 w-3.5 shrink-0" /> },
                  { id: 'transcript', label: fmt(dict.meetings.subTranscript, { count: selectedMeeting.transcriptSegments.length }), icon: <FileText className="h-3.5 w-3.5 shrink-0" /> },
                  { id: 'summary', label: dict.meetings.subSummary, icon: <Wand2 className="h-3.5 w-3.5 shrink-0" /> },
                  { id: 'infographic', label: dict.meetings.subInfographic, icon: <Sparkles className="h-3.5 w-3.5 shrink-0" /> },
                ] as Array<{ id: DetailTab; label: string; icon: React.ReactNode }>
              ).map((t) => {
                const active = detailTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDetailTab(t.id)}
                    className={`inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 sm:px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      active
                        ? 'border-[#9b7bff]/60 bg-[#9b7bff]/15 text-[#5c3cd1] dark:text-[#d6c8ff]'
                        : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]'
                    }`}
                  >
                    {t.icon}
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* P0: Visual Pipeline Progress Stepper + Contextual Retry */}
            {(() => {
              const hasMedia = Boolean(selectedMeeting.mediaFileId);
              const hasTranscript = selectedMeeting.transcriptSegments.length > 0;
              const hasSummary = Boolean(selectedMeeting.summary);
              const hasInfographic = Boolean(selectedMeeting.infographic);
              const isTranscribing =
                processingAction === 'transcribe' ||
                (processingAction === 'full' && !hasTranscript) ||
                selectedMeeting.status === 'transcribing';
              const isSummarizing =
                processingAction === 'summary' ||
                (processingAction === 'full' && hasTranscript && !hasSummary) ||
                selectedMeeting.status === 'summarizing';
              const isInfographicBusy = processingAction === 'infographic';
              const isError = selectedMeeting.status === 'error';

              const steps: Array<{
                id: string;
                label: string;
                state: 'done' | 'active' | 'error' | 'pending';
                target: DetailTab;
              }> = [
                {
                  id: 'media',
                  label: isId ? '1. Media' : '1. Media',
                  state: hasMedia || hasTranscript ? 'done' : 'pending',
                  target: 'overview',
                },
                {
                  id: 'transcript',
                  label: isId ? '2. Transkrip' : '2. Transcript',
                  state: isTranscribing
                    ? 'active'
                    : hasTranscript
                      ? 'done'
                      : isError && !hasTranscript
                        ? 'error'
                        : 'pending',
                  target: 'transcript',
                },
                {
                  id: 'summary',
                  label: isId ? '3. Ringkasan' : '3. Summary',
                  state: isSummarizing
                    ? 'active'
                    : hasSummary
                      ? 'done'
                      : isError && hasTranscript && !hasSummary
                        ? 'error'
                        : 'pending',
                  target: 'summary',
                },
                {
                  id: 'infographic',
                  label: isId ? '4. Infografik' : '4. Infographic',
                  state: isInfographicBusy ? 'active' : hasInfographic ? 'done' : 'pending',
                  target: 'infographic',
                },
              ];

              const editable = canEditMeeting(selectedMeeting);
              const canRetryTranscribe =
                editable && hasMedia && !hasTranscript && Boolean(aiStatus?.aiConfigured) && !processingAction;
              const canRunSummary =
                editable && hasTranscript && !hasSummary && Boolean(aiStatus?.aiConfigured) && !processingAction;

              return (
                <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 p-3 space-y-2.5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {steps.map((step) => {
                      const cls =
                        step.state === 'done'
                          ? 'border-[#43e6d1]/45 bg-[#43e6d1]/12 text-[#115e60] dark:text-[#7ff5e4]'
                          : step.state === 'active'
                            ? 'border-[#9b7bff]/55 bg-[#9b7bff]/15 text-[#4c30b8] dark:text-[#d6c8ff]'
                            : step.state === 'error'
                              ? 'border-[#ff718a]/50 bg-[#ff718a]/12 text-[#8f1f3a] dark:text-[#ff9fb2]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]';
                      return (
                        <button
                          key={step.id}
                          type="button"
                          onClick={() => setDetailTab(step.target)}
                          className={`flex items-center gap-1.5 rounded-[10px] border px-2.5 py-2 text-[11px] font-semibold transition-all cursor-pointer ${cls}`}
                        >
                          {step.state === 'done' ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          ) : step.state === 'active' ? (
                            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                          ) : step.state === 'error' ? (
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <Clock className="h-3.5 w-3.5 shrink-0 opacity-60" />
                          )}
                          <span className="truncate">{step.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {(canRetryTranscribe || canRunSummary || (hasSummary && !hasInfographic) || isError) ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                      <span className="text-[var(--text-secondary)]">
                        {isError
                          ? (selectedMeeting.statusMessage ||
                              (isId ? 'Proses sebelumnya gagal. Anda dapat mencoba ulang.' : 'Previous step failed. You can retry now.'))
                          : canRetryTranscribe
                            ? (isId ? 'Media siap ditranskripsi oleh AI.' : 'Media is ready for AI transcription.')
                            : canRunSummary
                              ? (isId ? 'Transkrip siap dirangkum secara terstruktur.' : 'Transcript is ready for structured AI summary.')
                              : (isId ? 'Ringkasan siap diubah menjadi infografik.' : 'Summary is ready to visualize as an infographic.')}
                      </span>
                      {canRetryTranscribe ? (
                        <Button size="sm" variant="primary" onClick={() => void handleTriggerTranscribe()}>
                          {isError
                            ? (isId ? 'Coba Transkrip Ulang' : 'Retry Transcription')
                            : dict.meetings.transcribeBtn}
                        </Button>
                      ) : canRunSummary ? (
                        <Button size="sm" variant="primary" onClick={() => void handleTriggerSummary()}>
                          {isError
                            ? (isId ? 'Coba Ringkas Ulang' : 'Retry Summary')
                            : dict.meetings.generateSummaryBtn}
                        </Button>
                      ) : hasSummary && !hasInfographic ? (
                        <Button size="sm" variant="outline" onClick={() => setDetailTab('infographic')}>
                          <Sparkles className="h-3.5 w-3.5" />
                          {isId ? 'Buka Infografik' : 'Open Infographic'}
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })()}
          </div>

          {/* Detail Sub-tab: Overview & Player */}
          {detailTab === 'overview' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 min-w-0">
              <div className="min-w-0 lg:col-span-7 rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-4 sm:p-5 space-y-4">
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  {dict.meetings.playbackTitle}
                </h3>

                {!selectedMeeting.mediaFileId ? (
                  <div className="rounded-[14px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-muted)] p-8 text-center text-xs text-[var(--text-muted)]">
                    {dict.meetings.noMediaAttached}
                  </div>
                ) : playerLoading ? (
                  <div className="flex items-center gap-2 rounded-[14px] bg-[var(--bg-surface-muted)] p-6 text-xs text-[var(--text-secondary)]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#9b7bff]" />
                    {dict.meetings.loadingStream}
                  </div>
                ) : playerError ? (
                  <div className="rounded-[14px] border border-[#ff718a]/40 bg-[#ff718a]/10 p-4 text-xs text-[#8f1f3a] dark:text-[#ff9fb2]">
                    {playerError}
                  </div>
                ) : playerUrl ? (
                  selectedMeeting.mediaKind === 'video' ? (
                    <video src={playerUrl} controls className="w-full max-h-96 rounded-[14px] bg-black" />
                  ) : (
                    <div className="rounded-[14px] border border-[#293550] bg-[#0b1020] p-5 space-y-3">
                      <div className="flex items-center gap-3 text-xs text-[#d6c8ff]">
                        <FileAudio className="h-5 w-5 text-[#9b7bff]" />
                        <span className="truncate font-semibold">{selectedMeeting.mediaName || 'Meeting recording'}</span>
                      </div>
                      <audio src={playerUrl} controls className="w-full" />
                    </div>
                  )
                ) : null}

                {selectedMeeting.statusMessage ? (
                  <p className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                    {selectedMeeting.statusMessage}
                  </p>
                ) : null}

                {canEditMeeting(selectedMeeting) ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={processingAction !== null || !selectedMeeting.mediaFileId || !aiStatus?.aiConfigured}
                      onClick={() => void handleTriggerTranscribe()}
                    >
                      {processingAction === 'transcribe' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Mic className="h-3.5 w-3.5" />
                      )}
                      {selectedMeeting.transcriptSegments.length > 0 ? dict.meetings.reTranscribeBtn : dict.meetings.transcribeBtn}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={
                        processingAction !== null ||
                        selectedMeeting.transcriptSegments.length === 0 ||
                        !aiStatus?.aiConfigured
                      }
                      onClick={() => void handleTriggerSummary()}
                    >
                      {processingAction === 'summary' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="h-3.5 w-3.5" />
                      )}
                      {selectedMeeting.summary ? dict.meetings.regenerateSummaryBtn : dict.meetings.generateSummaryBtn}
                    </Button>
                  </div>
                ) : null}
              </div>

              <div className="min-w-0 lg:col-span-5 rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-4 sm:p-5 space-y-3 text-xs">
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  {dict.meetings.metadataTitle}
                </h3>
                <dl className="space-y-2.5">
                  <div className="flex justify-between gap-3">
                    <dt className="shrink-0 text-[var(--text-muted)]">{dict.meetings.hostLabel}</dt>
                    <dd className="min-w-0 break-words text-right font-semibold text-[var(--text-primary)]">{selectedMeeting.createdByName}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="shrink-0 text-[var(--text-muted)]">{dict.meetings.languageLabel}</dt>
                    <dd className="min-w-0 break-words text-right font-semibold text-[var(--text-primary)]">
                      {languageOptions.find((l) => l.value === selectedMeeting.language)?.label}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="shrink-0 text-[var(--text-muted)]">{dict.meetings.durationLabel}</dt>
                    <dd className="min-w-0 break-words text-right font-mono font-semibold text-[var(--text-primary)]">
                      {selectedMeeting.durationSeconds > 0 ? formatDuration(selectedMeeting.durationSeconds) : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="shrink-0 text-[var(--text-muted)]">{dict.meetings.fileSizeLabel}</dt>
                    <dd className="min-w-0 break-words text-right font-mono font-semibold text-[var(--text-primary)]">
                      {selectedMeeting.mediaSizeBytes > 0 ? formatBytes(selectedMeeting.mediaSizeBytes) : dict.meetings.noFile}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="shrink-0 text-[var(--text-muted)]">{dict.meetings.linkProgram}</dt>
                    <dd className="min-w-0 break-words text-right font-semibold text-[var(--text-primary)]">{selectedMeeting.linkedProgramName || dict.common.none}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="shrink-0 text-[var(--text-muted)]">{dict.meetings.linkEvent}</dt>
                    <dd className="min-w-0 break-words text-right font-semibold text-[var(--text-primary)]">{selectedMeeting.linkedEventName || dict.common.none}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="shrink-0 text-[var(--text-muted)]">{dict.meetings.participantsNote}</dt>
                    <dd className="min-w-0 break-words text-right text-[var(--text-primary)]">{selectedMeeting.participantsNote || '—'}</dd>
                  </div>
                  {selectedMeeting.transcriptionModel ? (
                    <div className="flex justify-between gap-3">
                      <dt className="shrink-0 text-[var(--text-muted)]">{dict.meetings.sttModel}</dt>
                      <dd className="min-w-0 break-all text-right font-mono text-[#6c4ae6] dark:text-[#c7b6ff]">{selectedMeeting.transcriptionModel}</dd>
                    </div>
                  ) : null}
                  {selectedMeeting.summaryModel ? (
                    <div className="flex justify-between gap-3">
                      <dt className="shrink-0 text-[var(--text-muted)]">{dict.meetings.summaryModel}</dt>
                      <dd className="min-w-0 break-all text-right font-mono text-[#14746e] dark:text-[#43e6d1]">{selectedMeeting.summaryModel}</dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            </div>
          ) : null}

          {/* Detail Sub-tab: Transcript Viewer */}
          {detailTab === 'transcript' ? (
            <div className="min-w-0 rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <input
                      value={transcriptSearch}
                      onChange={(e) => setTranscriptSearch(e.target.value)}
                      placeholder={dict.meetings.searchTranscript}
                      className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                    />
                  </div>
                  {selectedMeeting.transcriptEdited ? (
                    <span className="rounded-md border border-[#ffbd69]/40 bg-[#ffbd69]/12 px-2 py-0.5 text-[11px] font-semibold text-[#8c530b] dark:text-[#ffd293]">
                      {dict.meetings.manuallyEdited}
                    </span>
                  ) : null}
                </div>

                {canEditMeeting(selectedMeeting) ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setShowPasteBox((v) => !v)}>
                      <FileText className="h-3.5 w-3.5" />
                      {dict.meetings.pasteTranscript}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setTranscriptDraft((prev) => [
                          ...prev,
                          { id: `seg-${Date.now()}`, timestamp: '00:00', speaker: isId ? 'Pembicara' : 'Speaker', text: '' },
                        ]);
                        setTranscriptDirty(true);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {dict.meetings.addSegment}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!transcriptDirty || savingTranscript}
                      onClick={() => void handleSaveTranscript()}
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingTranscript ? dict.common.saving : dict.meetings.saveTranscript}
                    </Button>
                  </div>
                ) : null}
              </div>

              {showPasteBox ? (
                <div className="rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] p-4 space-y-2.5">
                  <p className="text-xs text-[var(--text-secondary)]">
                    {fmt(dict.meetings.pasteHint, { maxInline: aiStatus?.maxInlineTranscribeMb || 18 })}
                  </p>
                  <textarea
                    rows={6}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder="[00:00] Speaker 1: ..."
                    className="w-full rounded-[10px] border border-[var(--border-default)] bg-[var(--surface-elevated)] p-3 font-mono text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                  />
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => setShowPasteBox(false)}>
                      {dict.common.cancel}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        const parsed = parseManualTranscript(pasteText);
                        if (parsed.length === 0) return;
                        setTranscriptDraft(parsed);
                        setTranscriptDirty(true);
                        setShowPasteBox(false);
                        setPasteText('');
                      }}
                    >
                      {fmt(dict.meetings.loadSegments, { count: parseManualTranscript(pasteText).length })}
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* Compact Inline Player for Clickable Transcript Timestamps */}
              {playerUrl ? (
                <div className="rounded-[14px] border border-[#293550] bg-[#0b1020] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#c7d2ef]">
                    <span className="inline-flex items-center gap-1.5 font-semibold truncate min-w-0">
                      {selectedMeeting.mediaKind === 'video' ? (
                        <FileVideo className="h-3.5 w-3.5 shrink-0 text-[#45b8ff]" />
                      ) : (
                        <FileAudio className="h-3.5 w-3.5 shrink-0 text-[#9b7bff]" />
                      )}
                      <span className="truncate">{selectedMeeting.mediaName || (isId ? 'Rekaman Rapat' : 'Meeting Recording')}</span>
                    </span>
                    <span className="text-[10px] text-[#8fa1c9] shrink-0">
                      {isId ? 'Klik stempel waktu untuk melompat' : 'Click any timestamp to jump'}
                    </span>
                  </div>
                  {selectedMeeting.mediaKind === 'video' ? (
                    <video
                      ref={(el) => { transcriptPlayerRef.current = el; }}
                      src={playerUrl}
                      controls
                      className="w-full max-h-56 rounded-[10px] bg-black"
                    />
                  ) : (
                    <audio
                      ref={(el) => { transcriptPlayerRef.current = el; }}
                      src={playerUrl}
                      controls
                      className="w-full"
                    />
                  )}
                </div>
              ) : null}

              {filteredSegments.length === 0 ? (
                <div className="rounded-[14px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-muted)] p-8 text-center text-xs text-[var(--text-muted)]">
                  {dict.meetings.noTranscript}
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                  {filteredSegments.map(({ seg, idx }) => {
                    const seekable = Boolean(playerUrl && parseTimestampToSeconds(seg.timestamp) !== null);
                    const isActiveSeek = activeSeekSegmentId === seg.id;
                    return (
                    <div
                      key={seg.id}
                      className={`rounded-[12px] border p-3 flex flex-col sm:flex-row sm:items-start gap-2.5 transition-colors ${
                        isActiveSeek
                          ? 'border-[#45b8ff]/65 bg-[#45b8ff]/10 dark:border-[#45b8ff]/55 dark:bg-[#192c48]/85'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)]/80 dark:border-[#293550] dark:bg-[#19243c]/65'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 w-full sm:w-56 sm:shrink-0 min-w-0">
                        {seekable ? (
                          <button
                            type="button"
                            onClick={() => handleSeekToTimestamp(seg.id, seg.timestamp)}
                            title={isId ? `Putar dari ${seg.timestamp}` : `Play from ${seg.timestamp}`}
                            aria-label={isId ? `Putar dari ${seg.timestamp}` : `Play from ${seg.timestamp}`}
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border border-[#45b8ff]/45 bg-[#45b8ff]/15 text-[#1c70b0] hover:bg-[#45b8ff]/28 dark:text-[#7ed0ff] transition-colors cursor-pointer"
                          >
                            <Play className="h-3 w-3 fill-current" />
                          </button>
                        ) : null}
                        <input
                          disabled={!canEditMeeting(selectedMeeting)}
                          value={seg.timestamp}
                          onChange={(e) => {
                            const next = [...transcriptDraft];
                            next[idx] = { ...next[idx], timestamp: e.target.value };
                            setTranscriptDraft(next);
                            setTranscriptDirty(true);
                          }}
                          className="w-16 shrink-0 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-solid)] px-2 py-1 font-mono text-[11px] font-semibold text-[#1c70b0] dark:text-[#45b8ff] focus:outline-none focus:border-[#9b7bff]"
                        />
                        <input
                          disabled={!canEditMeeting(selectedMeeting)}
                          value={seg.speaker}
                          onChange={(e) => {
                            const next = [...transcriptDraft];
                            next[idx] = { ...next[idx], speaker: e.target.value };
                            setTranscriptDraft(next);
                            setTranscriptDirty(true);
                          }}
                          className="flex-1 min-w-0 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-solid)] px-2 py-1 text-[11px] font-semibold text-[#5c3cd1] dark:text-[#cbbaff] focus:outline-none focus:border-[#9b7bff]"
                        />
                      </div>
                      <textarea
                        disabled={!canEditMeeting(selectedMeeting)}
                        rows={Math.min(5, Math.max(1, Math.ceil(seg.text.length / 95)))}
                        value={seg.text}
                        onChange={(e) => {
                          const next = [...transcriptDraft];
                          next[idx] = { ...next[idx], text: e.target.value };
                          setTranscriptDraft(next);
                          setTranscriptDirty(true);
                        }}
                        className="w-full min-w-0 flex-1 rounded-[8px] border border-transparent bg-transparent px-1.5 py-1 text-xs leading-relaxed text-[var(--text-primary)] focus:border-[#9b7bff] focus:bg-[var(--bg-surface-solid)] focus:outline-none"
                      />
                      {canEditMeeting(selectedMeeting) ? (
                        <button
                          type="button"
                          onClick={() => {
                            setTranscriptDraft((prev) => prev.filter((_, i) => i !== idx));
                            setTranscriptDirty(true);
                          }}
                          className="self-end sm:self-start rounded-md p-1 text-[var(--text-muted)] hover:text-[#ff718a] cursor-pointer"
                          aria-label={dict.common.delete}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {/* Detail Sub-tab: AI Summary Workspace */}
          {detailTab === 'summary' ? (
            !selectedMeeting.summary ? (
              <div className="rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-6 sm:p-10 text-center space-y-3">
                <Wand2 className="mx-auto h-7 w-7 text-[#9b7bff]" />
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">{dict.meetings.noSummaryTitle}</h3>
                <p className="mx-auto max-w-md text-xs text-[var(--text-secondary)]">
                  {dict.meetings.noSummaryDesc}
                </p>
                {canEditMeeting(selectedMeeting) ? (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={
                      processingAction !== null ||
                      selectedMeeting.transcriptSegments.length === 0 ||
                      !aiStatus?.aiConfigured
                    }
                    onClick={() => void handleTriggerSummary()}
                  >
                    {processingAction === 'summary' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5" />
                    )}
                    {dict.meetings.generateSummaryBtn}
                  </Button>
                ) : null}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[var(--text-muted)]">
                    {dict.meetings.groundedNote}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        void navigator.clipboard.writeText(summaryToMarkdown(selectedMeeting));
                        setNotice({ tone: 'success', message: dict.meetings.noticeMarkdownCopied });
                      }}
                    >
                      <ClipboardCopy className="h-3.5 w-3.5" />
                      {dict.meetings.copyMarkdown}
                    </Button>
                    {canEditMeeting(selectedMeeting) ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={processingAction !== null || !aiStatus?.aiConfigured}
                        onClick={() => void handleTriggerSummary()}
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${processingAction === 'summary' ? 'animate-spin' : ''}`} />
                        {dict.meetings.regenerate}
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Executive Summary */}
                <div className="min-w-0 rounded-[18px] border border-[#9b7bff]/40 bg-gradient-to-br from-[#9b7bff]/10 via-[var(--bg-surface)] to-[#45b8ff]/8 dark:from-[#1d183b] dark:via-[#161a36] dark:to-[#131b30] p-4 sm:p-5">
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#5c3cd1] dark:text-[#cab9ff]">
                    {dict.meetings.execSummary}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-primary)] break-words">
                    {selectedMeeting.summary.executiveSummary}
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
                  {/* Key Discussion Points */}
                  <div className="min-w-0 rounded-[18px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-4 sm:p-5 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#1c70b0] dark:text-[#45b8ff]">
                      {dict.meetings.keyPoints}
                    </h3>
                    {selectedMeeting.summary.keyPoints.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">{dict.meetings.noneStated}</p>
                    ) : (
                      <ul className="space-y-1.5 text-xs text-[var(--text-primary)] list-disc pl-4 break-words">
                        {selectedMeeting.summary.keyPoints.map((kp, i) => <li key={i}>{kp}</li>)}
                      </ul>
                    )}
                  </div>

                  {/* Decisions & Agreements */}
                  <div className="min-w-0 rounded-[18px] border border-[#43e6d1]/35 bg-[var(--bg-surface)] dark:bg-[#131b30] p-4 sm:p-5 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#116466] dark:text-[#43e6d1]">
                      {dict.meetings.decisions}
                    </h3>
                    {selectedMeeting.summary.decisions.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        {dict.meetings.noDecisions}
                      </p>
                    ) : (
                      <ul className="space-y-1.5 text-xs text-[var(--text-primary)] list-disc pl-4 break-words">
                        {selectedMeeting.summary.decisions.map((d, i) => <li key={i}>{d}</li>)}
                      </ul>
                    )}
                  </div>

                  {/* Important Topics */}
                  <div className="min-w-0 rounded-[18px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-4 sm:p-5 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#5c3cd1] dark:text-[#9b7bff]">
                      {dict.meetings.importantTopics}
                    </h3>
                    {selectedMeeting.summary.importantTopics.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">{dict.meetings.noneStated}</p>
                    ) : (
                      <div className="space-y-2.5">
                        {selectedMeeting.summary.importantTopics.map((t, i) => (
                          <div key={i} className="rounded-[10px] bg-[var(--bg-surface-muted)] p-2.5 break-words">
                            <div className="text-xs font-bold text-[var(--text-primary)]">{t.topic}</div>
                            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{t.detail}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Action Items */}
                  <div className="min-w-0 rounded-[18px] border border-[#ffbd69]/40 bg-[var(--bg-surface)] dark:bg-[#131b30] p-4 sm:p-5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#8c530b] dark:text-[#ffef66]">
                        {dict.meetings.actionItems}
                      </h3>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {isId ? 'Konversi 1-klik ke Tugas' : '1-click add to Tasks'}
                      </span>
                    </div>
                    {selectedMeeting.summary.actionItems.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        {dict.meetings.noActionItems}
                      </p>
                    ) : (
                      <div className="space-y-3">
                        <div className="w-full max-w-full overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                                <th className="py-1.5 pr-3 font-semibold">{dict.meetings.taskCol}</th>
                                <th className="py-1.5 pr-3 font-semibold">{dict.meetings.picCol}</th>
                                <th className="py-1.5 pr-3 font-semibold">{dict.meetings.deadlineCol}</th>
                                <th className="py-1.5 text-right font-semibold">{isId ? 'Aksi' : 'Action'}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--text-primary)]">
                              {selectedMeeting.summary.actionItems.map((a, i) => {
                                const alreadyAdded = existingTaskTitleSet.has(normalizeTaskTitle(a.task));
                                const isEditingThis = taskDraft?.index === i;
                                return (
                                  <tr key={i}>
                                    <td className="py-2 pr-3 break-words min-w-[140px]">{a.task}</td>
                                    <td className="py-2 pr-3 font-medium whitespace-nowrap">{a.pic}</td>
                                    <td className="py-2 pr-3 font-mono text-[11px] whitespace-nowrap">{a.deadline}</td>
                                    <td className="py-2 text-right whitespace-nowrap">
                                      {alreadyAdded ? (
                                        <span className="inline-flex items-center gap-1 rounded-md border border-[#43e6d1]/45 bg-[#43e6d1]/12 px-2 py-0.5 text-[11px] font-semibold text-[#115e60] dark:text-[#7ff5e4]">
                                          <CheckCircle2 className="h-3 w-3" />
                                          {isId ? 'Di Tugas' : 'Added'}
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            isEditingThis
                                              ? setTaskDraft(null)
                                              : openTaskDraftForAction(i, a.task, a.pic, a.deadline)
                                          }
                                          className="inline-flex items-center gap-1 rounded-md border border-[#ffbd69]/55 bg-[#ffbd69]/15 px-2 py-1 text-[11px] font-semibold text-[#7c4907] hover:bg-[#ffbd69]/28 dark:text-[#ffd293] transition-colors cursor-pointer"
                                        >
                                          <Plus className="h-3 w-3" />
                                          {isId ? 'Tambah Tugas' : 'Add Task'}
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {taskDraft ? (
                          <div className="rounded-[12px] border border-[#9b7bff]/45 bg-[var(--bg-surface-muted)]/90 p-3 space-y-2.5">
                            <div className="text-[11px] font-bold text-[var(--text-primary)]">
                              {isId ? 'Konfirmasi Tugas Baru dari Rapat' : 'Confirm New Task from Meeting'}
                            </div>
                            <input
                              value={taskDraft.title}
                              onChange={(e) => setTaskDraft({ ...taskDraft, title: e.target.value })}
                              placeholder={isId ? 'Judul tugas' : 'Task title'}
                              className="w-full rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <label className="block space-y-1 text-[11px]">
                                <span className="font-semibold text-[var(--text-secondary)]">PIC</span>
                                <select
                                  value={taskDraft.picUid}
                                  onChange={(e) => setTaskDraft({ ...taskDraft, picUid: e.target.value })}
                                  className="w-full min-w-0 rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                                >
                                  {members.length > 0 ? (
                                    members.map((m) => (
                                      <option key={m.id} value={m.id}>
                                        {m.fullName}
                                      </option>
                                    ))
                                  ) : (
                                    <option value={currentUid}>{profile?.fullName || 'Me'}</option>
                                  )}
                                </select>
                              </label>
                              <label className="block space-y-1 text-[11px]">
                                <span className="font-semibold text-[var(--text-secondary)]">{isId ? 'Tenggat' : 'Due Date'}</span>
                                <input
                                  type="date"
                                  value={taskDraft.dueDate}
                                  onChange={(e) => setTaskDraft({ ...taskDraft, dueDate: e.target.value })}
                                  className="w-full min-w-0 rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                                />
                              </label>
                              <label className="block space-y-1 text-[11px]">
                                <span className="font-semibold text-[var(--text-secondary)]">{isId ? 'Prioritas' : 'Priority'}</span>
                                <select
                                  value={taskDraft.priority}
                                  onChange={(e) => setTaskDraft({ ...taskDraft, priority: e.target.value as TaskPriority })}
                                  className="w-full min-w-0 rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                                >
                                  <option value="low">{isId ? 'Rendah' : 'Low'}</option>
                                  <option value="medium">{isId ? 'Sedang' : 'Medium'}</option>
                                  <option value="high">{isId ? 'Tinggi' : 'High'}</option>
                                </select>
                              </label>
                              <label className="block space-y-1 text-[11px]">
                                <span className="font-semibold text-[var(--text-secondary)]">{isId ? 'Divisi' : 'Division'}</span>
                                <select
                                  value={taskDraft.divisionName}
                                  onChange={(e) => setTaskDraft({ ...taskDraft, divisionName: e.target.value })}
                                  className="w-full min-w-0 rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-2 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#9b7bff]"
                                >
                                  <option value="General">{isId ? 'Umum' : 'General'}</option>
                                  {divisions.map((d) => (
                                    <option key={d.id} value={d.name}>
                                      {d.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>
                            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                              <Button variant="outline" size="sm" onClick={() => setTaskDraft(null)}>
                                {dict.common.cancel}
                              </Button>
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={creatingTask}
                                onClick={() => void handleConfirmCreateTask()}
                              >
                                {creatingTask ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Save className="h-3.5 w-3.5" />
                                )}
                                {isId ? 'Simpan ke Tugas' : 'Save to Tasks'}
                              </Button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>

                  {/* Important Questions */}
                  <div className="min-w-0 rounded-[18px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-4 sm:p-5 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#96223c] dark:text-[#ff718a]">
                      {dict.meetings.importantQuestions}
                    </h3>
                    {selectedMeeting.summary.importantQuestions.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">{dict.meetings.noQuestions}</p>
                    ) : (
                      <ul className="space-y-1.5 text-xs text-[var(--text-primary)] list-disc pl-4 break-words">
                        {selectedMeeting.summary.importantQuestions.map((q, i) => <li key={i}>{q}</li>)}
                      </ul>
                    )}
                  </div>

                  {/* Follow-up Recommendations */}
                  <div className="min-w-0 rounded-[18px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:border-[#293550] dark:bg-[#131b30] p-4 sm:p-5 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#1c70b0] dark:text-[#45b8ff]">
                      {dict.meetings.followUp}
                    </h3>
                    {selectedMeeting.summary.followUpRecommendations.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">{dict.meetings.noFollowUp}</p>
                    ) : (
                      <ul className="space-y-1.5 text-xs text-[var(--text-primary)] list-disc pl-4 break-words">
                        {selectedMeeting.summary.followUpRecommendations.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    )}
                  </div>
                </div>

                {selectedMeeting.summary.numericalHighlights && selectedMeeting.summary.numericalHighlights.length > 0 ? (
                  <div className="min-w-0 rounded-[18px] border border-[#43e6d1]/35 bg-[var(--bg-surface)] dark:bg-[#131b30] p-4 sm:p-5 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#116466] dark:text-[#43e6d1]">
                      {dict.meetings.numericalHighlights}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {selectedMeeting.summary.numericalHighlights.map((n, i) => (
                        <div key={i} className="rounded-[12px] bg-[var(--bg-surface-muted)] p-3">
                          <div className="font-display text-xl font-bold text-[var(--text-primary)]">
                            {n.value} <span className="text-xs font-medium text-[var(--text-muted)]">{n.unit}</span>
                          </div>
                          <div className="text-xs font-semibold text-[#5c3cd1] dark:text-[#cbbaff]">{n.label}</div>
                          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{n.context}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            )
          ) : null}

          {/* Detail Sub-tab: Infographic Studio */}
          {detailTab === 'infographic' ? (
            <InfographicCanvas
              meetingTitle={selectedMeeting.title}
              summary={selectedMeeting.summary}
              infographic={selectedMeeting.infographic}
              aiConfigured={Boolean(aiStatus?.aiConfigured)}
              canEdit={canEditMeeting(selectedMeeting)}
              generating={processingAction === 'infographic'}
              onGenerate={handleGenerateInfographic}
              onSave={handleSaveInfographic}
            />
          ) : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={dict.meetings.deleteTitle}
        description={fmt(dict.meetings.deleteDesc, { title: deleteTarget?.title || '' })}
        confirmLabel={dict.meetings.deleteConfirm}
        tone="danger"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
