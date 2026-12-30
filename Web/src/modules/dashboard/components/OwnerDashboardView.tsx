import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowRight,
  Baby,
  Bell,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  Landmark,
  Package,
  ReceiptIndianRupee,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  UserCheck,
  UserPlus,
  UsersRound,
  Wallet,
} from 'lucide-react';
import {apiDownloadBlob, apiRequest} from '../../../shared/api/client';
import {useERP} from '../../../shared/context/ERPContext';
import {
  CLASS_NAMES,
  NavSection,
  SalarySheetSummary,
  StaffLeaveRequestItem,
  StaffMember,
  StoreAuditReport,
} from '../../../shared/types/erp';
import {
  computeDaycareHourlyChargeSnapshot,
  formatINR,
  formatShortDate,
  formatTime12,
  getDistinctClasses,
  resolveStudentFeeSnapshot,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {
  getToneForStatus,
  KpiCard,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

// Clean, standard, easy-to-read chart colors
const COLORS = {
  blue: '#2563EB',
  green: '#059669',
  teal: '#0D9488',
  amber: '#D97706',
  red: '#DC2626',
  indigo: '#4F46E5',
  slate: '#CBD5E1',
  slateDark: '#475569',
  grid: '#E2E8F0',
} as const;

const STORE_CATEGORY_COLORS: Record<string, string> = {
  Uniforms: '#2563EB',
  Books: '#059669',
  Bags: '#D97706',
  'Stationery Kits': '#4F46E5',
};

const COUPON_COLORS: Record<string, string> = {
  Active: '#2563EB',
  Collected: '#059669',
  'Transferred to Fee': '#4F46E5',
  Cancelled: '#64748B',
};

const AXIS_STYLE = {fontSize: 11.5, fill: '#475569'};
const AXIS_SUBTLE = {fontSize: 11, fill: '#64748B'};

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #E2E8F0',
  borderRadius: 12,
  boxShadow: '0 8px 24px -8px rgba(15, 23, 42, 0.14)',
  fontSize: 12,
  color: '#0F172A',
};

function formatCompactINR(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

function shortBranchName(name: string): string {
  return name.replace(/\s+Branch$/i, '').trim() || name;
}

function formatDayLabel(iso: string): string {
  if (!iso || iso.length < 10) return iso;
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {day: '2-digit', month: 'short'});
}

function isBankComplete(s: StaffMember): boolean {
  return Boolean(
    s.bankDetails?.accountHolderName &&
      s.bankDetails?.bankName &&
      s.bankDetails?.accountNumber &&
      s.bankDetails?.ifscCode,
  );
}

interface StaffTodayPunch {
  staffId?: string | null;
  userName: string;
}

function SmallToggle<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly {key: T; label: string}[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="inline-flex items-center rounded-xl bg-[#F4F3F8] border border-[#E5E2EE] p-0.5 gap-0.5 shrink-0">
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => onChange(opt.key)}
            className={`px-2.5 py-1 rounded-lg text-[11px] whitespace-nowrap transition-all cursor-pointer ${
              active
                ? 'bg-white text-slate-900 font-semibold shadow-2xs border border-[#E5E2EE]'
                : 'text-slate-600 font-medium hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

type SectionTone = 'emerald' | 'blue' | 'violet' | 'teal' | 'orange';

const SECTION_THEMES: Record<
  SectionTone,
  {
    wrapper: string;
    topBar: string;
    header: string;
    iconBg: string;
    action: string;
  }
> = {
  emerald: {
    wrapper: 'border-[#A7F3D0] bg-[#F2FBF7]/80',
    topBar: 'bg-[#059669]',
    header: 'border-[#D1FAE5] bg-white/80',
    iconBg: 'bg-[#059669] text-white',
    action: 'text-[#047857] hover:bg-[#ECFDF5] border-[#A7F3D0]',
  },
  blue: {
    wrapper: 'border-[#BFDBFE] bg-[#F4F8FF]/85',
    topBar: 'bg-[#2563EB]',
    header: 'border-[#DBEAFE] bg-white/80',
    iconBg: 'bg-[#2563EB] text-white',
    action: 'text-[#1D4ED8] hover:bg-[#EFF6FF] border-[#BFDBFE]',
  },
  violet: {
    wrapper: 'border-[#DDD6FE] bg-[#F7F4FF]/85',
    topBar: 'bg-[#6D28D9]',
    header: 'border-[#EDE9FE] bg-white/80',
    iconBg: 'bg-[#6D28D9] text-white',
    action: 'text-[#5B21B6] hover:bg-[#F5F3FF] border-[#DDD6FE]',
  },
  teal: {
    wrapper: 'border-[#99F6E4] bg-[#F0FDFA]/85',
    topBar: 'bg-[#0D9488]',
    header: 'border-[#CCFBF1] bg-white/80',
    iconBg: 'bg-[#0D9488] text-white',
    action: 'text-[#0F766E] hover:bg-[#F0FDFA] border-[#99F6E4]',
  },
  orange: {
    wrapper: 'border-[#FED7AA] bg-[#FFF8F1]/85',
    topBar: 'bg-[#EA580C]',
    header: 'border-[#FFEDD5] bg-white/80',
    iconBg: 'bg-[#EA580C] text-white',
    action: 'text-[#C2410C] hover:bg-[#FFF5EE] border-[#FED7AA]',
  },
};

const DashboardSection: React.FC<{
  tone: SectionTone;
  icon: React.ComponentType<{className?: string}>;
  title: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
  children: React.ReactNode;
}> = ({tone, icon: Icon, title, subtitle, actionLabel, onAction, children}) => {
  const theme = SECTION_THEMES[tone];
  return (
    <section
      className={`rounded-3xl border overflow-hidden shadow-[0_6px_24px_-16px_rgba(15,23,42,0.16)] ${theme.wrapper}`}
    >
      <div className={`h-[4px] w-full ${theme.topBar}`} />
      <div
        className={`px-5 py-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${theme.header}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${theme.iconBg}`}
          >
            <Icon className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-slate-900 leading-snug">{title}</h2>
            <p className="text-xs text-slate-600 mt-0.5 leading-snug">{subtitle}</p>
          </div>
        </div>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className={`inline-flex items-center gap-1.5 rounded-xl border bg-white px-3 py-1.5 text-xs font-semibold transition-colors self-start sm:self-center shrink-0 cursor-pointer ${theme.action}`}
          >
            <span>{actionLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div className="p-4 sm:p-5 space-y-5">{children}</div>
    </section>
  );
};

type HighlightStyle =
  | 'neutral'
  | 'emerald-hero'
  | 'emerald-soft'
  | 'blue-hero'
  | 'blue-soft'
  | 'violet-hero'
  | 'violet-soft'
  | 'teal-hero'
  | 'teal-soft'
  | 'orange-hero'
  | 'orange-soft'
  | 'amber-alert'
  | 'rose-alert'
  | 'dark-hero';

const HIGHLIGHT_CARD_MAP: Record<
  HighlightStyle,
  {
    container: string;
    label: string;
    value: string;
    hint: string;
    badge: string;
    track: string;
    fill: string;
  }
> = {
  neutral: {
    container: 'bg-white border-[#E5E2EE]',
    label: 'text-slate-500',
    value: 'text-slate-900',
    hint: 'text-slate-500',
    badge: 'bg-slate-100 text-slate-600',
    track: 'bg-slate-200',
    fill: 'bg-slate-600',
  },
  'emerald-hero': {
    container: 'bg-gradient-to-br from-[#047857] to-[#059669] border-[#047857] shadow-[0_10px_24px_-12px_rgba(4,120,87,0.55)]',
    label: 'text-emerald-100',
    value: 'text-white',
    hint: 'text-emerald-50/90',
    badge: 'bg-white/20 text-white',
    track: 'bg-white/25',
    fill: 'bg-white',
  },
  'emerald-soft': {
    container: 'bg-[#ECFDF5] border-[#6EE7B7]',
    label: 'text-[#065F46]',
    value: 'text-[#047857]',
    hint: 'text-[#065F46]/80',
    badge: 'bg-[#D1FAE5] text-[#065F46]',
    track: 'bg-[#A7F3D0]',
    fill: 'bg-[#059669]',
  },
  'blue-hero': {
    container: 'bg-gradient-to-br from-[#1D4ED8] to-[#2563EB] border-[#1D4ED8] shadow-[0_10px_24px_-12px_rgba(29,78,216,0.55)]',
    label: 'text-blue-100',
    value: 'text-white',
    hint: 'text-blue-50/90',
    badge: 'bg-white/20 text-white',
    track: 'bg-white/25',
    fill: 'bg-white',
  },
  'blue-soft': {
    container: 'bg-[#EFF6FF] border-[#93C5FD]',
    label: 'text-[#1E40AF]',
    value: 'text-[#1D4ED8]',
    hint: 'text-[#1E40AF]/80',
    badge: 'bg-[#DBEAFE] text-[#1E40AF]',
    track: 'bg-[#BFDBFE]',
    fill: 'bg-[#2563EB]',
  },
  'violet-hero': {
    container: 'bg-gradient-to-br from-[#5B21B6] to-[#7C3AED] border-[#5B21B6] shadow-[0_10px_24px_-12px_rgba(91,33,182,0.55)]',
    label: 'text-violet-100',
    value: 'text-white',
    hint: 'text-violet-50/90',
    badge: 'bg-white/20 text-white',
    track: 'bg-white/25',
    fill: 'bg-white',
  },
  'violet-soft': {
    container: 'bg-[#F5F3FF] border-[#C4B5FD]',
    label: 'text-[#5B21B6]',
    value: 'text-[#6D28D9]',
    hint: 'text-[#5B21B6]/80',
    badge: 'bg-[#EDE9FE] text-[#5B21B6]',
    track: 'bg-[#DDD6FE]',
    fill: 'bg-[#6D28D9]',
  },
  'teal-hero': {
    container: 'bg-gradient-to-br from-[#0F766E] to-[#0D9488] border-[#0F766E] shadow-[0_10px_24px_-12px_rgba(15,118,110,0.55)]',
    label: 'text-teal-100',
    value: 'text-white',
    hint: 'text-teal-50/90',
    badge: 'bg-white/20 text-white',
    track: 'bg-white/25',
    fill: 'bg-white',
  },
  'teal-soft': {
    container: 'bg-[#F0FDFA] border-[#5EEAD4]',
    label: 'text-[#115E59]',
    value: 'text-[#0F766E]',
    hint: 'text-[#115E59]/80',
    badge: 'bg-[#CCFBF1] text-[#115E59]',
    track: 'bg-[#99F6E4]',
    fill: 'bg-[#0D9488]',
  },
  'orange-hero': {
    container: 'bg-gradient-to-br from-[#C2410C] to-[#EA580C] border-[#C2410C] shadow-[0_10px_24px_-12px_rgba(194,65,12,0.55)]',
    label: 'text-orange-100',
    value: 'text-white',
    hint: 'text-orange-50/90',
    badge: 'bg-white/20 text-white',
    track: 'bg-white/25',
    fill: 'bg-white',
  },
  'orange-soft': {
    container: 'bg-[#FFF7ED] border-[#FDBA74]',
    label: 'text-[#9A3412]',
    value: 'text-[#C2410C]',
    hint: 'text-[#9A3412]/80',
    badge: 'bg-[#FFEDD5] text-[#9A3412]',
    track: 'bg-[#FED7AA]',
    fill: 'bg-[#EA580C]',
  },
  'amber-alert': {
    container: 'bg-[#FFFBEB] border-[#F59E0B] ring-1 ring-[#FDE68A]',
    label: 'text-[#92400E]',
    value: 'text-[#B45309]',
    hint: 'text-[#92400E]/85',
    badge: 'bg-[#FDE68A] text-[#78350F]',
    track: 'bg-[#FDE68A]',
    fill: 'bg-[#D97706]',
  },
  'rose-alert': {
    container: 'bg-gradient-to-br from-[#9F1239] to-[#BE123C] border-[#9F1239] shadow-[0_10px_24px_-12px_rgba(159,18,57,0.5)]',
    label: 'text-rose-100',
    value: 'text-white',
    hint: 'text-rose-50/90',
    badge: 'bg-white/20 text-white',
    track: 'bg-white/25',
    fill: 'bg-white',
  },
  'dark-hero': {
    container: 'bg-gradient-to-br from-[#0F172A] to-[#1E293B] border-[#0F172A] shadow-[0_10px_24px_-12px_rgba(15,23,42,0.55)]',
    label: 'text-slate-300',
    value: 'text-white',
    hint: 'text-slate-300/90',
    badge: 'bg-white/15 text-white',
    track: 'bg-white/20',
    fill: 'bg-emerald-400',
  },
};

const MiniStatCard: React.FC<{
  label: string;
  value: string | number;
  hint: string;
  highlight?: HighlightStyle;
  tag?: string;
  progress?: number;
}> = ({label, value, hint, highlight = 'neutral', tag, progress}) => {
  const st = HIGHLIGHT_CARD_MAP[highlight];
  const isHero = highlight.endsWith('-hero') || highlight === 'rose-alert';
  return (
    <div className={`rounded-2xl border px-4 py-3.5 transition-all ${st.container} ${isHero ? '' : 'shadow-2xs'}`}>
      <div className="flex items-start justify-between gap-2">
        <p className={`text-[11px] font-semibold leading-tight ${st.label}`}>{label}</p>
        {tag && (
          <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-semibold uppercase tracking-wide shrink-0 ${st.badge}`}>
            {tag}
          </span>
        )}
      </div>
      <p className={`mt-1.5 ${isHero ? 'text-xl sm:text-[22px]' : 'text-lg'} font-bold tabular-nums tracking-tight ${st.value}`}>
        {value}
      </p>
      {typeof progress === 'number' && (
        <div className={`mt-2 h-1.5 w-full rounded-full overflow-hidden ${st.track}`}>
          <div
            className={`h-full rounded-full transition-all duration-300 ${st.fill}`}
            style={{width: `${Math.max(0, Math.min(100, progress))}%`}}
          />
        </div>
      )}
      <p className={`mt-1.5 text-[11px] truncate ${st.hint}`}>{hint}</p>
    </div>
  );
};

const HierarchyLabel: React.FC<{
  label: string;
  tone?: 'primary' | 'attention' | 'neutral';
}> = ({label, tone = 'neutral'}) => {
  const cls =
    tone === 'primary'
      ? 'bg-slate-900 text-white'
      : tone === 'attention'
        ? 'bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D]'
        : 'bg-slate-100 text-slate-600 border border-slate-200';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${cls}`}>
      {label}
    </span>
  );
};

const EmptyBox: React.FC<{text: string}> = ({text}) => (
  <div className="h-[220px] flex items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 text-center text-xs text-slate-500">
    {text}
  </div>
);

export const OwnerDashboardView: React.FC<{onNavigate: (section: NavSection) => void}> = ({
  onNavigate,
}) => {
  const {
    profile,
    selectedBranchId,
    viewingSession,
    academicSessions,
    branches,
    divisions,
    students,
    attendance,
    feeHeads,
    feeStructures,
    transactions,
    expenses,
    enquiries,
    staff,
    inventory,
    storeCoupons,
    storePurchases,
    couponTransferRequests,
    daycareChildren,
    daycarePayments,
    daycareAttendance,
    circulars,
    refreshData,
    getBranchName,
  } = useERP();

  // Extra Owner-accessible live data (leaves, salary sheets, today's staff punches)
  const [leaveRequests, setLeaveRequests] = useState<StaffLeaveRequestItem[]>([]);
  const [salarySheets, setSalarySheets] = useState<SalarySheetSummary[]>([]);
  const [todayStaffLogs, setTodayStaffLogs] = useState<StaffTodayPunch[]>([]);
  const [storeAudits, setStoreAudits] = useState<StoreAuditReport[]>([]);
  const [downloadingAuditId, setDownloadingAuditId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const loadOwnerExtras = useCallback(async () => {
    setSyncing(true);
    try {
      const qs =
        selectedBranchId && selectedBranchId !== 'ALL'
          ? `?branchId=${encodeURIComponent(selectedBranchId)}`
          : '';
      const [leavesRes, sheetsRes, attRes, auditsRes] = await Promise.allSettled([
        apiRequest<{requests: StaffLeaveRequestItem[]}>('/operations/leaves'),
        apiRequest<SalarySheetSummary[]>('/operations/salary-sheets'),
        apiRequest<{today: string; records: StaffTodayPunch[]}>(`/attendance/staff/today${qs}`),
        apiRequest<StoreAuditReport[]>(`/operations/store-audits${qs}`),
      ]);
      if (leavesRes.status === 'fulfilled') setLeaveRequests(leavesRes.value.requests || []);
      if (sheetsRes.status === 'fulfilled') setSalarySheets(sheetsRes.value || []);
      if (attRes.status === 'fulfilled') setTodayStaffLogs(attRes.value.records || []);
      if (auditsRes.status === 'fulfilled') setStoreAudits(Array.isArray(auditsRes.value) ? auditsRes.value : []);
    } finally {
      setSyncing(false);
    }
  }, [selectedBranchId]);

  const openStoreAuditsTab = () => {
    try {
      sessionStorage.setItem('sanskar_store_initial_tab', 'audit');
    } catch {
      // Ignore storage errors
    }
    onNavigate('operations');
  };

  const handleDownloadAuditPdf = async (report: StoreAuditReport, e: React.MouseEvent) => {
    e.stopPropagation();
    if (downloadingAuditId) return;
    setDownloadingAuditId(report.id);
    try {
      const safeName = report.auditNo.replace(/[^a-zA-Z0-9_-]/g, '_');
      await apiDownloadBlob(
        `/operations/store-audits/${encodeURIComponent(report.id)}/pdf`,
        `Store_Audit_${safeName}.pdf`,
      );
    } finally {
      setDownloadingAuditId(null);
    }
  };

  useEffect(() => {
    void loadOwnerExtras();
  }, [loadOwnerExtras]);

  // Simple view toggles
  const [financeChartMode, setFinanceChartMode] = useState<'branch' | 'date'>('branch');
  const [financeListTab, setFinanceListTab] = useState<'fees' | 'expenses'>('fees');
  const [staffChartMode, setStaffChartMode] = useState<'attendance' | 'salary'>('attendance');
  const [staffListTab, setStaffListTab] = useState<'leaves' | 'bank'>('leaves');
  const [daycareRightTab, setDaycareRightTab] = useState<'branches' | 'today'>('branches');
  const [storeChartMode, setStoreChartMode] = useState<'category' | 'coupons'>('category');
  const [storeRightTab, setStoreRightTab] = useState<'stock' | 'collections' | 'audits'>('stock');

  const isAll = selectedBranchId === 'ALL';
  const matchBranch = useCallback(
    (id?: string | null) => isAll || id === selectedBranchId,
    [isAll, selectedBranchId],
  );
  const matchBranchOrCommon = useCallback(
    (id?: string | null, isCommon?: boolean) =>
      isAll || Boolean(isCommon || id === 'COMMON') || id === selectedBranchId,
    [isAll, selectedBranchId],
  );

  const studentNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students) map.set(s.id, s.name);
    return map;
  }, [students]);

  const data = useMemo(() => {
    const activeFeeHeads = feeHeads.filter((h) => h.isActive);
    const visibleBranches = branches.filter((b) => matchBranch(b.id));

    // Merge live staff punch-ins with daily status
    const punchIds = new Set<string>();
    const punchNames = new Set<string>();
    for (const log of todayStaffLogs) {
      if (log.staffId) punchIds.add(log.staffId);
      if (log.userName) punchNames.add(log.userName.trim().toLowerCase());
    }
    const getStaffStatus = (s: StaffMember) =>
      punchIds.has(s.id) || punchNames.has(s.name.trim().toLowerCase()) ? 'Present' : s.todayStatus;

    // 1. SCHOOL DATA (separate from Daycare!)
    const scopedStudents = students.filter((s) => s.status === 'Active' && matchBranch(s.branchId));
    const scopedTransactions = transactions.filter(
      (t) => t.status !== 'Cancelled' && matchBranch(t.branchId),
    );
    const pendingCancelTxs = transactions.filter(
      (t) => t.status === 'Pending Cancellation' && matchBranch(t.branchId),
    );
    const scopedExpenses = expenses.filter(
      (e) => e.approvalStatus !== 'Rejected' && matchBranchOrCommon(e.branchId, e.isCommon),
    );
    const pendingExpenses = scopedExpenses.filter(
      (e) => e.approvalStatus === 'Pending Super Admin Approval',
    );
    const scopedEnquiries = enquiries.filter((e) => matchBranch(e.branchId));
    const todayStuAtt = attendance.filter((a) => a.date === TODAY_ISO && matchBranch(a.branchId));
    const absentStuIds = new Set(
      todayStuAtt.filter((a) => a.status === 'Absent').map((a) => a.studentId),
    );

    const studentSnaps = scopedStudents.map((s) => ({
      student: s,
      ...resolveStudentFeeSnapshot(
        s,
        feeStructures,
        activeFeeHeads,
        academicSessions,
        branches,
        transactions,
      ),
      presentToday: !absentStuIds.has(s.id),
    }));

    const schoolPresentToday = studentSnaps.filter((s) => s.presentToday).length;
    const schoolAttPct = scopedStudents.length
      ? Math.round((schoolPresentToday / scopedStudents.length) * 100)
      : 0;
    const schoolFeesExpected = studentSnaps.reduce((sum, s) => sum + s.netFee, 0);
    const schoolFeesCollected = scopedTransactions.reduce((sum, t) => sum + t.amount, 0);
    const schoolFeesPending = studentSnaps.reduce((sum, s) => sum + s.balance, 0);
    const schoolFeesPaidPct = schoolFeesExpected
      ? Math.min(100, Math.round((schoolFeesCollected / schoolFeesExpected) * 100))
      : 0;
    const schoolExpensesTotal = scopedExpenses.reduce((sum, e) => sum + e.amount, 0);
    const commonExpensesTotal = scopedExpenses
      .filter((e) => e.isCommon || e.branchId === 'COMMON')
      .reduce((sum, e) => sum + e.amount, 0);
    const schoolBalanceLeft = schoolFeesCollected - schoolExpensesTotal;

    // School finance chart by date (never mixed with Daycare!)
    const dateMap = new Map<string, {key: string; name: string; fees: number; expenses: number}>();
    const touchDate = (iso: string) => {
      const k = (iso || TODAY_ISO).slice(0, 10);
      if (!dateMap.has(k)) {
        dateMap.set(k, {key: k, name: formatDayLabel(k), fees: 0, expenses: 0});
      }
      return dateMap.get(k)!;
    };
    for (const tx of scopedTransactions) touchDate(tx.date).fees += tx.amount;
    for (const exp of scopedExpenses) touchDate(exp.date).expenses += exp.amount;
    const schoolFinanceByDate = Array.from(dateMap.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-8);

    // Class-wise active student count
    const classList = getDistinctClasses(divisions, selectedBranchId, CLASS_NAMES);
    const classRows = classList.map((cls) => ({
      name: cls,
      students: scopedStudents.filter((s) => s.className === cls).length,
    }));

    // Enquiries (plain English counts)
    const enquiryCounts = {
      new: scopedEnquiries.filter((e) => e.status === 'New').length,
      followUp: scopedEnquiries.filter((e) => e.status === 'Follow-Up').length,
      visits: scopedEnquiries.filter((e) => e.status === 'Tour Scheduled').length,
      admitted: scopedEnquiries.filter((e) => e.status === 'Converted').length,
    };
    const openEnquiriesList = scopedEnquiries
      .filter((e) => e.status === 'New' || e.status === 'Follow-Up' || e.status === 'Tour Scheduled')
      .sort((a, b) => a.followUpDate.localeCompare(b.followUpDate))
      .slice(0, 5);

    // School branch summary table (School data only!)
    const schoolBranchRows = visibleBranches.map((br) => {
      const brStu = studentSnaps.filter((s) => s.student.branchId === br.id);
      const brPres = brStu.filter((s) => s.presentToday).length;
      const brFees = scopedTransactions
        .filter((t) => t.branchId === br.id)
        .reduce((s, t) => s + t.amount, 0);
      const brDue = brStu.reduce((s, x) => s + x.balance, 0);
      const brExp = expenses
        .filter((e) => e.approvalStatus !== 'Rejected' && !e.isCommon && e.branchId === br.id)
        .reduce((s, e) => s + e.amount, 0);
      const brOpenEnq = enquiries.filter(
        (e) =>
          e.branchId === br.id &&
          (e.status === 'New' || e.status === 'Follow-Up' || e.status === 'Tour Scheduled'),
      ).length;

      return {
        branch: br,
        name: shortBranchName(br.name),
        students: brStu.length,
        presentToday: brPres,
        fees: brFees,
        pending: brDue,
        expenses: brExp,
        left: brFees - brExp,
        openEnquiries: brOpenEnq,
      };
    });

    // 2. STAFF DATA (separate from Daycare!)
    const scopedStaff = staff.filter((s) => matchBranch(s.branchId));
    const scopedLeaves = leaveRequests.filter((r) => matchBranch(r.branchId));
    const staffTeaching = scopedStaff.filter((s) => s.staffType !== 'non_teaching').length;
    const staffNonTeaching = scopedStaff.filter((s) => s.staffType === 'non_teaching').length;
    const staffPresentToday = scopedStaff.filter((s) => {
      const st = getStaffStatus(s);
      return st === 'Present' || st === 'Half-Day';
    }).length;
    const staffMonthlySalary = scopedStaff.reduce((s, st) => s + (st.monthlySalary || 0), 0);
    const staffMissingBank = scopedStaff.filter((s) => !isBankComplete(s));
    const pendingLeaves = scopedLeaves.filter((r) => r.status === 'Pending');
    const draftSalarySheets = salarySheets.filter((s) => s.status === 'Draft');
    const doneSalaryTotal = salarySheets
      .filter((s) => s.status === 'Done')
      .reduce((s, sh) => s + sh.totalAmount, 0);

    const staffBranchRows = visibleBranches.map((br) => {
      const brStaff = scopedStaff.filter((s) => s.branchId === br.id);
      const counts = {
        Present: 0,
        'Half-Day': 0,
        'On Leave': 0,
        Absent: 0,
        'Not Marked': 0,
      };
      for (const s of brStaff) {
        const eff = getStaffStatus(s);
        counts[eff] = (counts[eff] || 0) + 1;
      }
      const teachingSal = brStaff
        .filter((s) => s.staffType !== 'non_teaching')
        .reduce((sum, s) => sum + (s.monthlySalary || 0), 0);
      const nonTeachingSal = brStaff
        .filter((s) => s.staffType === 'non_teaching')
        .reduce((sum, s) => sum + (s.monthlySalary || 0), 0);
      return {
        name: shortBranchName(br.name),
        ...counts,
        Teaching: teachingSal,
        'Non-Teaching': nonTeachingSal,
      };
    });

    // 3. DAYCARE DATA (separate from School Fees and Staff!)
    const scopedDcKids = daycareChildren.filter(
      (c) => c.status === 'Active' && matchBranch(c.branchId),
    );
    const scopedDcPayments = daycarePayments.filter((p) => matchBranch(p.branchId));
    const scopedDcAtt = daycareAttendance.filter((a) => matchBranch(a.branchId));
    const dcTodayLogs = scopedDcAtt.filter((a) => a.date === TODAY_ISO);
    const dcPresentToday = dcTodayLogs.filter((l) => l.status === 'Present').length;
    const dcStillInside = dcTodayLogs.filter(
      (l) => l.status === 'Present' && l.inTime && !l.outTime,
    ).length;

    let dcBilled = 0;
    let dcPaidFromKids = 0;
    let dcPending = 0;
    let dcMonthlyCount = 0;
    let dcHourlyCount = 0;
    let dcMonthlyPaid = 0;
    let dcHourlyPaid = 0;
    for (const child of scopedDcKids) {
      if (child.billingType === 'hourly') {
        dcHourlyCount += 1;
        dcHourlyPaid += child.paidAmount;
        const snap = computeDaycareHourlyChargeSnapshot(child, daycareAttendance);
        dcBilled += snap.chargedTillNow;
        dcPaidFromKids += child.paidAmount;
        dcPending += snap.balanceTillNow;
      } else {
        dcMonthlyCount += 1;
        dcMonthlyPaid += child.paidAmount;
        dcBilled += child.totalBilled;
        dcPaidFromKids += child.paidAmount;
        dcPending += Math.max(0, child.totalBilled - child.paidAmount);
      }
    }
    const dcCollected = scopedDcPayments.reduce((s, p) => s + p.amount, 0) || dcPaidFromKids;

    const dcPlanSplit = [
      {name: 'Monthly Plan', value: dcMonthlyCount, amount: dcMonthlyPaid, color: COLORS.teal},
      {name: 'Hourly Plan', value: dcHourlyCount, amount: dcHourlyPaid, color: COLORS.blue},
    ].filter((r) => r.value > 0);

    const dcBranchRows = visibleBranches
      .filter((b) => b.daycareAvailable || scopedDcKids.some((c) => c.branchId === b.id))
      .map((br) => {
        const brKids = scopedDcKids.filter((c) => c.branchId === br.id);
        const brPresent = dcTodayLogs.filter(
          (l) => l.branchId === br.id && l.status === 'Present',
        ).length;
        const brPaid = scopedDcPayments
          .filter((p) => p.branchId === br.id)
          .reduce((s, p) => s + p.amount, 0);
        const brPending = brKids.reduce((sum, c) => {
          if (c.billingType === 'hourly') {
            return sum + computeDaycareHourlyChargeSnapshot(c, daycareAttendance).balanceTillNow;
          }
          return sum + Math.max(0, c.totalBilled - c.paidAmount);
        }, 0);
        return {
          branch: br,
          kids: brKids.length,
          presentToday: brPresent,
          collected: brPaid,
          pending: brPending,
        };
      });

    // 4. SCHOOL STORE DATA
    const scopedInventory = inventory.filter((i) => matchBranchOrCommon(i.branchId, i.isCommon));
    const storeTotalPieces = scopedInventory.reduce((s, i) => s + i.stockQty, 0);
    const storeStockValue = scopedInventory.reduce((s, i) => s + i.stockQty * i.unitPrice, 0);
    const storeLowItems = scopedInventory.filter((i) => i.stockQty <= i.reorderLevel);
    const sortedStoreItems = scopedInventory
      .slice()
      .sort((a, b) => {
        const aLow = a.stockQty <= a.reorderLevel ? 0 : 1;
        const bLow = b.stockQty <= b.reorderLevel ? 0 : 1;
        if (aLow !== bLow) return aLow - bLow;
        return a.stockQty - a.reorderLevel - (b.stockQty - b.reorderLevel);
      });

    const catMap = new Map<string, {name: string; value: number; pieces: number}>();
    for (const item of scopedInventory) {
      const cur = catMap.get(item.category) || {name: item.category, value: 0, pieces: 0};
      cur.value += item.stockQty * item.unitPrice;
      cur.pieces += item.stockQty;
      catMap.set(item.category, cur);
    }
    const storeByCategory = Array.from(catMap.values())
      .sort((a, b) => b.value - a.value)
      .map((r) => ({...r, color: STORE_CATEGORY_COLORS[r.name] || COLORS.slateDark}));

    const scopedCoupons = storeCoupons.filter((c) => matchBranch(c.branchId));
    const couponsActive = scopedCoupons.filter((c) => c.status === 'Active').length;
    const couponsCollected = scopedCoupons.filter((c) => c.status === 'Collected').length;
    const pendingCouponTransfers = couponTransferRequests.filter(
      (r) => r.status === 'Pending' && matchBranch(r.branchId),
    );
    const storeCouponChart = (
      ['Active', 'Collected', 'Transferred to Fee', 'Cancelled'] as const
    ).map((status) => ({
      name: status === 'Transferred to Fee' ? 'Transferred' : status,
      count: scopedCoupons.filter((c) => c.status === status).length,
      color: COUPON_COLORS[status],
    }));

    // Other Collections (extra school store purchases — kept separate from School & Daycare fees!)
    const scopedStorePurchases = storePurchases
      .filter((p) => matchBranch(p.branchId))
      .slice()
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    let otherOnlinePaid = 0;
    let otherCashPaid = 0;
    let otherCashPending = 0;
    let otherPendingCount = 0;
    for (const p of scopedStorePurchases) {
      const isCod = p.paymentMode === 'Cash on Delivery';
      const st = p.paymentStatus || (isCod ? 'Pending Cash' : 'Paid');
      const paidAmt =
        typeof p.paidAmount === 'number'
          ? p.paidAmount
          : st === 'Pending Cash'
            ? 0
            : p.totalAmount;
      const dueAmt =
        typeof p.cashDueAmount === 'number'
          ? p.cashDueAmount
          : Math.max(0, p.totalAmount - paidAmt);
      if (isCod) {
        otherCashPaid += paidAmt;
        otherCashPending += dueAmt;
        if (dueAmt > 0) otherPendingCount += 1;
      } else {
        otherOnlinePaid += paidAmt;
      }
    }

    // Recent lists
    const recentFees = scopedTransactions
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5);
    const recentExpenses = scopedExpenses
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5);
    const recentNotices = circulars
      .filter((c) => c.targetBranchId === 'ALL' || matchBranch(c.targetBranchId))
      .slice()
      .sort((a, b) => b.publishedDate.localeCompare(a.publishedDate))
      .slice(0, 4);

    return {
      school: {
        studentsCount: scopedStudents.length,
        presentToday: schoolPresentToday,
        attPct: schoolAttPct,
        feesExpected: schoolFeesExpected,
        feesCollected: schoolFeesCollected,
        feesPending: schoolFeesPending,
        feesPaidPct: schoolFeesPaidPct,
        expensesTotal: schoolExpensesTotal,
        commonExpensesTotal,
        balanceLeft: schoolBalanceLeft,
        financeByDate: schoolFinanceByDate,
        branchRows: schoolBranchRows,
        classRows,
        enquiryCounts,
        openEnquiriesList,
        recentFees,
        recentExpenses,
        pendingCancelCount: pendingCancelTxs.length,
        pendingExpensesCount: pendingExpenses.length,
      },
      staff: {
        total: scopedStaff.length,
        teaching: staffTeaching,
        nonTeaching: staffNonTeaching,
        presentToday: staffPresentToday,
        monthlySalary: staffMonthlySalary,
        missingBank: staffMissingBank,
        pendingLeaves,
        allLeavesRecent: scopedLeaves.slice(0, 5),
        draftSheetsCount: draftSalarySheets.length,
        doneSalaryTotal,
        branchRows: staffBranchRows,
      },
      daycare: {
        kidsCount: scopedDcKids.length,
        monthlyCount: dcMonthlyCount,
        hourlyCount: dcHourlyCount,
        presentToday: dcPresentToday,
        stillInside: dcStillInside,
        billed: dcBilled,
        collected: dcCollected,
        pending: dcPending,
        receiptsCount: scopedDcPayments.length,
        planSplit: dcPlanSplit,
        branchRows: dcBranchRows,
        todayLogs: dcTodayLogs.slice(0, 6),
      },
      store: {
        itemsCount: scopedInventory.length,
        totalPieces: storeTotalPieces,
        stockValue: storeStockValue,
        lowCount: storeLowItems.length,
        itemsSorted: sortedStoreItems,
        byCategory: storeByCategory,
        couponsActive,
        couponsCollected,
        couponChart: storeCouponChart,
        pendingTransfersCount: pendingCouponTransfers.length,
        otherCollections: {
          paid: otherOnlinePaid + otherCashPaid,
          onlinePaid: otherOnlinePaid,
          cashPaid: otherCashPaid,
          pending: otherCashPending,
          pendingCount: otherPendingCount,
          recent: scopedStorePurchases.slice(0, 8),
        },
      },
      recentNotices,
    };
  }, [
    branches,
    divisions,
    students,
    attendance,
    feeHeads,
    feeStructures,
    transactions,
    expenses,
    enquiries,
    staff,
    inventory,
    storeCoupons,
    storePurchases,
    couponTransferRequests,
    daycareChildren,
    daycarePayments,
    daycareAttendance,
    circulars,
    leaveRequests,
    salarySheets,
    todayStaffLogs,
    academicSessions,
    selectedBranchId,
    matchBranch,
    matchBranchOrCommon,
  ]);

  const handleRefresh = async () => {
    await Promise.all([refreshData(), loadOwnerExtras()]);
  };

  const attentionItems = [
    data.school.pendingExpensesCount > 0 && {
      key: 'exp',
      label: 'Expenses waiting for approval',
      count: data.school.pendingExpensesCount,
      tone: 'peach' as const,
      onClick: () => onNavigate('expenses'),
    },
    data.staff.pendingLeaves.length > 0 && {
      key: 'leaves',
      label: 'Staff leave requests waiting',
      count: data.staff.pendingLeaves.length,
      tone: 'lavender' as const,
      onClick: () => onNavigate('staff'),
    },
    data.staff.draftSheetsCount > 0 && {
      key: 'sheets',
      label: 'Unfinished draft salary sheets',
      count: data.staff.draftSheetsCount,
      tone: 'sky' as const,
      onClick: () => onNavigate('salary'),
    },
    data.store.lowCount > 0 && {
      key: 'stock',
      label: 'Store items running low',
      count: data.store.lowCount,
      tone: 'rose' as const,
      onClick: () => onNavigate('operations'),
    },
    data.staff.missingBank.length > 0 && {
      key: 'bank',
      label: 'Staff missing bank details',
      count: data.staff.missingBank.length,
      tone: 'amber' as const,
      onClick: () => onNavigate('staff'),
    },
    data.school.pendingCancelCount > 0 && {
      key: 'cancel',
      label: 'Fee receipt cancellations to check',
      count: data.school.pendingCancelCount,
      tone: 'rose' as const,
    },
    data.store.pendingTransfersCount > 0 && {
      key: 'coupon',
      label: 'Store coupon transfers waiting',
      count: data.store.pendingTransfersCount,
      tone: 'sky' as const,
      onClick: () => onNavigate('operations'),
    },
    data.store.otherCollections.pendingCount > 0 && {
      key: 'cod-pending',
      label: 'COD store orders waiting for cash',
      count: data.store.otherCollections.pendingCount,
      tone: 'amber' as const,
      onClick: () => onNavigate('operations'),
    },
    storeAudits.filter((a) => a.status === 'Submitted').length > 0 && {
      key: 'store-audits',
      label: 'Store audit reports waiting for review',
      count: storeAudits.filter((a) => a.status === 'Submitted').length,
      tone: 'peach' as const,
      onClick: openStoreAuditsTab,
    },
  ].filter(Boolean) as Array<{
    key: string;
    label: string;
    count: number;
    tone: 'peach' | 'lavender' | 'sky' | 'rose' | 'amber';
    onClick?: () => void;
  }>;

  const schoolChartData = useMemo(
    () =>
      financeChartMode === 'date'
        ? data.school.financeByDate.map((r) => ({
            name: r.name,
            fees: r.fees,
            pending: 0,
            expenses: r.expenses,
          }))
        : data.school.branchRows.map((r) => ({
            name: r.name,
            fees: r.fees,
            pending: r.pending,
            expenses: r.expenses,
          })),
    [financeChartMode, data.school.financeByDate, data.school.branchRows],
  );

  return (
    <div className="space-y-6">
      {/* Simple, Welcoming Hero Banner */}
      <section className="pastel-hero-surface rounded-3xl overflow-hidden">
        <div className="h-[4px] w-full pastel-ribbon" />
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/90 border border-[#FECDD6] px-3 py-1 text-[11px] font-bold tracking-wide text-[#BE123C] mb-2 shadow-2xs">
              <Sparkles className="w-3.5 h-3.5 text-[#FB7185]" />
              <span>Owner Dashboard</span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              {profile?.displayName
                ? `${profile.displayName} — School Summary`
                : 'School Summary & Monitoring'}
            </h1>
            <p className="mt-1 text-xs sm:text-[13px] text-slate-600 font-medium">
              {getBranchName(selectedBranchId)} · Year {viewingSession} ·{' '}
              {formatShortDate(TODAY_ISO)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={syncing}
              className={secondaryButtonClassName}
            >
              <RefreshCw className={`w-4 h-4 text-slate-600 ${syncing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className={secondaryButtonClassName}
            >
              <Wallet className="w-4 h-4 text-[#C2410C]" />
              <span>Expenses</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('salary')}
              className={primaryButtonClassName}
            >
              <Landmark className="w-4 h-4" />
              <span>Salary Sheets</span>
            </button>
          </div>
        </div>
      </section>

      {/* Top 5 Separate Summary Cards (School, Fees, Expenses, Staff, Daycare — never mixed) */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
        <KpiCard
          tone="rose"
          compact
          highlighted
          icon={UsersRound}
          label="School Students"
          value={data.school.studentsCount}
          subtitle={`${data.school.presentToday} present today (${data.school.attPct}%)`}
        />
        <KpiCard
          tone="emerald"
          compact
          highlighted
          icon={ReceiptIndianRupee}
          label="School Fees Collected"
          value={formatCompactINR(data.school.feesCollected)}
          subtitle={`${formatCompactINR(data.school.feesPending)} still pending`}
        />
        <KpiCard
          tone="amber"
          compact
          icon={Wallet}
          label="School Expenses"
          value={formatCompactINR(data.school.expensesTotal)}
          subtitle={
            data.school.balanceLeft >= 0
              ? `${formatCompactINR(data.school.balanceLeft)} left after expenses`
              : `${formatCompactINR(Math.abs(data.school.balanceLeft))} over fees collected`
          }
          onClick={() => onNavigate('expenses')}
        />
        <KpiCard
          tone="lavender"
          compact
          icon={UserCheck}
          label="Staff Members"
          value={data.staff.total}
          subtitle={`${data.staff.presentToday} present · ${data.staff.pendingLeaves.length} leave req.`}
          onClick={() => onNavigate('staff')}
        />
        <KpiCard
          tone="sky"
          compact
          icon={Baby}
          label="Daycare Children"
          value={data.daycare.kidsCount}
          subtitle={`${formatCompactINR(data.daycare.collected)} collected`}
          onClick={() => onNavigate('daycare')}
          className="col-span-2 lg:col-span-1"
        />
      </div>

      {/* ================= 1. SCHOOL FEES & EXPENSES (School ONLY) ================= */}
      <DashboardSection
        tone="emerald"
        icon={ReceiptIndianRupee}
        title="School Fees & Expenses"
        subtitle={`Only preschool fees and school expenses (Daycare is shown separately below) · ${data.school.feesPaidPct}% of expected fees collected`}
        actionLabel="Manage Expenses"
        onAction={() => onNavigate('expenses')}
      >
        {/* Level 1: Highlighted Priority Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MiniStatCard
            label="Fees Collected"
            tag="Key"
            highlight="emerald-hero"
            value={formatINR(data.school.feesCollected)}
            progress={data.school.feesPaidPct}
            hint={`${data.school.feesPaidPct}% of ${formatINR(data.school.feesExpected)} expected`}
          />
          <MiniStatCard
            label="Amount Left After Expenses"
            tag="Net"
            highlight={data.school.balanceLeft >= 0 ? 'dark-hero' : 'rose-alert'}
            value={`${data.school.balanceLeft >= 0 ? '+' : ''}${formatINR(data.school.balanceLeft)}`}
            hint="Fees collected minus expenses"
          />
          <MiniStatCard
            label="Fees Still Pending"
            tag={data.school.feesPending > 0 ? 'Action' : undefined}
            highlight={data.school.feesPending > 0 ? 'amber-alert' : 'neutral'}
            value={formatINR(data.school.feesPending)}
            hint="Yet to be collected from parents"
          />
          <MiniStatCard
            label="Total School Expenses"
            highlight="emerald-soft"
            value={formatINR(data.school.expensesTotal)}
            hint={
              data.school.commonExpensesTotal > 0
                ? `Includes ${formatINR(data.school.commonExpensesTotal)} shared`
                : 'Across selected branches'
            }
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Graph 1: Simple Bar Chart */}
          <div className="lg:col-span-7 luxury-card rounded-3xl p-5 flex flex-col border-[#A7F3D0] shadow-[0_8px_24px_-16px_rgba(4,120,87,0.22)]">
            <div className="flex flex-wrap items-start justify-between gap-2.5 mb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {financeChartMode === 'branch'
                      ? 'School Collection by Branch'
                      : 'School Fees vs Expenses by Date'}
                  </h3>
                  <HierarchyLabel label="Main Trend" tone="primary" />
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Simple comparison of fees received and expenses spent
                </p>
              </div>
              <SmallToggle
                value={financeChartMode}
                onChange={setFinanceChartMode}
                options={[
                  {key: 'branch', label: 'By Branch'},
                  {key: 'date', label: 'By Date'},
                ]}
              />
            </div>

            {schoolChartData.length === 0 ? (
              <EmptyBox text="No school fee payments or expenses recorded yet." />
            ) : (
              <div className="h-[255px] w-full">
                <ResponsiveContainer key={financeChartMode} width="100%" height="100%">
                  <BarChart data={schoolChartData} margin={{top: 8, right: 8, left: -4, bottom: 0}}>
                    <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="name" tick={AXIS_STYLE} axisLine={{stroke: COLORS.grid}} tickLine={false} />
                    <YAxis tickFormatter={formatCompactINR} tick={AXIS_SUBTLE} axisLine={false} tickLine={false} width={54} />
                    <Tooltip
                      formatter={(v: unknown) => formatINR(Number(v))}
                      contentStyle={TOOLTIP_STYLE}
                      cursor={{fill: '#F8FAFC'}}
                    />
                    <Legend iconType="circle" wrapperStyle={{fontSize: 11.5, paddingTop: 8}} />
                    <Bar dataKey="fees" name="Fees Collected" fill={COLORS.green} radius={[5, 5, 0, 0]} maxBarSize={32} />
                    {financeChartMode === 'branch' && (
                      <Bar dataKey="pending" name="Fees Pending" fill={COLORS.amber} radius={[5, 5, 0, 0]} maxBarSize={32} />
                    )}
                    <Bar dataKey="expenses" name="Expenses" fill={COLORS.red} radius={[5, 5, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="mt-3 pt-3 border-t border-[#F1EDF7] flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
              <span>
                Expected Fees: <strong className="text-slate-900">{formatINR(data.school.feesExpected)}</strong>
              </span>
              <span>
                Collected: <strong className="text-[#059669]">{formatINR(data.school.feesCollected)}</strong>
              </span>
              <span>
                Still Pending: <strong className="text-[#D97706]">{formatINR(data.school.feesPending)}</strong>
              </span>
              {data.school.commonExpensesTotal > 0 && (
                <span>
                  Shared Expenses: <strong className="text-[#DC2626]">{formatINR(data.school.commonExpensesTotal)}</strong>
                </span>
              )}
            </div>
          </div>

          {/* List 1: Latest Fee Payments / Expenses */}
          <div className="lg:col-span-5 luxury-card rounded-3xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FAF9FC] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Recent Transactions</h3>
              <SmallToggle
                value={financeListTab}
                onChange={setFinanceListTab}
                options={[
                  {key: 'fees', label: 'Fee Payments'},
                  {key: 'expenses', label: 'Expenses'},
                ]}
              />
            </div>

            <div className="divide-y divide-[#F2EEF7] flex-1">
              {financeListTab === 'fees' ? (
                data.school.recentFees.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">No fee payments yet.</p>
                ) : (
                  data.school.recentFees.map((tx) => (
                    <div key={tx.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {studentNameMap.get(tx.studentId) || 'Student'}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {getBranchName(tx.branchId)} · {tx.paymentMode} · {formatShortDate(tx.date)}
                        </p>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-[#059669] shrink-0">
                        +{formatINR(tx.amount)}
                      </span>
                    </div>
                  ))
                )
              ) : data.school.recentExpenses.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">No expenses added yet.</p>
              ) : (
                data.school.recentExpenses.map((exp) => (
                  <div
                    key={exp.id}
                    onClick={() => onNavigate('expenses')}
                    className="px-5 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#FAF8FF]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{exp.description}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {exp.isCommon || exp.branchId === 'COMMON'
                          ? 'Shared (All Branches)'
                          : getBranchName(exp.branchId)}{' '}
                        · {exp.category} · {formatShortDate(exp.date)}
                      </p>
                    </div>
                    <span className="text-xs font-bold tabular-nums text-[#DC2626] shrink-0">
                      -{formatINR(exp.amount)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Table 1: Branch-Wise School Summary Table */}
        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EFEBF5] pastel-table-head flex items-center gap-2">
            <Building2 className="w-4 h-4 text-slate-600" />
            <h3 className="text-sm font-semibold text-slate-900">Branch-Wise School Summary</h3>
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFEBF5] text-xs font-semibold text-slate-500 bg-[#FAF9FC]">
                  <th className="py-3 px-5">Branch</th>
                  <th className="py-3 px-4 text-right">Students</th>
                  <th className="py-3 px-4 text-right">Present Today</th>
                  <th className="py-3 px-4 text-right">Fees Collected</th>
                  <th className="py-3 px-4 text-right">Fees Pending</th>
                  <th className="py-3 px-4 text-right">Expenses</th>
                  <th className="py-3 px-4 text-right">Amount Left</th>
                  <th className="py-3 px-5 text-right">Open Enquiries</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEF7] text-sm">
                {data.school.branchRows.map((row) => (
                  <tr key={row.branch.id} className="hover:bg-[#FAF8FF]">
                    <td className="py-3 px-5">
                      <p className="font-semibold text-slate-900">{row.branch.name}</p>
                      <p className="text-[11px] text-slate-500">{row.branch.code}</p>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-800 font-semibold">
                      {row.students}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                      {row.presentToday} of {row.students}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#059669]">
                      {formatINR(row.fees)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#D97706]">
                      {formatINR(row.pending)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-[#DC2626]">
                      {formatINR(row.expenses)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right tabular-nums font-semibold ${
                        row.left >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'
                      }`}
                    >
                      {row.left >= 0 ? '+' : ''}
                      {formatINR(row.left)}
                    </td>
                    <td className="py-3 px-5 text-right tabular-nums text-slate-700">
                      {row.openEnquiries}
                    </td>
                  </tr>
                ))}
                {data.school.commonExpensesTotal > 0 && (
                  <tr className="bg-[#FAF8FF] text-xs">
                    <td colSpan={5} className="py-2.5 px-5 font-medium text-slate-600">
                      Shared / Common School Expenses (not tied to one branch)
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-[#DC2626]">
                      {formatINR(data.school.commonExpensesTotal)}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-[#DC2626]">
                      -{formatINR(data.school.commonExpensesTotal)}
                    </td>
                    <td />
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="md:hidden p-3 space-y-2.5 bg-[#FAF8FF]/70">
            {data.school.branchRows.map((row) => (
              <div key={row.branch.id} className="rounded-2xl bg-white border border-[#EAE6F0] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">{row.branch.name}</p>
                  <span className="text-xs text-slate-500">
                    {row.presentToday}/{row.students} present
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl bg-[#ECFDF5] p-2">
                    <span className="text-[#047857] block text-[10.5px]">Collected</span>
                    <strong className="tabular-nums text-slate-900">{formatCompactINR(row.fees)}</strong>
                  </div>
                  <div className="rounded-xl bg-[#FEF9E7] p-2">
                    <span className="text-[#B45309] block text-[10.5px]">Pending</span>
                    <strong className="tabular-nums text-slate-900">{formatCompactINR(row.pending)}</strong>
                  </div>
                  <div className="rounded-xl bg-[#FFF1F2] p-2">
                    <span className="text-[#DC2626] block text-[10.5px]">Expenses</span>
                    <strong className="tabular-nums text-slate-900">{formatCompactINR(row.expenses)}</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </DashboardSection>

      {/* ================= 2. STUDENTS & ADMISSIONS ================= */}
      <DashboardSection
        tone="blue"
        icon={UserPlus}
        title="Students & New Enquiries"
        subtitle="How many children are in each class and which parents asked about admission"
      >
        {/* Level 1: Highlighted Priority Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MiniStatCard
            label="Active Students"
            tag="Key"
            highlight="blue-hero"
            value={data.school.studentsCount}
            progress={data.school.attPct}
            hint={`${data.school.attPct}% present today`}
          />
          <MiniStatCard
            label="Present Today"
            highlight="blue-soft"
            value={`${data.school.presentToday} / ${data.school.studentsCount}`}
            hint={`${data.school.studentsCount - data.school.presentToday} absent today`}
          />
          <MiniStatCard
            label="Open Enquiries"
            tag={data.school.enquiryCounts.visits > 0 ? 'Visits' : undefined}
            highlight={
              data.school.enquiryCounts.new +
                data.school.enquiryCounts.followUp +
                data.school.enquiryCounts.visits >
              0
                ? 'amber-alert'
                : 'neutral'
            }
            value={
              data.school.enquiryCounts.new +
              data.school.enquiryCounts.followUp +
              data.school.enquiryCounts.visits
            }
            hint={`${data.school.enquiryCounts.visits} school visit(s) booked`}
          />
          <MiniStatCard
            label="Admissions Joined"
            highlight="emerald-soft"
            value={data.school.enquiryCounts.admitted}
            hint="Converted from enquiries"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Graph 2: Simple Class Count Chart */}
          <div className="lg:col-span-6 luxury-card rounded-3xl p-5 border-[#BFDBFE] shadow-[0_8px_24px_-16px_rgba(37,99,235,0.2)]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-slate-900">Students in Each Class</h3>
              <HierarchyLabel label="Class Split" tone="primary" />
            </div>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              Active students currently enrolled from Playgroup to Sr. KG
            </p>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.school.classRows} margin={{top: 8, right: 8, left: -16, bottom: 0}}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
                  <XAxis dataKey="name" tick={AXIS_STYLE} axisLine={{stroke: COLORS.grid}} tickLine={false} />
                  <YAxis allowDecimals={false} tick={AXIS_SUBTLE} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{fill: '#F8FAFC'}} />
                  <Bar dataKey="students" name="Students" radius={[6, 6, 0, 0]} maxBarSize={44}>
                    {data.school.classRows.map((entry, idx) => {
                      const clsColors = [COLORS.blue, COLORS.indigo, COLORS.teal, COLORS.green];
                      return (
                        <Cell key={entry.name} fill={clsColors[idx % clsColors.length]} />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* List 2: Open Enquiries */}
          <div className="lg:col-span-6 luxury-card rounded-3xl overflow-hidden flex flex-col">
            <div className="p-5 pb-3 border-b border-[#EFEBF5] bg-[#FAF9FC] space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Admission Enquiries</h3>
                <p className="text-xs text-slate-500">Quick status of parents interested in joining</p>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="rounded-xl bg-white border border-[#BFDBFE] py-2 px-1">
                  <p className="text-base font-bold text-[#1D4ED8] tabular-nums">{data.school.enquiryCounts.new}</p>
                  <p className="text-[10.5px] text-slate-600">New</p>
                </div>
                <div className="rounded-xl bg-white border border-[#FDE68A] py-2 px-1">
                  <p className="text-base font-bold text-[#B45309] tabular-nums">{data.school.enquiryCounts.followUp}</p>
                  <p className="text-[10.5px] text-slate-600">Follow-Up</p>
                </div>
                <div className="rounded-xl bg-white border border-[#DDD6FE] py-2 px-1">
                  <p className="text-base font-bold text-[#6D28D9] tabular-nums">{data.school.enquiryCounts.visits}</p>
                  <p className="text-[10.5px] text-slate-600">Visits</p>
                </div>
                <div className="rounded-xl bg-white border border-[#A7F3D0] py-2 px-1">
                  <p className="text-base font-bold text-[#047857] tabular-nums">{data.school.enquiryCounts.admitted}</p>
                  <p className="text-[10.5px] text-slate-600">Joined</p>
                </div>
              </div>
            </div>

            <div className="divide-y divide-[#F2EEF7] flex-1">
              {data.school.openEnquiriesList.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">No open enquiries right now.</p>
              ) : (
                data.school.openEnquiriesList.map((enq) => (
                  <div key={enq.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {enq.childName} · {enq.targetClass}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        Parent: {enq.parentName} · {getBranchName(enq.branchId)} · Follow-up:{' '}
                        {formatShortDate(enq.followUpDate)}
                      </p>
                    </div>
                    <StatusLabel label={enq.status} tone={getToneForStatus(enq.status)} />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </DashboardSection>

      {/* ================= 3. STAFF OVERVIEW (Separate from Daycare) ================= */}
      <DashboardSection
        tone="violet"
        icon={UserCheck}
        title="Staff Overview"
        subtitle="Daily staff attendance, monthly salary cost, leave requests, and bank readiness"
        actionLabel="Open Staff & Leaves"
        onAction={() => onNavigate('staff')}
      >

        {/* Level 1: Highlighted Priority Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MiniStatCard
            label="Monthly Salary Cost"
            tag="Key"
            highlight="violet-hero"
            value={formatCompactINR(data.staff.monthlySalary)}
            hint={`Finalized sheets: ${formatCompactINR(data.staff.doneSalaryTotal)}`}
          />
          <MiniStatCard
            label="Present Today"
            highlight="violet-soft"
            value={`${data.staff.presentToday} / ${data.staff.total}`}
            progress={data.staff.total ? Math.round((data.staff.presentToday / data.staff.total) * 100) : 0}
            hint="Includes half-day staff"
          />
          <MiniStatCard
            label="Pending Leave Requests"
            tag={data.staff.pendingLeaves.length > 0 ? 'Action' : undefined}
            highlight={data.staff.pendingLeaves.length > 0 ? 'amber-alert' : 'neutral'}
            value={data.staff.pendingLeaves.length}
            hint={data.staff.pendingLeaves.length > 0 ? 'Waiting for review' : 'No pending leaves'}
          />
          <MiniStatCard
            label="Total Staff"
            highlight={data.staff.missingBank.length > 0 ? 'orange-soft' : 'neutral'}
            value={data.staff.total}
            hint={`${data.staff.teaching} teachers · ${data.staff.nonTeaching} support${
              data.staff.missingBank.length > 0 ? ` · ${data.staff.missingBank.length} bank missing` : ''
            }`}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Graph 3: Staff Attendance or Monthly Salary */}
          <div className="lg:col-span-7 luxury-card rounded-3xl p-5 border-[#DDD6FE] shadow-[0_8px_24px_-16px_rgba(109,40,217,0.2)]">
            <div className="flex flex-wrap items-start justify-between gap-2.5 mb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {staffChartMode === 'attendance'
                      ? 'Staff Attendance by Branch'
                      : 'Monthly Salary by Branch'}
                  </h3>
                  <HierarchyLabel label="Key View" tone="primary" />
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {staffChartMode === 'attendance'
                    ? 'Who is present, on leave, or absent today'
                    : 'Teaching staff vs support staff monthly salary'}
                </p>
              </div>
              <SmallToggle
                value={staffChartMode}
                onChange={setStaffChartMode}
                options={[
                  {key: 'attendance', label: 'Attendance'},
                  {key: 'salary', label: 'Salary'},
                ]}
              />
            </div>

            <div className="h-[245px] w-full">
              <ResponsiveContainer key={staffChartMode} width="100%" height="100%">
                {staffChartMode === 'attendance' ? (
                  <BarChart data={data.staff.branchRows} margin={{top: 8, right: 8, left: -16, bottom: 0}}>
                    <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="name" tick={AXIS_STYLE} axisLine={{stroke: COLORS.grid}} tickLine={false} />
                    <YAxis allowDecimals={false} tick={AXIS_SUBTLE} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{fill: '#F8FAFC'}} />
                    <Legend iconType="circle" wrapperStyle={{fontSize: 11.5, paddingTop: 8}} />
                    <Bar dataKey="Present" stackId="s" fill={COLORS.green} maxBarSize={38} />
                    <Bar dataKey="Half-Day" stackId="s" fill={COLORS.amber} maxBarSize={38} />
                    <Bar dataKey="On Leave" stackId="s" fill={COLORS.blue} maxBarSize={38} />
                    <Bar dataKey="Absent" stackId="s" fill={COLORS.red} maxBarSize={38} />
                    <Bar dataKey="Not Marked" stackId="s" fill="#94A3B8" radius={[5, 5, 0, 0]} maxBarSize={38} />
                  </BarChart>
                ) : (
                  <BarChart data={data.staff.branchRows} margin={{top: 8, right: 8, left: -4, bottom: 0}}>
                    <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="name" tick={AXIS_STYLE} axisLine={{stroke: COLORS.grid}} tickLine={false} />
                    <YAxis tickFormatter={formatCompactINR} tick={AXIS_SUBTLE} axisLine={false} tickLine={false} width={54} />
                    <Tooltip formatter={(v: unknown) => formatINR(Number(v))} contentStyle={TOOLTIP_STYLE} cursor={{fill: '#F8FAFC'}} />
                    <Legend iconType="circle" wrapperStyle={{fontSize: 11.5, paddingTop: 8}} />
                    <Bar dataKey="Teaching" stackId="p" fill={COLORS.indigo} maxBarSize={38} />
                    <Bar dataKey="Non-Teaching" stackId="p" fill={COLORS.amber} radius={[5, 5, 0, 0]} maxBarSize={38} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>

          {/* List 3: Staff Leave Requests / Missing Bank Info */}
          <div className="lg:col-span-5 luxury-card rounded-3xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FAF9FC] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Staff Attention</h3>
              <SmallToggle
                value={staffListTab}
                onChange={setStaffListTab}
                options={[
                  {key: 'leaves', label: 'Leaves'},
                  {key: 'bank', label: 'Bank Info'},
                ]}
              />
            </div>

            <div className="divide-y divide-[#F2EEF7] flex-1">
              {staffListTab === 'leaves' ? (
                data.staff.allLeavesRecent.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No staff leave requests right now.
                  </p>
                ) : (
                  data.staff.allLeavesRecent.map((req) => (
                    <div
                      key={req.id}
                      onClick={() => onNavigate('staff')}
                      className="px-5 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#FAF8FF]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {req.applicantName} · {req.leaveType}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {formatShortDate(req.startDate)} · {req.daysCount} day(s) · {req.branchName}
                        </p>
                      </div>
                      <StatusLabel label={req.status} tone={getToneForStatus(req.status)} />
                    </div>
                  ))
                )
              ) : data.staff.missingBank.length === 0 ? (
                <div className="p-6 text-center space-y-1.5">
                  <CheckCircle2 className="w-6 h-6 text-[#059669] mx-auto" />
                  <p className="text-xs font-semibold text-slate-900">All bank details are ready!</p>
                  <p className="text-[11px] text-slate-500">
                    Every staff member has complete bank information saved.
                  </p>
                </div>
              ) : (
                data.staff.missingBank.slice(0, 6).map((st) => (
                  <div
                    key={st.id}
                    onClick={() => onNavigate('staff')}
                    className="px-5 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#FAF8FF]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{st.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {st.designation} · {getBranchName(st.branchId)}
                      </p>
                    </div>
                    <StatusLabel label="Missing" tone="amber" />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </DashboardSection>

      {/* ================= 4. DAYCARE OVERVIEW (Separate from School & Staff) ================= */}
      <DashboardSection
        tone="teal"
        icon={Baby}
        title="Daycare Overview"
        subtitle="Daycare enrollment, daily check-ins, and separate daycare fee collection"
        actionLabel="Open Daycare Details"
        onAction={() => onNavigate('daycare')}
      >

        {/* Level 1: Highlighted Priority Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MiniStatCard
            label="Daycare Fees Collected"
            tag="Key"
            highlight="teal-hero"
            value={formatINR(data.daycare.collected)}
            progress={data.daycare.billed ? Math.min(100, Math.round((data.daycare.collected / data.daycare.billed) * 100)) : 0}
            hint={`${data.daycare.receiptsCount} payment receipt(s)`}
          />
          <MiniStatCard
            label="Daycare Fees Pending"
            tag={data.daycare.pending > 0 ? 'Action' : undefined}
            highlight={data.daycare.pending > 0 ? 'amber-alert' : 'neutral'}
            value={formatINR(data.daycare.pending)}
            hint={`Out of ${formatINR(data.daycare.billed)} total billed`}
          />
          <MiniStatCard
            label="Daycare Children"
            highlight="teal-soft"
            value={data.daycare.kidsCount}
            hint={`${data.daycare.monthlyCount} monthly · ${data.daycare.hourlyCount} hourly`}
          />
          <MiniStatCard
            label="Present Today"
            highlight="blue-soft"
            value={data.daycare.presentToday}
            hint={`${data.daycare.stillInside} currently checked in`}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Graph 4: Simple Daycare Plan Donut */}
          <div className="lg:col-span-5 luxury-card rounded-3xl p-5 flex flex-col border-[#99F6E4] shadow-[0_8px_24px_-16px_rgba(13,148,136,0.2)]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-slate-900">Monthly vs Hourly Plans</h3>
              <HierarchyLabel label="Plan Split" tone="primary" />
            </div>
            <p className="text-xs text-slate-500 mt-0.5 mb-3">
              Number of daycare children and fees paid by plan type
            </p>
            {data.daycare.planSplit.length === 0 ? (
              <EmptyBox text="No active daycare children yet." />
            ) : (
              <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-4 my-auto">
                <div className="relative h-[195px] w-full sm:w-[190px] lg:w-full xl:w-[185px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.daycare.planSplit}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={76}
                        paddingAngle={3}
                      >
                        {data.daycare.planSplit.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} stroke="#FFFFFF" strokeWidth={2} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(v: unknown) => `${v} children`}
                        contentStyle={TOOLTIP_STYLE}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[10px] text-slate-500">Total</span>
                    <span className="text-base font-bold tabular-nums text-slate-900">
                      {data.daycare.kidsCount}
                    </span>
                  </div>
                </div>
                <div className="w-full space-y-2 text-xs">
                  {data.daycare.planSplit.map((plan) => (
                    <div
                      key={plan.name}
                      className="rounded-xl border border-[#EFEBF5] bg-[#FAF9FC] px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{backgroundColor: plan.color}}
                        />
                        {plan.name}
                      </span>
                      <div className="text-right tabular-nums">
                        <p className="font-bold text-slate-900">{plan.value} kids</p>
                        <p className="text-[10.5px] text-[#059669]">{formatINR(plan.amount)} paid</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Table 2: Branch-Wise Daycare Table / Today's Check-ins List */}
          <div className="lg:col-span-7 luxury-card rounded-3xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FAF9FC] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                {daycareRightTab === 'branches'
                  ? 'Branch-Wise Daycare Table'
                  : "Today's Daycare Check-Ins"}
              </h3>
              <SmallToggle
                value={daycareRightTab}
                onChange={setDaycareRightTab}
                options={[
                  {key: 'branches', label: 'By Branch'},
                  {key: 'today', label: "Today's List"},
                ]}
              />
            </div>

            {daycareRightTab === 'branches' ? (
              data.daycare.branchRows.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  No daycare branches active right now.
                </p>
              ) : (
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EFEBF5] text-xs font-semibold text-slate-500 bg-[#FAF9FC]">
                        <th className="py-3 px-5">Branch</th>
                        <th className="py-3 px-4 text-right">Kids</th>
                        <th className="py-3 px-4 text-right">Present Today</th>
                        <th className="py-3 px-4 text-right">Collected</th>
                        <th className="py-3 px-5 text-right">Pending</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2EEF7] text-sm">
                      {data.daycare.branchRows.map((row) => (
                        <tr key={row.branch.id} className="hover:bg-[#FAF8FF]">
                          <td className="py-3.5 px-5 font-semibold text-slate-900">
                            {row.branch.name}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums text-slate-800">
                            {row.kids}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums text-[#0D9488] font-semibold">
                            {row.presentToday}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums font-semibold text-[#059669]">
                            {formatINR(row.collected)}
                          </td>
                          <td className="py-3.5 px-5 text-right tabular-nums font-semibold text-[#D97706]">
                            {formatINR(row.pending)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : data.daycare.todayLogs.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No daycare attendance recorded for today yet.
              </p>
            ) : (
              <div className="divide-y divide-[#F2EEF7] flex-1">
                {data.daycare.todayLogs.map((log) => {
                  const child = daycareChildren.find((c) => c.id === log.childId);
                  return (
                    <div key={log.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {child?.childName || 'Daycare Child'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {getBranchName(log.branchId)}
                          {log.inTime ? ` · In ${formatTime12(log.inTime)}` : ''}
                          {log.outTime ? ` · Out ${formatTime12(log.outTime)}` : ''}
                        </p>
                      </div>
                      <StatusLabel label={log.status} tone={getToneForStatus(log.status)} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </DashboardSection>

      {/* ================= 5. SCHOOL STORE ANALYTICS ================= */}
      <DashboardSection
        tone="orange"
        icon={ShoppingBag}
        title="School Store Overview"
        subtitle="Other Collections (extra store purchases), COD cash pending, stock value, low-stock alerts, and student store coupons"
        actionLabel="Open School Store"
        onAction={() => onNavigate('operations')}
      >

        {/* Level 1: Highlighted Priority Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          <MiniStatCard
            label="Other Collections"
            tag="Store"
            highlight="orange-hero"
            value={formatINR(data.store.otherCollections.paid)}
            hint={`${formatCompactINR(data.store.otherCollections.onlinePaid)} online · ${formatCompactINR(data.store.otherCollections.cashPaid)} cash`}
          />
          <MiniStatCard
            label="COD Cash Pending"
            tag={data.store.otherCollections.pendingCount > 0 ? 'Cash Due' : 'Clear'}
            highlight={data.store.otherCollections.pendingCount > 0 ? 'amber-alert' : 'neutral'}
            value={formatINR(data.store.otherCollections.pending)}
            hint={
              data.store.otherCollections.pendingCount > 0
                ? `${data.store.otherCollections.pendingCount} order(s) pay on pickup`
                : 'No pending cash orders'
            }
          />
          <MiniStatCard
            label="Total Stock Value"
            highlight="orange-soft"
            value={formatINR(data.store.stockValue)}
            hint={`${data.store.totalPieces} pieces across ${data.store.itemsCount} items`}
          />
          <MiniStatCard
            label="Items Running Low"
            tag={data.store.lowCount > 0 ? 'Urgent' : 'OK'}
            highlight={data.store.lowCount > 0 ? 'rose-alert' : 'emerald-soft'}
            value={data.store.lowCount}
            hint={data.store.lowCount > 0 ? 'Need to order more soon' : 'All items well stocked'}
          />
          <MiniStatCard
            label="Active Store Coupons"
            highlight="neutral"
            value={data.store.couponsActive}
            hint={`${data.store.couponsCollected} collected · ${data.store.pendingTransfersCount} transfer req.`}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Graph 5: Store Stock Value by Category or Coupon Status */}
          <div className="lg:col-span-5 luxury-card rounded-3xl p-5 flex flex-col border-[#FED7AA] shadow-[0_8px_24px_-16px_rgba(234,88,12,0.2)]">
            <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {storeChartMode === 'category' ? 'Stock Value by Type' : 'Store Coupons'}
                  </h3>
                  <HierarchyLabel label="Store Mix" tone="primary" />
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {storeChartMode === 'category'
                    ? 'Total stock value of items currently in store'
                    : 'How many coupons are unused vs collected'}
                </p>
              </div>
              <SmallToggle
                value={storeChartMode}
                onChange={setStoreChartMode}
                options={[
                  {key: 'category', label: 'Stock'},
                  {key: 'coupons', label: 'Coupons'},
                ]}
              />
            </div>

            {storeChartMode === 'category' ? (
              data.store.byCategory.length === 0 ? (
                <EmptyBox text="No store items added yet." />
              ) : (
                <div className="h-[235px] w-full">
                  <ResponsiveContainer key="category" width="100%" height="100%">
                    <BarChart
                      data={data.store.byCategory}
                      layout="vertical"
                      margin={{top: 4, right: 16, left: 10, bottom: 0}}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} horizontal={false} />
                      <XAxis type="number" tickFormatter={formatCompactINR} tick={AXIS_SUBTLE} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="name" tick={AXIS_STYLE} width={104} axisLine={false} tickLine={false} />
                      <Tooltip formatter={(v: unknown) => formatINR(Number(v))} contentStyle={TOOLTIP_STYLE} cursor={{fill: '#F8FAFC'}} />
                      <Bar dataKey="value" name="Stock Value" radius={[0, 5, 5, 0]} maxBarSize={26}>
                        {data.store.byCategory.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )
            ) : (
              <div className="h-[235px] w-full">
                <ResponsiveContainer key="coupons" width="100%" height="100%">
                  <BarChart data={data.store.couponChart} margin={{top: 8, right: 8, left: -16, bottom: 0}}>
                    <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="name" tick={AXIS_STYLE} axisLine={{stroke: COLORS.grid}} tickLine={false} />
                    <YAxis allowDecimals={false} tick={AXIS_SUBTLE} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{fill: '#F8FAFC'}} />
                    <Bar dataKey="count" name="Coupons" radius={[5, 5, 0, 0]} maxBarSize={42}>
                      {data.store.couponChart.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Table 3: Store Stock Watchlist, Other Collections, or Audit Reports */}
          <div className="lg:col-span-7 luxury-card rounded-3xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FAF9FC] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {storeRightTab === 'audits' ? (
                  <ClipboardCheck className="w-4 h-4 text-[#C2410C]" />
                ) : (
                  <Package className="w-4 h-4 text-[#C2410C]" />
                )}
                <h3 className="text-sm font-semibold text-slate-900">
                  {storeRightTab === 'stock'
                    ? 'Store Stock Table'
                    : storeRightTab === 'collections'
                      ? 'Other Collections (Store Purchases)'
                      : 'Store Audit Reports (PDF)'}
                </h3>
              </div>
              <SmallToggle
                value={storeRightTab}
                onChange={setStoreRightTab}
                options={[
                  {key: 'stock', label: 'Stock Table'},
                  {key: 'collections', label: 'Other Collections'},
                  {key: 'audits', label: 'Audit Reports'},
                ]}
              />
            </div>

            {storeRightTab === 'audits' ? (
              storeAudits.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="text-xs text-slate-500">
                    No store stock audits have been submitted yet.
                  </p>
                  <button
                    type="button"
                    onClick={openStoreAuditsTab}
                    className="text-xs font-semibold text-[#C2410C] hover:underline cursor-pointer"
                  >
                    Open Stock Audit section →
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto max-h-[290px] overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-[#FAF9FC] z-10">
                      <tr className="border-b border-[#EFEBF5] text-xs font-semibold text-slate-500">
                        <th className="py-2.5 px-5">Audit No. / Location</th>
                        <th className="py-2.5 px-3 text-right">Sys vs Phy</th>
                        <th className="py-2.5 px-3 text-right">Diff Value</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-5 text-right">PDF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2EEF7] text-xs">
                      {storeAudits.slice(0, 10).map((rep) => (
                        <tr
                          key={rep.id}
                          onClick={openStoreAuditsTab}
                          className="cursor-pointer hover:bg-[#FAF8FF]"
                        >
                          <td className="py-3 px-5">
                            <p className="font-semibold text-slate-900">{rep.auditNo}</p>
                            <p className="text-[10.5px] text-slate-500">
                              {rep.branchName} · {formatShortDate(rep.auditDate)}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-slate-700 whitespace-nowrap">
                            {rep.totalSystemQty} / {rep.totalPhysicalQty}
                            <span
                              className={`block text-[10px] font-bold ${
                                rep.totalVarianceQty < 0
                                  ? 'text-[#BE123C]'
                                  : rep.totalVarianceQty > 0
                                    ? 'text-[#1D4ED8]'
                                    : 'text-[#059669]'
                              }`}
                            >
                              {rep.totalVarianceQty > 0
                                ? `+${rep.totalVarianceQty}`
                                : rep.totalVarianceQty}{' '}
                              pcs
                            </span>
                          </td>
                          <td
                            className={`py-3 px-3 text-right tabular-nums font-semibold whitespace-nowrap ${
                              rep.totalVarianceValue < 0
                                ? 'text-[#BE123C]'
                                : rep.totalVarianceValue > 0
                                  ? 'text-[#1D4ED8]'
                                  : 'text-[#059669]'
                            }`}
                          >
                            {rep.totalVarianceValue > 0
                              ? `+${formatINR(rep.totalVarianceValue)}`
                              : rep.totalVarianceValue < 0
                                ? `-${formatINR(Math.abs(rep.totalVarianceValue))}`
                                : formatINR(0)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <StatusLabel
                              label={rep.status}
                              tone={rep.status === 'Reviewed' ? 'emerald' : 'amber'}
                            />
                          </td>
                          <td className="py-3 px-5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              disabled={downloadingAuditId === rep.id}
                              onClick={(e) => void handleDownloadAuditPdf(rep, e)}
                              className="min-h-[28px] px-2.5 py-1 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] text-[11px] font-semibold text-[#C2410C] hover:bg-[#FFEDD5] inline-flex items-center gap-1 disabled:opacity-60 cursor-pointer"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                              <span>{downloadingAuditId === rep.id ? '...' : 'PDF'}</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : storeRightTab === 'stock' ? (
              data.store.itemsSorted.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">No store items recorded yet.</p>
              ) : (
                <div className="overflow-x-auto max-h-[290px] overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-[#FAF9FC] z-10">
                      <tr className="border-b border-[#EFEBF5] text-xs font-semibold text-slate-500">
                        <th className="py-2.5 px-5">Item Name</th>
                        <th className="py-2.5 px-3">Location</th>
                        <th className="py-2.5 px-3 text-right">In Stock</th>
                        <th className="py-2.5 px-3 text-right">Value</th>
                        <th className="py-2.5 px-5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2EEF7] text-xs">
                      {data.store.itemsSorted.slice(0, 10).map((item) => {
                        const isLow = item.stockQty <= item.reorderLevel;
                        return (
                          <tr
                            key={item.id}
                            onClick={() => onNavigate('operations')}
                            className="cursor-pointer hover:bg-[#FAF8FF]"
                          >
                            <td className="py-3 px-5">
                              <p className="font-semibold text-slate-900">{item.itemName}</p>
                              <p className="text-[10.5px] text-slate-500">
                                {item.category} · Min needed: {item.reorderLevel}
                              </p>
                            </td>
                            <td className="py-3 px-3 text-slate-600">
                              {item.isCommon || item.branchId === 'COMMON'
                                ? 'Main Store'
                                : getBranchName(item.branchId)}
                            </td>
                            <td
                              className={`py-3 px-3 text-right tabular-nums font-bold ${
                                isLow ? 'text-[#DC2626]' : 'text-slate-900'
                              }`}
                            >
                              {item.stockQty} pcs
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums text-slate-700 font-medium">
                              {formatINR(item.stockQty * item.unitPrice)}
                            </td>
                            <td className="py-3 px-5 text-right">
                              <StatusLabel
                                label={isLow ? 'Need to Order' : 'In Stock'}
                                tone={isLow ? 'rose' : 'emerald'}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : data.store.otherCollections.recent.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No extra store purchases recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto max-h-[290px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-[#FAF9FC] z-10">
                    <tr className="border-b border-[#EFEBF5] text-xs font-semibold text-slate-500">
                      <th className="py-2.5 px-5">Receipt / Student</th>
                      <th className="py-2.5 px-3">Mode</th>
                      <th className="py-2.5 px-3 text-right">Paid</th>
                      <th className="py-2.5 px-3 text-right">Due</th>
                      <th className="py-2.5 px-5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2EEF7] text-xs">
                    {data.store.otherCollections.recent.map((pur) => {
                      const isCod = pur.paymentMode === 'Cash on Delivery';
                      const st = pur.paymentStatus || (isCod ? 'Pending Cash' : 'Paid');
                      const paidAmt =
                        typeof pur.paidAmount === 'number'
                          ? pur.paidAmount
                          : st === 'Pending Cash'
                            ? 0
                            : pur.totalAmount;
                      const dueAmt =
                        typeof pur.cashDueAmount === 'number'
                          ? pur.cashDueAmount
                          : Math.max(0, pur.totalAmount - paidAmt);
                      const isPendingCash = st === 'Pending Cash' || (isCod && paidAmt === 0 && dueAmt > 0);
                      const isPartialCash = st === 'Partial Cash' || (isCod && paidAmt > 0 && dueAmt > 0);
                      return (
                        <tr
                          key={pur.id}
                          onClick={() => onNavigate('operations')}
                          className={`cursor-pointer ${
                            isPendingCash
                              ? 'bg-[#FFFDF5] hover:bg-[#FFFBEB]'
                              : 'hover:bg-[#FAF8FF]'
                          }`}
                        >
                          <td className="py-3 px-5">
                            <p className="font-semibold text-slate-900">{pur.receiptNo}</p>
                            <p className="text-[10.5px] text-slate-500 truncate max-w-[180px]">
                              {pur.studentName} ·{' '}
                              {pur.createdAt ? formatShortDate(pur.createdAt.slice(0, 10)) : '—'}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                            {isCod ? 'Cash on Delivery' : pur.paymentMode}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums font-semibold text-[#059669]">
                            {formatINR(paidAmt)}
                          </td>
                          <td
                            className={`py-3 px-3 text-right tabular-nums font-semibold ${
                              dueAmt > 0 ? 'text-[#B45309]' : 'text-slate-400'
                            }`}
                          >
                            {dueAmt > 0 ? formatINR(dueAmt) : '—'}
                          </td>
                          <td className="py-3 px-5 text-right whitespace-nowrap">
                            <StatusLabel
                              label={
                                isPendingCash
                                  ? 'Pending Cash'
                                  : isPartialCash
                                    ? 'Partial Cash'
                                    : isCod
                                      ? 'Cash Paid'
                                      : 'Paid'
                              }
                              tone={
                                isPendingCash
                                  ? 'amber'
                                  : isPartialCash
                                    ? 'peach'
                                    : 'emerald'
                              }
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </DashboardSection>

      {/* ================= 6. ATTENTION LIST & LATEST NOTICES ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2">
        <div
          className={`rounded-3xl border overflow-hidden shadow-sm ${
            attentionItems.length > 0
              ? 'border-[#F59E0B] bg-[#FFFBEB]/60 ring-1 ring-[#FDE68A]'
              : 'border-[#A7F3D0] bg-[#ECFDF5]/60'
          }`}
        >
          <div
            className={`h-[4px] w-full ${
              attentionItems.length > 0 ? 'bg-[#D97706]' : 'bg-[#059669]'
            }`}
          />
          <div className="px-5 py-4 border-b border-black/5 bg-white/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle
                className={`w-4.5 h-4.5 ${
                  attentionItems.length > 0 ? 'text-[#B45309]' : 'text-[#059669]'
                }`}
              />
              <h3 className="text-sm font-bold text-slate-900">Things Needing Attention</h3>
            </div>
            <HierarchyLabel
              label={attentionItems.length > 0 ? `${attentionItems.length} Action` : 'All Clear'}
              tone={attentionItems.length > 0 ? 'attention' : 'neutral'}
            />
          </div>
          {attentionItems.length === 0 ? (
            <div className="p-6 text-center space-y-1">
              <CheckCircle2 className="w-6 h-6 text-[#059669] mx-auto" />
              <p className="text-xs font-semibold text-slate-900">Everything is up to date</p>
              <p className="text-[11px] text-slate-500">No pending approvals or alerts right now.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#F2EEF7]">
              {attentionItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  className={`w-full px-5 py-3 flex items-center justify-between gap-3 text-left ${
                    item.onClick ? 'hover:bg-[#FAF8FF] cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <span className="text-xs font-medium text-slate-800">{item.label}</span>
                  <StatusLabel label={`${item.count}`} tone={item.tone} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="luxury-card rounded-3xl overflow-hidden border-[#E2DCEB]">
          <div className="h-[4px] w-full bg-[#475569]" />
          <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FAF9FC] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-slate-700" />
              <h3 className="text-sm font-semibold text-slate-900">Latest School Notices</h3>
            </div>
            <div className="flex items-center gap-2.5">
              <HierarchyLabel label="Updates" tone="neutral" />
              <button
                type="button"
                onClick={() => onNavigate('activities-notices')}
                className="text-xs font-semibold text-[#6D28D9] hover:underline cursor-pointer"
              >
                See all →
              </button>
            </div>
          </div>
          {data.recentNotices.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">No notices published yet.</p>
          ) : (
            <div className="divide-y divide-[#F2EEF7]">
              {data.recentNotices.map((notice) => (
                <div
                  key={notice.id}
                  onClick={() => onNavigate('activities-notices')}
                  className="px-5 py-3 cursor-pointer hover:bg-[#FAF8FF]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900 truncate">{notice.title}</p>
                    <StatusLabel label={notice.priority} tone={getToneForStatus(notice.priority)} />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{notice.body}</p>
                  <p className="text-[10.5px] text-slate-400 mt-0.5">
                    {formatShortDate(notice.publishedDate)} · {notice.publishedBy}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
        <CalendarCheck2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />
        <span>
          School fees, Daycare billing, Staff attendance, and Store stock / Other Collections are shown in separate sections for easy tracking.
        </span>
      </p>
    </div>
  );
};
