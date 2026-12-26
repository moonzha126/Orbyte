import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { FirebaseProvider, useFirebase } from './context/FirebaseContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './pages/LandingPage';
import { OnboardingView } from './components/OnboardingView';
import { DivisionsView } from './components/DivisionsModule';
import { MeetingIntelligenceModule } from './components/meetings/MeetingIntelligenceModule';
import { AppShell } from './components/layout/AppShell';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { formatNotificationSummary } from './components/NotificationBell';
import { LiquidMeteorCursor } from './components/ui/LiquidMeteorCursor';
import { DashboardPage } from './pages/DashboardPage';
import {
  AnnouncementsView,
  CalendarView,
  DocumentsView,
  EventsView,
  MembersView,
  MyTasksView,
  ProfileView,
  ProgramsView,
  SettingsView,
} from './pages/ModuleViews';
import {
  deleteTask,
  listUserMemberships,
  loadOrganizationBundle,
  loadOrgProgramMilestones,
  updateTaskDetails,
} from './services/campusService';
import type { TaskUpdatePayload } from './components/TaskDetailModal';
import {
  extractMentionedNames,
  markAllNotificationsRead,
  markNotificationRead,
  setNotificationActor,
  subscribeNotificationReadState,
  subscribeOrgNotifications,
} from './services/notificationService';
import {
  countUnreadNotifications,
  matchesTaskDivision,
  matchesTaskEvent,
  matchesTaskProgram,
} from './lib/dateAndRelations';
import { AlertTriangle, LogOut, RefreshCw } from 'lucide-react';
import { Button } from './components/ui/Button';
import {
  isCoreOfficerRole,
  isOrgOwnerRole,
  type CampusEvent,
  type NavRoute,
  type NotificationReadState,
  type Organization,
  type OrganizationBundle,
  type OrgNotification,
  type ProgramMilestone,
  type TaskItem,
  type UserMembership,
} from './types/campus';

const STORAGE_ROUTE_KEY = 'orbyte_active_route';
const STORAGE_ORG_KEY = 'orbyte_active_org_id';
const VALID_ROUTES: ReadonlySet<NavRoute> = new Set<NavRoute>([
  'dashboard',
  'divisions',
  'my-tasks',
  'programs',
  'events',
  'calendar',
  'documents',
  'meetings',
  'announcements',
  'members',
  'settings',
  'profile',
]);

function readInitialRoute(): NavRoute {
  try {
    const saved = window.localStorage.getItem(STORAGE_ROUTE_KEY) as NavRoute | null;
    if (saved && VALID_ROUTES.has(saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return 'dashboard';
}

function readInitialOrgId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_ORG_KEY) || null;
  } catch {
    return null;
  }
}

function syncBundleMetrics(prev: OrganizationBundle, nextTasks: TaskItem[], nextEvents: CampusEvent[]): OrganizationBundle {
  return {
    ...prev,
    tasks: nextTasks,
    events: nextEvents.map((evt) => {
      const evtTasks = nextTasks.filter((t) => matchesTaskEvent(t, evt, nextEvents));
      return {
        ...evt,
        completedTasks: evtTasks.filter((t) => t.status === 'done').length,
        totalTasks: evtTasks.length,
      };
    }),
    programs: prev.programs.map((prg) => {
      const prgTasks = nextTasks.filter((t) => matchesTaskProgram(t, prg, prev.programs));
      const linkedEventCount = nextEvents.filter((e) => !e.archivedAt && e.programId === prg.id).length;
      return {
        ...prg,
        linkedEventCount,
        completedTasks: prgTasks.filter((t) => t.status === 'done').length,
        totalTasks: prgTasks.length,
      };
    }),
    divisions: prev.divisions.map((div) => {
      const divTasks = nextTasks.filter((t) => matchesTaskDivision(t, div, prev.divisions));
      return {
        ...div,
        completedTasks: divTasks.filter((t) => t.status === 'done').length,
        totalTasks: divTasks.length,
      };
    }),
  };
}

function WorkspaceErrorScreen({
  title,
  message,
  onRetry,
  onSignOut,
}: {
  title: string;
  message: string;
  onRetry: () => void;
  onSignOut: () => void;
}) {
  const { dict } = useLanguage();
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] p-6">
      <div className="w-full max-w-md space-y-5 rounded-[22px] border border-[var(--border-default)] bg-[var(--bg-surface-solid)]/94 dark:border-[#293550] dark:bg-[#131b30]/96 p-6 shadow-[var(--shadow-card)] backdrop-blur-2xl text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] text-[var(--status-high-text)]">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">{title}</h1>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{message}</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button variant="primary" size="sm" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" />
            {dict.common.tryAgain}
          </Button>
          <Button variant="outline" size="sm" onClick={onSignOut}>
            <LogOut className="h-3.5 w-3.5" />
            {dict.common.signOut}
          </Button>
        </div>
      </div>
    </div>
  );
}

function LoadingScreen({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] p-6">
      <div className="flex items-center gap-4 rounded-[18px] border border-[var(--border-default)] bg-[var(--bg-surface-solid)]/90 px-6 py-4 shadow-[var(--shadow-card)] backdrop-blur-xl">
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center" aria-hidden="true">
          <span className="absolute inset-0 rounded-full border border-[var(--brand-primary)]/35 orbit-planet-spin">
            <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-[var(--brand-primary)] shadow-[0_0_8px_rgba(155,123,255,0.75)]" />
          </span>
          <span className="absolute inset-[7px] rounded-full border border-[var(--accent-aurora)]/35 orbit-planet-spin-rev">
            <span className="absolute -bottom-[3px] left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[var(--accent-aurora)]" />
          </span>
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-stellar)]" />
        </div>
        <span className="font-mono text-xs font-medium text-[var(--text-primary)]">{message}</span>
      </div>
    </div>
  );
}

function OrbyteWorkspace() {
  const { authReady, user, profile, signOutUser } = useFirebase();
  const { language, dict } = useLanguage();
  const { toast } = useToast();
  const [activeRoute, setActiveRoute] = useState<NavRoute>(readInitialRoute);
  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(readInitialOrgId);
  const [bundle, setBundle] = useState<OrganizationBundle | null>(null);
  const [bundleLoading, setBundleLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const bundleCacheRef = useRef<Map<string, OrganizationBundle>>(new Map());
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedDivisionId, setSelectedDivisionId] = useState<string | null>(null);
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);
  const [programMilestones, setProgramMilestones] = useState<ProgramMilestone[]>([]);
  const [showOnboardingModal, setShowOnboardingModal] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifications, setNotifications] = useState<OrgNotification[]>([]);
  const [notifReadState, setNotifReadState] = useState<NotificationReadState | null>(null);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const initialNotifLoadRef = useRef<boolean>(true);
  const languageRef = useRef(language);
  languageRef.current = language;
  const [showLandingPreview, setShowLandingPreview] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('view') === 'landing' || window.location.hash === '#landing';
    } catch {
      return false;
    }
  });

  const loadMemberships = useCallback(async () => {
    if (!user) {
      setMemberships([]);
      setActiveOrgId(null);
      setBundle(null);
      setMembershipsLoaded(false);
      return;
    }
    setLoadError(null);
    try {
      const list = await listUserMemberships(user.uid);
      setMemberships(list);
      setActiveOrgId((prev) => {
        if (prev && list.some((m) => m.orgId === prev)) return prev;
        return list[0]?.orgId ?? null;
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load your organizations.');
    } finally {
      setMembershipsLoaded(true);
    }
  }, [user]);

  useEffect(() => {
    if (!authReady || !user) {
      bundleCacheRef.current.clear();
      setMemberships([]);
      setActiveOrgId(null);
      setBundle(null);
      setMembershipsLoaded(false);
      return;
    }
    void loadMemberships();
  }, [authReady, user, loadMemberships]);

  // Keep in-memory org cache synchronized whenever the active bundle updates
  useEffect(() => {
    if (bundle) {
      bundleCacheRef.current.set(bundle.organization.id, bundle);
    }
  }, [bundle]);

  // Synchronize current actor identity so campusService emits accurate activity notifications
  useEffect(() => {
    if (user && profile && bundle) {
      setNotificationActor({
        uid: user.uid,
        name: profile.fullName || user.displayName || 'Member',
        role: bundle.organization.currentUserRole,
      });
    } else {
      setNotificationActor(null);
    }
  }, [user, profile, bundle?.organization.currentUserRole]);

  // Stable dependency keys for scoped notification listeners
  const currentRole = bundle?.organization.currentUserRole ?? 'Organization Member';
  const scopedDivisionIdsKey = bundle
    ? (isOrgOwnerRole(currentRole)
        ? bundle.divisions.map((d) => d.id)
        : bundle.divisions.filter((d) => d.isCurrentUserMember).map((d) => d.id)
      )
        .sort()
        .join(',')
    : '';
  const scopedEventIdsKey = bundle
    ? (isCoreOfficerRole(currentRole)
        ? bundle.events.map((e) => e.id)
        : bundle.events.filter((e) => e.currentUserEventRole !== null).map((e) => e.id)
      )
        .sort()
        .join(',')
    : '';

  // Subscribe to cross-device notification read state (users/{uid}/notificationState/{orgId})
  useEffect(() => {
    const orgId = bundle?.organization.id;
    const uid = user?.uid;
    if (!authReady || !uid || !orgId) {
      setNotifReadState(null);
      return;
    }

    const storageKey = `orbyte_notif_read_${uid}_${orgId}`;
    try {
      const saved = Number(window.localStorage.getItem(storageKey) || '0');
      if (Number.isFinite(saved) && saved > 0) {
        setNotifReadState({
          uid,
          orgId,
          lastReadAt: new Date(saved).toISOString(),
          readIds: [],
          updatedAt: new Date(saved).toISOString(),
        });
      }
    } catch {
      // Ignore storage errors
    }

    const unsubscribeReadState = subscribeNotificationReadState(uid, orgId, (state) => {
      setNotifReadState(state);
      if (state.lastReadAt) {
        const parsed = Date.parse(state.lastReadAt);
        if (!Number.isNaN(parsed)) {
          try {
            window.localStorage.setItem(storageKey, String(parsed));
          } catch {
            // Ignore storage errors
          }
        }
      }
    });

    return () => unsubscribeReadState();
  }, [authReady, user?.uid, bundle?.organization.id]);

  // Subscribe to real-time scoped organization notifications (bounded per stream, max 30 merged)
  useEffect(() => {
    const orgId = bundle?.organization.id;
    const uid = user?.uid;
    if (!authReady || !uid || !orgId) {
      setNotifications([]);
      return;
    }

    seenNotifIdsRef.current = new Set();
    initialNotifLoadRef.current = true;

    const unsubscribe = subscribeOrgNotifications(
      orgId,
      {
        uid,
        role: currentRole,
        divisionIds: scopedDivisionIdsKey ? scopedDivisionIdsKey.split(',') : [],
        eventIds: scopedEventIdsKey ? scopedEventIdsKey.split(',') : [],
      },
      (items) => {
        setNotifications(items);
        if (initialNotifLoadRef.current) {
          items.forEach((n) => seenNotifIdsRef.current.add(n.id));
          initialNotifLoadRef.current = false;
          return;
        }

        const freshFromOthers = items.filter(
          (n) => !seenNotifIdsRef.current.has(n.id) && n.actorUid !== uid,
        );
        items.forEach((n) => seenNotifIdsRef.current.add(n.id));

        if (freshFromOthers.length > 0) {
          const latest = freshFromOthers[0];
          const isId = languageRef.current === 'id';
          const summary = formatNotificationSummary(latest, isId);
          toast.info(
            summary,
            latest.title,
            {
              label: isId ? 'Lihat' : 'Open',
              onClick: () => {
                if (latest.targetRoute === 'events' && latest.targetId) {
                  setSelectedEventId(latest.targetId);
                } else if (latest.targetRoute === 'divisions' && latest.targetId) {
                  setSelectedDivisionId(latest.targetId);
                }
                setActiveRoute(latest.targetRoute);
              },
            },
          );
          if (
            typeof document !== 'undefined' &&
            document.hidden &&
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            try {
              new Notification(summary, {
                body: latest.title,
                tag: latest.id,
              });
            } catch {
              // Browser notifications may be restricted in sandboxed iframes.
            }
          }
        }
      },
    );

    return () => unsubscribe();
  }, [authReady, user?.uid, bundle?.organization.id, currentRole, scopedDivisionIdsKey, scopedEventIdsKey, toast]);

  // Persist active route and organization for seamless page reloads
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_ROUTE_KEY, activeRoute);
    } catch {
      // Ignore storage errors
    }
  }, [activeRoute]);

  useEffect(() => {
    try {
      if (activeOrgId) {
        window.localStorage.setItem(STORAGE_ORG_KEY, activeOrgId);
      }
    } catch {
      // Ignore storage errors
    }
  }, [activeOrgId]);

  // Global quick search shortcut (Ctrl+K / Cmd+K) when workspace data is loaded
  useEffect(() => {
    const hasWorkspace = Boolean(user && profile && bundle && !showLandingPreview && !showOnboardingModal);
    if (!hasWorkspace) {
      setSearchOpen(false);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, profile, bundle, showLandingPreview, showOnboardingModal]);

  const activeMembership = useMemo(
    () => memberships.find((m) => m.orgId === activeOrgId) ?? null,
    [memberships, activeOrgId],
  );

  useEffect(() => {
    if (!authReady || !user || !activeMembership) {
      setBundle(null);
      return;
    }
    let cancelled = false;
    const cached = bundleCacheRef.current.get(activeMembership.orgId);
    if (cached) {
      // Display cached workspace instantly while revalidating silently in the background
      setBundle(cached);
      setBundleLoading(false);
      setLoadError(null);
    } else {
      setBundleLoading(true);
      setLoadError(null);
    }
    const fetchBundle = async () => {
      try {
        const nextBundle = await loadOrganizationBundle(
          activeMembership.orgId,
          user.uid,
          activeMembership.role,
        );
        if (!cancelled) {
          bundleCacheRef.current.set(activeMembership.orgId, nextBundle);
          setBundle(nextBundle);
        }
      } catch (err) {
        if (!cancelled && !cached) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load organization workspace.');
        }
      } finally {
        if (!cancelled) {
          setBundleLoading(false);
        }
      }
    };
    void fetchBundle();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, activeMembership, reloadTick]);

  const programIdsKey = useMemo(
    () => (bundle?.programs ?? []).map((p) => p.id).sort().join(','),
    [bundle?.programs],
  );

  useEffect(() => {
    const orgId = bundle?.organization.id;
    const programs = bundle?.programs ?? [];
    if (!authReady || !user || !orgId || programs.length === 0) {
      setProgramMilestones([]);
      return;
    }
    let cancelled = false;
    void loadOrgProgramMilestones(orgId, programs)
      .then((items) => {
        if (!cancelled) setProgramMilestones(items);
      })
      .catch(() => {
        if (!cancelled) setProgramMilestones([]);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, bundle?.organization.id, programIdsKey]);

  const organizations: Organization[] = useMemo(
    () =>
      memberships.map((m) => {
        if (bundle && bundle.organization.id === m.orgId) {
          return bundle.organization;
        }
        return {
          id: m.orgId,
          name: m.orgName,
          shortName: m.shortName,
          type: 'Student Organization',
          period: m.period,
          description: '',
          ownerUid: '',
          inviteCode: '',
          currentUserRole: m.role,
          memberCount: 0,
          divisionCount: 0,
          accentTone: m.accentTone,
        };
      }),
    [memberships, bundle],
  );

  const handleNavigate = useCallback((route: NavRoute) => {
    setActiveRoute(route);
    if (route !== 'events') {
      setSelectedEventId(null);
    }
    if (route !== 'divisions') {
      setSelectedDivisionId(null);
    }
    if (window.scrollY > 4) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleSelectOrganization = useCallback((orgId: string) => {
    setActiveOrgId(orgId);
    setSelectedEventId(null);
    setSelectedDivisionId(null);
    setActiveRoute('dashboard');
  }, []);

  const handleOpenEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    setActiveRoute('events');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenDivision = (divisionId: string) => {
    setSelectedDivisionId(divisionId);
    setActiveRoute('divisions');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenProgram = useCallback((programId: string) => {
    setSelectedProgramId(programId);
    setActiveRoute('programs');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJoinedOrg = (membership: UserMembership) => {
    setMemberships((prev) => {
      const exists = prev.some((m) => m.orgId === membership.orgId);
      return exists ? prev : [membership, ...prev];
    });
    setActiveOrgId(membership.orgId);
    setShowOnboardingModal(false);
    setActiveRoute('dashboard');
  };

  const handleUpdateTask = async (taskId: string, updates: TaskUpdatePayload) => {
    if (!bundle) return;
    const targetTask = bundle.tasks.find((t) => t.id === taskId);
    const mentioned =
      updates.description !== undefined
        ? extractMentionedNames(
            updates.description,
            bundle.members.map((m) => m.fullName),
          )
        : undefined;
    await updateTaskDetails(bundle.organization.id, taskId, updates, targetTask?.title, mentioned);
    setBundle((prev) => {
      if (!prev) return prev;
      const nextTasks = prev.tasks
        .map((t) => {
          if (t.id !== taskId) return t;
          const nextPicUid = updates.picUid !== undefined ? updates.picUid : t.picUid;
          return {
            ...t,
            status: updates.status ?? t.status,
            priority: updates.priority ?? t.priority,
            description: updates.description !== undefined ? updates.description : t.description,
            startDate: updates.startDate !== undefined ? updates.startDate : t.startDate,
            dueDate: updates.dueDate ?? t.dueDate,
            milestoneId: updates.milestoneId !== undefined ? updates.milestoneId : t.milestoneId,
            picUid: nextPicUid,
            assigneeUid: nextPicUid,
            picName: updates.picName !== undefined ? updates.picName : t.picName,
            picInitials: updates.picInitials !== undefined ? updates.picInitials : t.picInitials,
            isAssignedToCurrentUser: Boolean(user && nextPicUid === user.uid),
            attachments: updates.attachments !== undefined ? updates.attachments : t.attachments,
            submissionEvidence:
              updates.submissionEvidence !== undefined ? updates.submissionEvidence : t.submissionEvidence,
            submittedAt: updates.markSubmitted ? new Date().toISOString() : t.submittedAt,
            reviewerUid: updates.reviewerUid !== undefined ? updates.reviewerUid : t.reviewerUid,
            reviewerName: updates.reviewerName !== undefined ? updates.reviewerName : t.reviewerName,
            reviewFeedback: updates.reviewFeedback !== undefined ? updates.reviewFeedback : t.reviewFeedback,
            reviewedAt: updates.markReviewed ? new Date().toISOString() : t.reviewedAt,
          };
        })
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      return syncBundleMetrics(prev, nextTasks, prev.events);
    });
    toast.success(
      language === 'id' ? 'Tugas diperbarui' : 'Task updated',
      targetTask?.title || (updates.status ? (language === 'id' ? 'Status tugas berhasil disimpan.' : 'Task status saved.') : undefined),
    );
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!bundle) return;
    const targetTask = bundle.tasks.find((t) => t.id === taskId);
    await deleteTask(bundle.organization.id, taskId, targetTask?.title);
    setBundle((prev) => {
      if (!prev) return prev;
      const nextTasks = prev.tasks.filter((t) => t.id !== taskId);
      return syncBundleMetrics(prev, nextTasks, prev.events);
    });
    toast.success(language === 'id' ? 'Tugas dihapus' : 'Task deleted', targetTask?.title);
  };

  const handleMarkAllNotificationsRead = useCallback(() => {
    if (!user || !bundle) return;
    const orgId = bundle.organization.id;
    const now = Date.now();
    try {
      window.localStorage.setItem(`orbyte_notif_read_${user.uid}_${orgId}`, String(now));
    } catch {
      // Ignore storage errors
    }
    void markAllNotificationsRead(user.uid, orgId, notifReadState).then((next) => {
      setNotifReadState(next);
    });
  }, [user, bundle, notifReadState]);

  const handleSelectNotification = useCallback(
    (item: OrgNotification) => {
      if (item.targetRoute === 'events' && item.targetId) {
        handleOpenEvent(item.targetId);
      } else if (item.targetRoute === 'divisions' && item.targetId) {
        handleOpenDivision(item.targetId);
      } else {
        handleNavigate(item.targetRoute);
      }
      if (user && bundle) {
        void markNotificationRead(user.uid, bundle.organization.id, notifReadState, item.id).then(
          (next) => {
            setNotifReadState(next);
          },
        );
      }
    },
    [handleNavigate, user, bundle, notifReadState],
  );

  const unreadNotificationsCount = useMemo(() => {
    if (!user) return 0;
    return countUnreadNotifications(notifications, user.uid, notifReadState);
  }, [notifications, user, notifReadState]);

  if (!authReady) {
    return (
      <LoadingScreen
        message={language === 'id' ? 'Menghubungkan ke Orbyte...' : 'Connecting to Orbyte...'}
      />
    );
  }

  if (!user || !profile) {
    return <LandingPage isAuthenticated={false} />;
  }

  if (showLandingPreview) {
    return (
      <LandingPage
        isAuthenticated
        onEnterWorkspace={() => {
          setShowLandingPreview(false);
          window.scrollTo({ top: 0, behavior: 'auto' });
        }}
      />
    );
  }

  if (!membershipsLoaded) {
    return (
      <LoadingScreen
        message={language === 'id' ? 'Memuat organisasi Anda...' : 'Loading your organizations...'}
      />
    );
  }

  if (memberships.length === 0 && loadError) {
    return (
      <WorkspaceErrorScreen
        title={language === 'id' ? 'Tidak Dapat Memuat Organisasi' : 'Unable to Load Organizations'}
        message={loadError}
        onRetry={() => void loadMemberships()}
        onSignOut={() => void signOutUser()}
      />
    );
  }

  if (memberships.length === 0 || showOnboardingModal) {
    return (
      <OnboardingView
        onJoined={handleJoinedOrg}
        allowCancel={memberships.length > 0}
        onCancel={() => setShowOnboardingModal(false)}
      />
    );
  }

  if (loadError && !bundle) {
    return (
      <WorkspaceErrorScreen
        title={dict.errors.workspaceLoadTitle}
        message={loadError}
        onRetry={() => setReloadTick((prev) => prev + 1)}
        onSignOut={() => void signOutUser()}
      />
    );
  }

  if (bundleLoading || !bundle) {
    return (
      <LoadingScreen
        message={
          language === 'id'
            ? `Memuat ${activeMembership?.orgName ?? 'ruang kerja'}...`
            : `Loading ${activeMembership?.orgName ?? 'workspace'}...`
        }
      />
    );
  }

  const subPageLabel =
    activeRoute === 'events' && selectedEventId
      ? bundle.events.find((e) => e.id === selectedEventId)?.name ?? null
      : activeRoute === 'divisions' && selectedDivisionId
      ? bundle.divisions.find((d) => d.id === selectedDivisionId)?.name ?? null
      : null;

  return (
    <>
    <AppShell
      activeRoute={activeRoute}
      onNavigate={handleNavigate}
      organizations={organizations}
      activeOrganization={bundle.organization}
      onSelectOrganization={handleSelectOrganization}
      onAddOrganization={() => setShowOnboardingModal(true)}
      onOpenLanding={() => {
        setShowLandingPreview(true);
        window.scrollTo({ top: 0, behavior: 'auto' });
      }}
      onOpenSearch={() => setSearchOpen(true)}
      notifications={notifications}
      unreadNotificationsCount={unreadNotificationsCount}
      onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
      onSelectNotification={handleSelectNotification}
      profile={profile}
      subPageLabel={subPageLabel}
    >
      {activeRoute === 'dashboard' ? (
        <DashboardPage
          organization={bundle.organization}
          divisions={bundle.divisions}
          programs={bundle.programs}
          events={bundle.events}
          tasks={bundle.tasks}
          announcements={bundle.announcements}
          members={bundle.members}
          currentUid={user.uid}
          onNavigate={handleNavigate}
          onOpenEvent={handleOpenEvent}
          onOpenDivision={handleOpenDivision}
          onOpenProgram={handleOpenProgram}
          onUpdateTask={handleUpdateTask}
          onDeleteTask={handleDeleteTask}
        />
      ) : null}

      {activeRoute === 'divisions' ? (
        <DivisionsView
          organization={bundle.organization}
          divisions={bundle.divisions}
          tasks={bundle.tasks}
          orgMembers={bundle.members}
          programs={bundle.programs}
          documents={bundle.documents}
          selectedDivisionId={selectedDivisionId}
          onSelectDivision={setSelectedDivisionId}
          onDivisionsChange={(next) =>
            setBundle((prev) =>
              prev
                ? {
                    ...prev,
                    divisions: next,
                    organization: { ...prev.organization, divisionCount: next.length },
                  }
                : prev,
            )
          }
          onMembersChange={(next) =>
            setBundle((prev) => (prev ? { ...prev, members: next } : prev))
          }
        />
      ) : null}

      {activeRoute === 'my-tasks' ? (
        <MyTasksView
          tasks={bundle.tasks}
          members={bundle.members}
          divisions={bundle.divisions}
          programs={bundle.programs}
          events={bundle.events}
          organization={bundle.organization}
          onTasksChange={(next) =>
            setBundle((prev) => (prev ? syncBundleMetrics(prev, next, prev.events) : prev))
          }
          onUpdateTask={handleUpdateTask}
          onDeleteTask={handleDeleteTask}
        />
      ) : null}

      {activeRoute === 'programs' ? (
        <ProgramsView
          programs={bundle.programs}
          events={bundle.events}
          tasks={bundle.tasks}
          organization={bundle.organization}
          divisions={bundle.divisions}
          members={bundle.members}
          documents={bundle.documents}
          initialProgramId={selectedProgramId}
          onClearInitialProgram={() => setSelectedProgramId(null)}
          onOpenEvent={handleOpenEvent}
          onProgramsChange={(next) => setBundle((prev) => (prev ? { ...prev, programs: next } : prev))}
          onTasksChange={(next) =>
            setBundle((prev) => (prev ? syncBundleMetrics(prev, next, prev.events) : prev))
          }
          onOpenDocuments={() => handleNavigate('documents')}
        />
      ) : null}

      {activeRoute === 'events' ? (
        <EventsView
          events={bundle.events}
          programs={bundle.programs}
          organization={bundle.organization}
          selectedEventId={selectedEventId}
          onSelectEvent={setSelectedEventId}
          onEventsChange={(next) =>
            setBundle((prev) => (prev ? syncBundleMetrics(prev, prev.tasks, next) : prev))
          }
        />
      ) : null}

      {activeRoute === 'calendar' ? (
        <CalendarView
          events={bundle.events}
          tasks={bundle.tasks}
          programs={bundle.programs}
          programMilestones={programMilestones}
          members={bundle.members}
          organization={bundle.organization}
          currentUid={user.uid}
          onOpenEvent={handleOpenEvent}
          onOpenProgram={handleOpenProgram}
          onUpdateTask={handleUpdateTask}
          onDeleteTask={handleDeleteTask}
        />
      ) : null}

      {activeRoute === 'documents' ? (
        <DocumentsView
          documents={bundle.documents}
          organization={bundle.organization}
          divisions={bundle.divisions}
          programs={bundle.programs}
          events={bundle.events}
          onDocumentsChange={(next) => setBundle((prev) => (prev ? { ...prev, documents: next } : prev))}
        />
      ) : null}

      {activeRoute === 'meetings' ? (
        <div className="mx-auto w-full min-w-0 max-w-[1280px] px-4 py-5 pb-28 sm:px-6 sm:py-7 md:pb-12">
          <MeetingIntelligenceModule
            organization={bundle.organization}
            programs={bundle.programs}
            events={bundle.events}
            members={bundle.members}
            divisions={bundle.divisions}
            existingTasks={bundle.tasks}
            currentUid={user.uid}
            onTaskCreated={(created) => {
              setBundle((prev) =>
                prev ? syncBundleMetrics(prev, [created, ...prev.tasks], prev.events) : prev,
              );
              toast.success(
                language === 'id' ? 'Tugas dibuat dari Rapat AI' : 'Task created from Meeting AI',
                created.title,
              );
            }}
          />
        </div>
      ) : null}

      {activeRoute === 'announcements' ? (
        <AnnouncementsView
          announcements={bundle.announcements}
          organization={bundle.organization}
          onAnnouncementsChange={(next) =>
            setBundle((prev) => (prev ? { ...prev, announcements: next } : prev))
          }
        />
      ) : null}

      {activeRoute === 'members' ? (
        <MembersView
          members={bundle.members}
          divisions={bundle.divisions}
          organization={bundle.organization}
          programs={bundle.programs}
          events={bundle.events}
          tasks={bundle.tasks}
          roleHistory={bundle.roleHistory ?? []}
          onMembersChange={(next) => setBundle((prev) => (prev ? { ...prev, members: next } : prev))}
          onDivisionsChange={(next) =>
            setBundle((prev) =>
              prev
                ? {
                    ...prev,
                    divisions: next,
                    organization: { ...prev.organization, divisionCount: next.length },
                  }
                : prev,
            )
          }
          onOrganizationChange={(next) =>
            setBundle((prev) => (prev ? { ...prev, organization: next } : prev))
          }
          onRoleHistoryChange={(next) =>
            setBundle((prev) => (prev ? { ...prev, roleHistory: next } : prev))
          }
        />
      ) : null}

      {activeRoute === 'settings' ? (
        <SettingsView
          key={bundle.organization.id}
          organization={bundle.organization}
          members={bundle.members}
          onOrganizationChange={(next) => {
            setBundle((prev) => (prev ? { ...prev, organization: next } : prev));
            setMemberships((prev) =>
              prev.map((m) =>
                m.orgId === next.id
                  ? {
                      ...m,
                      orgName: next.name,
                      shortName: next.shortName,
                      period: next.period,
                      accentTone: next.accentTone,
                      role: next.currentUserRole,
                    }
                  : m,
              ),
            );
          }}
          onOwnershipTransferred={(nextOwnerUid) => {
            setBundle((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                organization: {
                  ...prev.organization,
                  ownerUid: nextOwnerUid,
                  currentUserRole: 'Vice Chair',
                },
                members: prev.members.map((m) => {
                  if (m.id === nextOwnerUid) return { ...m, organizationRole: 'Organization Owner' };
                  if (m.id === user.uid) return { ...m, organizationRole: 'Vice Chair' };
                  return m;
                }),
              };
            });
            setMemberships((prev) =>
              prev.map((m) =>
                m.orgId === bundle.organization.id ? { ...m, role: 'Vice Chair' } : m,
              ),
            );
            setActiveRoute('dashboard');
          }}
          onOrganizationDeleted={(deletedOrgId) => {
            const remaining = memberships.filter((m) => m.orgId !== deletedOrgId);
            setMemberships(remaining);
            setActiveOrgId(remaining[0]?.orgId ?? null);
            setBundle(null);
            setActiveRoute('dashboard');
          }}
        />
      ) : null}

      {activeRoute === 'profile' ? (
        <ProfileView profile={profile} organization={bundle.organization} />
      ) : null}
    </AppShell>
    <GlobalSearchModal
      open={searchOpen}
      onClose={() => setSearchOpen(false)}
      divisions={bundle.divisions}
      programs={bundle.programs}
      events={bundle.events}
      tasks={bundle.tasks}
      documents={bundle.documents}
      members={bundle.members}
      onNavigate={handleNavigate}
      onOpenEvent={handleOpenEvent}
      onOpenDivision={handleOpenDivision}
    />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <LiquidMeteorCursor />
            <FirebaseProvider>
              <OrbyteWorkspace />
            </FirebaseProvider>
          </ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
