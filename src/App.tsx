import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { FirebaseProvider, useFirebase } from './context/FirebaseContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './pages/LandingPage';
import { OnboardingView } from './components/OnboardingView';
import { DivisionsView } from './components/DivisionsModule';
import { AppShell } from './components/layout/AppShell';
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
  updateTaskDetails,
} from './services/campusService';
import { AlertTriangle, LogOut, RefreshCw } from 'lucide-react';
import { Button } from './components/ui/Button';
import type {
  CampusEvent,
  NavRoute,
  Organization,
  OrganizationBundle,
  TaskItem,
  TaskPriority,
  TaskStatus,
  UserMembership,
} from './types/campus';

function syncBundleMetrics(prev: OrganizationBundle, nextTasks: TaskItem[], nextEvents: CampusEvent[]): OrganizationBundle {
  return {
    ...prev,
    tasks: nextTasks,
    events: nextEvents.map((evt) => {
      const evtTasks = nextTasks.filter((t) => t.contextType === 'event' && t.contextName === evt.name);
      return {
        ...evt,
        completedTasks: evtTasks.filter((t) => t.status === 'done').length,
        totalTasks: evtTasks.length,
      };
    }),
    programs: prev.programs.map((prg) => {
      const prgTasks = nextTasks.filter((t) => t.contextType === 'program' && t.contextName === prg.name);
      const linkedEventCount = nextEvents.filter((e) => e.programId === prg.id).length;
      return {
        ...prg,
        linkedEventCount,
        completedTasks: prgTasks.filter((t) => t.status === 'done').length,
        totalTasks: prgTasks.length,
      };
    }),
    divisions: prev.divisions.map((div) => {
      const divTasks = nextTasks.filter((t) => t.divisionName === div.name);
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
            Try Again
          </Button>
          <Button variant="outline" size="sm" onClick={onSignOut}>
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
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
  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard');
  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [bundle, setBundle] = useState<OrganizationBundle | null>(null);
  const [bundleLoading, setBundleLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const bundleCacheRef = useRef<Map<string, OrganizationBundle>>(new Map());
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedDivisionId, setSelectedDivisionId] = useState<string | null>(null);
  const [showOnboardingModal, setShowOnboardingModal] = useState(false);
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

  const handleJoinedOrg = (membership: UserMembership) => {
    setMemberships((prev) => {
      const exists = prev.some((m) => m.orgId === membership.orgId);
      return exists ? prev : [membership, ...prev];
    });
    setActiveOrgId(membership.orgId);
    setShowOnboardingModal(false);
    setActiveRoute('dashboard');
  };

  const handleUpdateTask = async (
    taskId: string,
    updates: { status?: TaskStatus; priority?: TaskPriority; description?: string; dueDate?: string },
  ) => {
    if (!bundle) return;
    await updateTaskDetails(bundle.organization.id, taskId, updates);
    setBundle((prev) => {
      if (!prev) return prev;
      const nextTasks = prev.tasks
        .map((t) => (t.id === taskId ? { ...t, ...updates } : t))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      return syncBundleMetrics(prev, nextTasks, prev.events);
    });
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!bundle) return;
    await deleteTask(bundle.organization.id, taskId);
    setBundle((prev) => {
      if (!prev) return prev;
      const nextTasks = prev.tasks.filter((t) => t.id !== taskId);
      return syncBundleMetrics(prev, nextTasks, prev.events);
    });
  };

  if (!authReady) {
    return <LoadingScreen message="Connecting to Orbyte..." />;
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
    return <LoadingScreen message="Loading your organizations..." />;
  }

  if (memberships.length === 0 && loadError) {
    return (
      <WorkspaceErrorScreen
        title="Unable to Load Organizations"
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
        title="Unable to Load Workspace"
        message={loadError}
        onRetry={() => setReloadTick((prev) => prev + 1)}
        onSignOut={() => void signOutUser()}
      />
    );
  }

  if (bundleLoading || !bundle) {
    return (
      <LoadingScreen message={`Loading ${activeMembership?.orgName ?? 'workspace'}...`} />
    );
  }

  const subPageLabel =
    activeRoute === 'events' && selectedEventId
      ? bundle.events.find((e) => e.id === selectedEventId)?.name ?? null
      : activeRoute === 'divisions' && selectedDivisionId
      ? bundle.divisions.find((d) => d.id === selectedDivisionId)?.name ?? null
      : null;

  return (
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
          onUpdateTask={handleUpdateTask}
          onDeleteTask={handleDeleteTask}
        />
      ) : null}

      {activeRoute === 'divisions' ? (
        <DivisionsView
          organization={bundle.organization}
          divisions={bundle.divisions}
          tasks={bundle.tasks}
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
          onOpenEvent={handleOpenEvent}
          onProgramsChange={(next) => setBundle((prev) => (prev ? { ...prev, programs: next } : prev))}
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
          organization={bundle.organization}
          currentUid={user.uid}
          onOpenEvent={handleOpenEvent}
          onUpdateTask={handleUpdateTask}
          onDeleteTask={handleDeleteTask}
        />
      ) : null}

      {activeRoute === 'documents' ? (
        <DocumentsView
          documents={bundle.documents}
          organization={bundle.organization}
          programs={bundle.programs}
          events={bundle.events}
          onDocumentsChange={(next) => setBundle((prev) => (prev ? { ...prev, documents: next } : prev))}
        />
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
          onMembersChange={(next) => setBundle((prev) => (prev ? { ...prev, members: next } : prev))}
          onOrganizationChange={(next) =>
            setBundle((prev) => (prev ? { ...prev, organization: next } : prev))
          }
        />
      ) : null}

      {activeRoute === 'settings' ? (
        <SettingsView
          key={bundle.organization.id}
          organization={bundle.organization}
          onOrganizationChange={(next) => {
            setBundle((prev) => (prev ? { ...prev, organization: next } : prev));
            setMemberships((prev) =>
              prev.map((m) =>
                m.orgId === next.id ? { ...m, orgName: next.name, period: next.period } : m,
              ),
            );
          }}
        />
      ) : null}

      {activeRoute === 'profile' ? (
        <ProfileView profile={profile} organization={bundle.organization} />
      ) : null}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LiquidMeteorCursor />
        <FirebaseProvider>
          <OrbyteWorkspace />
        </FirebaseProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
