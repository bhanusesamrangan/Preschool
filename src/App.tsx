import React, {useEffect, useMemo, useState} from 'react';
import {
  BookOpen,
  Briefcase,
  Building2,
  ClipboardCheck,
  Cloud,
  IndianRupee,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  ShieldAlert,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {ERPProvider, useERP} from './context/ERPContext';
import {NavSection, ROLE_LABELS, UserRole} from './types/erp';
import {ErrorBoundary} from './components/ErrorBoundary';
import {OfflineIndicator, PWAInstallButton} from './components/PWAInstallButton';
import {DashboardView} from './components/modules/DashboardView';
import {BranchesView} from './components/modules/BranchesView';
import {AdmissionsView} from './components/modules/AdmissionsView';
import {StudentsView} from './components/modules/StudentsView';
import {AttendanceView} from './components/modules/AttendanceView';
import {FeesView} from './components/modules/FeesView';
import {DiarySyllabusView} from './components/modules/DiarySyllabusView';
import {OperationsView} from './components/modules/OperationsView';
import {AuditLogsView} from './components/modules/AuditLogsView';

interface NavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{className?: string}>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Home',
    icon: LayoutDashboard,
    roles: ['super_admin', 'admin', 'teacher', 'parent'],
  },
  {
    id: 'branches',
    label: 'Branches & Classes',
    shortLabel: 'Branches',
    icon: Building2,
    roles: ['super_admin', 'admin'],
  },
  {
    id: 'admissions',
    label: 'Admissions CRM',
    shortLabel: 'CRM',
    icon: UserPlus,
    roles: ['super_admin', 'admin'],
  },
  {
    id: 'students',
    label: 'Student Directory',
    shortLabel: 'Students',
    icon: Users,
    roles: ['super_admin', 'admin', 'teacher'],
  },
  {
    id: 'attendance',
    label: 'Daily Attendance',
    shortLabel: 'Attend',
    icon: ClipboardCheck,
    roles: ['super_admin', 'admin', 'teacher', 'parent'],
  },
  {
    id: 'fees',
    label: 'Class-Wise Fees',
    shortLabel: 'Fees',
    icon: IndianRupee,
    roles: ['super_admin', 'admin', 'parent'],
  },
  {
    id: 'diary',
    label: 'Diary & Syllabus',
    shortLabel: 'Diary',
    icon: BookOpen,
    roles: ['super_admin', 'admin', 'teacher', 'parent'],
  },
  {
    id: 'operations',
    label: 'Staff & Expenses',
    shortLabel: 'Ops',
    icon: Briefcase,
    roles: ['super_admin', 'admin'],
  },
  {
    id: 'audit',
    label: 'Audit Logs',
    shortLabel: 'Audit',
    icon: ShieldAlert,
    roles: ['super_admin'],
  },
];

const ERPShell: React.FC = () => {
  const {
    role,
    setRole,
    selectedBranchId,
    setSelectedBranchId,
    branches,
    students,
    parentStudentId,
    setParentStudentId,
    teacherScope,
    user,
    isSyncingCloud,
    toastMessage,
    loginWithGoogle,
    logout,
  } = useERP();

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const allowedNav = useMemo(
    () => NAV_ITEMS.filter((item) => item.roles.includes(role)),
    [role],
  );

  // If switching roles lands on an unauthorized route, reset cleanly to dashboard
  useEffect(() => {
    if (!allowedNav.some((item) => item.id === activeSection)) {
      setActiveSection('dashboard');
    }
  }, [allowedNav, activeSection]);

  const mobileQuickTabs = useMemo(() => {
    if (role === 'teacher') {
      return allowedNav.slice(0, 4);
    }
    if (role === 'parent') {
      return allowedNav.slice(0, 4);
    }
    // Super Admin / Admin: Home, Attendance, Fees, CRM
    const priority: NavSection[] = ['dashboard', 'attendance', 'fees', 'admissions'];
    return priority
      .map((id) => allowedNav.find((n) => n.id === id))
      .filter((x): x is NavItem => Boolean(x));
  }, [role, allowedNav]);

  const handleSelectNav = (id: NavSection) => {
    setActiveSection(id);
    setDrawerOpen(false);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const renderModule = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardView onNavigate={handleSelectNav} />;
      case 'branches':
        return <BranchesView />;
      case 'admissions':
        return <AdmissionsView />;
      case 'students':
        return <StudentsView />;
      case 'attendance':
        return <AttendanceView />;
      case 'fees':
        return <FeesView />;
      case 'diary':
        return <DiarySyllabusView />;
      case 'operations':
        return <OperationsView />;
      case 'audit':
        return role === 'super_admin' ? <AuditLogsView /> : <DashboardView onNavigate={handleSelectNav} />;
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center font-bold text-sm shrink-0">
            KN
          </div>
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap truncate">
            KinderNest ERP
          </span>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Role & Scope Controls inside Mobile Drawer */}
      <div className="lg:hidden px-4 py-3 border-b border-slate-100 space-y-2.5 bg-slate-50/70">
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Active Role</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800"
          >
            {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </div>

        {(role === 'super_admin' || role === 'admin') && (
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Branch Scope</label>
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800"
            >
              <option value="ALL">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {allowedNav.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-teal-50 text-teal-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Cloud Auth + PWA Install */}
      <div className="p-4 border-t border-slate-100 space-y-2.5">
        <PWAInstallButton />

        {user ? (
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-700 min-w-0">
              <Cloud className="w-4 h-4 text-teal-700 shrink-0" />
              <span className="truncate font-medium">
                {isSyncingCloud ? 'Syncing cloud...' : user.email || user.displayName}
              </span>
            </div>
            <button
              type="button"
              onClick={logout}
              className="w-full min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={loginWithGoogle}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
          >
            <LogIn className="w-4 h-4 text-teal-700 shrink-0" />
            <span>Sign in for Cloud Sync</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile & Tablet Slide-Out Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (Compact 52px on mobile to honor <=15% aggregate sticky height) */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-1 flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="lg:hidden text-sm font-bold tracking-tight text-slate-900 truncate">
              KinderNest ERP
            </span>

            {/* Desktop Scope Context */}
            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-900">
                {allowedNav.find((n) => n.id === activeSection)?.label || 'Dashboard'}
              </span>
              {role === 'teacher' && (
                <span>
                  · {teacherScope.className} {teacherScope.divisionName} ({teacherScope.teacherName})
                </span>
              )}
            </div>
          </div>

          {/* Right Controls: Global Branch Switcher & Role Switcher */}
          <div className="flex items-center gap-2 shrink-0">
            {(role === 'super_admin' || role === 'admin') && (
              <select
                aria-label="Global Branch Switcher"
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="hidden sm:block min-h-[40px] max-w-[170px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 focus:outline-none focus:border-teal-600"
              >
                <option value="ALL">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}

            {role === 'parent' && (
              <select
                aria-label="Select Child"
                value={parentStudentId}
                onChange={(e) => setParentStudentId(e.target.value)}
                className="hidden sm:block min-h-[40px] max-w-[180px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 focus:outline-none focus:border-teal-600"
              >
                {students.slice(0, 6).map((s) => (
                  <option key={s.id} value={s.id}>
                    Child: {s.name}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Switch Role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="min-h-[40px] rounded-xl border border-teal-200 bg-teal-50 px-3 text-xs font-semibold text-teal-900 focus:outline-none focus:border-teal-600"
            >
              {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                <option key={r} value={r}>
                  Role: {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10">
          {renderModule()}
        </main>
      </div>

      {/* Mobile Bottom Quick-Action Navigation Bar (56px height) */}
      <nav
        aria-label="Mobile quick actions"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-4 h-14">
          {mobileQuickTabs.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                  active ? 'text-teal-700 font-semibold' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] leading-tight">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-18 lg:bottom-6 right-4 z-50 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs font-medium shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ERPProvider>
        <ERPShell />
      </ERPProvider>
    </ErrorBoundary>
  );
}
