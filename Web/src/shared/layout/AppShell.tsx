import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Baby,
  BookOpenCheck,
  Building2,
  CalendarCheck2,
  CalendarDays,
  ChevronDown,
  GraduationCap,
  History,
  LayoutDashboard,
  Menu,
  ReceiptIndianRupee,
  SlidersHorizontal,
  UserCog,
  UserPlus,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import { NavSection, UserRole } from '../types/erp';
import { OfflineIndicator, PWAInstallButton } from '../components/PWAInstallButton';
import { LoadingSkeleton, primaryButtonClassName } from '../components/SharedUI';
import { TempRoleSwitcher } from './TempRoleSwitcher';

type NavGroup = 'overview' | 'setup' | 'daycare' | 'daily';

interface NavItem {
  id: NavSection;
  group: NavGroup;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
  pastelActive: string;
  pastelIconBg: string;
  pastelIconText: string;
}

const NAV_GROUPS: { key: NavGroup; label?: string }[] = [
  { key: 'overview' },
  { key: 'setup', label: 'School Setup' },
  { key: 'daycare' },
  { key: 'daily', label: 'Academic & School' },
];

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    group: 'overview',
    label: 'Home',
    shortLabel: 'Home',
    icon: LayoutDashboard,
    roles: ['super_admin', 'admin', 'branch_head', 'teacher', 'parent'],
    pastelActive: 'bg-[#FFF1F3] text-[#9F1239] border-[#FECDD6]',
    pastelIconBg: 'bg-[#FFE4E8]',
    pastelIconText: 'text-[#BE123C]',
  },
  {
    id: 'sessions',
    group: 'setup',
    label: 'Academic Sessions',
    shortLabel: 'Sessions',
    icon: CalendarDays,
    roles: ['super_admin', 'admin'],
    pastelActive: 'bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE]',
    pastelIconBg: 'bg-[#EDE9FE]',
    pastelIconText: 'text-[#6D28D9]',
  },
  {
    id: 'branches',
    group: 'setup',
    label: 'Branches',
    shortLabel: 'Branches',
    icon: Building2,
    roles: ['super_admin', 'admin'],
    pastelActive: 'bg-[#FFF5EE] text-[#9A3412] border-[#FED3B8]',
    pastelIconBg: 'bg-[#FFE8D9]',
    pastelIconText: 'text-[#C2410C]',
  },
  {
    id: 'classes',
    group: 'setup',
    label: 'Classes & Divisions',
    shortLabel: 'Classes',
    icon: GraduationCap,
    roles: ['super_admin', 'admin'],
    pastelActive: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
    pastelIconBg: 'bg-[#DBEAFE]',
    pastelIconText: 'text-[#1D4ED8]',
  },
  {
    id: 'fee-setup',
    group: 'setup',
    label: 'Fee Management',
    shortLabel: 'Fee Setup',
    icon: ReceiptIndianRupee,
    roles: ['super_admin', 'admin'],
    pastelActive: 'bg-[#FEF9E7] text-[#92400E] border-[#FDE68A]',
    pastelIconBg: 'bg-[#FEF0C7]',
    pastelIconText: 'text-[#B45309]',
  },
  {
    id: 'staff',
    group: 'setup',
    label: 'Staff & Roles',
    shortLabel: 'Staff',
    icon: UserCog,
    roles: ['super_admin', 'admin'],
    pastelActive: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
    pastelIconBg: 'bg-[#D1FAE5]',
    pastelIconText: 'text-[#047857]',
  },
  {
    id: 'daycare',
    group: 'daycare',
    label: 'Daycare',
    shortLabel: 'Daycare',
    icon: Baby,
    roles: ['super_admin', 'admin', 'branch_head'],
    pastelActive: 'bg-[#FFF5EE] text-[#9A3412] border-[#FED3B8]',
    pastelIconBg: 'bg-[#FFE8D9]',
    pastelIconText: 'text-[#C2410C]',
  },
  {
    id: 'admissions',
    group: 'daily',
    label: 'Enquiries & Admissions',
    shortLabel: 'Admissions',
    icon: UserPlus,
    roles: ['super_admin', 'admin', 'branch_head'],
    pastelActive: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
    pastelIconBg: 'bg-[#DBEAFE]',
    pastelIconText: 'text-[#1D4ED8]',
  },
  {
    id: 'students',
    group: 'daily',
    label: 'Students',
    shortLabel: 'Students',
    icon: UsersRound,
    roles: ['super_admin', 'admin', 'branch_head', 'teacher'],
    pastelActive: 'bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE]',
    pastelIconBg: 'bg-[#EDE9FE]',
    pastelIconText: 'text-[#6D28D9]',
  },
  {
    id: 'attendance',
    group: 'daily',
    label: 'Attendance',
    shortLabel: 'Attend',
    icon: CalendarCheck2,
    roles: ['super_admin', 'admin', 'branch_head', 'teacher', 'parent'],
    pastelActive: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
    pastelIconBg: 'bg-[#D1FAE5]',
    pastelIconText: 'text-[#047857]',
  },
  {
    id: 'fees',
    group: 'daily',
    label: 'Fees & Receipts',
    shortLabel: 'Fees',
    icon: ReceiptIndianRupee,
    roles: ['super_admin', 'admin', 'branch_head', 'parent'],
    pastelActive: 'bg-[#FEF9E7] text-[#92400E] border-[#FDE68A]',
    pastelIconBg: 'bg-[#FEF0C7]',
    pastelIconText: 'text-[#B45309]',
  },
  {
    id: 'diary',
    group: 'daily',
    label: 'Diary & Syllabus',
    shortLabel: 'Diary',
    icon: BookOpenCheck,
    roles: ['super_admin', 'admin', 'branch_head', 'teacher', 'parent'],
    pastelActive: 'bg-[#FFF1F3] text-[#9F1239] border-[#FECDD6]',
    pastelIconBg: 'bg-[#FFE4E8]',
    pastelIconText: 'text-[#BE123C]',
  },
  {
    id: 'operations',
    group: 'daily',
    label: 'Expenses & Store',
    shortLabel: 'Expenses',
    icon: Wallet,
    roles: ['super_admin', 'admin', 'branch_head'],
    pastelActive: 'bg-[#FFF5EE] text-[#9A3412] border-[#FED3B8]',
    pastelIconBg: 'bg-[#FFE8D9]',
    pastelIconText: 'text-[#C2410C]',
  },
  {
    id: 'audit',
    group: 'daily',
    label: 'Activity History',
    shortLabel: 'History',
    icon: History,
    roles: ['super_admin', 'admin', 'branch_head'],
    pastelActive: 'bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE]',
    pastelIconBg: 'bg-[#EDE9FE]',
    pastelIconText: 'text-[#6D28D9]',
  },
];

export const AppShell: React.FC<{
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  children: React.ReactNode;
}> = ({ activeSection, onSelectSection, children }) => {
  const {
    loading,
    error,
    role,
    hasRole,
    branchHeadBranchId,
    branches,
    teacherScope,
    toastMessage,
    getBranchName,
    refreshData,
  } = useERP();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(() =>
    ['sessions', 'branches', 'classes', 'fee-setup', 'staff'].includes(activeSection),
  );

  useEffect(() => {
    if (['sessions', 'branches', 'classes', 'fee-setup', 'staff'].includes(activeSection)) {
      setSetupOpen(true);
    }
  }, [activeSection]);

  const branchHeadDaycareAllowed = useMemo(() => {
    if (role !== 'branch_head') return true;
    const branch = branches.find((b) => b.id === branchHeadBranchId);
    return Boolean(branch?.daycareAvailable);
  }, [role, branches, branchHeadBranchId]);

  const allowedNav = useMemo(
    () =>
      NAV_ITEMS.filter(
        (item) =>
          item.roles.includes(role) &&
          (item.id !== 'daycare' || branchHeadDaycareAllowed),
      ),
    [role, branchHeadDaycareAllowed],
  );

  useEffect(() => {
    if (loading) return;
    if (!allowedNav.some((item) => item.id === activeSection)) {
      onSelectSection('dashboard');
    }
  }, [loading, allowedNav, activeSection, onSelectSection]);

  const mobileQuickTabs = useMemo(() => {
    if (role === 'branch_head') {
      const priority: NavSection[] = ['dashboard', 'students', 'attendance', 'fees'];
      return priority
        .map((id) => allowedNav.find((n) => n.id === id))
        .filter((x): x is NavItem => Boolean(x));
    }
    if (role === 'teacher' || role === 'parent') {
      return allowedNav.slice(0, 4);
    }
    const priority: NavSection[] = ['dashboard', 'attendance', 'fees', 'admissions'];
    return priority
      .map((id) => allowedNav.find((n) => n.id === id))
      .filter((x): x is NavItem => Boolean(x));
  }, [role, allowedNav]);

  const handleSelectNav = (id: NavSection) => {
    onSelectSection(id);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white">
      <div className="h-[4px] w-full pastel-ribbon shrink-0" />
      <div className="h-[52px] px-4 border-b border-[#EFEBF5] flex items-center justify-between gap-2 bg-white shrink-0">
        <div className="flex-1 flex items-center justify-center min-w-0">
          <img
            src="/logo.jpg"
            alt="Sanskar Pre-school and Daycare"
            className="h-9 lg:h-10 w-auto max-w-full object-contain"
          />
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close menu"
          className="lg:hidden h-9 w-9 -mr-1 flex items-center justify-center rounded-xl text-slate-500 hover:bg-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Role & Scope Controls inside Mobile Drawer */}
      <div className="lg:hidden px-4 py-3 border-b border-[#EFEBF5] bg-[#FAF9FC]">
        <TempRoleSwitcher compact />
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5">
        {NAV_GROUPS.map((grp) => {
          const items = allowedNav.filter((item) => item.group === grp.key);
          if (items.length === 0) return null;

          if (grp.key === 'setup') {
            const anyChildActive = items.some((item) => item.id === activeSection);

            return (
              <div key={grp.key} className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSetupOpen((prev) => !prev)}
                  aria-expanded={setupOpen}
                  className={`w-full h-10 flex items-center justify-between gap-2 px-3 py-2 rounded-2xl text-[13px] transition-all whitespace-nowrap border ${
                    anyChildActive
                      ? 'bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE] font-semibold shadow-2xs'
                      : 'text-slate-700 hover:bg-[#FAF9FC] hover:text-slate-900 border-transparent font-medium'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        anyChildActive
                          ? 'bg-[#EDE9FE] text-[#6D28D9]'
                          : 'bg-[#F4F3F8] text-slate-500'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate">{grp.label}</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                      setupOpen ? 'rotate-180' : ''
                    } ${anyChildActive ? 'text-[#6D28D9]' : 'text-slate-400'}`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {setupOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.18, ease: 'easeOut' }}
                      className="overflow-hidden"
                    >
                      <div className="pl-2.5 ml-3.5 border-l-2 border-[#EFEBF5] space-y-1 py-1">
                        {items.map((item) => {
                          const Icon = item.icon;
                          const active = activeSection === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleSelectNav(item.id)}
                              className={`w-full h-9 flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[12.5px] transition-all whitespace-nowrap border ${
                                active
                                  ? `${item.pastelActive} font-semibold shadow-2xs`
                                  : 'text-slate-600 hover:bg-[#FAF9FC] hover:text-slate-900 border-transparent font-medium'
                              }`}
                            >
                              <span
                                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                                  active
                                    ? `${item.pastelIconBg} ${item.pastelIconText}`
                                    : 'bg-[#F4F3F8] text-slate-500'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                              </span>
                              <span className="truncate">{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          }

          return (
            <div key={grp.key} className="space-y-1">
              {grp.label && (
                <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {grp.label}
                </p>
              )}
              {items.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`w-full h-10 flex items-center gap-3 px-3 py-2 rounded-2xl text-[13px] transition-all whitespace-nowrap border ${active
                      ? `${item.pastelActive} font-semibold shadow-2xs`
                      : 'text-slate-600 hover:bg-[#FAF9FC] hover:text-slate-900 border-transparent font-medium'
                      }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${active
                        ? `${item.pastelIconBg} ${item.pastelIconText}`
                        : 'bg-[#F4F3F8] text-slate-500'
                        }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Bottom Install App Button (hidden when not applicable) */}
      <div className="px-4 pb-4 empty:hidden">
        <PWAInstallButton />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF9FC] text-slate-800 flex">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-[#EAE6F0] z-30">
        {sidebarContent}
      </aside>

      {/* Mobile & Tablet Slide-Out Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs"
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl z-10"
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Workspace */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Frosted Pastel Glass Top Bar */}
        <header className="sticky top-0 z-30 h-14 luxury-glass border-b border-[#EAE6F0] px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden h-9 w-9 -ml-1 flex items-center justify-center rounded-xl text-slate-700 hover:bg-[#FFF1F3]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden flex items-center gap-2 min-w-0">
              <img
                src="/logo.jpg"
                alt="Sanskar Pre-school and Daycare"
                className="h-8 w-auto object-contain shrink-0"
              />
              {role === 'branch_head' && (
                <span className="text-[11px] font-semibold text-[#C2410C] bg-[#FFF5EE] border border-[#FED3B8] px-2.5 py-0.5 rounded-full truncate">
                  {getBranchName(branchHeadBranchId)}
                </span>
              )}
            </div>

            {/* Desktop Scope Context */}
            <div className="hidden lg:flex items-center gap-2.5 text-xs text-slate-500">
              <span className="font-semibold text-slate-900 text-[13px]">
                {allowedNav.find((n) => n.id === activeSection)?.label || 'Home'}
              </span>
              {role === 'branch_head' && (
                <span className="inline-flex items-center rounded-full bg-[#FFF5EE] border border-[#FED3B8] px-3 py-0.5 text-[11px] font-semibold text-[#C2410C]">
                  {getBranchName(branchHeadBranchId)}
                </span>
              )}
              {(role === 'teacher' || (role === 'branch_head' && hasRole('teacher'))) && (
                <span className="inline-flex items-center rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-0.5 text-[11px] font-semibold text-[#047857]">
                  {role === 'branch_head'
                    ? `Class Teacher: ${teacherScope.className} · ${teacherScope.divisionName}`
                    : `${teacherScope.className} · ${teacherScope.divisionName} (${teacherScope.teacherName})`}
                </span>
              )}
            </div>
          </div>

          <TempRoleSwitcher />
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-24 lg:pb-10">
          {error ? (
            <div className="luxury-card rounded-3xl p-6 max-w-lg mx-auto my-8 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[#FFF1F3] text-[#BE123C] flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-slate-900">Unable to Load School Data</h2>
              <p className="text-xs text-slate-600">{error}</p>
              <button type="button" onClick={refreshData} className={primaryButtonClassName}>
                Try Again
              </button>
            </div>
          ) : loading ? (
            <LoadingSkeleton />
          ) : (
            <motion.div
              key={`${activeSection}-${role}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {children}
            </motion.div>
          )}
        </main>
      </div>

      {/* Mobile Floating Frosted Quick-Action Bottom Navigation */}
      <nav
        aria-label="Mobile quick actions"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 luxury-glass border-t border-[#EAE6F0] pb-safe"
      >
        <div className="grid grid-cols-4 h-15 px-1">
          {mobileQuickTabs.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-all relative rounded-xl my-1 ${active ? `${item.pastelIconText} font-bold` : 'text-slate-500'
                  }`}
              >
                {active && (
                  <span
                    className={`px-3 py-0.5 rounded-full ${item.pastelIconBg} flex items-center justify-center`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                )}
                {!active && <Icon className="w-5 h-5" />}
                <span className="text-[10px] leading-tight">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Pastel Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            role="status"
            className="fixed bottom-18 lg:bottom-6 right-4 z-50 rounded-2xl bg-white text-slate-800 px-4 py-2.5 text-xs font-semibold shadow-xl border border-[#EAE6F0] flex items-center gap-2.5"
          >
            <span className="w-2.5 h-2.5 rounded-full pastel-ribbon shrink-0" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <OfflineIndicator />
    </div>
  );
};
