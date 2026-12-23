import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { FirebaseProvider, useFirebase } from './context/FirebaseContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './pages/LandingPage';
import { OnboardingView } from './components/OnboardingView';
import { DivisionsView } from './components/DivisionsModule';
import { AppShell } from './components/layout/AppShell';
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
import type {
  NavRoute,
  Organization,
  OrganizationBundle,
  TaskPriority,
  TaskStatus,
  UserMembership,
} from './types/campus';

function LoadingScreen({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] p-6">
      <div className="flex items-center gap-3 rounded-[14px] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-4 shadow-[var(--shadow-card)]">
        <span className="h-4 w-4 rounded-full border-2 border-[var(--brand-primary)] border-t-transparent animate-spin" />
        <span className="font-mono text-xs font-medium">{message}</span>
      </div>
    </div>
  );
}

function OrbyteWorkspace() {
  const { authReady, user, profile } = useFirebase();
  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard');
  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [bundle, setBundle] = useState<OrganizationBundle | null>(null);
  const [bundleLoading, setBundleLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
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
      setMemberships([]);
      setActiveOrgId(null);
      setBundle(null);
      setMembershipsLoaded(false);
      return;
    }
    void loadMemberships();
  }, [authReady, user, loadMemberships]);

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
    const fetchBundle = async () => {
      setBundleLoading(true);
      setLoadError(null);
      try {
        const nextBundle = await loadOrganizationBundle(
          activeMembership.orgId,
          user.uid,
          activeMembership.role,
        );
        if (!cancelled) {
          setBundle(nextBundle);
        }
      } catch (err) {
        if (!cancelled) {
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
  }, [authReady, user, activeMembership]);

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

  const handleNavigate = (route: NavRoute) => {
    setActiveRoute(route);
    if (route !== 'events') {
      setSelectedEventId(null);
    }
    if (route !== 'divisions') {
      setSelectedDivisionId(null);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSelectOrganization = (orgId: string) => {
    setActiveOrgId(orgId);
    setSelectedEventId(null);
    setSelectedDivisionId(null);
    setActiveRoute('dashboard');
  };

  const handleOpenEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    setActiveRoute('events');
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
    updates: { status?: TaskStatus; priority?: TaskPriority },
  ) => {
    if (!bundle) return;
    await updateTaskDetails(bundle.organization.id, taskId, updates);
    setBundle((prev) =>
      prev
        ? {
            ...prev,
            tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, ...updates } : t)),
          }
        : prev,
    );
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!bundle) return;
    await deleteTask(bundle.organization.id, taskId);
    setBundle((prev) =>
      prev ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) } : prev,
    );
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

  if (memberships.length === 0 || showOnboardingModal) {
    return (
      <OnboardingView
        onJoined={handleJoinedOrg}
        allowCancel={memberships.length > 0}
        onCancel={() => setShowOnboardingModal(false)}
      />
    );
  }

  if (bundleLoading || !bundle) {
    return (
      <LoadingScreen
        message={loadError ? `Error: ${loadError}` : `Loading ${activeMembership?.orgName ?? 'workspace'}...`}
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
          currentUid={user.uid}
          onNavigate={handleNavigate}
          onOpenEvent={handleOpenEvent}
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
          onTasksChange={(next) => setBundle((prev) => (prev ? { ...prev, tasks: next } : prev))}
          onUpdateTask={handleUpdateTask}
          onDeleteTask={handleDeleteTask}
        />
      ) : null}

      {activeRoute === 'programs' ? (
        <ProgramsView
          programs={bundle.programs}
          organization={bundle.organization}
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
          onEventsChange={(next) => setBundle((prev) => (prev ? { ...prev, events: next } : prev))}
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
        <FirebaseProvider>
          <OrbyteWorkspace />
        </FirebaseProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
