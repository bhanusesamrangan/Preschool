import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ERPProvider, useERP} from './shared/context/ERPContext';
import {ErrorBoundary} from './shared/components/ErrorBoundary';
import {AppShell} from './shared/layout/AppShell';
import {NavSection} from './shared/types/erp';
import {toTitleCaseInput} from './shared/utils/formatters';
import {DashboardPage} from './pages/DashboardPage';
import {SessionsPage} from './pages/SessionsPage';
import {BranchesPage} from './pages/BranchesPage';
import {ClassesPage} from './pages/ClassesPage';
import {FeeSetupPage} from './pages/FeeSetupPage';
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
  'fee-setup',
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
  if (section === 'admissions') {
    if (parts[1] === 'new') {
      return {section, detailId: 'adm-form:new'};
    }
    if (parts[1] === 'convert' && parts[2]) {
      return {section, detailId: `adm-form:convert:${decodeURIComponent(parts[2])}`};
    }
    if (parts[1] === 'edit-student' && parts[2]) {
      return {section, detailId: `adm-form:edit:${decodeURIComponent(parts[2])}`};
    }
  }
  const isDetail =
    ((section === 'daycare' && parts[1] === 'edit') ||
      (section === 'branches' && parts[1] === 'view') ||
      (section === 'staff' && parts[1] === 'view') ||
      (section === 'admissions' && parts[1] === 'view')) &&
    Boolean(parts[2]);
  const detailId = isDetail ? decodeURIComponent(parts[2]) : null;
  return {section, detailId};
}

function formatHash(route: RouteState): string {
  if (route.section === 'daycare' && route.detailId) {
    return `#/daycare/edit/${encodeURIComponent(route.detailId)}`;
  }
  if (route.section === 'branches' && route.detailId) {
    return `#/branches/view/${encodeURIComponent(route.detailId)}`;
  }
  if (route.section === 'staff' && route.detailId) {
    return `#/staff/view/${encodeURIComponent(route.detailId)}`;
  }
  if (route.section === 'admissions' && route.detailId) {
    if (route.detailId === 'adm-form:new') {
      return '#/admissions/new';
    }
    if (route.detailId.startsWith('adm-form:convert:')) {
      const id = route.detailId.slice('adm-form:convert:'.length);
      return `#/admissions/convert/${encodeURIComponent(id)}`;
    }
    if (route.detailId.startsWith('adm-form:edit:')) {
      const id = route.detailId.slice('adm-form:edit:'.length);
      return `#/admissions/edit-student/${encodeURIComponent(id)}`;
    }
    return `#/admissions/view/${encodeURIComponent(route.detailId)}`;
  }
  return `#/${route.section}`;
}

const PageRouter: React.FC = () => {
  const {role, branches, branchHeadBranchId} = useERP();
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

  const handleOpenBranchDetail = useCallback(
    (branchId: string) => {
      navigateTo({section: 'branches', detailId: branchId});
    },
    [navigateTo],
  );

  const handleOpenStaffDetail = useCallback(
    (staffId: string) => {
      navigateTo({section: 'staff', detailId: staffId});
    },
    [navigateTo],
  );

  const handleOpenEnquiryDetail = useCallback(
    (enquiryId: string) => {
      navigateTo({section: 'admissions', detailId: enquiryId});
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

  const canAccessSetup = role === 'super_admin' || role === 'admin';
  const branchHeadDaycareAllowed =
    role === 'branch_head' &&
    (branches.length === 0 ||
      Boolean(branches.find((b) => b.id === branchHeadBranchId)?.daycareAvailable));
  const canAccessDaycare = canAccessSetup || branchHeadDaycareAllowed;

  const renderPage = () => {
    switch (route.section) {
      case 'dashboard':
        return <DashboardPage onNavigate={handleSelectSection} />;
      case 'sessions':
        return canAccessSetup ? (
          <SessionsPage onNavigate={handleSelectSection} />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'branches':
        return canAccessSetup ? (
          <BranchesPage
            onNavigate={handleSelectSection}
            selectedBranchId={route.detailId}
            onSelectBranch={handleOpenBranchDetail}
            onCloseBranch={() => handleCloseDetail('branches')}
          />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'classes':
        return canAccessSetup ? (
          <ClassesPage onNavigate={handleSelectSection} />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'fee-setup':
        return canAccessSetup ? (
          <FeeSetupPage onNavigate={handleSelectSection} />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'staff':
        return canAccessSetup ? (
          <StaffPage
            selectedStaffId={route.detailId}
            onSelectStaff={handleOpenStaffDetail}
            onCloseStaff={() => handleCloseDetail('staff')}
          />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'daycare':
        return canAccessDaycare ? (
          <DaycarePage
            selectedChildId={route.detailId}
            onEditChild={handleOpenDaycareChild}
            onCloseEdit={() => handleCloseDetail('daycare')}
          />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'admissions':
        return (
          <AdmissionsPage
            selectedEnquiryId={route.detailId}
            onSelectEnquiry={handleOpenEnquiryDetail}
            onCloseEnquiry={() => handleCloseDetail('admissions')}
            onReturnToList={() => navigateTo({section: 'admissions', detailId: null})}
          />
        );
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
    <AppShell
      activeSection={route.section}
      onSelectSection={handleSelectSection}
      onNavigateTarget={(section, detailId) =>
        navigateTo({section, detailId: detailId ?? null})
      }
    >
      {renderPage()}
    </AppShell>
  );
};

export default function App() {
  useEffect(() => {
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set;

    const handleInputCapture = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement)) return;
      const inputType = (target.type || 'text').toLowerCase();
      if (inputType !== 'text') return;
      if (target.readOnly || target.disabled || target.dataset.noAutocase === 'true') return;
      const raw = target.value;
      if (!raw || raw.includes('@') || /^https?:\/\//i.test(raw)) return;

      const formatted = toTitleCaseInput(raw);
      if (formatted === raw || !valueSetter) return;

      const selStart = target.selectionStart;
      const selEnd = target.selectionEnd;
      valueSetter.call(target, formatted);
      if (selStart !== null && selEnd !== null) {
        try {
          target.setSelectionRange(selStart, selEnd);
        } catch {
          // Ignore selection errors on unsupported input states
        }
      }
    };

    document.addEventListener('input', handleInputCapture, true);
    return () => document.removeEventListener('input', handleInputCapture, true);
  }, []);

  return (
    <ErrorBoundary>
      <ERPProvider>
        <PageRouter />
      </ERPProvider>
    </ErrorBoundary>
  );
}
