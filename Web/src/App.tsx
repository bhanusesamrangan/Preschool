import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ERPProvider, useERP} from './shared/context/ERPContext';
import {ErrorBoundary} from './shared/components/ErrorBoundary';
import {AppShell} from './shared/layout/AppShell';
import {NavSection} from './shared/types/erp';
import {DashboardPage} from './pages/DashboardPage';
import {SessionsPage} from './pages/SessionsPage';
import {BranchesPage} from './pages/BranchesPage';
import {ClassesPage} from './pages/ClassesPage';
import {StaffPage} from './pages/StaffPage';
import {DaycarePage} from './pages/DaycarePage';
import {AdmissionsPage} from './pages/AdmissionsPage';
import {StudentsPage} from './pages/StudentsPage';
import {AttendancePage} from './pages/AttendancePage';
import {FeesPage} from './pages/FeesPage';
import {DiarySyllabusPage} from './pages/DiarySyllabusPage';
import {OperationsPage} from './pages/OperationsPage';
import {AuditLogsPage} from './pages/AuditLogsPage';

const VALID_SECTIONS = new Set<NavSection>([
  'dashboard',
  'sessions',
  'branches',
  'classes',
  'staff',
  'daycare',
  'admissions',
  'students',
  'attendance',
  'fees',
  'diary',
  'operations',
  'audit',
]);

interface RouteState {
  section: NavSection;
  detailId: string | null;
}

function parseHashRoute(): RouteState {
  if (typeof window === 'undefined') {
    return {section: 'dashboard', detailId: null};
  }
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) {
    return {section: 'dashboard', detailId: null};
  }
  const parts = raw.split('/').filter(Boolean);
  const candidate = parts[0] as NavSection;
  const section: NavSection = VALID_SECTIONS.has(candidate) ? candidate : 'dashboard';
  const isDetail =
    ((section === 'daycare' && parts[1] === 'edit') ||
      (section === 'staff' && parts[1] === 'view')) &&
    Boolean(parts[2]);
  const detailId = isDetail ? decodeURIComponent(parts[2]) : null;
  return {section, detailId};
}

function formatHash(route: RouteState): string {
  if (route.section === 'daycare' && route.detailId) {
    return `#/daycare/edit/${encodeURIComponent(route.detailId)}`;
  }
  if (route.section === 'staff' && route.detailId) {
    return `#/staff/view/${encodeURIComponent(route.detailId)}`;
  }
  return `#/${route.section}`;
}

const PageRouter: React.FC = () => {
  const {role} = useERP();
  const [route, setRoute] = useState<RouteState>(() => parseHashRoute());
  const routeRef = useRef<RouteState>(route);
  const historyDepthRef = useRef(0);

  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  useEffect(() => {
    const initial = parseHashRoute();
    routeRef.current = initial;
    setRoute(initial);
    window.history.replaceState(initial, '', formatHash(initial));

    const handlePopState = (event: PopStateEvent) => {
      const next =
        event.state && VALID_SECTIONS.has(event.state.section)
          ? {
              section: event.state.section as NavSection,
              detailId: (event.state.detailId as string | null) ?? null,
            }
          : parseHashRoute();
      routeRef.current = next;
      setRoute(next);
      window.scrollTo({top: 0, behavior: 'smooth'});
    };

    const handleHashChange = () => {
      const next = parseHashRoute();
      if (
        next.section === routeRef.current.section &&
        next.detailId === routeRef.current.detailId
      ) {
        return;
      }
      routeRef.current = next;
      setRoute(next);
      window.scrollTo({top: 0, behavior: 'smooth'});
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  const navigateTo = useCallback((next: RouteState, replace = false) => {
    const cur = routeRef.current;
    if (cur.section === next.section && cur.detailId === next.detailId) {
      return;
    }
    const targetHash = formatHash(next);
    if (replace) {
      window.history.replaceState(next, '', targetHash);
    } else {
      historyDepthRef.current += 1;
      window.history.pushState(next, '', targetHash);
    }
    routeRef.current = next;
    setRoute(next);
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleSelectSection = useCallback(
    (section: NavSection) => {
      navigateTo({section, detailId: null});
    },
    [navigateTo],
  );

  const handleOpenDaycareChild = useCallback(
    (childId: string) => {
      navigateTo({section: 'daycare', detailId: childId});
    },
    [navigateTo],
  );

  const handleOpenStaffDetail = useCallback(
    (staffId: string) => {
      navigateTo({section: 'staff', detailId: staffId});
    },
    [navigateTo],
  );

  const handleCloseDetail = useCallback(
    (fallbackSection: NavSection) => {
      if (historyDepthRef.current > 0) {
        historyDepthRef.current -= 1;
        window.history.back();
      } else {
        navigateTo({section: fallbackSection, detailId: null}, true);
      }
    },
    [navigateTo],
  );

  const renderPage = () => {
    switch (route.section) {
      case 'dashboard':
        return <DashboardPage onNavigate={handleSelectSection} />;
      case 'sessions':
        return role === 'super_admin' || role === 'admin' ? (
          <SessionsPage onNavigate={handleSelectSection} />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'branches':
        return <BranchesPage onNavigate={handleSelectSection} />;
      case 'classes':
        return <ClassesPage onNavigate={handleSelectSection} />;
      case 'staff':
        return (
          <StaffPage
            selectedStaffId={route.detailId}
            onSelectStaff={handleOpenStaffDetail}
            onCloseStaff={() => handleCloseDetail('staff')}
          />
        );
      case 'daycare':
        return (
          <DaycarePage
            selectedChildId={route.detailId}
            onEditChild={handleOpenDaycareChild}
            onCloseEdit={() => handleCloseDetail('daycare')}
          />
        );
      case 'admissions':
        return <AdmissionsPage />;
      case 'students':
        return <StudentsPage />;
      case 'attendance':
        return <AttendancePage />;
      case 'fees':
        return <FeesPage />;
      case 'diary':
        return <DiarySyllabusPage />;
      case 'operations':
        return <OperationsPage />;
      case 'audit':
        return role === 'super_admin' || role === 'admin' || role === 'branch_head' ? (
          <AuditLogsPage />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
    }
  };

  return (
    <AppShell activeSection={route.section} onSelectSection={handleSelectSection}>
      {renderPage()}
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ERPProvider>
        <PageRouter />
      </ERPProvider>
    </ErrorBoundary>
  );
}
