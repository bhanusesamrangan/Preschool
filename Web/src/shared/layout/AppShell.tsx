import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Baby,
  BookOpen,
  BookOpenCheck,
  Building2,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  ChevronDown,
  Eye,
  FileCheck2,
  GraduationCap,
  History,
  Home,
  Landmark,
  LayoutGrid,
  Menu,
  QrCode,
  ReceiptIndianRupee,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
  User,
  UserCog,
  UserPlus,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import { NavSection, UserRole } from '../types/erp';
import {
  MobileInstallBanner,
  OfflineIndicator,
  PWAInstallButton,
} from '../components/PWAInstallButton';
import { LoadingSkeleton, primaryButtonClassName } from '../components/SharedUI';
import { StaffLocationGateModal } from '../components/StaffLocationGateModal';
import {
  checkGeoPermissionState,
  detectMobilePlatform,
  GeoPermissionState,
  GeoRequestError,
  getLocationSettingsHelp,
  requestCurrentCoords,
  subscribeGeoPermission,
  verifyLocationAccessible,
} from '../utils/locationPermission';
import { LoginScreen, ProfileMenu } from './ProfileMenu';
import { NotificationMenu } from './NotificationMenu';
import { BranchScopeControl, SessionScopeControl, ViewAsRoleToggle } from './TempRoleSwitcher';
import { UniversalSearch } from './UniversalSearch';

type NavGroup = 'overview' | 'setup' | 'daycare' | 'daily' | 'operations';

interface NavItem {
  id: NavSection;
  group: NavGroup;
  parentMenu?: 'students';
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  roles: UserRole[];
  pastelActive: string;
  pastelIconBg: string;
  pastelIconText: string;
  androidGradient: string;
  androidShadow: string;
}

const NAV_GROUPS: { key: NavGroup; label?: string }[] = [
  { key: 'overview' },
  { key: 'setup', label: 'School Setup' },
  { key: 'daycare' },
  { key: 'daily', label: 'Academic & School' },
  { key: 'operations', label: 'Operations' },
];

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    group: 'overview',
    label: 'Home',
    shortLabel: 'Home',
    icon: Home,
    roles: ['super_admin', 'owner', 'admin', 'principal', 'vice_principal', 'branch_head', 'teacher', 'parent'],
    pastelActive: 'bg-[#FFF1F3] text-[#9F1239] border-[#FECDD6]',
    pastelIconBg: 'bg-[#FFE4E8]',
    pastelIconText: 'text-[#BE123C]',
    androidGradient: 'from-[#FB7185] to-[#E11D48]',
    androidShadow: 'shadow-rose-200/80',
  },
  {
    id: 'sessions',
    group: 'setup',
    label: 'Academic Sessions',
    shortLabel: 'Sessions',
    icon: CalendarDays,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal'],
    pastelActive: 'bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE]',
    pastelIconBg: 'bg-[#EDE9FE]',
    pastelIconText: 'text-[#6D28D9]',
    androidGradient: 'from-[#A78BFA] to-[#6D28D9]',
    androidShadow: 'shadow-violet-200/80',
  },
  {
    id: 'branches',
    group: 'setup',
    label: 'Branches',
    shortLabel: 'Branches',
    icon: Building2,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal'],
    pastelActive: 'bg-[#FFF5EE] text-[#9A3412] border-[#FED3B8]',
    pastelIconBg: 'bg-[#FFE8D9]',
    pastelIconText: 'text-[#C2410C]',
    androidGradient: 'from-[#FB923C] to-[#EA580C]',
    androidShadow: 'shadow-orange-200/80',
  },
  {
    id: 'classes',
    group: 'setup',
    label: 'Classes & Divisions',
    shortLabel: 'Classes',
    icon: GraduationCap,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal'],
    pastelActive: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
    pastelIconBg: 'bg-[#DBEAFE]',
    pastelIconText: 'text-[#1D4ED8]',
    androidGradient: 'from-[#60A5FA] to-[#2563EB]',
    androidShadow: 'shadow-blue-200/80',
  },
  {
    id: 'subjects',
    group: 'setup',
    label: 'Subjects',
    shortLabel: 'Subjects',
    icon: BookOpen,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal'],
    pastelActive: 'bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE]',
    pastelIconBg: 'bg-[#EDE9FE]',
    pastelIconText: 'text-[#6D28D9]',
    androidGradient: 'from-[#A78BFA] to-[#6D28D9]',
    androidShadow: 'shadow-violet-200/80',
  },
  {
    id: 'fee-setup',
    group: 'setup',
    label: 'Fee Management',
    shortLabel: 'Fee Setup',
    icon: ReceiptIndianRupee,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal'],
    pastelActive: 'bg-[#FEF9E7] text-[#92400E] border-[#FDE68A]',
    pastelIconBg: 'bg-[#FEF0C7]',
    pastelIconText: 'text-[#B45309]',
    androidGradient: 'from-[#FBBF24] to-[#D97706]',
    androidShadow: 'shadow-amber-200/80',
  },
  {
    id: 'document-setup',
    group: 'setup',
    label: 'Documents',
    shortLabel: 'Docs',
    icon: FileCheck2,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal'],
    pastelActive: 'bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE]',
    pastelIconBg: 'bg-[#EDE9FE]',
    pastelIconText: 'text-[#6D28D9]',
    androidGradient: 'from-[#A78BFA] to-[#6D28D9]',
    androidShadow: 'shadow-violet-200/80',
  },
  {
    id: 'owner-profile',
    group: 'setup',
    label: 'Owner Profile & View',
    shortLabel: 'Owner',
    icon: ShieldCheck,
    roles: ['super_admin'],
    pastelActive: 'bg-[#FFF1F3] text-[#9F1239] border-[#FECDD6]',
    pastelIconBg: 'bg-[#FFE4E8]',
    pastelIconText: 'text-[#BE123C]',
    androidGradient: 'from-[#FB7185] to-[#E11D48]',
    androidShadow: 'shadow-rose-200/80',
  },
  {
    id: 'staff',
    group: 'setup',
    label: 'Staff & Roles',
    shortLabel: 'Staff',
    icon: UserCog,
    roles: ['super_admin', 'owner', 'admin', 'principal', 'vice_principal'],
    pastelActive: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
    pastelIconBg: 'bg-[#D1FAE5]',
    pastelIconText: 'text-[#047857]',
    androidGradient: 'from-[#34D399] to-[#059669]',
    androidShadow: 'shadow-emerald-200/80',
  },
  {
    id: 'attendance-setup',
    group: 'setup',
    label: 'Staff Attendance',
    shortLabel: 'Staff Att.',
    icon: QrCode,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal'],
    pastelActive: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
    pastelIconBg: 'bg-[#DCFCE7]',
    pastelIconText: 'text-[#15803D]',
    androidGradient: 'from-[#4ADE80] to-[#16A34A]',
    androidShadow: 'shadow-emerald-200/80',
  },
  {
    id: 'daycare',
    group: 'daycare',
    label: 'Daycare',
    shortLabel: 'Daycare',
    icon: Baby,
    roles: ['super_admin', 'owner', 'admin', 'principal', 'vice_principal', 'branch_head', 'parent'],
    pastelActive: 'bg-[#FFF5EE] text-[#9A3412] border-[#FED3B8]',
    pastelIconBg: 'bg-[#FFE8D9]',
    pastelIconText: 'text-[#C2410C]',
    androidGradient: 'from-[#FB923C] to-[#EA580C]',
    androidShadow: 'shadow-orange-200/80',
  },
  {
    id: 'admissions',
    group: 'daily',
    label: 'Enquiries & Admissions',
    shortLabel: 'Admissions',
    icon: UserPlus,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal', 'branch_head'],
    pastelActive: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
    pastelIconBg: 'bg-[#DBEAFE]',
    pastelIconText: 'text-[#1D4ED8]',
    androidGradient: 'from-[#60A5FA] to-[#2563EB]',
    androidShadow: 'shadow-blue-200/80',
  },
  {
    id: 'students',
    group: 'daily',
    label: 'Students',
    shortLabel: 'Students',
    icon: UsersRound,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal', 'branch_head', 'teacher'],
    pastelActive: 'bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE]',
    pastelIconBg: 'bg-[#EDE9FE]',
    pastelIconText: 'text-[#6D28D9]',
    androidGradient: 'from-[#A78BFA] to-[#6D28D9]',
    androidShadow: 'shadow-violet-200/80',
  },
  {
    id: 'student-profile',
    group: 'daily',
    parentMenu: 'students',
    label: 'Profile',
    shortLabel: 'Profile',
    icon: User,
    roles: ['parent'],
    pastelActive: 'bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE]',
    pastelIconBg: 'bg-[#EDE9FE]',
    pastelIconText: 'text-[#6D28D9]',
    androidGradient: 'from-[#A78BFA] to-[#6D28D9]',
    androidShadow: 'shadow-violet-200/80',
  },
  {
    id: 'attendance',
    group: 'daily',
    parentMenu: 'students',
    label: 'Attendance',
    shortLabel: 'Attend',
    icon: CalendarCheck2,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal', 'branch_head', 'teacher', 'parent'],
    pastelActive: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
    pastelIconBg: 'bg-[#D1FAE5]',
    pastelIconText: 'text-[#047857]',
    androidGradient: 'from-[#34D399] to-[#059669]',
    androidShadow: 'shadow-emerald-200/80',
  },
  {
    id: 'fees',
    group: 'daily',
    parentMenu: 'students',
    label: 'Fees & Receipts',
    shortLabel: 'Fees',
    icon: ReceiptIndianRupee,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal', 'branch_head', 'parent'],
    pastelActive: 'bg-[#FEF9E7] text-[#92400E] border-[#FDE68A]',
    pastelIconBg: 'bg-[#FEF0C7]',
    pastelIconText: 'text-[#B45309]',
    androidGradient: 'from-[#FBBF24] to-[#D97706]',
    androidShadow: 'shadow-amber-200/80',
  },
  {
    id: 'diary',
    group: 'daily',
    label: 'Study Note',
    shortLabel: 'Study Note',
    icon: BookOpenCheck,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal', 'branch_head', 'teacher', 'parent'],
    pastelActive: 'bg-[#FFF1F3] text-[#9F1239] border-[#FECDD6]',
    pastelIconBg: 'bg-[#FFE4E8]',
    pastelIconText: 'text-[#BE123C]',
    androidGradient: 'from-[#FB7185] to-[#E11D48]',
    androidShadow: 'shadow-rose-200/80',
  },
  {
    id: 'activities-notices',
    group: 'daily',
    label: 'Activities & Notices',
    shortLabel: 'Activities',
    icon: CalendarDays,
    roles: ['super_admin', 'owner', 'admin', 'principal', 'vice_principal', 'branch_head', 'teacher', 'parent'],
    pastelActive: 'bg-[#FFF5EE] text-[#9A3412] border-[#FED3B8]',
    pastelIconBg: 'bg-[#FFE8D9]',
    pastelIconText: 'text-[#C2410C]',
    androidGradient: 'from-[#FB923C] to-[#EA580C]',
    androidShadow: 'shadow-orange-200/80',
  },
  {
    id: 'timetable',
    group: 'daily',
    label: 'Time Table',
    shortLabel: 'Time Table',
    icon: CalendarClock,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal', 'branch_head', 'teacher', 'parent'],
    pastelActive: 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]',
    pastelIconBg: 'bg-[#E0E7FF]',
    pastelIconText: 'text-[#4338CA]',
    androidGradient: 'from-[#818CF8] to-[#4F46E5]',
    androidShadow: 'shadow-indigo-200/80',
  },
  {
    id: 'my-attendance',
    group: 'operations',
    label: 'My Attendance',
    shortLabel: 'My Attend',
    icon: ScanLine,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal', 'branch_head', 'teacher'],
    pastelActive: 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]',
    pastelIconBg: 'bg-[#E0E7FF]',
    pastelIconText: 'text-[#4338CA]',
    androidGradient: 'from-[#818CF8] to-[#4F46E5]',
    androidShadow: 'shadow-indigo-200/80',
  },
  {
    id: 'leaves',
    group: 'operations',
    label: 'Leave Management',
    shortLabel: 'Leaves',
    icon: CalendarOff,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal', 'branch_head', 'teacher'],
    pastelActive: 'bg-[#FFF5EE] text-[#9A3412] border-[#FED3B8]',
    pastelIconBg: 'bg-[#FFE8D9]',
    pastelIconText: 'text-[#C2410C]',
    androidGradient: 'from-[#FB923C] to-[#EA580C]',
    androidShadow: 'shadow-orange-200/80',
  },
  {
    id: 'expenses',
    group: 'operations',
    label: 'Expenses',
    shortLabel: 'Expenses',
    icon: Wallet,
    roles: ['owner'],
    pastelActive: 'bg-[#FFF5EE] text-[#9A3412] border-[#FED3B8]',
    pastelIconBg: 'bg-[#FFE8D9]',
    pastelIconText: 'text-[#C2410C]',
    androidGradient: 'from-[#FB923C] to-[#EA580C]',
    androidShadow: 'shadow-orange-200/80',
  },
  {
    id: 'salary',
    group: 'operations',
    label: 'Salary',
    shortLabel: 'Salary',
    icon: Landmark,
    roles: ['owner'],
    pastelActive: 'bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE]',
    pastelIconBg: 'bg-[#EDE9FE]',
    pastelIconText: 'text-[#6D28D9]',
    androidGradient: 'from-[#A78BFA] to-[#6D28D9]',
    androidShadow: 'shadow-violet-200/80',
  },
  {
    id: 'operations',
    group: 'operations',
    label: 'School Store',
    shortLabel: 'Store',
    icon: Wallet,
    roles: ['super_admin', 'owner', 'admin', 'principal', 'vice_principal', 'branch_head'],
    pastelActive: 'bg-[#FFF5EE] text-[#9A3412] border-[#FED3B8]',
    pastelIconBg: 'bg-[#FFE8D9]',
    pastelIconText: 'text-[#C2410C]',
    androidGradient: 'from-[#FB923C] to-[#EA580C]',
    androidShadow: 'shadow-orange-200/80',
  },
  {
    id: 'store-scanner',
    group: 'operations',
    label: 'Store QR Scanner',
    shortLabel: 'Store QR',
    icon: ScanLine,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal', 'branch_head', 'teacher'],
    pastelActive: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
    pastelIconBg: 'bg-[#D1FAE5]',
    pastelIconText: 'text-[#047857]',
    androidGradient: 'from-[#34D399] to-[#059669]',
    androidShadow: 'shadow-emerald-200/80',
  },
  {
    id: 'audit',
    group: 'operations',
    label: 'Activity History',
    shortLabel: 'History',
    icon: History,
    roles: ['super_admin', 'admin', 'principal', 'vice_principal', 'branch_head'],
    pastelActive: 'bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE]',
    pastelIconBg: 'bg-[#EDE9FE]',
    pastelIconText: 'text-[#6D28D9]',
    androidGradient: 'from-[#A78BFA] to-[#6D28D9]',
    androidShadow: 'shadow-violet-200/80',
  },
];

export const AppShell: React.FC<{
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onNavigateTarget?: (
    section: NavSection,
    detailId?: string | null,
    detailTab?: string | null,
  ) => void;
  onEnterOwnerView?: (targetSection?: NavSection) => void;
  onExitOwnerView?: (targetSection?: NavSection) => void;
  children: React.ReactNode;
}> = ({
  activeSection,
  onSelectSection,
  onNavigateTarget,
  onEnterOwnerView,
  onExitOwnerView,
  children,
}) => {
  const {
    loading,
    error,
    isLoggedOut,
    logout,
    role,
    isSuperAdminViewingOwner,
    branchHeadBranchId,
    canScanStoreQr,
    branches,
    parentStudentId,
    students,
    daycareChildren,
    academicSessions,
    viewingSession,
    globalActiveSession,
    isViewingPreviousSession,
    setSelectedSessionName,
    toastMessage,
    showToast,
    refreshData,
  } = useERP();

  const requiresLocationGate =
    !isLoggedOut && role !== 'super_admin' && role !== 'parent' && role !== 'owner';
  const [geoPermState, setGeoPermState] = useState<GeoPermissionState>('prompt');
  const [locationChecking, setLocationChecking] = useState<boolean>(requiresLocationGate);
  const [locationVerified, setLocationVerified] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locationRequesting, setLocationRequesting] = useState<boolean>(false);

  const runLiveLocationCheck = useCallback(async () => {
    setLocationChecking(true);
    try {
      await verifyLocationAccessible();
      setGeoPermState('granted');
      setLocationVerified(true);
      setLocationError(null);
    } catch (err) {
      setLocationVerified(false);
      if (err instanceof GeoRequestError && err.code === 'PERMISSION_DENIED') {
        setGeoPermState('denied');
      }
      setLocationError(
        err instanceof Error ? err.message : 'Unable to access device location.',
      );
    } finally {
      setLocationChecking(false);
    }
  }, []);

  useEffect(() => {
    if (!requiresLocationGate) {
      setLocationChecking(false);
      setLocationVerified(true);
      setLocationError(null);
      return;
    }

    let active = true;
    setLocationVerified(false);
    setLocationChecking(true);

    const unsubscribe = subscribeGeoPermission((state) => {
      if (!active) return;
      setGeoPermState(state);
      if (state === 'denied') {
        setLocationVerified(false);
        setLocationChecking(false);
        setLocationError(getLocationSettingsHelp(detectMobilePlatform()));
        return;
      }
      if (state === 'prompt') {
        setLocationVerified(false);
        setLocationChecking(false);
        setLocationError(null);
        return;
      }
      void runLiveLocationCheck();
    });

    const handleResumeCheck = () => {
      if (document.visibilityState !== 'visible') return;
      void checkGeoPermissionState().then((latestPerm) => {
        if (!active) return;
        setGeoPermState(latestPerm);
        if (latestPerm === 'granted') {
          void runLiveLocationCheck();
        } else if (latestPerm === 'denied') {
          setLocationVerified(false);
          setLocationChecking(false);
          setLocationError(getLocationSettingsHelp(detectMobilePlatform()));
        }
      });
    };
    window.addEventListener('focus', handleResumeCheck);
    document.addEventListener('visibilitychange', handleResumeCheck);

    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('focus', handleResumeCheck);
      document.removeEventListener('visibilitychange', handleResumeCheck);
    };
  }, [requiresLocationGate, runLiveLocationCheck]);

  const handleRetryLocationGate = async () => {
    if (locationRequesting) return;
    setLocationError(null);
    setLocationRequesting(true);
    try {
      await requestCurrentCoords();
      setGeoPermState('granted');
      setLocationVerified(true);
      setLocationError(null);
      showToast('Location access verified');
    } catch (err) {
      setLocationVerified(false);
      if (err instanceof GeoRequestError && err.code === 'PERMISSION_DENIED') {
        setGeoPermState('denied');
      }
      setLocationError(
        err instanceof Error ? err.message : 'Unable to access device location.',
      );
    } finally {
      setLocationRequesting(false);
    }
  };

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(() =>
    ['sessions', 'branches', 'classes', 'subjects', 'fee-setup', 'document-setup', 'attendance-setup', 'staff'].includes(
      activeSection,
    ),
  );
  const [studentsOpen, setStudentsOpen] = useState(() =>
    ['students', 'attendance', 'fees'].includes(activeSection),
  );

  useEffect(() => {
    if (
      ['sessions', 'branches', 'classes', 'subjects', 'fee-setup', 'document-setup', 'attendance-setup', 'staff'].includes(
        activeSection,
      )
    ) {
      setSetupOpen(true);
    }
    if (['students', 'attendance', 'fees'].includes(activeSection)) {
      setStudentsOpen(true);
    }
  }, [activeSection]);

  const branchHeadDaycareAllowed = useMemo(() => {
    if (role !== 'branch_head') return true;
    const branch = branches.find((b) => b.id === branchHeadBranchId);
    return Boolean(branch?.daycareAvailable);
  }, [role, branches, branchHeadBranchId]);

  const isDaycareOnlyParent = useMemo(
    () =>
      role === 'parent' &&
      !students.some(
        (s) => s.id === parentStudentId || s.promotedFromStudentId === parentStudentId,
      ) &&
      daycareChildren.some((d) => d.id === parentStudentId),
    [role, students, daycareChildren, parentStudentId],
  );

  const allowedNav = useMemo(
    () =>
      NAV_ITEMS.filter((item) => {
        if (!item.roles.includes(role)) return false;
        if (item.id === 'daycare' && !branchHeadDaycareAllowed) return false;
        if (item.id === 'store-scanner' && !canScanStoreQr) return false;
        if (isDaycareOnlyParent) {
          return ['dashboard', 'daycare', 'fees', 'notifications'].includes(item.id);
        }
        return true;
      }),
    [role, branchHeadDaycareAllowed, canScanStoreQr, isDaycareOnlyParent],
  );

  useEffect(() => {
    if (loading) return;
    if (activeSection !== 'notifications' && !allowedNav.some((item) => item.id === activeSection)) {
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
    if (role === 'teacher') {
      return allowedNav.slice(0, 4);
    }
    if (role === 'parent') {
      const priority: NavSection[] = isDaycareOnlyParent
        ? ['dashboard', 'daycare', 'fees', 'notifications']
        : ['dashboard', 'student-profile', 'fees', 'diary'];
      return priority
        .map((id) => allowedNav.find((n) => n.id === id))
        .filter((x): x is NavItem => Boolean(x));
    }
    if (role === 'owner') {
      const priority: NavSection[] = ['dashboard', 'daycare', 'staff', 'expenses'];
      return priority
        .map((id) => allowedNav.find((n) => n.id === id))
        .filter((x): x is NavItem => Boolean(x));
    }
    const priority: NavSection[] = ['dashboard', 'attendance', 'fees', 'admissions'];
    return priority
      .map((id) => allowedNav.find((n) => n.id === id))
      .filter((x): x is NavItem => Boolean(x));
  }, [role, allowedNav, isDaycareOnlyParent]);

  const handleSelectNav = (id: NavSection) => {
    onSelectSection(id);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white pt-safe lg:pt-0">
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

      {/* Branch Scope Control inside Mobile Drawer on extra small screens */}
      <div className="sm:hidden px-4 py-3 border-b border-[#EFEBF5] bg-[#FAF9FC]">
        <BranchScopeControl compact />
      </div>

      <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 space-y-2.5">
        {role === 'owner'
          ? (['dashboard', 'daycare', 'staff', 'expenses', 'salary', 'operations', 'activities-notices'] as NavSection[])
              .map((id) => allowedNav.find((item) => item.id === id))
              .filter((x): x is NavItem => Boolean(x))
              .map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                const displayLabel =
                  item.id === 'staff'
                    ? 'Staff'
                    : item.id === 'activities-notices'
                      ? 'Notices'
                      : item.label;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`w-full h-10 flex items-center gap-3 px-3 py-2 rounded-2xl text-[13px] transition-all whitespace-nowrap border ${
                      active
                        ? `${item.pastelActive} font-semibold shadow-2xs`
                        : 'text-slate-600 hover:bg-[#FAF9FC] hover:text-slate-900 border-transparent font-medium'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        active
                          ? `${item.pastelIconBg} ${item.pastelIconText}`
                          : 'bg-[#F4F3F8] text-slate-500'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate">{displayLabel}</span>
                  </button>
                );
              })
          : NAV_GROUPS.map((grp) => {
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

          if (grp.key === 'daily') {
            const hasStudentsNode = items.some((item) => item.id === 'students');
            const studentSubItems = items.filter((item) => item.parentMenu === 'students');
            const topItems = hasStudentsNode
              ? items.filter((item) => item.parentMenu !== 'students')
              : items;

            return (
              <div key={grp.key} className="space-y-1">
                {grp.label && (
                  <p className="px-3 pt-2 pb-1 text-[10.5px] font-semibold text-slate-400">
                    {grp.label}
                  </p>
                )}
                {topItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;

                  if (item.id === 'students' && studentSubItems.length > 0) {
                    const anySubActive = studentSubItems.some((sub) => sub.id === activeSection);
                    const studentRowActive = active || anySubActive;

                    return (
                      <div key={item.id} className="space-y-1">
                        <div
                          className={`w-full h-10 flex items-center justify-between gap-1 rounded-2xl border transition-all ${
                            active
                              ? `${item.pastelActive} font-semibold shadow-2xs`
                              : studentRowActive
                                ? 'bg-[#F5F3FF]/70 text-[#5B21B6] border-[#DDD6FE] font-semibold'
                                : 'text-slate-600 hover:bg-[#FAF9FC] hover:text-slate-900 border-transparent font-medium'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setStudentsOpen(true);
                              handleSelectNav(item.id);
                            }}
                            className="flex-1 h-full flex items-center gap-3 pl-3 pr-1 text-[13px] text-left min-w-0 whitespace-nowrap"
                          >
                            <span
                              className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                studentRowActive
                                  ? `${item.pastelIconBg} ${item.pastelIconText}`
                                  : 'bg-[#F4F3F8] text-slate-500'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </span>
                            <span className="truncate">{item.label}</span>
                          </button>
                          <button
                            type="button"
                            aria-label="Toggle student submenus"
                            aria-expanded={studentsOpen}
                            onClick={() => setStudentsOpen((prev) => !prev)}
                            className="h-8 w-8 mr-1 rounded-xl flex items-center justify-center shrink-0 hover:bg-black/5 transition-colors"
                          >
                            <ChevronDown
                              className={`w-4 h-4 transition-transform duration-200 ${
                                studentsOpen ? 'rotate-180' : ''
                              } ${studentRowActive ? 'text-[#6D28D9]' : 'text-slate-400'}`}
                            />
                          </button>
                        </div>

                        <AnimatePresence initial={false}>
                          {studentsOpen && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.18, ease: 'easeOut' }}
                              className="overflow-hidden"
                            >
                              <div className="pl-2.5 ml-3.5 border-l-2 border-[#EFEBF5] space-y-1 py-1">
                                {studentSubItems.map((sub) => {
                                  const SubIcon = sub.icon;
                                  const subActive = activeSection === sub.id;
                                  return (
                                    <button
                                      key={sub.id}
                                      type="button"
                                      onClick={() => handleSelectNav(sub.id)}
                                      className={`w-full h-9 flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[12.5px] transition-all whitespace-nowrap border ${
                                        subActive
                                          ? `${sub.pastelActive} font-semibold shadow-2xs`
                                          : 'text-slate-600 hover:bg-[#FAF9FC] hover:text-slate-900 border-transparent font-medium'
                                      }`}
                                    >
                                      <span
                                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                                          subActive
                                            ? `${sub.pastelIconBg} ${sub.pastelIconText}`
                                            : 'bg-[#F4F3F8] text-slate-500'
                                        }`}
                                      >
                                        <SubIcon className="w-3.5 h-3.5" />
                                      </span>
                                      <span className="truncate">{sub.label}</span>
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
          }

          return (
            <div
              key={grp.key}
              className={`space-y-1 ${
                grp.key === 'operations' ? 'pt-2 border-t border-[#EFEBF5]' : ''
              }`}
            >
              {grp.label && (
                <p className="px-3 pt-2 pb-1 text-[10.5px] font-semibold text-slate-400">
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

      {/* Bottom Temporary Role Switcher & Install App */}
      <div className="px-3 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] lg:pb-3 border-t border-[#EFEBF5] bg-[#FAF9FC]/70 space-y-2 shrink-0">
        <div className="lg:hidden">
          <SessionScopeControl compact />
        </div>
        <ViewAsRoleToggle />
        <PWAInstallButton />
      </div>
    </div>
  );

  if (isLoggedOut) {
    return <LoginScreen />;
  }

  if (requiresLocationGate && !locationVerified) {
    return (
      <StaffLocationGateModal
        checking={locationChecking}
        permState={geoPermState}
        errorMessage={locationError}
        requesting={locationRequesting}
        onRetry={() => void handleRetryLocationGate()}
        onLogout={logout}
      />
    );
  }

  return (
    <div className="min-h-dvh bg-[#FAF9FC] text-slate-800 flex">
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
        <header className="sticky top-0 z-30 pt-safe luxury-glass border-b border-[#EAE6F0]">
          <div className="h-14 px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden h-10 w-10 -ml-1 flex items-center justify-center rounded-xl text-slate-700 hover:bg-[#FFF1F3] active:scale-95 transition-all"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden flex items-center shrink-0">
              <img
                src="/logo.jpg"
                alt="Sanskar Pre-school and Daycare"
                className="h-8 w-auto object-contain shrink-0"
              />
            </div>

            <UniversalSearch
              allowedNav={allowedNav}
              onNavigate={(sec, detailId) => {
                if (onNavigateTarget) {
                  onNavigateTarget(sec, detailId);
                } else {
                  onSelectSection(sec);
                }
              }}
            />
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <NotificationMenu
              activeSection={activeSection}
              onNavigate={(sec, tab) => {
                if (tab && onNavigateTarget) {
                  onNavigateTarget(sec, null, tab);
                } else {
                  onSelectSection(sec);
                }
              }}
            />
            <div className="hidden sm:block">
              <SessionScopeControl />
            </div>
            <BranchScopeControl />
            <ProfileMenu
              onNavigate={onSelectSection}
              onEnterOwnerView={onEnterOwnerView}
              onExitOwnerView={onExitOwnerView}
            />
          </div>
          </div>
        </header>

        <MobileInstallBanner />

        {/* Main Content Viewport */}
        <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-[calc(88px+env(safe-area-inset-bottom,0px))] lg:pb-10">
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
              key={`${activeSection}-${role}-${viewingSession}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {isSuperAdminViewingOwner && (
                <div className="mb-4 rounded-2xl border border-[#DDD6FE] bg-gradient-to-r from-[#F5F3FF] via-[#FFF1F3] to-[#FFF7ED] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs shadow-2xs">
                  <div className="flex items-center gap-2 text-slate-800">
                    <span className="w-7 h-7 rounded-xl bg-[#6D28D9] text-white flex items-center justify-center shrink-0">
                      <Eye className="w-3.5 h-3.5" />
                    </span>
                    <span>
                      <strong className="text-[#5B21B6]">Viewing as Owner</strong> — Previewing the Owner dashboard, Expenses, Salary Sheets, and monitoring access from your Super Admin session.
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onExitOwnerView?.('owner-profile')}
                      className="px-3 py-1.5 rounded-xl bg-white border border-[#DDD6FE] text-[#5B21B6] font-semibold hover:bg-[#EDE9FE] transition-colors cursor-pointer"
                    >
                      Manage Owner Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => onExitOwnerView?.('dashboard')}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Exit Owner View
                    </button>
                  </div>
                </div>
              )}
              {isViewingPreviousSession &&
                (() => {
                  const viewingObj = academicSessions.find((s) => s.name === viewingSession);
                  const activeObj = academicSessions.find((s) => s.name === globalActiveSession);
                  const isUpcoming = Boolean(
                    viewingObj &&
                      activeObj &&
                      viewingObj.startDate > activeObj.startDate,
                  );
                  return (
                    <div
                      className={`mb-4 rounded-2xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                        isUpcoming
                          ? 'border-sky-200 bg-sky-50/90 text-sky-900'
                          : 'border-amber-200 bg-amber-50/90 text-amber-900'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {isUpcoming ? (
                          <CalendarDays className="w-4 h-4 text-sky-700 shrink-0" />
                        ) : (
                          <History className="w-4 h-4 text-amber-700 shrink-0" />
                        )}
                        <span>
                          {isUpcoming ? (
                            <>
                              <strong>Viewing Upcoming Session ({viewingSession})</strong> — New session preview with carried-forward setup &amp; blank academic records.
                            </>
                          ) : (
                            <>
                              <strong>Viewing Previous Session ({viewingSession})</strong> — Showing historical records from {viewingSession}. Previous sessions are read-only for parents &amp; staff.
                            </>
                          )}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedSessionName('')}
                        className={`px-3 py-1 rounded-xl bg-white border font-semibold transition-colors ${
                          isUpcoming
                            ? 'border-sky-300 text-sky-900 hover:bg-sky-100'
                            : 'border-amber-300 text-amber-900 hover:bg-amber-100'
                        }`}
                      >
                        Return to {globalActiveSession}
                      </button>
                    </div>
                  );
                })()}
              {children}
            </motion.div>
          )}
        </main>
      </div>

      {/* Mobile Android / iOS Bottom Navigation Bar */}
      <nav
        aria-label="Mobile quick actions"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-t border-[#EAE6F0] rounded-t-[20px] shadow-[0_-8px_28px_-10px_rgba(109,40,217,0.16)] pb-safe"
      >
        <div className="flex items-stretch justify-around h-[64px] px-2">
          {mobileQuickTabs.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id && !drawerOpen;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSelectNav(item.id)}
                className="flex-1 min-w-0 flex flex-col items-center justify-center gap-1 min-h-[48px] active:scale-95 transition-transform"
              >
                <span className="relative w-12 sm:w-14 h-8 rounded-full flex items-center justify-center">
                  {active && (
                    <motion.span
                      layoutId="android-bottom-nav-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                      className={`absolute inset-0 rounded-full bg-gradient-to-br ${item.androidGradient} shadow-md ${item.androidShadow}`}
                    />
                  )}
                  <Icon
                    strokeWidth={active ? 2.4 : 1.85}
                    className={`relative z-10 w-[19px] h-[19px] transition-all ${
                      active ? 'text-white scale-105' : 'text-slate-400'
                    }`}
                  />
                </span>
                <span
                  className={`max-w-full truncate px-0.5 text-[10px] sm:text-[10.5px] leading-none tracking-tight transition-colors ${
                    active ? `${item.pastelIconText} font-bold` : 'text-slate-500 font-medium'
                  }`}
                >
                  {item.shortLabel}
                </span>
              </button>
            );
          })}

          {allowedNav.length > mobileQuickTabs.length && (() => {
            const moreActive =
              drawerOpen || !mobileQuickTabs.some((t) => t.id === activeSection);
            return (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="More app sections"
                className="flex-1 min-w-0 flex flex-col items-center justify-center gap-1 min-h-[48px] active:scale-95 transition-transform"
              >
                <span className="relative w-12 sm:w-14 h-8 rounded-full flex items-center justify-center">
                  {moreActive && (
                    <motion.span
                      layoutId="android-bottom-nav-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-gradient-to-br from-[#A78BFA] to-[#6D28D9] shadow-md shadow-violet-200/80"
                    />
                  )}
                  <LayoutGrid
                    strokeWidth={moreActive ? 2.4 : 1.85}
                    className={`relative z-10 w-[19px] h-[19px] transition-all ${
                      moreActive ? 'text-white scale-105' : 'text-slate-400'
                    }`}
                  />
                </span>
                <span
                  className={`max-w-full truncate px-0.5 text-[10px] sm:text-[10.5px] leading-none tracking-tight transition-colors ${
                    moreActive ? 'text-[#6D28D9] font-bold' : 'text-slate-500 font-medium'
                  }`}
                >
                  More
                </span>
              </button>
            );
          })()}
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
            className="fixed bottom-[calc(78px+env(safe-area-inset-bottom,0px))] lg:bottom-6 left-4 right-4 sm:left-auto sm:right-4 z-50 rounded-2xl bg-white text-slate-800 px-4 py-2.5 text-xs font-semibold shadow-xl border border-[#EAE6F0] flex items-center justify-center sm:justify-start gap-2.5"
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
