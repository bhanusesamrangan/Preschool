import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ERPProvider, useERP} from './shared/context/ERPContext';
import {ErrorBoundary} from './shared/components/ErrorBoundary';
import {AppShell} from './shared/layout/AppShell';
import {NavSection, StudentProfileTab} from './shared/types/erp';
import {toTitleCaseInput} from './shared/utils/formatters';
import {DashboardPage} from './pages/DashboardPage';
import {SessionsPage} from './pages/SessionsPage';
import {BranchesPage} from './pages/BranchesPage';
import {ClassesPage} from './pages/ClassesPage';
import {FeeSetupPage} from './pages/FeeSetupPage';
import {AttendanceSetupPage} from './pages/AttendanceSetupPage';
import {StaffPage} from './pages/StaffPage';
import {DaycarePage} from './pages/DaycarePage';
import {AdmissionsPage} from './pages/AdmissionsPage';
import {StudentsPage} from './pages/StudentsPage';
import {AttendancePage} from './pages/AttendancePage';
import {MyAttendancePage} from './pages/MyAttendancePage';
import {FeesPage} from './pages/FeesPage';
import {DiarySyllabusPage} from './pages/DiarySyllabusPage';
import {OperationsPage} from './pages/OperationsPage';
import {LeaveManagementPage} from './pages/LeaveManagementPage';
import {AuditLogsPage} from './pages/AuditLogsPage';
import {NotificationsPage} from './pages/NotificationsPage';

const VALID_SECTIONS = new Set<NavSection>([
  'dashboard',
  'sessions',
  'branches',
  'classes',
  'fee-setup',
  'attendance-setup',
  'staff',
  'daycare',
  'admissions',
  'students',
  'attendance',
  'my-attendance',
  'fees',
  'diary',
  'operations',
  'leaves',
  'audit',
  'notifications',
]);

const VALID_STUDENT_TABS = new Set<StudentProfileTab>(['profile', 'id-card', 'fees']);

interface RouteState {
  section: NavSection;
  detailId: string | null;
  detailTab?: StudentProfileTab | null;
}

interface HistoryRouteState extends RouteState {
  depth?: number;
  fromParentList?: boolean;
  parentListSteps?: number;
}

function normalizeStudentDetailTab(route: RouteState): StudentProfileTab | null {
  if (route.section !== 'students' || !route.detailId || route.detailId === 'bulk-dry-run') {
    return null;
  }
  return route.detailTab && VALID_STUDENT_TABS.has(route.detailTab) ? route.detailTab : 'profile';
}

function isSameRoute(a: RouteState, b: RouteState): boolean {
  return (
    a.section === b.section &&
    a.detailId === b.detailId &&
    normalizeStudentDetailTab(a) === normalizeStudentDetailTab(b)
  );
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
  if (section === 'students') {
    if (parts[1] === 'bulk-dry-run') {
      return {section, detailId: 'bulk-dry-run', detailTab: null};
    }
    if (parts[1] === 'view' && parts[2]) {
      const candidateTab = parts[3] as StudentProfileTab | undefined;
      const detailTab: StudentProfileTab =
        candidateTab && VALID_STUDENT_TABS.has(candidateTab) ? candidateTab : 'profile';
      return {section, detailId: decodeURIComponent(parts[2]), detailTab};
    }
  }
  const isDetail =
    ((section === 'daycare' && parts[1] === 'edit') ||
      (section === 'branches' && parts[1] === 'view') ||
      (section === 'staff' && parts[1] === 'view') ||
      (section === 'attendance-setup' && parts[1] === 'view') ||
      (section === 'my-attendance' && parts[1] === 'view') ||
      (section === 'fees' && parts[1] === 'view') ||
      (section === 'admissions' && parts[1] === 'view')) &&
    Boolean(parts[2]);
  const detailId = isDetail ? decodeURIComponent(parts[2]) : null;
  return {section, detailId, detailTab: null};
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
  if (route.section === 'attendance-setup' && route.detailId) {
    return `#/attendance-setup/view/${encodeURIComponent(route.detailId)}`;
  }
  if (route.section === 'my-attendance' && route.detailId) {
    return `#/my-attendance/view/${encodeURIComponent(route.detailId)}`;
  }
  if (route.section === 'fees' && route.detailId) {
    return `#/fees/view/${encodeURIComponent(route.detailId)}`;
  }
  if (route.section === 'students' && route.detailId) {
    if (route.detailId === 'bulk-dry-run') {
      return '#/students/bulk-dry-run';
    }
    const tab = normalizeStudentDetailTab(route) ?? 'profile';
    return `#/students/view/${encodeURIComponent(route.detailId)}/${tab}`;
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
  const cameFromParentListRef = useRef(false);
  const parentListStepsRef = useRef(0);

  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  useEffect(() => {
    const initial = parseHashRoute();
    routeRef.current = initial;
    historyDepthRef.current = 0;
    cameFromParentListRef.current = false;
    parentListStepsRef.current = 0;
    setRoute(initial);
    const initialHistoryState: HistoryRouteState = {
      ...initial,
      depth: 0,
      fromParentList: false,
      parentListSteps: 0,
    };
    window.history.replaceState(initialHistoryState, '', formatHash(initial));

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as Partial<HistoryRouteState> | null;
      const next: RouteState =
        state && state.section && VALID_SECTIONS.has(state.section)
          ? {
              section: state.section,
              detailId: state.detailId ?? null,
              detailTab: state.detailTab ?? null,
            }
          : parseHashRoute();
      historyDepthRef.current = typeof state?.depth === 'number' ? state.depth : 0;
      cameFromParentListRef.current = Boolean(state?.fromParentList);
      parentListStepsRef.current =
        typeof state?.parentListSteps === 'number'
          ? state.parentListSteps
          : state?.fromParentList
            ? 1
            : 0;
      routeRef.current = next;
      setRoute(next);
      window.scrollTo({top: 0, behavior: 'smooth'});
    };

    const handleHashChange = () => {
      const next = parseHashRoute();
      if (isSameRoute(next, routeRef.current)) {
        return;
      }
      cameFromParentListRef.current = false;
      parentListStepsRef.current = 0;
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

  const navigateTo = useCallback((nextInput: RouteState, replace = false) => {
    const next: RouteState = {
      ...nextInput,
      detailTab: normalizeStudentDetailTab(nextInput),
    };
    const cur = routeRef.current;
    if (isSameRoute(cur, next)) {
      return;
    }
    const targetHash = formatHash(next);
    const fromParentList =
      !replace &&
      Boolean(next.detailId) &&
      cur.section === next.section &&
      cur.detailId === null;
    const sameDetailSubPage =
      !replace &&
      Boolean(next.detailId) &&
      cur.section === next.section &&
      (cur.detailId === next.detailId || cur.section === 'attendance-setup') &&
      parentListStepsRef.current > 0;
    const nextParentListSteps = replace
      ? 0
      : fromParentList
        ? 1
        : sameDetailSubPage
          ? parentListStepsRef.current + 1
          : 0;

    if (replace) {
      const nextState: HistoryRouteState = {
        ...next,
        depth: historyDepthRef.current,
        fromParentList: false,
        parentListSteps: 0,
      };
      cameFromParentListRef.current = false;
      parentListStepsRef.current = 0;
      window.history.replaceState(nextState, '', targetHash);
    } else {
      historyDepthRef.current += 1;
      cameFromParentListRef.current = fromParentList;
      parentListStepsRef.current = nextParentListSteps;
      const nextState: HistoryRouteState = {
        ...next,
        depth: historyDepthRef.current,
        fromParentList,
        parentListSteps: nextParentListSteps,
      };
      window.history.pushState(nextState, '', targetHash);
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

  const handleOpenMyAttendanceDetail = useCallback(
    (logId: string) => {
      navigateTo({section: 'my-attendance', detailId: logId});
    },
    [navigateTo],
  );

  const handleOpenFeeStudentDetail = useCallback(
    (studentId: string) => {
      navigateTo({section: 'fees', detailId: studentId});
    },
    [navigateTo],
  );

  const handleOpenAttendanceSetupBranch = useCallback(
    (branchId: string) => {
      navigateTo({section: 'attendance-setup', detailId: branchId});
    },
    [navigateTo],
  );

  const handleOpenEnquiryDetail = useCallback(
    (enquiryId: string) => {
      navigateTo({section: 'admissions', detailId: enquiryId});
    },
    [navigateTo],
  );

  const handleOpenStudentDetail = useCallback(
    (studentId: string, tab: StudentProfileTab = 'profile') => {
      navigateTo({section: 'students', detailId: studentId, detailTab: tab});
    },
    [navigateTo],
  );

  const handleSelectStudentProfileTab = useCallback(
    (tab: StudentProfileTab) => {
      const cur = routeRef.current;
      if (cur.section !== 'students' || !cur.detailId || cur.detailId === 'bulk-dry-run') {
        return;
      }
      navigateTo({section: 'students', detailId: cur.detailId, detailTab: tab});
    },
    [navigateTo],
  );

  const handleOpenStudentsBulkDryRun = useCallback(() => {
    navigateTo({section: 'students', detailId: 'bulk-dry-run'});
  }, [navigateTo]);

  const handleAddSingleStudent = useCallback(() => {
    navigateTo({section: 'admissions', detailId: 'adm-form:new'});
  }, [navigateTo]);

  const handleCloseDetail = useCallback(
    (fallbackSection: NavSection) => {
      if (parentListStepsRef.current > 0 && historyDepthRef.current >= parentListStepsRef.current) {
        window.history.go(-parentListStepsRef.current);
      } else if (historyDepthRef.current > 0 && cameFromParentListRef.current) {
        window.history.back();
      } else {
        navigateTo({section: fallbackSection, detailId: null, detailTab: null}, true);
      }
    },
    [navigateTo],
  );

  const canAccessSetup =
    role === 'super_admin' ||
    role === 'admin' ||
    role === 'principal' ||
    role === 'vice_principal';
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
      case 'attendance-setup':
        return canAccessSetup ? (
          <AttendanceSetupPage
            selectedBranchId={route.detailId}
            onSelectBranch={handleOpenAttendanceSetupBranch}
            onCloseBranch={() => handleCloseDetail('attendance-setup')}
          />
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
        return (
          <StudentsPage
            selectedDetailId={route.detailId}
            selectedProfileTab={normalizeStudentDetailTab(route) ?? 'profile'}
            onSelectStudent={handleOpenStudentDetail}
            onSelectProfileTab={handleSelectStudentProfileTab}
            onOpenBulkDryRun={handleOpenStudentsBulkDryRun}
            onAddStudent={handleAddSingleStudent}
            onCloseSubView={() => handleCloseDetail('students')}
          />
        );
      case 'attendance':
        return <AttendancePage />;
      case 'my-attendance':
        return role !== 'parent' ? (
          <MyAttendancePage
            selectedDetailId={route.detailId}
            onSelectLog={handleOpenMyAttendanceDetail}
            onCloseSubView={() => handleCloseDetail('my-attendance')}
          />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'fees':
        return (
          <FeesPage
            selectedStudentId={route.detailId}
            onSelectStudent={handleOpenFeeStudentDetail}
            onCloseStudent={() => handleCloseDetail('fees')}
          />
        );
      case 'diary':
        return <DiarySyllabusPage />;
      case 'operations':
        return <OperationsPage />;
      case 'leaves':
        return role !== 'parent' ? (
          <LeaveManagementPage />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'audit':
        return role === 'super_admin' ||
          role === 'admin' ||
          role === 'principal' ||
          role === 'vice_principal' ||
          role === 'branch_head' ? (
          <AuditLogsPage />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'notifications':
        return <NotificationsPage onNavigate={handleSelectSection} />;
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
