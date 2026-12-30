import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ERPProvider, useERP} from './shared/context/ERPContext';
import {ErrorBoundary} from './shared/components/ErrorBoundary';
import {AppShell} from './shared/layout/AppShell';
import {DaycareDetailTab, NavSection, StudentProfileTab} from './shared/types/erp';
import {toTitleCaseInput} from './shared/utils/formatters';
import {DashboardPage} from './pages/DashboardPage';
import {SessionsPage} from './pages/SessionsPage';
import {BranchesPage} from './pages/BranchesPage';
import {ClassesPage} from './pages/ClassesPage';
import {SubjectsPage} from './pages/SubjectsPage';
import {FeeSetupPage} from './pages/FeeSetupPage';
import {DocumentSetupPage} from './pages/DocumentSetupPage';
import {AttendanceSetupPage} from './pages/AttendanceSetupPage';
import {StaffPage} from './pages/StaffPage';
import {DaycarePage} from './pages/DaycarePage';
import {AdmissionsPage} from './pages/AdmissionsPage';
import {StudentsPage} from './pages/StudentsPage';
import {ParentStudentProfilePage} from './pages/ParentStudentProfilePage';
import {PublicStudentProfilePage} from './modules/students/components/PublicStudentProfilePage';
import {PublicEnquiryFormPage} from './modules/admissions/components/PublicEnquiryFormPage';
import {AttendancePage} from './pages/AttendancePage';
import {MyAttendancePage} from './pages/MyAttendancePage';
import {FeesPage} from './pages/FeesPage';
import {DiarySyllabusPage} from './pages/DiarySyllabusPage';
import {ActivitiesNoticesPage} from './pages/ActivitiesNoticesPage';
import {TimeTablePage} from './pages/TimeTablePage';
import {OperationsPage} from './pages/OperationsPage';
import {StoreScannerPage} from './pages/StoreScannerPage';
import {LeaveManagementPage} from './pages/LeaveManagementPage';
import {AuditLogsPage} from './pages/AuditLogsPage';
import {NotificationsPage} from './pages/NotificationsPage';
import {OwnerDaycareOverview} from './modules/owner/components/OwnerDaycareOverview';
import {OwnerStaffOverview, OwnerStaffTab} from './modules/owner/components/OwnerStaffOverview';
import {OwnerExpensesView} from './modules/owner/components/OwnerExpensesView';
import {OwnerSalaryTab, OwnerSalaryView} from './modules/owner/components/OwnerSalaryView';
import {OwnerProfileManagementView} from './modules/owner/components/OwnerProfileManagementView';

const VALID_SECTIONS = new Set<NavSection>([
  'dashboard',
  'sessions',
  'branches',
  'classes',
  'subjects',
  'fee-setup',
  'document-setup',
  'attendance-setup',
  'owner-profile',
  'staff',
  'daycare',
  'admissions',
  'students',
  'student-profile',
  'attendance',
  'my-attendance',
  'fees',
  'diary',
  'activities-notices',
  'timetable',
  'operations',
  'store-scanner',
  'expenses',
  'salary',
  'leaves',
  'audit',
  'notifications',
]);

const VALID_STUDENT_TABS = new Set<StudentProfileTab>(['profile', 'parent-profile', 'id-card', 'fees']);
const VALID_DAYCARE_TABS = new Set<DaycareDetailTab>(['profile', 'gate-pass', 'edit']);
const VALID_OWNER_STAFF_TABS = new Set<OwnerStaffTab>(['directory', 'leaves']);
const VALID_OWNER_SALARY_TABS = new Set<OwnerSalaryTab>(['sheets', 'staff']);

interface RouteState {
  section: NavSection;
  detailId: string | null;
  detailTab?: StudentProfileTab | DaycareDetailTab | OwnerStaffTab | OwnerSalaryTab | null;
}

interface HistoryRouteState extends RouteState {
  depth?: number;
  fromParentList?: boolean;
  parentListSteps?: number;
  prevRoute?: RouteState | null;
}

function normalizeStudentDetailTab(route: RouteState): StudentProfileTab | null {
  if (route.section === 'student-profile') {
    return route.detailTab === 'id-card' || route.detailTab === 'parent-profile'
      ? route.detailTab
      : 'profile';
  }
  if (route.section !== 'students' || !route.detailId || route.detailId === 'bulk-dry-run') {
    return null;
  }
  return route.detailTab && VALID_STUDENT_TABS.has(route.detailTab as StudentProfileTab)
    ? (route.detailTab as StudentProfileTab)
    : 'profile';
}

function normalizeDaycareDetailTab(route: RouteState): DaycareDetailTab | null {
  if (
    route.section !== 'daycare' ||
    !route.detailId ||
    route.detailId === 'attendance' ||
    route.detailId.startsWith('admit-student:')
  ) {
    return null;
  }
  return route.detailTab && VALID_DAYCARE_TABS.has(route.detailTab as DaycareDetailTab)
    ? (route.detailTab as DaycareDetailTab)
    : 'profile';
}

function normalizeOwnerStaffTab(route: RouteState): OwnerStaffTab | null {
  if (route.section !== 'staff' || route.detailId) {
    return null;
  }
  return route.detailTab && VALID_OWNER_STAFF_TABS.has(route.detailTab as OwnerStaffTab)
    ? (route.detailTab as OwnerStaffTab)
    : 'directory';
}

function normalizeOwnerSalaryTab(route: RouteState): OwnerSalaryTab | null {
  if (route.section !== 'salary' || route.detailId) {
    return null;
  }
  return route.detailTab && VALID_OWNER_SALARY_TABS.has(route.detailTab as OwnerSalaryTab)
    ? (route.detailTab as OwnerSalaryTab)
    : 'sheets';
}

function normalizeRouteDetailTab(
  route: RouteState,
): StudentProfileTab | DaycareDetailTab | OwnerStaffTab | OwnerSalaryTab | null {
  return (
    normalizeStudentDetailTab(route) ??
    normalizeDaycareDetailTab(route) ??
    normalizeOwnerStaffTab(route) ??
    normalizeOwnerSalaryTab(route)
  );
}

function isSameRoute(a: RouteState, b: RouteState): boolean {
  return (
    a.section === b.section &&
    a.detailId === b.detailId &&
    normalizeRouteDetailTab(a) === normalizeRouteDetailTab(b)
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
    if (parts[1] === 'enquiry' && parts[2] === 'new') {
      return {section, detailId: 'enq-form:new'};
    }
    if (parts[1] === 'enquiry' && parts[2] === 'qr') {
      return {section, detailId: 'enq-qr'};
    }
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
  if (section === 'student-profile') {
    const detailTab: StudentProfileTab =
      parts[1] === 'id-card' || parts[1] === 'parent-profile' ? parts[1] : 'profile';
    return {section, detailId: null, detailTab};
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
  if (section === 'daycare' && parts[1] === 'attendance') {
    return {section, detailId: 'attendance', detailTab: null};
  }
  if (section === 'daycare' && parts[1] === 'admit-student' && parts[2]) {
    return {section, detailId: `admit-student:${decodeURIComponent(parts[2])}`, detailTab: null};
  }
  if (section === 'daycare' && parts[1] === 'edit' && parts[2]) {
    const candidateTab = parts[3] as DaycareDetailTab | undefined;
    const detailTab: DaycareDetailTab =
      candidateTab && VALID_DAYCARE_TABS.has(candidateTab) ? candidateTab : 'profile';
    return {section, detailId: decodeURIComponent(parts[2]), detailTab};
  }
  if (section === 'staff' && parts[1] !== 'view') {
    const candidateTab = parts[1] as OwnerStaffTab | undefined;
    const detailTab: OwnerStaffTab =
      candidateTab && VALID_OWNER_STAFF_TABS.has(candidateTab) ? candidateTab : 'directory';
    return {section, detailId: null, detailTab};
  }
  if (section === 'salary') {
    if (parts[1] === 'generate') {
      return {section, detailId: 'generate', detailTab: null};
    }
    if (parts[1] === 'sheets' && parts[2]) {
      return {section, detailId: decodeURIComponent(parts[2]), detailTab: null};
    }
    const candidateTab = parts[1] as OwnerSalaryTab | undefined;
    const detailTab: OwnerSalaryTab =
      candidateTab && VALID_OWNER_SALARY_TABS.has(candidateTab) ? candidateTab : 'sheets';
    return {section, detailId: null, detailTab};
  }
  const isDetail =
    ((section === 'branches' && parts[1] === 'view') ||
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
  if (route.section === 'daycare' && route.detailId === 'attendance') {
    return '#/daycare/attendance';
  }
  if (route.section === 'daycare' && route.detailId?.startsWith('admit-student:')) {
    const id = route.detailId.slice('admit-student:'.length);
    return `#/daycare/admit-student/${encodeURIComponent(id)}`;
  }
  if (route.section === 'daycare' && route.detailId) {
    const tab = normalizeDaycareDetailTab(route) ?? 'profile';
    return `#/daycare/edit/${encodeURIComponent(route.detailId)}/${tab}`;
  }
  if (route.section === 'branches' && route.detailId) {
    return `#/branches/view/${encodeURIComponent(route.detailId)}`;
  }
  if (route.section === 'staff' && route.detailId) {
    return `#/staff/view/${encodeURIComponent(route.detailId)}`;
  }
  if (route.section === 'staff' && route.detailTab === 'leaves') {
    return '#/staff/leaves';
  }
  if (route.section === 'salary' && route.detailId === 'generate') {
    return '#/salary/generate';
  }
  if (route.section === 'salary' && route.detailId) {
    return `#/salary/sheets/${encodeURIComponent(route.detailId)}`;
  }
  if (route.section === 'salary' && route.detailTab === 'staff') {
    return '#/salary/staff';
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
  if (route.section === 'student-profile') {
    if (route.detailTab === 'id-card') return '#/student-profile/id-card';
    if (route.detailTab === 'parent-profile') return '#/student-profile/parent-profile';
    return '#/student-profile';
  }
  if (route.section === 'students' && route.detailId) {
    if (route.detailId === 'bulk-dry-run') {
      return '#/students/bulk-dry-run';
    }
    const tab = normalizeStudentDetailTab(route) ?? 'profile';
    return `#/students/view/${encodeURIComponent(route.detailId)}/${tab}`;
  }
  if (route.section === 'admissions' && route.detailId) {
    if (route.detailId === 'enq-form:new') {
      return '#/admissions/enquiry/new';
    }
    if (route.detailId === 'enq-qr') {
      return '#/admissions/enquiry/qr';
    }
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
  const {role, branches, branchHeadBranchId, enterOwnerView, exitOwnerView} = useERP();
  const [route, setRoute] = useState<RouteState>(() => parseHashRoute());
  const routeRef = useRef<RouteState>(route);
  const prevRouteRef = useRef<RouteState | null>(null);
  const historyDepthRef = useRef(0);
  const cameFromParentListRef = useRef(false);
  const parentListStepsRef = useRef(0);

  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  useEffect(() => {
    const initial = parseHashRoute();
    routeRef.current = initial;
    prevRouteRef.current = null;
    historyDepthRef.current = 0;
    cameFromParentListRef.current = false;
    parentListStepsRef.current = 0;
    setRoute(initial);
    const initialHistoryState: HistoryRouteState = {
      ...initial,
      depth: 0,
      fromParentList: false,
      parentListSteps: 0,
      prevRoute: null,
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
      prevRouteRef.current = state?.prevRoute ?? null;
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
      prevRouteRef.current = null;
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
      detailTab: normalizeRouteDetailTab(nextInput),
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
      cur.detailId !== null &&
      parentListStepsRef.current > 0;
    const nextParentListSteps = replace
      ? 0
      : fromParentList
        ? 1
        : sameDetailSubPage
          ? parentListStepsRef.current + 1
          : 0;

    if (replace) {
      const nextPrevRoute = next.detailId === null ? null : prevRouteRef.current;
      const nextState: HistoryRouteState = {
        ...next,
        depth: historyDepthRef.current,
        fromParentList: false,
        parentListSteps: 0,
        prevRoute: nextPrevRoute,
      };
      prevRouteRef.current = nextPrevRoute;
      cameFromParentListRef.current = false;
      parentListStepsRef.current = 0;
      window.history.replaceState(nextState, '', targetHash);
    } else {
      historyDepthRef.current += 1;
      prevRouteRef.current = cur;
      cameFromParentListRef.current = fromParentList;
      parentListStepsRef.current = nextParentListSteps;
      const nextState: HistoryRouteState = {
        ...next,
        depth: historyDepthRef.current,
        fromParentList,
        parentListSteps: nextParentListSteps,
        prevRoute: cur,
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
    (childId: string, tab: DaycareDetailTab = 'profile', replace = false) => {
      navigateTo({section: 'daycare', detailId: childId, detailTab: tab}, replace);
    },
    [navigateTo],
  );

  const handleSelectDaycareTab = useCallback(
    (tab: DaycareDetailTab) => {
      const cur = routeRef.current;
      if (
        cur.section !== 'daycare' ||
        !cur.detailId ||
        cur.detailId === 'attendance' ||
        cur.detailId.startsWith('admit-student:')
      ) {
        return;
      }
      navigateTo({section: 'daycare', detailId: cur.detailId, detailTab: tab});
    },
    [navigateTo],
  );

  const handleOpenDaycareAttendance = useCallback(() => {
    navigateTo({section: 'daycare', detailId: 'attendance'});
  }, [navigateTo]);

  const handleShiftStudentToDaycare = useCallback(
    (studentId: string) => {
      navigateTo({section: 'daycare', detailId: `admit-student:${studentId}`});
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
      navigateTo({section: 'staff', detailId: staffId, detailTab: null});
    },
    [navigateTo],
  );

  const handleSelectOwnerStaffTab = useCallback(
    (tab: OwnerStaffTab) => {
      navigateTo({section: 'staff', detailId: null, detailTab: tab});
    },
    [navigateTo],
  );

  const handleSelectOwnerSalaryTab = useCallback(
    (tab: OwnerSalaryTab) => {
      navigateTo({section: 'salary', detailId: null, detailTab: tab});
    },
    [navigateTo],
  );

  const handleOpenGenerateSalary = useCallback(() => {
    navigateTo({section: 'salary', detailId: 'generate', detailTab: null});
  }, [navigateTo]);

  const handleOpenOwnerView = useCallback(
    (targetSection: NavSection = 'dashboard') => {
      enterOwnerView();
      navigateTo({section: targetSection, detailId: null, detailTab: null}, true);
    },
    [enterOwnerView, navigateTo],
  );

  const handleExitOwnerView = useCallback(
    (targetSection: NavSection = 'dashboard') => {
      exitOwnerView();
      navigateTo({section: targetSection, detailId: null, detailTab: null}, true);
    },
    [exitOwnerView, navigateTo],
  );

  const handleOpenSalarySheet = useCallback(
    (sheetId: string) => {
      navigateTo({section: 'salary', detailId: sheetId, detailTab: null});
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

  const handleOpenStoreItemDetail = useCallback(
    (itemId: string) => {
      navigateTo({section: 'operations', detailId: itemId});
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
      if (cur.section === 'student-profile') {
        navigateTo({
          section: 'student-profile',
          detailId: null,
          detailTab:
            tab === 'id-card' || tab === 'parent-profile' ? tab : 'profile',
        });
        return;
      }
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
      } else if (
        historyDepthRef.current > 0 &&
        prevRouteRef.current?.section === fallbackSection &&
        prevRouteRef.current?.detailId === null
      ) {
        window.history.back();
      } else {
        navigateTo({section: fallbackSection, detailId: null, detailTab: null}, true);
      }
    },
    [navigateTo],
  );

  const handleBackToCaller = useCallback(
    (fallbackRoute: RouteState, matchCaller?: (prev: RouteState) => boolean) => {
      if (
        historyDepthRef.current > 0 &&
        prevRouteRef.current &&
        (!matchCaller || matchCaller(prevRouteRef.current))
      ) {
        window.history.back();
      } else {
        navigateTo(fallbackRoute, true);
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
  const canAccessDaycare = canAccessSetup || branchHeadDaycareAllowed || role === 'parent';

  const renderPage = () => {
    if (role === 'owner') {
      switch (route.section) {
        case 'dashboard':
          return <DashboardPage onNavigate={handleSelectSection} />;
        case 'daycare':
          return <OwnerDaycareOverview />;
        case 'staff':
          return (
            <OwnerStaffOverview
              selectedStaffId={route.detailId}
              onSelectStaff={handleOpenStaffDetail}
              onCloseStaff={() => handleCloseDetail('staff')}
              activeTab={normalizeOwnerStaffTab(route) ?? 'directory'}
              onChangeTab={handleSelectOwnerStaffTab}
            />
          );
        case 'expenses':
          return <OwnerExpensesView />;
        case 'salary':
          return (
            <OwnerSalaryView
              selectedSheetId={route.detailId}
              activeTab={normalizeOwnerSalaryTab(route) ?? 'sheets'}
              onChangeTab={handleSelectOwnerSalaryTab}
              onOpenGenerate={handleOpenGenerateSalary}
              onOpenSheet={handleOpenSalarySheet}
              onCloseSheet={() => handleCloseDetail('salary')}
              onNavigateExpenses={() => handleSelectSection('expenses')}
            />
          );
        case 'operations':
          return (
            <OperationsPage
              selectedItemId={route.detailId}
              onSelectItem={handleOpenStoreItemDetail}
              onCloseItem={() => handleCloseDetail('operations')}
            />
          );
        case 'activities-notices':
          return <ActivitiesNoticesPage />;
        default:
          return <DashboardPage onNavigate={handleSelectSection} />;
      }
    }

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
      case 'subjects':
        return canAccessSetup ? (
          <SubjectsPage onNavigate={handleSelectSection} />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'fee-setup':
        return canAccessSetup ? (
          <FeeSetupPage onNavigate={handleSelectSection} />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'document-setup':
        return canAccessSetup ? (
          <DocumentSetupPage />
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
      case 'owner-profile':
        return role === 'super_admin' ? (
          <OwnerProfileManagementView onOpenOwnerView={handleOpenOwnerView} />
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
            selectedDetailTab={normalizeDaycareDetailTab(route) ?? 'profile'}
            onEditChild={handleOpenDaycareChild}
            onSelectDetailTab={handleSelectDaycareTab}
            onOpenAttendance={handleOpenDaycareAttendance}
            onCloseEdit={() => handleCloseDetail('daycare')}
            onReturnToList={() => handleCloseDetail('daycare')}
            onBackToStudent={(studentId) =>
              handleBackToCaller(
                {section: 'students', detailId: studentId, detailTab: 'profile'},
                (prev) => prev.section === 'students' && prev.detailId === studentId,
              )
            }
          />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'admissions':
        return (
          <AdmissionsPage
            selectedEnquiryId={route.detailId}
            onSelectEnquiry={handleOpenEnquiryDetail}
            onCloseEnquiry={() => handleBackToCaller({section: 'admissions', detailId: null})}
            onReturnToList={() => handleCloseDetail('admissions')}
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
            onShiftToDaycare={handleShiftStudentToDaycare}
            onViewDaycareChild={handleOpenDaycareChild}
            onCloseSubView={() => handleCloseDetail('students')}
          />
        );
      case 'student-profile':
        return role === 'parent' ? (
          <ParentStudentProfilePage
            profileTab={
              route.detailTab === 'id-card' || route.detailTab === 'parent-profile'
                ? route.detailTab
                : 'profile'
            }
            onSelectTab={handleSelectStudentProfileTab}
          />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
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
      case 'activities-notices':
        return <ActivitiesNoticesPage />;
      case 'timetable':
        return <TimeTablePage onNavigate={handleSelectSection} />;
      case 'operations':
        return role !== 'parent' ? (
          <OperationsPage
            selectedItemId={route.detailId}
            onSelectItem={handleOpenStoreItemDetail}
            onCloseItem={() => handleCloseDetail('operations')}
          />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'store-scanner':
        return role !== 'parent' ? (
          <StoreScannerPage />
        ) : (
          <DashboardPage onNavigate={handleSelectSection} />
        );
      case 'expenses':
      case 'salary':
        return <DashboardPage onNavigate={handleSelectSection} />;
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
      onNavigateTarget={(section, detailId, detailTab) =>
        navigateTo({
          section,
          detailId: detailId ?? null,
          detailTab: (detailTab as RouteState['detailTab']) ?? null,
        })
      }
      onEnterOwnerView={handleOpenOwnerView}
      onExitOwnerView={handleExitOwnerView}
    >
      {renderPage()}
    </AppShell>
  );
};

function parsePublicStudentRoute(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  const parts = raw.split('/').filter(Boolean);
  if (parts[0] === 'p' && parts[1]) {
    return decodeURIComponent(parts[1]);
  }
  if (parts[0] === 'public' && parts[1] === 'student' && parts[2]) {
    return decodeURIComponent(parts[2]);
  }
  return null;
}

function parsePublicEnquiryRoute(): {branchId: string | null} | null {
  if (typeof window === 'undefined') return null;
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return null;
  const [pathPart, queryPart] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const isEnquiryPath =
    parts[0] === 'enquiry' ||
    (parts[0] === 'public' && parts[1] === 'enquiry');
  if (!isEnquiryPath) return null;
  const params = new URLSearchParams(queryPart || '');
  const branchFromQuery = params.get('branch')?.trim() || '';
  const branchFromPath =
    parts[0] === 'enquiry' && parts[1]
      ? decodeURIComponent(parts[1])
      : parts[0] === 'public' && parts[1] === 'enquiry' && parts[2]
        ? decodeURIComponent(parts[2])
        : '';
  return {branchId: branchFromQuery || branchFromPath || null};
}

export default function App() {
  const [publicStudentId, setPublicStudentId] = useState<string | null>(() =>
    parsePublicStudentRoute(),
  );
  const [publicEnquiryRoute, setPublicEnquiryRoute] = useState<{
    branchId: string | null;
  } | null>(() => parsePublicEnquiryRoute());

  useEffect(() => {
    const syncPublicRoute = () => {
      setPublicStudentId(parsePublicStudentRoute());
      setPublicEnquiryRoute(parsePublicEnquiryRoute());
    };
    window.addEventListener('hashchange', syncPublicRoute);
    window.addEventListener('popstate', syncPublicRoute);
    return () => {
      window.removeEventListener('hashchange', syncPublicRoute);
      window.removeEventListener('popstate', syncPublicRoute);
    };
  }, []);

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

    const handleNumberKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLInputElement &&
        target.type === 'number' &&
        (event.key === 'ArrowUp' || event.key === 'ArrowDown')
      ) {
        event.preventDefault();
      }
    };

    const handleNumberWheel = (event: WheelEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLInputElement &&
        target.type === 'number' &&
        document.activeElement === target
      ) {
        event.preventDefault();
      }
    };

    document.addEventListener('keydown', handleNumberKeyDown, true);
    document.addEventListener('wheel', handleNumberWheel, {passive: false, capture: true});

    return () => {
      document.removeEventListener('input', handleInputCapture, true);
      document.removeEventListener('keydown', handleNumberKeyDown, true);
      document.removeEventListener('wheel', handleNumberWheel, true);
    };
  }, []);

  if (publicStudentId) {
    return (
      <ErrorBoundary>
        <PublicStudentProfilePage studentId={publicStudentId} />
      </ErrorBoundary>
    );
  }

  if (publicEnquiryRoute) {
    return (
      <ErrorBoundary>
        <PublicEnquiryFormPage initialBranchId={publicEnquiryRoute.branchId} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <ERPProvider>
        <PageRouter />
      </ERPProvider>
    </ErrorBoundary>
  );
}
