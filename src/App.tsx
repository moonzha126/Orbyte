import React, { useMemo, useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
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
  SAMPLE_ANNOUNCEMENTS,
  SAMPLE_DIVISIONS,
  SAMPLE_DOCUMENTS,
  SAMPLE_EVENTS,
  SAMPLE_MEMBERS,
  SAMPLE_ORGANIZATIONS,
  SAMPLE_PROFILE,
  SAMPLE_PROGRAMS,
  SAMPLE_TASKS,
} from './data/mockData';
import type { NavRoute } from './types/campus';

function CampusOSWorkspace() {
  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard');
  const [activeOrgId, setActiveOrgId] = useState<string>(SAMPLE_ORGANIZATIONS[0].id);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const activeOrganization = useMemo(
    () =>
      SAMPLE_ORGANIZATIONS.find((org) => org.id === activeOrgId) ?? SAMPLE_ORGANIZATIONS[0],
    [activeOrgId]
  );

  const orgDivisions = useMemo(
    () => SAMPLE_DIVISIONS.filter((d) => d.organizationId === activeOrganization.id),
    [activeOrganization.id]
  );
  const orgPrograms = useMemo(
    () => SAMPLE_PROGRAMS.filter((p) => p.organizationId === activeOrganization.id),
    [activeOrganization.id]
  );
  const orgEvents = useMemo(
    () => SAMPLE_EVENTS.filter((e) => e.organizationId === activeOrganization.id),
    [activeOrganization.id]
  );
  const orgTasks = useMemo(
    () => SAMPLE_TASKS.filter((t) => t.organizationId === activeOrganization.id),
    [activeOrganization.id]
  );
  const orgDocuments = useMemo(
    () => SAMPLE_DOCUMENTS.filter((d) => d.organizationId === activeOrganization.id),
    [activeOrganization.id]
  );
  const orgAnnouncements = useMemo(
    () => SAMPLE_ANNOUNCEMENTS.filter((a) => a.organizationId === activeOrganization.id),
    [activeOrganization.id]
  );
  const orgMembers = useMemo(
    () => SAMPLE_MEMBERS.filter((m) => m.organizationId === activeOrganization.id),
    [activeOrganization.id]
  );

  const handleNavigate = (route: NavRoute) => {
    setActiveRoute(route);
    if (route !== 'events') {
      setSelectedEventId(null);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSelectOrganization = (orgId: string) => {
    setActiveOrgId(orgId);
    setSelectedEventId(null);
  };

  const handleOpenEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    setActiveRoute('events');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const subPageLabel =
    activeRoute === 'events' && selectedEventId
      ? orgEvents.find((e) => e.id === selectedEventId)?.name ?? null
      : null;

  return (
    <AppShell
      activeRoute={activeRoute}
      onNavigate={handleNavigate}
      organizations={SAMPLE_ORGANIZATIONS}
      activeOrganization={activeOrganization}
      onSelectOrganization={handleSelectOrganization}
      profile={SAMPLE_PROFILE}
      subPageLabel={subPageLabel}
    >
      {activeRoute === 'dashboard' ? (
        <DashboardPage
          organization={activeOrganization}
          divisions={orgDivisions}
          programs={orgPrograms}
          events={orgEvents}
          tasks={orgTasks}
          announcements={orgAnnouncements}
          onNavigate={handleNavigate}
          onOpenEvent={handleOpenEvent}
        />
      ) : null}

      {activeRoute === 'my-tasks' ? (
        <MyTasksView tasks={orgTasks} organization={activeOrganization} />
      ) : null}

      {activeRoute === 'programs' ? (
        <ProgramsView programs={orgPrograms} organization={activeOrganization} />
      ) : null}

      {activeRoute === 'events' ? (
        <EventsView
          events={orgEvents}
          organization={activeOrganization}
          selectedEventId={selectedEventId}
          onSelectEvent={setSelectedEventId}
        />
      ) : null}

      {activeRoute === 'calendar' ? (
        <CalendarView
          events={orgEvents}
          tasks={orgTasks}
          organization={activeOrganization}
          onOpenEvent={handleOpenEvent}
        />
      ) : null}

      {activeRoute === 'documents' ? (
        <DocumentsView documents={orgDocuments} organization={activeOrganization} />
      ) : null}

      {activeRoute === 'announcements' ? (
        <AnnouncementsView announcements={orgAnnouncements} organization={activeOrganization} />
      ) : null}

      {activeRoute === 'members' ? (
        <MembersView
          members={orgMembers}
          divisions={orgDivisions}
          organization={activeOrganization}
        />
      ) : null}

      {activeRoute === 'settings' ? (
        <SettingsView key={activeOrganization.id} organization={activeOrganization} />
      ) : null}

      {activeRoute === 'profile' ? (
        <ProfileView profile={SAMPLE_PROFILE} organization={activeOrganization} />
      ) : null}
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <CampusOSWorkspace />
    </ThemeProvider>
  );
}
