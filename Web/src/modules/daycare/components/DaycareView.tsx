import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Baby,
  BadgeCheck,
  Calculator,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit3,
  Eye,
  HeartPulse,
  LogIn,
  LogOut,
  MapPin,
  Phone,
  Plus,
  Printer,
  QrCode,
  ReceiptIndianRupee,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  User,
  UserCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useERP } from '../../../shared/context/ERPContext';
import {
  DaycareBillingType,
  DaycareChild,
  DaycareDetailTab,
  DaycarePayment,
  DaycareWeekday,
  PaymentMode,
} from '../../../shared/types/erp';
import {
  computeDaycareHourlyChargeSnapshot,
  formatINR,
  formatShortDate,
  formatTime12,
  getInitials,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {
  EmptyState,
  FieldLabel,
  getPastelAvatarClass,
  getToneForStatus,
  inputClassName,
  KpiCard,
  Modal,
  MonthPicker,
  PageHeader,
  PastelSelect,
  PhoneLink,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
  TabMenuBar,
  TimePicker12,
} from '../../../shared/components/SharedUI';
import { ProfilePhotoPicker } from '../../../shared/components/ProfilePhotoPicker';
import { DaycareGatePassCard } from './DaycareGatePassCard';
import { DaycareGatePassScannerModal } from './DaycareGatePassScannerModal';

const PAYMENT_MODES: Array<'Cash' | 'Cheque'> = ['Cash', 'Cheque'];

const WEEKDAYS: DaycareWeekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DEFAULT_WEEKDAYS: DaycareWeekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const WEEKDAY_TO_JS_DAY: Record<DaycareWeekday, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

type MonthlyFeeStatus = 'Paid' | 'Due' | 'Overdue';

function getDailyDurationHours(inTime: string, outTime: string): number {
  if (!inTime?.includes(':') || !outTime?.includes(':')) return 0;
  const [inH, inM] = inTime.split(':').map(Number);
  const [outH, outM] = outTime.split(':').map(Number);
  const diff = outH * 60 + outM - (inH * 60 + inM);
  return diff > 0 ? Math.round((diff / 60) * 100) / 100 : 0;
}

function getNowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getCurrentMonthIso(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthDateWindow(
  billingMonth: string,
  fullMonth = false,
  now = new Date(),
): { year: number; month: number; startDay: number; endDay: number } | null {
  if (!billingMonth || !/^\d{4}-\d{2}$/.test(billingMonth)) return null;
  const [year, month] = billingMonth.split('-').map(Number);
  const endDay = new Date(year, month, 0).getDate();
  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1;
  const startDay = !fullMonth && isCurrentMonth ? now.getDate() : 1;
  return { year, month, startDay, endDay };
}

function getMonthRangeLabel(
  billingMonth: string,
  fullMonth = false,
  now = new Date(),
): string {
  const win = getMonthDateWindow(billingMonth, fullMonth, now);
  if (!win) return '';
  const monthShort = new Date(win.year, win.month - 1, 1).toLocaleDateString('en-IN', {
    month: 'short',
  });
  return `${win.startDay} ${monthShort} – ${win.endDay} ${monthShort}`;
}

function countScheduledDaysInMonth(
  billingMonth: string,
  daysOfWeek: DaycareWeekday[],
  fullMonth = false,
  now = new Date(),
): number {
  const active = daysOfWeek.length > 0 ? daysOfWeek : DEFAULT_WEEKDAYS;
  const win = getMonthDateWindow(billingMonth, fullMonth, now);
  if (!win) {
    return active.length * 4;
  }
  const targetJsDays = new Set(active.map((d) => WEEKDAY_TO_JS_DAY[d]));
  let count = 0;
  for (let day = win.startDay; day <= win.endDay; day++) {
    if (targetJsDays.has(new Date(win.year, win.month - 1, day).getDay())) {
      count += 1;
    }
  }
  return count;
}

function computeScheduledMonthlyHours(
  inTime: string,
  outTime: string,
  daysOfWeek: DaycareWeekday[],
  billingMonth: string,
  fullMonth = false,
): number {
  const dailyHrs = getDailyDurationHours(inTime, outTime);
  const daysCount = countScheduledDaysInMonth(billingMonth, daysOfWeek, fullMonth);
  return Math.round(dailyHrs * daysCount * 10) / 10;
}

function formatDaysSummary(days?: DaycareWeekday[]): string {
  const list = days && days.length > 0 ? WEEKDAYS.filter((d) => days.includes(d)) : DEFAULT_WEEKDAYS;
  if (list.length === 7) return 'All 7 Days';
  if (list.length === 5 && list.join(',') === 'Mon,Tue,Wed,Thu,Fri') return 'Mon–Fri';
  if (list.length === 6 && list.join(',') === 'Mon,Tue,Wed,Thu,Fri,Sat') return 'Mon–Sat';
  return list.join(', ');
}

const WeekdayPicker: React.FC<{
  value: DaycareWeekday[];
  onChange: (next: DaycareWeekday[]) => void;
  billingMonth?: string;
  fullMonth?: boolean;
}> = ({ value, onChange, billingMonth, fullMonth = false }) => {
  const toggleDay = (day: DaycareWeekday) => {
    const exists = value.includes(day);
    if (exists && value.length <= 1) return;
    const nextSet = exists ? value.filter((d) => d !== day) : [...value, day];
    onChange(WEEKDAYS.filter((d) => nextSet.includes(d)));
  };

  const monthlyDays = billingMonth
    ? countScheduledDaysInMonth(billingMonth, value, fullMonth)
    : null;
  const rangeLabel =
    !fullMonth && billingMonth ? getMonthRangeLabel(billingMonth, false) : '';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700">
          Days of Week ({value.length} day{value.length === 1 ? '' : 's'}/wk
          {monthlyDays !== null && billingMonth
            ? ` · ${monthlyDays} days${rangeLabel ? ` (${rangeLabel})` : ' / month'}`
            : ''}
          )
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChange(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])}
            className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-white border border-[#BFDBFE] text-[#1D4ED8] hover:bg-[#DBEAFE]"
          >
            Mon–Fri
          </button>
          <button
            type="button"
            onClick={() => onChange(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])}
            className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-white border border-[#BFDBFE] text-[#1D4ED8] hover:bg-[#DBEAFE]"
          >
            Mon–Sat
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {WEEKDAYS.map((day) => {
          const active = value.includes(day);
          return (
            <button
              key={day}
              type="button"
              onClick={() => toggleDay(day)}
              aria-pressed={active}
              className={`min-h-[34px] rounded-lg border text-xs font-semibold transition-all ${
                active
                  ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white shadow-2xs'
                  : 'bg-white border-[#E5E0EE] text-slate-600 hover:bg-[#FAF8FF]'
              }`}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
};

function getDaycareMonthlyStatus(child: DaycareChild): MonthlyFeeStatus {
  const balance = Math.max(0, child.totalBilled - child.paidAmount);
  if (balance <= 0) return 'Paid';
  if (child.dueDate && child.dueDate < TODAY_ISO) return 'Overdue';
  return 'Due';
}

function getDailyDurationLabel(inTime: string, outTime: string): string {
  if (!inTime?.includes(':') || !outTime?.includes(':')) return '—';
  const [inH, inM] = inTime.split(':').map(Number);
  const [outH, outM] = outTime.split(':').map(Number);
  const diff = outH * 60 + outM - (inH * 60 + inM);
  if (diff <= 0) return 'Invalid range';
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  return mins > 0 ? `${hrs}h ${mins}m / day` : `${hrs}h / day`;
}

function formatMonthLabel(ym: string): string {
  if (!ym || !ym.includes('-')) return ym || 'Current Month';
  const [year, month] = ym.split('-').map(Number);
  const d = new Date(year, (month || 1) - 1, 1);
  if (Number.isNaN(d.getTime())) return ym;
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export const DaycareView: React.FC<{
  selectedChildId?: string | null;
  selectedDetailTab?: DaycareDetailTab;
  onEditChild?: (childId: string, tab?: DaycareDetailTab, replace?: boolean) => void;
  onSelectDetailTab?: (tab: DaycareDetailTab) => void;
  onOpenAttendance?: () => void;
  onCloseEdit?: () => void;
  onReturnToList?: () => void;
  onBackToStudent?: (studentId: string) => void;
}> = ({
  selectedChildId,
  selectedDetailTab,
  onEditChild,
  onSelectDetailTab,
  onOpenAttendance,
  onCloseEdit,
  onReturnToList,
  onBackToStudent,
}) => {
  const {
    role,
    selectedBranchId,
    branchHeadBranchId,
    branches,
    students,
    daycareChildren,
    daycarePayments,
    daycareAttendance,
    getBranchName,
    admitDaycareChild,
    updateDaycareChild,
    regenerateDaycareGatePass,
    deleteDaycareChild,
    collectDaycarePayment,
    payDaycareOnlineGateway,
    saveDaycareAttendance,
    scanDaycareGatePass,
    deleteDaycareAttendance,
  } = useERP();

  const effectiveBranch = role === 'branch_head' ? branchHeadBranchId : selectedBranchId;
  const daycareBranches = useMemo(
    () => branches.filter((b) => b.daycareAvailable),
    [branches],
  );
  const branchHeadBranch = branches.find((b) => b.id === branchHeadBranchId);
  const branchHeadDaycareAllowed =
    role !== 'branch_head' || Boolean(branchHeadBranch?.daycareAvailable);

  const [branchFilter, setBranchFilter] = useState<string>(
    effectiveBranch === 'ALL' ? 'ALL' : effectiveBranch,
  );
  const [attDate, setAttDate] = useState<string>(TODAY_ISO);
  const [attFilter, setAttFilter] = useState<
    'ALL' | 'Present' | 'CheckedOut' | 'NotMarked' | 'Absent' | 'Hourly'
  >('ALL');
  const [attDrafts, setAttDrafts] = useState<
    Record<string, {inTime: string; outTime: string; notes: string}>
  >({});
  const [savingAttKey, setSavingAttKey] = useState<string | null>(null);
  const [attError, setAttError] = useState<string | null>(null);
  const [editAttDate, setEditAttDate] = useState<string>(TODAY_ISO);
  const [editAttInTime, setEditAttInTime] = useState<string>('09:00');
  const [editAttOutTime, setEditAttOutTime] = useState<string>('17:30');
  const [editAttNotes, setEditAttNotes] = useState<string>('');
  const [editAttError, setEditAttError] = useState<string | null>(null);
  const [savingEditAtt, setSavingEditAtt] = useState(false);
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [search, setSearch] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const [statusFilter, setStatusFilter] = useState<'ALL' | MonthlyFeeStatus | 'Inactive'>('ALL');
  const activeBranchFilter =
    role === 'branch_head'
      ? branchHeadBranchId
      : branchFilter === 'ALL' || daycareBranches.some((b) => b.id === branchFilter)
        ? branchFilter
        : 'ALL';

  // Next-page Child Detail & Attendance Page state (prefers parent URL route prop when provided, falls back to local state)
  const [localEditingChildId, setLocalEditingChildId] = useState<string | null>(null);
  const [localDetailTab, setLocalDetailTab] = useState<DaycareDetailTab>('profile');
  const detailTab: DaycareDetailTab =
    selectedChildId !== undefined && selectedDetailTab ? selectedDetailTab : localDetailTab;
  const setDetailTab = (nextTab: DaycareDetailTab) => {
    if (onSelectDetailTab && selectedChildId !== undefined) {
      onSelectDetailTab(nextTab);
    } else {
      setLocalDetailTab(nextTab);
    }
  };
  const [scannerOpen, setScannerOpen] = useState(false);
  const [parentGatePassChild, setParentGatePassChild] = useState<DaycareChild | null>(null);
  const activeEditingChildId =
    selectedChildId !== undefined ? selectedChildId : localEditingChildId;
  const isAttendancePage = activeEditingChildId === 'attendance';
  const admitStudentId =
    activeEditingChildId && activeEditingChildId.startsWith('admit-student:')
      ? activeEditingChildId.slice('admit-student:'.length)
      : null;
  const admitSourceStudent = useMemo(
    () => (admitStudentId ? students.find((s) => s.id === admitStudentId) || null : null),
    [students, admitStudentId],
  );

  const editingChild = useMemo(
    () =>
      activeEditingChildId && !isAttendancePage && !admitStudentId
        ? daycareChildren.find((c) => c.id === activeEditingChildId) || null
        : null,
    [daycareChildren, activeEditingChildId, isAttendancePage, admitStudentId],
  );

  // Manual Attendance Popup State
  const [manualAttOpen, setManualAttOpen] = useState(false);
  const [manualBranchId, setManualBranchId] = useState('');
  const [manualSearch, setManualSearch] = useState('');
  const [manualChildId, setManualChildId] = useState('');
  const [manualDate, setManualDate] = useState(TODAY_ISO);
  const [manualEntryMode, setManualEntryMode] = useState<'direct' | 'manual'>('direct');
  const [manualInTime, setManualInTime] = useState('09:00');
  const [manualOutTime, setManualOutTime] = useState('17:30');
  const [manualIncludeOut, setManualIncludeOut] = useState(true);
  const [manualNotes, setManualNotes] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [savingManualAtt, setSavingManualAtt] = useState(false);

  // Edit Page Form State
  const [eName, setEName] = useState('');
  const [eDob, setEDob] = useState('');
  const [eBranch, setEBranch] = useState('');
  const [eParentName, setEParentName] = useState('');
  const [ePhone, setEPhone] = useState('');
  const [eParentEmail, setEParentEmail] = useState('');
  const [eParentOccupation, setEParentOccupation] = useState('');
  const [eEmergency, setEEmergency] = useState('');
  const [eMedical, setEMedical] = useState('');
  const [ePhotoUrl, setEPhotoUrl] = useState<string | null>(null);
  const [ePhotoError, setEPhotoError] = useState<string | null>(null);
  const [eBloodGroup, setEBloodGroup] = useState('');
  const [eInTime, setEInTime] = useState('09:00');
  const [eOutTime, setEOutTime] = useState('17:30');
  const [eDaysOfWeek, setEDaysOfWeek] = useState<DaycareWeekday[]>(DEFAULT_WEEKDAYS);
  const [eBillingType, setEBillingType] = useState<DaycareBillingType>('monthly');
  const [eHourlyRate, setEHourlyRate] = useState('100');
  const [eHoursBilled, setEHoursBilled] = useState('20');
  const [eMonthlyFee, setEMonthlyFee] = useState('6000');
  const [eDueDate, setEDueDate] = useState('2026-12-10');
  const [eStatus, setEStatus] = useState<'Active' | 'Inactive'>('Active');
  const [savingEdit, setSavingEdit] = useState(false);

  // Minimal Admission Modal
  const [admitOpen, setAdmitOpen] = useState(false);
  const [admitting, setAdmitting] = useState(false);
  const [aName, setAName] = useState('');
  const [aDob, setADob] = useState('2023-04-15');
  const [aBranch, setABranch] = useState(
    activeBranchFilter === 'ALL' ? branches[0]?.id || 'br-main' : activeBranchFilter,
  );
  const [aParentName, setAParentName] = useState('');
  const [aPhone, setAPhone] = useState('');
  const [aParentEmail, setAParentEmail] = useState('');
  const [aParentOccupation, setAParentOccupation] = useState('');
  const [aEmergency, setAEmergency] = useState('');
  const [aBloodGroup, setABloodGroup] = useState('');
  const [aMedical, setAMedical] = useState('No known allergies.');
  const [aInTime, setAInTime] = useState('09:00');
  const [aOutTime, setAOutTime] = useState('17:30');
  const [aDaysOfWeek, setADaysOfWeek] = useState<DaycareWeekday[]>(DEFAULT_WEEKDAYS);
  const [aBillingType, setABillingType] = useState<DaycareBillingType>('monthly');
  const [aMonthlyFee, setAMonthlyFee] = useState('6000');
  const [aHourlyRate, setAHourlyRate] = useState('100');
  const currentMonthIso = getCurrentMonthIso();
  const [aEstimatedHours, setAEstimatedHours] = useState(() =>
    String(computeScheduledMonthlyHours('09:00', '17:30', DEFAULT_WEEKDAYS, getCurrentMonthIso())),
  );
  const [aDueDate, setADueDate] = useState('2026-12-15');

  // Quick Fee Calculator Modal State
  const [calcOpen, setCalcOpen] = useState(false);
  const [calcScope, setCalcScope] = useState<'from_today' | 'full_month'>('from_today');
  const [calcMonth, setCalcMonth] = useState(() => getCurrentMonthIso());
  const [calcInTime, setCalcInTime] = useState('09:00');
  const [calcOutTime, setCalcOutTime] = useState('17:30');
  const [calcDays, setCalcDays] = useState<DaycareWeekday[]>(DEFAULT_WEEKDAYS);
  const [calcRate, setCalcRate] = useState('100');

  // Collect Fee Modal + Printable Receipt
  const [collectModalOpen, setCollectModalOpen] = useState(false);
  const [collectTarget, setCollectTarget] = useState<DaycareChild | null>(null);
  const [cHours, setCHours] = useState('0');
  const [cAmount, setCAmount] = useState('');
  const [cMode, setCMode] = useState<'Cash' | 'Cheque'>('Cash');
  const [cPeriod, setCPeriod] = useState('December 2026 Daycare Fee');
  const [cRemarks, setCRemarks] = useState('');
  const [collecting, setCollecting] = useState(false);
  const [receipt, setReceipt] = useState<DaycarePayment | null>(null);

  // Parent Online Dummy Gateway State
  const [parentGatewayChild, setParentGatewayChild] = useState<DaycareChild | null>(null);
  const [parentGatewayAmount, setParentGatewayAmount] = useState('');
  const [parentGatewayChannel, setParentGatewayChannel] = useState<'UPI' | 'Card' | 'Net Banking'>(
    'UPI',
  );
  const [parentGatewayProcessing, setParentGatewayProcessing] = useState(false);
  const [parentGatewayError, setParentGatewayError] = useState<string | null>(null);
  const [parentCustomAmountByChild, setParentCustomAmountByChild] = useState<Record<string, string>>(
    {},
  );

  useEffect(() => {
    if (!editingChild) return;
    setEName(editingChild.childName);
    setEDob(editingChild.dob);
    setEBranch(editingChild.branchId);
    setEParentName(editingChild.parentName);
    setEPhone(editingChild.parentPhone);
    setEParentEmail(editingChild.parentEmail || '');
    setEParentOccupation(editingChild.parentOccupation || '');
    setEEmergency(editingChild.emergencyContact || editingChild.parentPhone);
    setEMedical(editingChild.medicalNotes || 'No known allergies.');
    setEPhotoUrl(editingChild.photoUrl || null);
    setEPhotoError(null);
    setEBloodGroup(editingChild.bloodGroup || '');
    const initIn = editingChild.scheduledInTime || '09:00';
    const initOut = editingChild.scheduledOutTime || '17:30';
    const initDays =
      editingChild.daysOfWeek && editingChild.daysOfWeek.length > 0
        ? editingChild.daysOfWeek
        : DEFAULT_WEEKDAYS;
    setEInTime(initIn);
    setEOutTime(initOut);
    setEDaysOfWeek(initDays);
    setEBillingType(editingChild.billingType);
    setEHourlyRate(String(editingChild.hourlyRate || 100));
    const estHrs =
      editingChild.billingType === 'hourly' && editingChild.hourlyRate > 0 && editingChild.totalBilled > 0
        ? Math.round((editingChild.totalBilled / editingChild.hourlyRate) * 10) / 10
        : computeScheduledMonthlyHours(initIn, initOut, initDays, currentMonthIso);
    setEHoursBilled(String(estHrs));
    setEMonthlyFee(String(editingChild.monthlyFee || 6000));
    setEDueDate(editingChild.dueDate || '2026-12-10');
    setEStatus(editingChild.status);
  }, [editingChild, currentMonthIso]);

  useEffect(() => {
    if (!admitSourceStudent) return;
    setAName(admitSourceStudent.name);
    setADob(admitSourceStudent.dob || '2022-05-15');
    const studentBranchHasDaycare = daycareBranches.some(
      (b) => b.id === admitSourceStudent.branchId,
    );
    setABranch(
      role === 'branch_head'
        ? branchHeadBranchId
        : studentBranchHasDaycare
          ? admitSourceStudent.branchId
          : daycareBranches[0]?.id || admitSourceStudent.branchId,
    );
    setAParentName(
      admitSourceStudent.parentName || admitSourceStudent.secondaryParentName || '',
    );
    setAPhone(admitSourceStudent.parentPhone || '');
    setAParentEmail(admitSourceStudent.parentEmail || '');
    setAParentOccupation(admitSourceStudent.parentOccupation || '');
    setAEmergency(
      admitSourceStudent.secondaryParentPhone || admitSourceStudent.parentPhone || '',
    );
    setABloodGroup(admitSourceStudent.bloodGroup || '');
    setAMedical(admitSourceStudent.medicalNotes || 'No known allergies.');
    setAInTime('09:00');
    setAOutTime('17:30');
    setADaysOfWeek(DEFAULT_WEEKDAYS);
    setAEstimatedHours(
      String(computeScheduledMonthlyHours('09:00', '17:30', DEFAULT_WEEKDAYS, currentMonthIso)),
    );
    setABillingType('monthly');
    setAMonthlyFee('6000');
    setAHourlyRate('100');
    setADueDate('2026-12-15');
  }, [admitSourceStudent, daycareBranches, role, branchHeadBranchId, currentMonthIso]);

  const syncEditScheduleHours = (
    nextIn: string,
    nextOut: string,
    nextDays: DaycareWeekday[],
  ) => {
    const hrs = computeScheduledMonthlyHours(nextIn, nextOut, nextDays, currentMonthIso);
    setEHoursBilled(String(hrs));
  };

  const syncAdmitScheduleHours = (
    nextIn: string,
    nextOut: string,
    nextDays: DaycareWeekday[],
  ) => {
    const hrs = computeScheduledMonthlyHours(nextIn, nextOut, nextDays, currentMonthIso);
    setAEstimatedHours(String(hrs));
  };

  const openEditPage = (
    child: DaycareChild,
    initialTab: DaycareDetailTab = 'profile',
    replace = false,
  ) => {
    setLocalDetailTab(initialTab);
    if (onEditChild) {
      onEditChild(child.id, initialTab, replace);
    } else {
      setLocalEditingChildId(child.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openAttendancePage = () => {
    setAttError(null);
    if (onOpenAttendance) {
      onOpenAttendance();
    } else {
      setLocalEditingChildId('attendance');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const closeEditPage = () => {
    setLocalDetailTab('profile');
    if (onCloseEdit) {
      onCloseEdit();
    } else {
      setLocalEditingChildId(null);
    }
  };

  const openManualAttendanceModal = () => {
    const prefilledBranch =
      role === 'branch_head'
        ? branchHeadBranchId
        : activeBranchFilter !== 'ALL'
          ? activeBranchFilter
          : '';
    setManualBranchId(prefilledBranch);
    setManualSearch('');
    setManualChildId('');
    setManualDate(attDate);
    setManualEntryMode('direct');
    setManualInTime('09:00');
    setManualOutTime('17:30');
    setManualIncludeOut(true);
    setManualNotes('');
    setManualError(null);
    setManualAttOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChild || !eName.trim() || !eParentName.trim() || !ePhone.trim() || savingEdit) {
      return;
    }
    setSavingEdit(true);
    try {
      await updateDaycareChild(editingChild.id, {
        childName: eName.trim(),
        dob: eDob,
        branchId: role === 'branch_head' ? branchHeadBranchId : eBranch,
        parentName: eParentName.trim(),
        parentPhone: ePhone.trim(),
        parentEmail: eParentEmail.trim(),
        parentOccupation: eParentOccupation.trim(),
        emergencyContact: eEmergency.trim() || ePhone.trim(),
        medicalNotes: eMedical.trim() || 'No known allergies.',
        photoUrl: ePhotoUrl,
        bloodGroup: eBloodGroup.trim(),
        scheduledInTime: eInTime,
        scheduledOutTime: eOutTime,
        daysOfWeek: eDaysOfWeek,
        billingType: eBillingType,
        hourlyRate: eBillingType === 'hourly' ? Number(eHourlyRate) || 0 : 0,
        monthlyFee: eBillingType === 'monthly' ? Number(eMonthlyFee) || 0 : 0,
        hoursBilled: eBillingType === 'hourly' ? Number(eHoursBilled) || 0 : 0,
        billingMonth: currentMonthIso,
        dueDate: eDueDate,
        status: eStatus,
      });
      setDetailTab('profile');
    } finally {
      setSavingEdit(false);
    }
  };

  const resetAdmitFormState = () => {
    setAName('');
    setAParentName('');
    setAPhone('');
    setAParentEmail('');
    setAParentOccupation('');
    setAEmergency('');
    setABloodGroup('');
    setAMedical('No known allergies.');
  };

  const buildAdmitPayload = (studentId?: string | null) => ({
    childName: aName.trim(),
    dob: aDob,
    branchId: role === 'branch_head' ? branchHeadBranchId : aBranch,
    parentName: aParentName.trim(),
    parentPhone: aPhone.trim(),
    parentEmail: aParentEmail.trim(),
    parentOccupation: aParentOccupation.trim(),
    emergencyContact: aEmergency.trim() || aPhone.trim(),
    bloodGroup: aBloodGroup.trim(),
    medicalNotes: aMedical.trim() || 'No known allergies.',
    photoUrl: null,
    studentId: studentId ?? null,
    scheduledInTime: aInTime,
    scheduledOutTime: aOutTime,
    daysOfWeek: aDaysOfWeek,
    billingType: aBillingType,
    hourlyRate: aBillingType === 'hourly' ? Number(aHourlyRate) || 0 : 0,
    monthlyFee: aBillingType === 'monthly' ? Number(aMonthlyFee) || 0 : 0,
    estimatedHours: aBillingType === 'hourly' ? Number(aEstimatedHours) || 0 : 0,
    billingMonth: currentMonthIso,
    dueDate: aDueDate,
  });

  const handleAdmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aName.trim() || !aParentName.trim() || !aPhone.trim() || admitting) return;
    setAdmitting(true);
    try {
      await admitDaycareChild(buildAdmitPayload(null));
      resetAdmitFormState();
      setAdmitOpen(false);
    } finally {
      setAdmitting(false);
    }
  };

  const handleShiftStudentAdmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aName.trim() || !aParentName.trim() || !aPhone.trim() || admitting) return;
    setAdmitting(true);
    try {
      const created = await admitDaycareChild(buildAdmitPayload(admitSourceStudent?.id || null));
      resetAdmitFormState();
      openEditPage(created, 'profile', true);
    } finally {
      setAdmitting(false);
    }
  };

  const openParentGateway = (child: DaycareChild, amount: number) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    setParentGatewayChild(child);
    setParentGatewayAmount(String(Math.round(amount)));
    setParentGatewayChannel('UPI');
    setParentGatewayError(null);
  };

  const handleConfirmParentGatewayPayment = async () => {
    if (!parentGatewayChild || parentGatewayProcessing) return;
    const amt = Math.round(Number(parentGatewayAmount) || 0);
    if (!Number.isFinite(amt) || amt <= 0) {
      setParentGatewayError('Please enter a valid payment amount.');
      return;
    }
    setParentGatewayProcessing(true);
    setParentGatewayError(null);
    try {
      const hoursBilled =
        parentGatewayChild.billingType === 'hourly' && parentGatewayChild.hourlyRate > 0
          ? Math.round((amt / parentGatewayChild.hourlyRate) * 10) / 10
          : 0;
      const payment = await payDaycareOnlineGateway({
        childId: parentGatewayChild.id,
        amount: amt,
        hoursBilled,
        gatewayChannel: parentGatewayChannel,
        periodLabel:
          parentGatewayChild.billingType === 'hourly'
            ? `${formatMonthLabel(parentGatewayChild.billingMonth)} · ${hoursBilled} hrs Online (${parentGatewayChannel})`
            : `${formatMonthLabel(parentGatewayChild.billingMonth)} · Online (${parentGatewayChannel})`,
      });
      setParentGatewayChild(null);
      setParentCustomAmountByChild((prev) => {
        const next = { ...prev };
        delete next[parentGatewayChild.id];
        return next;
      });
      setReceipt(payment);
    } catch (err) {
      setParentGatewayError(
        err instanceof Error ? err.message : 'Unable to complete dummy gateway payment.',
      );
    } finally {
      setParentGatewayProcessing(false);
    }
  };

  const populateCollectFields = (child: DaycareChild) => {
    const balance = Math.max(0, child.totalBilled - child.paidAmount);
    setCollectTarget(child);
    if (child.billingType === 'hourly') {
      const hrs = balance > 0 && child.hourlyRate > 0 ? Math.ceil(balance / child.hourlyRate) : 10;
      setCHours(String(hrs));
      setCAmount(String(balance > 0 ? balance : hrs * child.hourlyRate));
      setCPeriod(`${formatMonthLabel(child.billingMonth)} · ${hrs} hrs @ ₹${child.hourlyRate}/hr`);
    } else {
      setCHours('0');
      setCAmount(String(balance > 0 ? balance : child.monthlyFee));
      setCPeriod(`${formatMonthLabel(child.billingMonth)} Fixed Monthly`);
    }
    setCRemarks('');
  };

  const openCollectModal = (child: DaycareChild) => {
    populateCollectFields(child);
    setCollectModalOpen(true);
  };

  const openQuickCollectModal = () => {
    const candidate =
      branchChildren.find(
        (c) => c.status === 'Active' && Math.max(0, c.totalBilled - c.paidAmount) > 0,
      ) ||
      branchChildren.find((c) => c.status === 'Active') ||
      branchChildren[0] ||
      null;
    if (candidate) {
      populateCollectFields(candidate);
    } else {
      setCollectTarget(null);
      setCHours('0');
      setCAmount('');
      setCPeriod('December 2026 Daycare Fee');
      setCRemarks('');
    }
    setCollectModalOpen(true);
  };

  const handleCollectFee = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(cAmount);
    if (!collectTarget || !Number.isFinite(amt) || amt <= 0 || collecting) return;
    setCollecting(true);
    try {
      const payment = await collectDaycarePayment({
        childId: collectTarget.id,
        amount: amt,
        hoursBilled: collectTarget.billingType === 'hourly' ? Number(cHours) || 0 : 0,
        paymentMode: cMode,
        periodLabel: cPeriod.trim() || 'Daycare Fee',
        remarks: cRemarks.trim() || 'Daycare fee collected',
      });
      setCollectModalOpen(false);
      setCollectTarget(null);
      setReceipt(payment);
    } finally {
      setCollecting(false);
    }
  };

  const branchChildren = useMemo(
    () =>
      daycareChildren.filter(
        (c) => activeBranchFilter === 'ALL' || c.branchId === activeBranchFilter,
      ),
    [daycareChildren, activeBranchFilter],
  );

  const visibleChildren = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branchChildren.filter((c) => {
      if (statusFilter === 'Inactive') {
        if (c.status !== 'Inactive') return false;
      } else if (statusFilter !== 'ALL') {
        if (c.status !== 'Active' || getDaycareMonthlyStatus(c) !== statusFilter) return false;
      }
      if (!q) return true;
      return (
        c.childName.toLowerCase().includes(q) ||
        c.enrollmentNo.toLowerCase().includes(q) ||
        c.parentName.toLowerCase().includes(q) ||
        c.parentPhone.includes(q)
      );
    });
  }, [branchChildren, statusFilter, search]);

  const activeCount = branchChildren.filter((c) => c.status === 'Active').length;
  const overdueCount = branchChildren.filter(
    (c) => c.status === 'Active' && getDaycareMonthlyStatus(c) === 'Overdue',
  ).length;
  const dueCount = branchChildren.filter(
    (c) => c.status === 'Active' && getDaycareMonthlyStatus(c) === 'Due',
  ).length;
  const pendingAmount = branchChildren
    .filter((c) => c.status === 'Active')
    .reduce((sum, c) => sum + Math.max(0, c.totalBilled - c.paidAmount), 0);
  const collectedAmount = branchChildren.reduce((sum, c) => sum + c.paidAmount, 0);

  const editChildPayments = useMemo(
    () => (editingChild ? daycarePayments.filter((p) => p.childId === editingChild.id) : []),
    [daycarePayments, editingChild],
  );

  const editChildAttendance = useMemo(
    () =>
      editingChild
        ? daycareAttendance
            .filter((a) => a.childId === editingChild.id)
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [daycareAttendance, editingChild],
  );

  const draftKeyFor = (childId: string, date: string) => `${childId}|${date}`;

  const setDraftField = (
    child: DaycareChild,
    date: string,
    patch: Partial<{inTime: string; outTime: string; notes: string}>,
  ) => {
    const key = draftKeyFor(child.id, date);
    const saved = daycareAttendance.find((a) => a.childId === child.id && a.date === date);
    setAttDrafts((prev) => {
      const current = prev[key] ?? {
        inTime:
          saved?.status === 'Absent'
            ? ''
            : saved?.inTime || child.scheduledInTime || '09:00',
        outTime: saved?.status === 'Absent' ? '' : saved?.outTime || '',
        notes: saved?.notes || '',
      };
      return {
        ...prev,
        [key]: {...current, ...patch},
      };
    });
  };

  const clearDraft = (childId: string, date: string) => {
    const key = draftKeyFor(childId, date);
    setAttDrafts((prev) => {
      if (!(key in prev)) return prev;
      const next = {...prev};
      delete next[key];
      return next;
    });
  };

  const handleSaveAttendanceRow = async (
    child: DaycareChild,
    payload: {
      status: 'Present' | 'Absent';
      inTime?: string | null;
      outTime?: string | null;
      notes?: string;
    },
  ) => {
    const key = draftKeyFor(child.id, attDate);
    setAttError(null);
    if (payload.status === 'Present') {
      if (!payload.inTime) {
        setAttError(`Please set In Time for ${child.childName}.`);
        return;
      }
      if (payload.outTime && payload.outTime <= payload.inTime) {
        setAttError(
          `Out Time (${formatTime12(payload.outTime)}) must be later than In Time (${formatTime12(payload.inTime)}) for ${child.childName}.`,
        );
        return;
      }
    }
    setSavingAttKey(key);
    try {
      await saveDaycareAttendance({
        childId: child.id,
        date: attDate,
        status: payload.status,
        inTime: payload.status === 'Absent' ? null : payload.inTime || null,
        outTime: payload.status === 'Absent' ? null : payload.outTime || null,
        notes: payload.notes ?? '',
      });
      clearDraft(child.id, attDate);
    } catch (err) {
      setAttError(err instanceof Error ? err.message : 'Unable to save daycare attendance.');
    } finally {
      setSavingAttKey(null);
    }
  };

  // ==========================================================
  // PARENT VIEW: READ-ONLY DAYCARE TIMING, ATTENDANCE & HOURLY CHARGES
  // ==========================================================
  if (role === 'parent') {
    const parentReceiptModal = (
      <Modal
        open={!!receipt}
        onClose={() => setReceipt(null)}
        title="Daycare Payment Receipt"
        subtitle="Official daycare fee receipt"
        maxWidth="max-w-lg"
      >
        {receipt && (
          <>
            <div className="printable-document rounded-3xl border border-[#EAE6F0] bg-white overflow-hidden">
              <div className="h-[4px] w-full pastel-ribbon" />
              <div className="p-5 sm:p-6 space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-[#EFEBF5] pb-4">
                  <div>
                    <img
                      src="/logo.jpg"
                      alt="Sanskar Pre-school and Daycare"
                      className="h-10 w-auto object-contain mb-1.5"
                    />
                    <p className="text-sm font-bold text-slate-900">
                      Sanskar Pre-school and Daycare
                    </p>
                    <p className="text-xs font-semibold text-slate-700">
                      {getBranchName(receipt.branchId)}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex items-center rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#047857] mb-1.5">
                      Paid
                    </span>
                    <p className="text-[11px] font-bold text-slate-400">Receipt No.</p>
                    <p className="text-sm font-bold text-[#BE123C]">{receipt.receiptNo}</p>
                    <p className="text-xs text-slate-500 mt-1">{formatShortDate(receipt.date)}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3.5">
                  <div>
                    <span className="text-slate-500 block">Child Name</span>
                    <strong className="text-slate-900">
                      {daycareChildren.find((c) => c.id === receipt.childId)?.childName ||
                        'Daycare Child'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Plan Type</span>
                    <strong className="text-slate-900">
                      {receipt.billingType === 'hourly'
                        ? 'Per Hour Charge'
                        : 'Fixed Monthly Charge'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Billing Period</span>
                    <strong className="text-slate-900">{receipt.periodLabel}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Payment Mode</span>
                    <strong className="text-slate-900">{receipt.paymentMode}</strong>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 flex items-center justify-between">
                  <span className="text-sm font-bold text-[#065F46]">Amount Paid</span>
                  <strong className="text-xl font-bold text-[#047857] tabular-nums">
                    {formatINR(receipt.amount)}
                  </strong>
                </div>
              </div>
            </div>
            <div className="no-print flex justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className={secondaryButtonClassName}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className={primaryButtonClassName}
              >
                <Printer className="w-4 h-4" />
                <span>Print Receipt</span>
              </button>
            </div>
          </>
        )}
      </Modal>
    );

    if (daycareChildren.length === 0) {
      return (
        <div className="space-y-5">
          <PageHeader
            eyebrow="Daycare"
            title="Daycare Attendance & Charges"
            subtitle="Daily check-in/out logs and hourly daycare billing"
          />
          <EmptyState
            icon={Baby}
            title="No active Daycare enrollment"
            description="Your child is not currently enrolled in Daycare. Contact the school office to enable Daycare care."
          />
        </div>
      );
    }

    const currentTimeStr = nowTick.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });

    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Parent Portal · Daycare"
          title="Daycare Attendance & Charges"
          subtitle={`Daily In/Out timings and live hourly charges as of ${currentTimeStr}`}
        />

        {daycareChildren.map((child) => {
          const chargeSnap = computeDaycareHourlyChargeSnapshot(
            child,
            daycareAttendance,
            nowTick,
          );
          const isHourly = child.billingType === 'hourly';
          const childLogs = daycareAttendance
            .filter((a) => a.childId === child.id)
            .sort((a, b) => b.date.localeCompare(a.date));
          const childPayments = daycarePayments.filter((p) => p.childId === child.id);

          return (
            <div key={child.id} className="space-y-4">
              {/* Child Header Card with Amount Charged Till Current Time */}
              <div className="luxury-card rounded-3xl border border-[#A7F3D0] bg-gradient-to-r from-[#ECFDF5] via-[#FAF8FF] to-white p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={`w-12 h-12 rounded-2xl border font-bold text-sm flex items-center justify-center shrink-0 ${getPastelAvatarClass(
                        child.id,
                      )}`}
                    >
                      {getInitials(child.childName)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-slate-900 truncate">
                          {child.childName}
                        </h2>
                        <StatusLabel label={child.status} tone={getToneForStatus(child.status)} />
                        {chargeSnap.liveSessionInTime && (
                          <StatusLabel
                            label={`Checked In · ${formatTime12(chargeSnap.liveSessionInTime)}`}
                            tone="emerald"
                          />
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {child.enrollmentNo} · {getBranchName(child.branchId)} ·{' '}
                        {isHourly
                          ? `Per Hour Plan (${formatINR(child.hourlyRate)}/hr)`
                          : `Fixed Monthly Plan (${formatINR(child.monthlyFee)}/mo)`}{' '}
                        · {formatMonthLabel(child.billingMonth)}
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setParentGatePassChild(child)}
                          className="min-h-[34px] px-3 py-1.5 rounded-xl border border-[#DDD6FE] bg-white text-xs font-semibold text-[#5B21B6] hover:bg-[#F5F3FF] inline-flex items-center gap-1.5 shadow-2xs"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>View Gate Pass &amp; QR PDF</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {isHourly ? (
                    <div className="rounded-2xl border border-[#6EE7B7] bg-white px-4 py-3 sm:text-right shadow-2xs shrink-0">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#047857] block">
                        Amount Charged Till Current Time
                      </span>
                      <strong className="text-xl font-bold text-[#047857] tabular-nums">
                        {formatINR(chargeSnap.chargedTillNow)}
                      </strong>
                      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        {chargeSnap.totalHoursTillNow} hrs till {currentTimeStr}
                        {chargeSnap.liveRunningFee > 0
                          ? ` (incl. +${formatINR(chargeSnap.liveRunningFee)} live)`
                          : ''}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-[#DDD6FE] bg-white px-4 py-3 sm:text-right shadow-2xs shrink-0">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#5B21B6] block">
                        Monthly Fee
                      </span>
                      <strong className="text-xl font-bold text-[#5B21B6] tabular-nums">
                        {formatINR(chargeSnap.chargedTillNow)}
                      </strong>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#D1FAE5] text-xs tabular-nums">
                  <div className="rounded-2xl bg-white/80 border border-[#EAE6F0] p-3">
                    <span className="text-slate-500 block">
                      {isHourly ? 'Charged Till Now' : 'Total Billed'}
                    </span>
                    <strong className="text-sm font-bold text-slate-900">
                      {formatINR(chargeSnap.chargedTillNow)}
                    </strong>
                  </div>
                  <div className="rounded-2xl bg-white/80 border border-[#EAE6F0] p-3">
                    <span className="text-slate-500 block">
                      {isHourly ? 'Total Hours' : 'Scheduled Timing'}
                    </span>
                    <strong className="text-sm font-bold text-[#5B21B6]">
                      {isHourly
                        ? `${chargeSnap.totalHoursTillNow} hrs`
                        : `${formatTime12(child.scheduledInTime)}–${formatTime12(child.scheduledOutTime)}`}
                    </strong>
                  </div>
                  <div className="rounded-2xl bg-white/80 border border-[#EAE6F0] p-3">
                    <span className="text-slate-500 block">Paid So Far</span>
                    <strong className="text-sm font-bold text-[#047857]">
                      {formatINR(child.paidAmount)}
                    </strong>
                  </div>
                  <div className="rounded-2xl bg-white/80 border border-[#EAE6F0] p-3">
                    <span className="text-slate-500 block">Balance Due</span>
                    <strong
                      className={`text-sm font-bold ${
                        chargeSnap.balanceTillNow > 0 ? 'text-[#BE123C]' : 'text-slate-700'
                      }`}
                    >
                      {formatINR(chargeSnap.balanceTillNow)}
                    </strong>
                  </div>
                </div>

                {/* Online Payment Option via Dummy Payment Gateway */}
                <div className="rounded-2xl border border-[#DDD6FE] bg-white/95 p-3.5 sm:px-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4C1D95]">
                        <CreditCard className="w-3.5 h-3.5 text-[#6D28D9]" />
                        Online Daycare Fee Payment
                      </span>
                      <StatusLabel label="Dummy Gateway · Test Mode" tone="lavender" />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Pay daycare charges online via UPI, Card, or Net Banking (same test gateway as preschool fees).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-500">₹</span>
                      <input
                        type="number"
                        min={1}
                        aria-label={`Payable daycare amount for ${child.childName}`}
                        value={
                          parentCustomAmountByChild[child.id] ??
                          String(
                            chargeSnap.balanceTillNow > 0
                              ? chargeSnap.balanceTillNow
                              : isHourly
                                ? Math.max(child.hourlyRate * 5, 500)
                                : child.monthlyFee || 1000,
                          )
                        }
                        onChange={(e) =>
                          setParentCustomAmountByChild((prev) => ({
                            ...prev,
                            [child.id]: e.target.value,
                          }))
                        }
                        className="w-28 min-h-[38px] rounded-xl border border-[#DDD6FE] bg-white px-2.5 py-1.5 text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C4B5FD]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const rawVal =
                          parentCustomAmountByChild[child.id] ??
                          String(
                            chargeSnap.balanceTillNow > 0
                              ? chargeSnap.balanceTillNow
                              : isHourly
                                ? Math.max(child.hourlyRate * 5, 500)
                                : child.monthlyFee || 1000,
                          );
                        openParentGateway(child, Math.round(Number(rawVal) || 0));
                      }}
                      className={primaryButtonClassName}
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>
                        {chargeSnap.balanceTillNow > 0 ? 'Pay Daycare Fee Online' : 'Pay Online'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Attendance History & Payment Receipts */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 luxury-card rounded-3xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#EFEBF5] bg-[#FAF9FC] flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      Daily In/Out Time Log ({childLogs.length})
                    </h3>
                    {isHourly && (
                      <span className="text-xs font-semibold text-[#047857] tabular-nums">
                        {formatINR(child.hourlyRate)}/hr
                      </span>
                    )}
                  </div>
                  {childLogs.length === 0 ? (
                    <p className="px-5 py-6 text-xs text-slate-500 text-center">
                      No daily check-in/out attendance logged yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F2EEF7]">
                      {childLogs.map((log) => {
                        const isLiveOpen =
                          log.status === 'Present' &&
                          Boolean(log.inTime) &&
                          !log.outTime &&
                          log.id ===
                            daycareAttendance.find(
                              (a) =>
                                a.childId === child.id &&
                                a.date === chargeSnap.liveSessionDate &&
                                !a.outTime,
                            )?.id;
                        return (
                          <div
                            key={log.id}
                            className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900">
                                  {formatShortDate(log.date)}
                                </span>
                                <StatusLabel label={log.status} tone={getToneForStatus(log.status)} />
                              </div>
                              <p className="text-slate-500 mt-0.5">
                                {log.status === 'Absent'
                                  ? 'Marked Absent'
                                  : `${formatTime12(log.inTime)} – ${
                                      log.outTime ? formatTime12(log.outTime) : 'Ongoing (In Daycare)'
                                    }`}
                              </p>
                            </div>
                            <div className="text-right tabular-nums shrink-0">
                              <p className="font-bold text-slate-900">
                                {isLiveOpen
                                  ? `${chargeSnap.liveHours} hrs (live)`
                                  : log.durationHours > 0
                                    ? `${log.durationHours} hrs`
                                    : '—'}
                              </p>
                              <p className="text-[11px] font-semibold text-[#047857]">
                                {isHourly
                                  ? formatINR(
                                      isLiveOpen ? chargeSnap.liveRunningFee : log.hourlyFee,
                                    )
                                  : 'Monthly Plan'}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 luxury-card rounded-3xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#EFEBF5] bg-[#FAF9FC]">
                    <h3 className="text-sm font-bold text-slate-900">
                      Payment Receipts ({childPayments.length})
                    </h3>
                  </div>
                  {childPayments.length === 0 ? (
                    <p className="px-5 py-6 text-xs text-slate-500 text-center">
                      No daycare payments recorded yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F2EEF7]">
                      {childPayments.map((p) => (
                        <div
                          key={p.id}
                          className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-900">
                              {p.receiptNo} · {p.periodLabel}
                            </p>
                            <p className="text-slate-500">
                              {p.paymentMode} · {formatShortDate(p.date)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <strong className="text-sm text-[#047857] tabular-nums">
                              {formatINR(p.amount)}
                            </strong>
                            <button
                              type="button"
                              onClick={() => setReceipt(p)}
                              className={secondaryButtonClassName}
                            >
                              <Printer className="w-3.5 h-3.5 text-[#6D28D9]" />
                              <span>Receipt</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {parentReceiptModal}

        {/* SanskarPay Dummy Payment Gateway Modal for Daycare Parents */}
        <Modal
          open={!!parentGatewayChild}
          onClose={() => {
            if (!parentGatewayProcessing) {
              setParentGatewayChild(null);
            }
          }}
          title="SanskarPay · Dummy Payment Gateway"
          subtitle="Simulated test checkout · No real bank or card charges are made"
          maxWidth="max-w-lg"
        >
          {parentGatewayChild && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#DDD6FE] bg-gradient-to-br from-[#FAF8FF] to-white p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-600">Daycare Child</span>
                  <span className="font-bold text-slate-900">
                    {parentGatewayChild.childName} ({parentGatewayChild.enrollmentNo})
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-600">Plan &amp; Campus</span>
                  <span className="font-semibold text-slate-800 text-right">
                    {parentGatewayChild.billingType === 'hourly'
                      ? `Per Hour (${formatINR(parentGatewayChild.hourlyRate)}/hr)`
                      : `Fixed Monthly (${formatINR(parentGatewayChild.monthlyFee)}/mo)`}{' '}
                    · {getBranchName(parentGatewayChild.branchId)}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#EFEBF5] flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Payable Amount</span>
                  <strong className="text-xl font-bold text-[#4C1D95] tabular-nums">
                    {formatINR(Math.round(Number(parentGatewayAmount) || 0))}
                  </strong>
                </div>
              </div>

              <div className="space-y-2">
                <FieldLabel label="Choose Dummy Payment Method" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        channel: 'UPI' as const,
                        title: 'UPI',
                        detail: 'parent@okaxis',
                      },
                      {
                        channel: 'Card' as const,
                        title: 'Card',
                        detail: '•••• 4242 (Test)',
                      },
                      {
                        channel: 'Net Banking' as const,
                        title: 'Net Banking',
                        detail: 'Demo Bank Ltd.',
                      },
                    ] as const
                  ).map((opt) => {
                    const active = parentGatewayChannel === opt.channel;
                    return (
                      <button
                        key={opt.channel}
                        type="button"
                        onClick={() => setParentGatewayChannel(opt.channel)}
                        className={`rounded-2xl border p-3 text-left transition-all ${
                          active
                            ? 'border-[#6D28D9] bg-[#F5F3FF] ring-2 ring-[#EDE9FE]'
                            : 'border-[#EAE6F0] bg-white hover:border-[#DDD6FE]'
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-900">{opt.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{opt.detail}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-[11.5px] text-[#047857] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  Test Mode: Clicking Pay Now confirms a dummy transaction, auto-generates your
                  daycare receipt, and updates your balance immediately.
                </span>
              </div>

              {parentGatewayError && (
                <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
                  {parentGatewayError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={parentGatewayProcessing}
                  onClick={() => setParentGatewayChild(null)}
                  className={secondaryButtonClassName}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={parentGatewayProcessing || !(Number(parentGatewayAmount) > 0)}
                  onClick={handleConfirmParentGatewayPayment}
                  className={`${primaryButtonClassName} disabled:opacity-60`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {parentGatewayProcessing
                      ? 'Processing Dummy Payment...'
                      : `Complete Dummy Payment (${formatINR(Math.round(Number(parentGatewayAmount) || 0))})`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </Modal>

        <Modal
          open={!!parentGatePassChild}
          onClose={() => setParentGatePassChild(null)}
          title="Child Daycare Gate Pass"
          subtitle={
            parentGatePassChild
              ? `${parentGatePassChild.childName} · ${parentGatePassChild.enrollmentNo}`
              : undefined
          }
          maxWidth="max-w-2xl"
        >
          {parentGatePassChild && (
            <DaycareGatePassCard
              child={parentGatePassChild}
              branch={branches.find((b) => b.id === parentGatePassChild.branchId)}
              branchName={getBranchName(parentGatePassChild.branchId)}
              isPrintable={!receipt}
              canRegenerate={false}
            />
          )}
        </Modal>
      </div>
    );
  }

  const gatePassScannerModal = (
    <DaycareGatePassScannerModal
      open={scannerOpen}
      defaultDate={attDate}
      onClose={() => setScannerOpen(false)}
      onScanSubmit={({ qrPayload, mode, date, time }) =>
        scanDaycareGatePass({ qrPayload, mode, date, time })
      }
      getBranchName={getBranchName}
    />
  );

  const collectFeeOptions = useMemo(
    () =>
      branchChildren
        .filter((c) => c.status === 'Active')
        .map((c) => {
          const bal = Math.max(0, c.totalBilled - c.paidAmount);
          return {
            value: c.id,
            label: `${c.childName} (${c.enrollmentNo})${bal > 0 ? ` — Due ${formatINR(bal)}` : ' — Paid'}`,
          };
        }),
    [branchChildren],
  );

  const collectFeeModal = (
    <Modal
      open={collectModalOpen}
      onClose={() => {
        setCollectModalOpen(false);
        setCollectTarget(null);
      }}
      title="Collect Daycare Fee"
      subtitle={
        collectTarget
          ? `${collectTarget.childName} · ${collectTarget.enrollmentNo}`
          : 'Select a child and record daycare fee payment'
      }
    >
      <div className="space-y-4">
        <div>
          <FieldLabel label="Daycare Child" required />
          <PastelSelect
            ariaLabel="Select Daycare Child"
            placeholder="Choose a daycare child..."
            value={collectTarget?.id || ''}
            onChange={(nextId) => {
              const found = daycareChildren.find((c) => c.id === nextId);
              if (found) populateCollectFields(found);
            }}
            options={collectFeeOptions}
          />
        </div>

        {collectTarget ? (
          <form onSubmit={handleCollectFee} className="space-y-4">
            {collectTarget.billingType === 'hourly' && (
              <div className="grid grid-cols-2 gap-4 bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-3.5">
                <div>
                  <FieldLabel label="Hours Billed" required />
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={cHours}
                    onChange={(e) => {
                      const hrs = Number(e.target.value) || 0;
                      setCHours(e.target.value);
                      if (collectTarget.hourlyRate > 0) {
                        setCAmount(String(Math.round(hrs * collectTarget.hourlyRate)));
                        setCPeriod(
                          `${formatMonthLabel(collectTarget.billingMonth)} · ${hrs} hrs @ ₹${collectTarget.hourlyRate}/hr`,
                        );
                      }
                    }}
                    className={inputClassName}
                  />
                </div>
                <div className="flex flex-col justify-center text-xs">
                  <span className="text-slate-500">Hourly Rate</span>
                  <strong className="text-[#1D4ED8] text-sm">
                    {formatINR(collectTarget.hourlyRate)} / hr
                  </strong>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel label="Amount to Collect (₹)" required />
                <input
                  type="number"
                  min={1}
                  required
                  value={cAmount}
                  onChange={(e) => setCAmount(e.target.value)}
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel label="Payment Mode" required />
                <PastelSelect
                  ariaLabel="Payment Mode"
                  value={cMode}
                  onChange={(v) => setCMode(v === 'Cheque' ? 'Cheque' : 'Cash')}
                  options={PAYMENT_MODES.map((m) => ({ value: m, label: m }))}
                />
              </div>
            </div>

            <div>
              <FieldLabel label="Month / Billing Note" required />
              <input
                required
                value={cPeriod}
                onChange={(e) => setCPeriod(e.target.value)}
                className={inputClassName}
              />
            </div>

            <div>
              <FieldLabel label="Reference / Remarks" />
              <input
                value={cRemarks}
                onChange={(e) => setCRemarks(e.target.value)}
                placeholder="UPI ID, cheque no., or cash note..."
                className={inputClassName}
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setCollectModalOpen(false);
                  setCollectTarget(null);
                }}
                className={secondaryButtonClassName}
              >
                Cancel
              </button>
              <button type="submit" disabled={collecting} className={primaryButtonClassName}>
                {collecting ? 'Saving...' : 'Generate Daycare Receipt'}
              </button>
            </div>
          </form>
        ) : (
          <p className="text-xs text-slate-500 text-center py-4">
            No active daycare children available to collect fees.
          </p>
        )}
      </div>
    </Modal>
  );

  const manualModalChildren = useMemo(() => {
    if (!manualBranchId) return [];
    const q = manualSearch.trim().toLowerCase();
    return daycareChildren.filter((c) => {
      if (c.status !== 'Active' || c.branchId !== manualBranchId) return false;
      if (!q) return true;
      return (
        c.childName.toLowerCase().includes(q) ||
        c.enrollmentNo.toLowerCase().includes(q) ||
        c.parentName.toLowerCase().includes(q) ||
        c.parentPhone.includes(q)
      );
    });
  }, [daycareChildren, manualBranchId, manualSearch]);

  const manualSelectedChild = useMemo(
    () => daycareChildren.find((c) => c.id === manualChildId) || null,
    [daycareChildren, manualChildId],
  );

  const manualSavedLog = useMemo(
    () =>
      manualSelectedChild
        ? daycareAttendance.find(
            (a) => a.childId === manualSelectedChild.id && a.date === manualDate,
          ) || null
        : null,
    [daycareAttendance, manualSelectedChild, manualDate],
  );

  const handleSelectManualChild = (child: DaycareChild) => {
    setManualChildId(child.id);
    setManualError(null);
    const existing = daycareAttendance.find((a) => a.childId === child.id && a.date === manualDate);
    if (existing && existing.status === 'Present') {
      setManualInTime(existing.inTime || child.scheduledInTime || '09:00');
      setManualOutTime(existing.outTime || child.scheduledOutTime || '17:30');
      setManualIncludeOut(Boolean(existing.outTime));
      setManualNotes(existing.notes || '');
    } else {
      setManualInTime(child.scheduledInTime || '09:00');
      setManualOutTime(child.scheduledOutTime || '17:30');
      setManualIncludeOut(true);
      setManualNotes('');
    }
  };

  const submitManualPopupAttendance = async (payload: {
    status: 'Present' | 'Absent';
    inTime?: string | null;
    outTime?: string | null;
    notes?: string;
  }) => {
    if (!manualSelectedChild || savingManualAtt) return;
    setManualError(null);
    if (!manualDate) {
      setManualError('Please select an attendance date.');
      return;
    }
    if (payload.status === 'Present') {
      if (!payload.inTime) {
        setManualError('Please set an In Time.');
        return;
      }
      if (payload.outTime && payload.outTime <= payload.inTime) {
        setManualError(
          `Out Time (${formatTime12(payload.outTime)}) must be later than In Time (${formatTime12(
            payload.inTime,
          )}).`,
        );
        return;
      }
    }
    setSavingManualAtt(true);
    try {
      await saveDaycareAttendance({
        childId: manualSelectedChild.id,
        date: manualDate,
        status: payload.status,
        inTime: payload.status === 'Absent' ? null : payload.inTime || null,
        outTime: payload.status === 'Absent' ? null : payload.outTime || null,
        notes: payload.notes ?? manualNotes,
      });
      setManualAttOpen(false);
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Unable to save manual attendance.');
    } finally {
      setSavingManualAtt(false);
    }
  };

  const manualAttendanceModal = (
    <Modal
      open={manualAttOpen}
      onClose={() => {
        if (!savingManualAtt) setManualAttOpen(false);
      }}
      title="Manual Daycare Attendance"
      subtitle="Select branch, find child, and mark direct In/Out or manual time entry"
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        {/* 1. Branch Selection (Prefilled if selected, otherwise selectable) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <FieldLabel label="Branch" required />
            <PastelSelect
              ariaLabel="Manual Attendance Branch"
              placeholder="Select Branch..."
              disabled={role === 'branch_head'}
              value={role === 'branch_head' ? branchHeadBranchId : manualBranchId}
              onChange={(nextBr) => {
                setManualBranchId(nextBr);
                setManualChildId('');
                setManualError(null);
              }}
              options={daycareBranches.map((b) => ({ value: b.id, label: b.name }))}
            />
          </div>
          <div>
            <FieldLabel label="Attendance Date" required />
            <input
              type="date"
              value={manualDate}
              onChange={(e) => {
                setManualDate(e.target.value);
                setManualError(null);
              }}
              className={inputClassName}
            />
          </div>
        </div>

        {/* 2. Search Student */}
        <div className="space-y-2">
          <FieldLabel label="Search Child" required />
          <div className="relative">
            <Search className="w-4 h-4 text-[#6D28D9] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              disabled={!manualBranchId}
              value={manualSearch}
              onChange={(e) => setManualSearch(e.target.value)}
              placeholder={
                manualBranchId
                  ? 'Search child by name, ID, parent, mobile...'
                  : 'Select a branch first...'
              }
              className={`${inputClassName} pl-10`}
            />
          </div>

          {!manualBranchId ? (
            <div className="rounded-2xl border border-dashed border-[#DDD6FE] bg-[#FAF8FF] px-4 py-4 text-xs text-slate-500 text-center">
              Please select a branch above to view and search daycare children.
            </div>
          ) : manualModalChildren.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#EAE6F0] bg-[#FAF9FC] px-4 py-4 text-xs text-slate-500 text-center">
              No active daycare children found in {getBranchName(manualBranchId)}.
            </div>
          ) : (
            <div className="max-h-44 overflow-y-auto rounded-2xl border border-[#EAE6F0] divide-y divide-[#F2EEF7] bg-white">
              {manualModalChildren.map((child) => {
                const selected = child.id === manualChildId;
                const saved = daycareAttendance.find(
                  (a) => a.childId === child.id && a.date === manualDate,
                );
                const statusText =
                  saved?.status === 'Absent'
                    ? 'Absent'
                    : saved?.status === 'Present' && saved.outTime
                      ? `${formatTime12(saved.inTime)}–${formatTime12(saved.outTime)}`
                      : saved?.status === 'Present' && saved.inTime
                        ? `In ${formatTime12(saved.inTime)}`
                        : 'Not Marked';
                return (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => handleSelectManualChild(child)}
                    className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors ${
                      selected
                        ? 'bg-[#F5F3FF] ring-1 ring-inset ring-[#C4B5FD]'
                        : 'hover:bg-[#FAF8FF]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-full border font-bold text-[11px] flex items-center justify-center shrink-0 ${getPastelAvatarClass(
                          child.id,
                        )}`}
                      >
                        {getInitials(child.childName)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {child.childName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {child.enrollmentNo} · {child.parentName}
                        </p>
                      </div>
                    </div>
                    <StatusLabel
                      label={statusText}
                      tone={
                        saved?.status === 'Absent'
                          ? 'rose'
                          : saved?.status === 'Present'
                            ? 'emerald'
                            : 'slate'
                      }
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. In and Out: Direct In & Out OR Manual Time Entry */}
        {manualSelectedChild && (
          <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEBF5] pb-2.5">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  {manualSelectedChild.childName}{' '}
                  <span className="font-medium text-slate-500">
                    ({manualSelectedChild.enrollmentNo})
                  </span>
                </p>
                <p className="text-[11px] text-slate-500">
                  Scheduled: {formatTime12(manualSelectedChild.scheduledInTime)} –{' '}
                  {formatTime12(manualSelectedChild.scheduledOutTime)}
                  {manualSavedLog?.status === 'Present' && manualSavedLog.inTime
                    ? ` · Logged: ${formatTime12(manualSavedLog.inTime)}${
                        manualSavedLog.outTime
                          ? ` – ${formatTime12(manualSavedLog.outTime)}`
                          : ' (In Daycare)'
                      }`
                    : ''}
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-[#DDD6FE] bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setManualEntryMode('direct');
                    setManualError(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    manualEntryMode === 'direct'
                      ? 'bg-[#6D28D9] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Direct In / Out
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setManualEntryMode('manual');
                    setManualError(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    manualEntryMode === 'manual'
                      ? 'bg-[#6D28D9] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Manual Time Entry
                </button>
              </div>
            </div>

            {manualEntryMode === 'direct' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={savingManualAtt}
                    onClick={() => {
                      const now = getNowHHMM();
                      void submitManualPopupAttendance({
                        status: 'Present',
                        inTime: now,
                        outTime:
                          manualSavedLog?.status === 'Present' ? manualSavedLog.outTime || null : null,
                        notes: manualNotes || 'Direct In marked',
                      });
                    }}
                    className="min-h-[46px] rounded-2xl border-2 border-[#C4B5FD] bg-white hover:bg-[#EDE9FE]/60 px-3 py-2 flex items-center justify-center gap-2 text-xs font-bold text-[#5B21B6] transition-all"
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>Direct In ({formatTime12(getNowHHMM())})</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingManualAtt}
                    onClick={() => {
                      const now = getNowHHMM();
                      const fallbackIn =
                        manualSavedLog?.status === 'Present' && manualSavedLog.inTime
                          ? manualSavedLog.inTime
                          : manualSelectedChild.scheduledInTime || '09:00';
                      void submitManualPopupAttendance({
                        status: 'Present',
                        inTime: fallbackIn,
                        outTime: now,
                        notes: manualNotes || 'Direct Out marked',
                      });
                    }}
                    className="min-h-[46px] rounded-2xl border-2 border-[#6EE7B7] bg-[#ECFDF5] hover:bg-[#D1FAE5] px-3 py-2 flex items-center justify-center gap-2 text-xs font-bold text-[#047857] transition-all"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>Direct Out ({formatTime12(getNowHHMM())})</span>
                  </button>
                </div>

                <div>
                  <FieldLabel label="Remark (Optional)" />
                  <input
                    type="text"
                    value={manualNotes}
                    onChange={(e) => setManualNotes(e.target.value)}
                    placeholder="Optional note..."
                    className={inputClassName}
                  />
                </div>

                <div className="flex justify-between items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={savingManualAtt}
                    onClick={() =>
                      void submitManualPopupAttendance({
                        status: 'Absent',
                        notes: manualNotes || 'Marked absent',
                      })
                    }
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Mark Absent</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualAttOpen(false)}
                    className={secondaryButtonClassName}
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel label="In Time" required />
                    <TimePicker12
                      ariaLabel="Manual Modal In Time"
                      value={manualInTime}
                      onChange={setManualInTime}
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Out Time
                      </label>
                      <button
                        type="button"
                        onClick={() => setManualIncludeOut((v) => !v)}
                        className="text-[11px] font-semibold text-[#6D28D9] hover:underline"
                      >
                        {manualIncludeOut ? 'In Time Only' : 'Add Out Time'}
                      </button>
                    </div>
                    {manualIncludeOut ? (
                      <TimePicker12
                        ariaLabel="Manual Modal Out Time"
                        value={manualOutTime}
                        onChange={setManualOutTime}
                      />
                    ) : (
                      <div className="h-10 rounded-lg border border-dashed border-[#DDD6FE] bg-white px-3 flex items-center text-xs text-slate-500">
                        Not checked out yet
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <FieldLabel label="Remark (Optional)" />
                  <input
                    type="text"
                    value={manualNotes}
                    onChange={(e) => setManualNotes(e.target.value)}
                    placeholder="Optional note..."
                    className={inputClassName}
                  />
                </div>

                {manualIncludeOut && manualOutTime > manualInTime && (
                  <div className="rounded-xl bg-white border border-[#A7F3D0] px-3 py-2 flex items-center justify-between text-xs tabular-nums">
                    <span className="text-slate-600">
                      Duration: <strong>{getDailyDurationHours(manualInTime, manualOutTime)} hrs</strong>
                    </span>
                    {manualSelectedChild.billingType === 'hourly' && (
                      <strong className="text-[#047857]">
                        {formatINR(
                          Math.round(
                            getDailyDurationHours(manualInTime, manualOutTime) *
                              manualSelectedChild.hourlyRate,
                          ),
                        )}
                      </strong>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={savingManualAtt}
                    onClick={() =>
                      void submitManualPopupAttendance({
                        status: 'Absent',
                        notes: manualNotes || 'Marked absent',
                      })
                    }
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Mark Absent</span>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setManualAttOpen(false)}
                      className={secondaryButtonClassName}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingManualAtt}
                      onClick={() =>
                        void submitManualPopupAttendance({
                          status: 'Present',
                          inTime: manualInTime,
                          outTime: manualIncludeOut ? manualOutTime : null,
                          notes: manualNotes,
                        })
                      }
                      className={primaryButtonClassName}
                    >
                      <Save className="w-4 h-4" />
                      <span>{savingManualAtt ? 'Saving...' : 'Save Time'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {manualError && (
          <div className="rounded-xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
            {manualError}
          </div>
        )}
      </div>
    </Modal>
  );

  const receiptModal = (
    <Modal
      open={!!receipt}
      onClose={() => setReceipt(null)}
      title="Daycare Fee Receipt"
      subtitle={receipt ? `Receipt ${receipt.receiptNo}` : undefined}
    >
      {receipt && (
        <>
          <div className="printable-document rounded-3xl border border-[#EAE6F0] overflow-hidden bg-white">
            <div className="h-[4px] w-full pastel-ribbon" />
            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between border-b border-[#EFEBF5] pb-3">
                <div>
                  <img
                    src="/logo.jpg"
                    alt="Sanskar Pre-school and Daycare"
                    className="h-9 w-auto object-contain mb-1"
                  />
                  <p className="text-sm font-bold text-slate-900">Sanskar Daycare Center</p>
                  <p className="text-xs text-slate-500">{getBranchName(receipt.branchId)}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-bold text-[#BE123C]">{receipt.receiptNo}</p>
                  <p className="text-slate-500">{formatShortDate(receipt.date)}</p>
                </div>
              </div>

              <div className="rounded-2xl bg-[#FAF8FF] border border-[#EAE6F0] p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Child Name</span>
                  <strong className="text-slate-900">
                    {daycareChildren.find((c) => c.id === receipt.childId)?.childName ||
                      'Daycare Child'}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Billing Type</span>
                  <strong className="text-slate-900">
                    {receipt.billingType === 'hourly' ? 'Per Hour Charge' : 'Fixed Monthly Charge'}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Period / Hours</span>
                  <strong className="text-slate-900">{receipt.periodLabel}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Mode</span>
                  <strong className="text-slate-900">{receipt.paymentMode}</strong>
                </div>
                <div className="pt-2 border-t border-[#E5E0EE] flex justify-between font-bold text-sm">
                  <span className="text-slate-900">Amount Paid</span>
                  <span className="text-[#047857] tabular-nums">{formatINR(receipt.amount)}</span>
                </div>
              </div>
            </div>
          </div>
          <div className="no-print flex justify-end gap-2 mt-4">
            <button
              type="button"
              onClick={() => setReceipt(null)}
              className={secondaryButtonClassName}
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className={primaryButtonClassName}
            >
              <Printer className="w-4 h-4" />
              <span>Print Receipt</span>
            </button>
          </div>
        </>
      )}
    </Modal>
  );

  // ==========================================================
  // NEXT PAGE: SHIFT PRESCHOOL STUDENT TO DAYCARE ADMIT FORM
  // ==========================================================
  if (admitStudentId) {
    const admitDailyHours = getDailyDurationHours(aInTime, aOutTime);
    const admitScheduledDays = countScheduledDaysInMonth(currentMonthIso, aDaysOfWeek);
    const admitEstimatedMonthlyTotal =
      aBillingType === 'monthly'
        ? Number(aMonthlyFee) || 0
        : Math.round((Number(aHourlyRate) || 0) * (Number(aEstimatedHours) || 0));

    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Daycare Admission · Shift Preschool Student"
          title={
            admitSourceStudent
              ? `Shift ${admitSourceStudent.name} to Daycare`
              : 'Shift Student to Daycare'
          }
          subtitle={
            admitSourceStudent
              ? `Student ${admitSourceStudent.admissionNo} (${admitSourceStudent.className} · ${admitSourceStudent.divisionName}) · Child & parent details prefilled, set time & charges to admit`
              : 'Set daycare schedule and fee plan to complete admission'
          }
          actions={
            <button
              type="button"
              onClick={() =>
                onBackToStudent
                  ? onBackToStudent(admitStudentId)
                  : onReturnToList
                    ? onReturnToList()
                    : closeEditPage()
              }
              className={secondaryButtonClassName}
            >
              <ArrowLeft className="w-4 h-4 text-slate-600" />
              <span>Back to Student Profile</span>
            </button>
          }
        />

        {admitSourceStudent && (
          <div className="luxury-card rounded-3xl border border-[#DDD6FE] bg-gradient-to-r from-[#FAF8FF] via-white to-[#ECFDF5] p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-11 h-11 rounded-2xl border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(
                  admitSourceStudent.id,
                )}`}
              >
                {getInitials(admitSourceStudent.name)}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {admitSourceStudent.name} · {admitSourceStudent.admissionNo}
                </p>
                <p className="text-xs text-slate-500">
                  {admitSourceStudent.className} · {admitSourceStudent.divisionName} ·{' '}
                  {getBranchName(admitSourceStudent.branchId)}
                </p>
              </div>
            </div>
            <StatusLabel label="Prefilled from Preschool Profile" tone="emerald" />
          </div>
        )}

        <form onSubmit={handleShiftStudentAdmit} className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Prefilled Child & Parent Details */}
            <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#C4B5FD] space-y-4">
              <div className="flex items-center gap-2.5 border-b border-[#EFEBF5] pb-3">
                <span className="w-8 h-8 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center">
                  <Baby className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Prefilled Child &amp; Parent Details
                  </h3>
                  <p className="text-xs text-slate-500">
                    Carried over from student profile · edit if required
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel label="Child Full Name" required />
                  <input
                    required
                    value={aName}
                    onChange={(e) => setAName(e.target.value)}
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Date of Birth" required />
                  <input
                    type="date"
                    required
                    value={aDob}
                    onChange={(e) => setADob(e.target.value)}
                    className={inputClassName}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel label="Daycare Branch" required />
                  <PastelSelect
                    ariaLabel="Daycare Branch"
                    disabled={role === 'branch_head'}
                    value={role === 'branch_head' ? branchHeadBranchId : aBranch}
                    onChange={setABranch}
                    options={daycareBranches.map((b) => ({ value: b.id, label: b.name }))}
                  />
                </div>
                <div>
                  <FieldLabel label="Blood Group" />
                  <input
                    value={aBloodGroup}
                    onChange={(e) => setABloodGroup(e.target.value)}
                    placeholder="e.g. B+"
                    className={inputClassName}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel label="Parent Name" required />
                  <input
                    required
                    value={aParentName}
                    onChange={(e) => setAParentName(e.target.value)}
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Mobile Number" required />
                  <input
                    required
                    value={aPhone}
                    onChange={(e) => setAPhone(e.target.value)}
                    className={inputClassName}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel label="Parent Email" />
                  <input
                    type="email"
                    data-no-autocase="true"
                    value={aParentEmail}
                    onChange={(e) => setAParentEmail(e.target.value)}
                    placeholder="parent@example.com"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Parent Occupation" />
                  <input
                    value={aParentOccupation}
                    onChange={(e) => setAParentOccupation(e.target.value)}
                    placeholder="e.g. Software Engineer"
                    className={inputClassName}
                  />
                </div>
              </div>

              <div>
                <FieldLabel label="Emergency Contact" />
                <input
                  value={aEmergency}
                  onChange={(e) => setAEmergency(e.target.value)}
                  className={inputClassName}
                />
              </div>

              <div>
                <FieldLabel label="Care / Allergy Note" />
                <input
                  value={aMedical}
                  onChange={(e) => setAMedical(e.target.value)}
                  className={inputClassName}
                />
              </div>
            </div>

            {/* Required Time & Charges Setup */}
            <div className="space-y-5">
              <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#93C5FD] space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-[#EFEBF5] pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-xl bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center">
                      <Clock className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Time Setup (From – To)</h3>
                      <p className="text-xs text-slate-500">Set daily daycare timing &amp; weekdays</p>
                    </div>
                  </div>
                  <StatusLabel
                    label={getDailyDurationLabel(aInTime, aOutTime)}
                    tone="sky"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <FieldLabel label="Daily In Time" required />
                    <TimePicker12
                      ariaLabel="Daily In Time"
                      value={aInTime}
                      onChange={(v) => {
                        setAInTime(v);
                        syncAdmitScheduleHours(v, aOutTime, aDaysOfWeek);
                      }}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Daily Out Time" required />
                    <TimePicker12
                      ariaLabel="Daily Out Time"
                      value={aOutTime}
                      onChange={(v) => {
                        setAOutTime(v);
                        syncAdmitScheduleHours(aInTime, v, aDaysOfWeek);
                      }}
                    />
                  </div>
                </div>

                <WeekdayPicker
                  value={aDaysOfWeek}
                  onChange={(nextDays) => {
                    setADaysOfWeek(nextDays);
                    syncAdmitScheduleHours(aInTime, aOutTime, nextDays);
                  }}
                  billingMonth={currentMonthIso}
                />
              </div>

              <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#6EE7B7] space-y-4">
                <div className="flex items-center gap-2.5 border-b border-[#EFEBF5] pb-3">
                  <span className="w-8 h-8 rounded-xl bg-[#D1FAE5] text-[#047857] flex items-center justify-center">
                    <ReceiptIndianRupee className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Daycare Charges Setup</h3>
                    <p className="text-xs text-slate-500">
                      Choose Monthly fixed plan or Hourly fee calculation
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      ['monthly', 'Fixed Monthly Fee'],
                      ['hourly', 'Per Hour Charge'],
                    ] as const
                  ).map(([typeKey, label]) => (
                    <button
                      key={typeKey}
                      type="button"
                      onClick={() => {
                        setABillingType(typeKey);
                        if (typeKey === 'hourly') {
                          syncAdmitScheduleHours(aInTime, aOutTime, aDaysOfWeek);
                        }
                      }}
                      className={`min-h-[42px] px-3 py-2 rounded-2xl border text-xs font-semibold transition-all ${
                        aBillingType === typeKey
                          ? 'bg-[#047857] border-[#047857] text-white shadow-xs'
                          : 'bg-white border-[#EAE6F0] text-slate-700 hover:border-[#6EE7B7]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {aBillingType === 'monthly' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <FieldLabel label="Fixed Monthly Charge (₹)" required />
                      <input
                        type="number"
                        min={0}
                        required
                        value={aMonthlyFee}
                        onChange={(e) => setAMonthlyFee(e.target.value)}
                        className={inputClassName}
                      />
                    </div>
                    <div>
                      <FieldLabel label="Monthly Due Date" required />
                      <input
                        type="date"
                        required
                        value={aDueDate}
                        onChange={(e) => setADueDate(e.target.value)}
                        className={inputClassName}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <FieldLabel label="Rate / Hour (₹)" required />
                        <input
                          type="number"
                          min={1}
                          required
                          value={aHourlyRate}
                          onChange={(e) => setAHourlyRate(e.target.value)}
                          className={inputClassName}
                        />
                      </div>
                      <div>
                        <FieldLabel label="Monthly Hours" required />
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          required
                          value={aEstimatedHours}
                          onChange={(e) => setAEstimatedHours(e.target.value)}
                          className={inputClassName}
                        />
                      </div>
                      <div>
                        <FieldLabel label="Due Date" required />
                        <input
                          type="date"
                          required
                          value={aDueDate}
                          onChange={(e) => setADueDate(e.target.value)}
                          className={inputClassName}
                        />
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[#065F46]">
                        {admitDailyHours} hrs/day × {admitScheduledDays} days ({formatDaysSummary(aDaysOfWeek)}) ={' '}
                        <strong>{Number(aEstimatedHours) || 0} hrs</strong>
                      </span>
                      <span className="font-bold text-[#047857] tabular-nums">
                        Estimated Total: {formatINR(admitEstimatedMonthlyTotal)}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      onBackToStudent
                        ? onBackToStudent(admitStudentId)
                        : onReturnToList
                          ? onReturnToList()
                          : closeEditPage()
                    }
                    className={secondaryButtonClassName}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={admitting || daycareBranches.length === 0}
                    className={primaryButtonClassName}
                  >
                    <Save className="w-4 h-4" />
                    <span>{admitting ? 'Admitting to Daycare...' : 'Submit Daycare Admission'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>
    );
  }

  // ==========================================================
  // NEXT PAGE: DAYCARE CHILD DETAIL VIEW (Profile, Gate Pass, Edit)
  // ==========================================================
  if (editingChild) {
    const monthlyStatus = getDaycareMonthlyStatus(editingChild);
    const balanceDue = Math.max(0, editingChild.totalBilled - editingChild.paidAmount);
    const branchObj = branches.find((b) => b.id === editingChild.branchId);
    const chargeSnap = computeDaycareHourlyChargeSnapshot(
      editingChild,
      daycareAttendance,
      nowTick,
    );
    const currentTimeLabel = nowTick.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    const scheduledMonthlyHours = computeScheduledMonthlyHours(
      eInTime,
      eOutTime,
      eDaysOfWeek,
      currentMonthIso,
    );
    const scheduledDaysCount = countScheduledDaysInMonth(currentMonthIso, eDaysOfWeek);
    const previewTotal =
      eBillingType === 'monthly'
        ? Number(eMonthlyFee) || 0
        : Math.round((Number(eHourlyRate) || 0) * (Number(eHoursBilled) || 0));

    const presentLogsCount = editChildAttendance.filter((a) => a.status === 'Present').length;
    const absentLogsCount = editChildAttendance.filter((a) => a.status === 'Absent').length;
    const totalLoggedHours =
      Math.round(
        editChildAttendance
          .filter((a) => a.status === 'Present')
          .reduce((s, a) => s + (a.durationHours || 0), 0) * 100,
      ) / 100;

    const handleDownloadProfilePdf = () => {
      const prevTitle = document.title;
      const safeName = editingChild.childName.replace(/[^A-Za-z0-9]+/g, '_');
      document.title = `${editingChild.enrollmentNo}_${safeName}_Daycare_Profile`;
      window.print();
      window.setTimeout(() => {
        document.title = prevTitle;
      }, 500);
    };

    const detailTabLabel =
      detailTab === 'gate-pass'
        ? 'Gate Pass Card'
        : detailTab === 'edit'
          ? 'Edit Details'
          : 'Child Profile';

    return (
      <div className="space-y-5">
        <div className="no-print space-y-4">
          <PageHeader
            eyebrow={`Daycare · ${detailTabLabel}`}
            title={`${editingChild.childName} (${editingChild.enrollmentNo})`}
            subtitle={`${getBranchName(editingChild.branchId)} · ${
              editingChild.billingType === 'hourly'
                ? `Per Hour Plan (${formatINR(editingChild.hourlyRate)}/hr)`
                : `Fixed Monthly Plan (${formatINR(editingChild.monthlyFee)}/mo)`
            }`}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={closeEditPage}
                  className={secondaryButtonClassName}
                >
                  <ArrowLeft className="w-4 h-4 text-slate-600" />
                  <span>Back to Daycare List</span>
                </button>
                {detailTab === 'profile' && (
                  <button
                    type="button"
                    onClick={handleDownloadProfilePdf}
                    className={primaryButtonClassName}
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Profile PDF</span>
                  </button>
                )}
                {detailTab !== 'edit' && (
                  <button
                    type="button"
                    onClick={() => setDetailTab('edit')}
                    className={secondaryButtonClassName}
                  >
                    <Edit3 className="w-4 h-4 text-[#6D28D9]" />
                    <span>Edit Details</span>
                  </button>
                )}
                {balanceDue > 0 && (
                  <button
                    type="button"
                    onClick={() => openCollectModal(editingChild)}
                    className={primaryButtonClassName}
                  >
                    <ReceiptIndianRupee className="w-4 h-4" />
                    <span>Collect {monthlyStatus} Fee ({formatINR(balanceDue)})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    if (window.confirm(`Delete "${editingChild.childName}" from Daycare?`)) {
                      await deleteDaycareChild(editingChild.id);
                      closeEditPage();
                    }
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
                </button>
              </div>
            }
          />

          <TabMenuBar
            tabs={[
              {
                key: 'profile',
                label: 'Child Profile',
                icon: User,
                activeTone: 'rose',
              },
              {
                key: 'gate-pass',
                label: 'Gate Pass Card',
                icon: BadgeCheck,
                activeTone: 'lavender',
              },
              {
                key: 'edit',
                label: 'Edit Details',
                icon: Edit3,
                activeTone: 'sky',
              },
            ]}
            activeKey={detailTab}
            onChange={setDetailTab}
            className="mb-1"
          />
        </div>

        {/* ============================================================ */}
        {/* TAB 1: CHILD PROFILE (PRINTABLE A4 + ATTENDANCE & RECEIPTS)  */}
        {/* ============================================================ */}
        {detailTab === 'profile' && (
          <div className="space-y-5">
            {editingChild.billingType === 'hourly' && (
              <div className="no-print luxury-card rounded-3xl border border-[#A7F3D0] bg-gradient-to-r from-[#ECFDF5] via-[#FAF8FF] to-white p-4 sm:px-5 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 items-center">
                <div className="col-span-2 lg:col-span-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#047857] block">
                    Charged Till Current Time
                  </span>
                  <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
                    <strong className="text-xl font-bold text-[#047857] tabular-nums">
                      {formatINR(chargeSnap.chargedTillNow)}
                    </strong>
                    <span className="text-[11px] text-slate-500">as of {currentTimeLabel}</span>
                  </div>
                  {chargeSnap.liveRunningFee > 0 && chargeSnap.liveSessionInTime && (
                    <p className="text-[11px] font-semibold text-[#5B21B6] mt-0.5 tabular-nums">
                      Live since {formatTime12(chargeSnap.liveSessionInTime)}: +{chargeSnap.liveHours}h (
                      +{formatINR(chargeSnap.liveRunningFee)})
                    </p>
                  )}
                </div>
                <div className="rounded-2xl bg-white/85 border border-[#EAE6F0] px-3.5 py-2.5 text-xs tabular-nums">
                  <span className="text-slate-500 block">Hours Till Now</span>
                  <strong className="text-sm font-bold text-slate-900">
                    {chargeSnap.totalHoursTillNow} hrs
                  </strong>
                  <span className="text-[11px] text-slate-500 ml-1">
                    @ {formatINR(editingChild.hourlyRate)}/hr
                  </span>
                </div>
                <div className="rounded-2xl bg-white/85 border border-[#EAE6F0] px-3.5 py-2.5 text-xs tabular-nums">
                  <span className="text-slate-500 block">Paid So Far</span>
                  <strong className="text-sm font-bold text-[#047857]">
                    {formatINR(editingChild.paidAmount)}
                  </strong>
                  <span className="text-[11px] text-slate-500 block">
                    {formatMonthLabel(editingChild.billingMonth)}
                  </span>
                </div>
                <div className="rounded-2xl bg-white/85 border border-[#EAE6F0] px-3.5 py-2.5 text-xs tabular-nums">
                  <span className="text-slate-500 block">Balance Till Now</span>
                  <strong
                    className={`text-sm font-bold ${
                      chargeSnap.balanceTillNow > 0 ? 'text-[#BE123C]' : 'text-slate-700'
                    }`}
                  >
                    {formatINR(chargeSnap.balanceTillNow)}
                  </strong>
                  <span className="text-[11px] text-slate-500 block">Status: {monthlyStatus}</span>
                </div>
              </div>
            )}

            {/* Printable A4 Daycare Child Profile Sheet */}
            <div className="pb-1 print:overflow-visible print:pb-0">
              <div
                className={`${
                  !receipt ? 'printable-document ' : ''
                }a4-sheet w-full max-w-[794px] sm:min-h-[960px] mx-auto rounded-2xl border border-[#DDD6FE] bg-white shadow-[0_18px_46px_-18px_rgba(30,27,75,0.16)] overflow-hidden flex flex-col`}
              >
                <div className="h-[5px] w-full pastel-ribbon shrink-0" />

                {/* School Header */}
                <div className="px-4 py-4 sm:px-7 sm:py-5 bg-gradient-to-r from-white via-[#F0FDF7] to-[#FFF1F3] border-b border-[#EFEBF5] flex flex-col sm:flex-row print:flex-row items-start sm:items-center print:items-center justify-between gap-3 sm:gap-4 shrink-0 print-avoid-break">
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <img
                      src="/logo.jpg"
                      alt="Sanskar Pre-school and Daycare"
                      className="h-11 sm:h-14 w-auto object-contain shrink-0 mix-blend-multiply"
                    />
                    <div className="space-y-0.5 min-w-0">
                      <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 leading-tight">
                        Sanskar Pre-school &amp; Daycare
                      </h2>
                      <p className="text-xs font-bold text-[#6D28D9]">
                        {branchObj?.name || getBranchName(editingChild.branchId)}
                        {branchObj?.code ? ` (${branchObj.code})` : ''}
                      </p>
                      <p className="text-xs font-semibold text-slate-700">
                        Daycare Child Profile ·{' '}
                        <strong className="text-slate-900">
                          {formatMonthLabel(editingChild.billingMonth)}
                        </strong>
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-start sm:items-end print:items-end gap-1.5 shrink-0 text-[11px] text-left sm:text-right print:text-right w-full sm:w-auto sm:max-w-[215px]">
                    <p className="font-medium text-slate-700 flex items-start flex-row sm:flex-row-reverse print:flex-row-reverse gap-1.5 leading-snug">
                      <MapPin className="w-3.5 h-3.5 text-[#BE123C] shrink-0 mt-0.5" />
                      <span>{branchObj?.address || 'Campus'}</span>
                    </p>
                    {branchObj?.phone && (
                      <p className="font-semibold text-slate-800 flex items-center flex-row sm:flex-row-reverse print:flex-row-reverse gap-1.5 tabular-nums">
                        <Phone className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                        <PhoneLink phone={branchObj.phone} />
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex-1 p-4 sm:p-7 flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    {/* Child Photo + Core Identity */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 gap-4 sm:gap-5 items-start print-avoid-break">
                      <div className="sm:col-span-3 print:col-span-3 flex flex-col items-center">
                        {editingChild.photoUrl ? (
                          <div className="w-28 sm:w-36 aspect-[4/5] rounded-2xl border-2 border-[#DDD6FE] bg-white overflow-hidden shadow-xs">
                            <img
                              src={editingChild.photoUrl}
                              alt={editingChild.childName}
                              className="w-full h-full object-cover object-top"
                            />
                          </div>
                        ) : (
                          <div
                            className={`w-28 sm:w-36 aspect-[4/5] rounded-2xl border-2 border-dashed border-[#C4B5FD] p-2.5 flex flex-col items-center justify-center text-center shadow-xs ${getPastelAvatarClass(
                              editingChild.id,
                            )}`}
                          >
                            <span className="text-2xl font-bold tracking-tight">
                              {getInitials(editingChild.childName)}
                            </span>
                            <p className="text-[11px] font-bold mt-2">Daycare Child</p>
                            <p className="text-[9.5px] opacity-75 mt-0.5">Add photo in Edit</p>
                          </div>
                        )}
                      </div>

                      <div className="sm:col-span-9 print:col-span-9 space-y-3 min-w-0">
                        <div className="rounded-2xl bg-gradient-to-r from-[#FAF8FF] via-white to-[#FFF5F7] border border-[#DDD6FE]/80 px-4 py-3 flex flex-col sm:flex-row print:flex-row items-start sm:items-center print:items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <p className="text-[10.5px] font-semibold text-[#6D28D9]">
                              Daycare Child Details
                            </p>
                            <h3 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 leading-snug break-words">
                              {editingChild.childName}
                            </h3>
                            <p className="text-xs font-medium text-slate-600 mt-0.5">
                              Enrollment No:{' '}
                              <strong className="text-[#BE123C]">
                                {editingChild.enrollmentNo}
                              </strong>
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <StatusLabel
                              label={
                                editingChild.billingType === 'hourly'
                                  ? 'Hourly Plan'
                                  : 'Monthly Plan'
                              }
                              tone="lavender"
                            />
                            <StatusLabel
                              label={editingChild.status}
                              tone={getToneForStatus(editingChild.status)}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 print:grid-cols-3 gap-2.5 sm:gap-3 text-xs">
                          <div className="rounded-2xl border border-[#EAE6F0] bg-[#FCFBFE] px-3.5 py-2.5">
                            <span className="text-[10.5px] font-bold text-slate-500 block">
                              Date of Birth
                            </span>
                            <span className="text-sm font-bold text-slate-900 mt-0.5 block tabular-nums">
                              {formatShortDate(editingChild.dob)}
                            </span>
                          </div>
                          <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3]/65 px-3.5 py-2.5">
                            <span className="text-[10.5px] font-bold text-[#9F1239] block">
                              Blood Group
                            </span>
                            <span className="text-sm font-bold text-[#BE123C] mt-0.5 block">
                              {editingChild.bloodGroup?.trim() || 'Not Recorded'}
                            </span>
                          </div>
                          <div className="col-span-2 sm:col-span-1 print:col-span-1 rounded-2xl border border-[#EAE6F0] bg-[#FCFBFE] px-3.5 py-2.5">
                            <span className="text-[10.5px] font-bold text-slate-500 block">
                              Fee Status
                            </span>
                            <span className="mt-1 inline-block">
                              <StatusLabel
                                label={monthlyStatus}
                                tone={getToneForStatus(monthlyStatus)}
                              />
                            </span>
                          </div>
                        </div>

                        <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF9E7] px-3.5 py-2.5 text-xs">
                          <span className="text-[10.5px] font-bold text-[#B45309] flex items-center gap-1.5">
                            <HeartPulse className="w-3.5 h-3.5" />
                            Care, Health &amp; Allergy Notes
                          </span>
                          <p className="text-xs font-semibold text-slate-800 mt-0.5 leading-relaxed">
                            {editingChild.medicalNotes || 'No known allergies.'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Parent & Emergency Contact Band */}
                    <div className="space-y-2.5 pt-2 border-t border-[#EFEBF5] print-avoid-break">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center">
                          <UserCheck className="w-3.5 h-3.5" />
                        </span>
                        <h3 className="text-xs font-semibold text-slate-800">
                          Parent / Guardian &amp; Emergency Contact
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-2xl border border-[#BFDBFE] bg-[#F8FBFF] px-3.5 py-3">
                          <span className="text-[10.5px] font-bold text-[#1D4ED8] block">
                            Parent / Guardian
                          </span>
                          <strong className="text-sm font-bold text-slate-900 mt-0.5 block">
                            {editingChild.parentName}
                          </strong>
                          <span className="text-xs font-semibold text-slate-700 tabular-nums mt-0.5 block">
                            <PhoneLink phone={editingChild.parentPhone} />
                          </span>
                          {editingChild.parentEmail && (
                            <span className="text-[11px] text-slate-600 mt-0.5 block break-all">
                              {editingChild.parentEmail}
                            </span>
                          )}
                          {editingChild.parentOccupation && (
                            <span className="text-[11px] text-slate-500 mt-0.5 block">
                              Occupation: {editingChild.parentOccupation}
                            </span>
                          )}
                        </div>
                        <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3]/50 px-3.5 py-3">
                          <span className="text-[10.5px] font-bold text-[#BE123C] block">
                            Emergency Contact
                          </span>
                          <strong className="text-sm font-bold text-[#BE123C] mt-0.5 block tabular-nums">
                            <PhoneLink phone={editingChild.emergencyContact || editingChild.parentPhone} />
                          </strong>
                          <span className="text-[11px] text-slate-500 mt-0.5 block">
                            Priority Alert Number
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Schedule & Billing Summary Band */}
                    <div className="space-y-2.5 pt-2 border-t border-[#EFEBF5] print-avoid-break">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-[#ECFDF5] text-[#047857] flex items-center justify-center">
                          <Clock className="w-3.5 h-3.5" />
                        </span>
                        <h3 className="text-xs font-semibold text-slate-800">
                          Daycare Schedule &amp; Billing Summary
                        </h3>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 gap-2.5 text-xs tabular-nums">
                        <div className="rounded-2xl border border-[#EAE6F0] bg-[#FCFBFE] px-3.5 py-2.5">
                          <span className="text-[10.5px] font-bold text-slate-500 block">
                            Stay Window
                          </span>
                          <strong className="text-xs font-bold text-slate-900 mt-0.5 block">
                            {formatTime12(editingChild.scheduledInTime)} –{' '}
                            {formatTime12(editingChild.scheduledOutTime)}
                          </strong>
                          <span className="text-[10.5px] text-slate-500 block">
                            {formatDaysSummary(editingChild.daysOfWeek)}
                          </span>
                        </div>
                        <div className="rounded-2xl border border-[#EAE6F0] bg-[#FCFBFE] px-3.5 py-2.5">
                          <span className="text-[10.5px] font-bold text-slate-500 block">
                            Plan Rate
                          </span>
                          <strong className="text-sm font-bold text-[#5B21B6] mt-0.5 block">
                            {editingChild.billingType === 'hourly'
                              ? `${formatINR(editingChild.hourlyRate)}/hr`
                              : `${formatINR(editingChild.monthlyFee)}/mo`}
                          </strong>
                          <span className="text-[10.5px] text-slate-500 block">
                            {editingChild.billingType === 'hourly'
                              ? 'Hourly Billing'
                              : 'Fixed Monthly'}
                          </span>
                        </div>
                        <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/60 px-3.5 py-2.5">
                          <span className="text-[10.5px] font-bold text-[#047857] block">
                            Paid Amount
                          </span>
                          <strong className="text-sm font-bold text-[#047857] mt-0.5 block">
                            {formatINR(editingChild.paidAmount)}
                          </strong>
                          <span className="text-[10.5px] text-slate-500 block">
                            Billed: {formatINR(editingChild.totalBilled)}
                          </span>
                        </div>
                        <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3]/60 px-3.5 py-2.5">
                          <span className="text-[10.5px] font-bold text-[#BE123C] block">
                            Balance Due
                          </span>
                          <strong className="text-sm font-bold text-[#BE123C] mt-0.5 block">
                            {formatINR(balanceDue)}
                          </strong>
                          <span className="text-[10.5px] text-slate-500 block">
                            Due: {formatShortDate(editingChild.dueDate)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Attendance Summary Strip */}
                    <div className="pt-2 border-t border-[#EFEBF5] print-avoid-break">
                      <p className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5 mb-2">
                        <CalendarCheck2 className="w-3.5 h-3.5 text-[#6D28D9]" />
                        <span>
                          Daycare Attendance Summary ({editChildAttendance.length} Logged Days)
                        </span>
                      </p>
                      <div className="grid grid-cols-3 gap-2.5 text-center text-xs tabular-nums">
                        <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] py-2.5 px-3">
                          <p className="font-bold text-[#047857] text-sm">{presentLogsCount}</p>
                          <p className="text-[10.5px] font-semibold text-[#065F46]">Present Days</p>
                        </div>
                        <div className="rounded-xl border border-[#FECDD6] bg-[#FFF1F3] py-2.5 px-3">
                          <p className="font-bold text-[#BE123C] text-sm">{absentLogsCount}</p>
                          <p className="text-[10.5px] font-semibold text-[#9F1239]">Absent Days</p>
                        </div>
                        <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] py-2.5 px-3">
                          <p className="font-bold text-[#5B21B6] text-sm">{totalLoggedHours} hrs</p>
                          <p className="text-[10.5px] font-semibold text-[#5B21B6]">Total Stay</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Document Footer */}
                  <div className="pt-4 border-t border-[#EFEBF5] flex flex-col sm:flex-row print:flex-row items-start sm:items-center print:items-center justify-between gap-1.5 text-[11px] text-slate-500 print-avoid-break">
                    <span>Official Daycare Child Profile · Sanskar Pre-school and Daycare</span>
                    <span className="font-semibold text-slate-700">
                      Principal / Authorised Signature
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 2: GATE PASS CARD WITH UNIQUE QR & PDF DOWNLOAD          */}
        {/* ============================================================ */}
        {detailTab === 'gate-pass' && (
          <DaycareGatePassCard
            child={editingChild}
            branch={branchObj}
            branchName={getBranchName(editingChild.branchId)}
            isPrintable={!receipt && !scannerOpen}
            canRegenerate
            onRegenerateQr={async () => {
              await regenerateDaycareGatePass(editingChild.id);
            }}
          />
        )}

        {/* ============================================================ */}
        {/* TAB 3: EDIT DETAILS FORM                                     */}
        {/* ============================================================ */}
        {detailTab === 'edit' && (
        <form onSubmit={handleSaveEdit} className="space-y-5">
          {/* Status + Monthly Fee Overview Strip */}
          <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#FDBA74] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold text-slate-500">
                Child Status in Daycare
              </p>
              <p className="text-xs text-slate-600">
                Set child as <strong>Active</strong> for regular daycare billing, or{' '}
                <strong>Inactive</strong> if paused or discontinued.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {(['Active', 'Inactive'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setEStatus(st)}
                  className={`min-h-[38px] px-4 py-1.5 rounded-2xl border text-xs font-semibold transition-all ${eStatus === st
                    ? st === 'Active'
                      ? 'bg-[#D1FAE5] border-[#6EE7B7] text-[#047857] shadow-2xs'
                      : 'bg-[#FFE4E8] border-[#FDA4AF] text-[#BE123C] shadow-2xs'
                    : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600 hover:bg-white'
                    }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Section 1: Minimal Child & Parent Details */}
            <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#C4B5FD] space-y-4">
              <div className="flex items-center gap-2.5 border-b border-[#EFEBF5] pb-3">
                <span className="w-8 h-8 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center">
                  <Baby className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Child &amp; Parent Details</h3>
                  <p className="text-xs text-slate-500">Profile photo, basic information &amp; parent contacts</p>
                </div>
              </div>

              <ProfilePhotoPicker
                idPrefix={`daycare-photo-${editingChild.id}`}
                avatarKey={editingChild.id}
                displayName={eName || editingChild.childName}
                photoUrl={ePhotoUrl}
                error={ePhotoError}
                folder="profiles"
                onChangePhoto={setEPhotoUrl}
                onError={setEPhotoError}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel label="Child Name" required />
                  <input
                    required
                    value={eName}
                    onChange={(e) => setEName(e.target.value)}
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Date of Birth" required />
                  <input
                    type="date"
                    required
                    value={eDob}
                    onChange={(e) => setEDob(e.target.value)}
                    className={inputClassName}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel label="Branch" required />
                  <PastelSelect
                    ariaLabel="Branch"
                    disabled={role === 'branch_head'}
                    value={role === 'branch_head' ? branchHeadBranchId : eBranch}
                    onChange={setEBranch}
                    options={daycareBranches.map((b) => ({ value: b.id, label: b.name }))}
                  />
                </div>
                <div>
                  <FieldLabel label="Blood Group" />
                  <input
                    value={eBloodGroup}
                    onChange={(e) => setEBloodGroup(e.target.value)}
                    placeholder="e.g. O+, A+, B+"
                    className={inputClassName}
                  />
                </div>
              </div>

              <div>
                <FieldLabel label="Parent Name" required />
                <input
                  required
                  value={eParentName}
                  onChange={(e) => setEParentName(e.target.value)}
                  className={inputClassName}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel label="Parent Email" />
                  <input
                    type="email"
                    data-no-autocase="true"
                    value={eParentEmail}
                    onChange={(e) => setEParentEmail(e.target.value)}
                    placeholder="parent@example.com"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Parent Occupation" />
                  <input
                    value={eParentOccupation}
                    onChange={(e) => setEParentOccupation(e.target.value)}
                    placeholder="e.g. Architect, Software Engineer"
                    className={inputClassName}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel label="Mobile Number" required />
                  <input
                    required
                    value={ePhone}
                    onChange={(e) => setEPhone(e.target.value)}
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Emergency Contact" />
                  <input
                    value={eEmergency}
                    onChange={(e) => setEEmergency(e.target.value)}
                    className={inputClassName}
                  />
                </div>
              </div>

              <div>
                <FieldLabel label="Care / Allergy Note" />
                <input
                  value={eMedical}
                  onChange={(e) => setEMedical(e.target.value)}
                  className={inputClassName}
                />
              </div>
            </div>

            {/* Section 2: Time Setup & Fees Setup */}
            <div className="space-y-5">
              {/* Time Setup */}
              <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#93C5FD] space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-[#EFEBF5] pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-xl bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center">
                      <Clock className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Time Setup (From – To)</h3>
                      <p className="text-xs text-slate-500">Daily daycare stay window</p>
                    </div>
                  </div>
                  <StatusLabel
                    label={getDailyDurationLabel(eInTime, eOutTime)}
                    tone="sky"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <FieldLabel label="In Time" required />
                    <TimePicker12
                      ariaLabel="In Time"
                      value={eInTime}
                      onChange={(v) => {
                        setEInTime(v);
                        syncEditScheduleHours(v, eOutTime, eDaysOfWeek);
                      }}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Out Time" required />
                    <TimePicker12
                      ariaLabel="Out Time"
                      value={eOutTime}
                      onChange={(v) => {
                        setEOutTime(v);
                        syncEditScheduleHours(eInTime, v, eDaysOfWeek);
                      }}
                    />
                  </div>
                </div>

                <div className="rounded-2xl bg-[#EFF6FF]/75 border border-[#BFDBFE] p-3.5">
                  <WeekdayPicker
                    value={eDaysOfWeek}
                    onChange={(nextDays) => {
                      setEDaysOfWeek(nextDays);
                      syncEditScheduleHours(eInTime, eOutTime, nextDays);
                    }}
                    billingMonth={currentMonthIso}
                  />
                </div>
              </div>

              {/* Charges & Monthly Fees Setup */}
              <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#86EFAC] space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-[#EFEBF5] pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-xl bg-[#D1FAE5] text-[#047857] flex items-center justify-center">
                      <ReceiptIndianRupee className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Charges &amp; Monthly Fee</h3>
                      <p className="text-xs text-slate-500">Per Hour or Fixed Monthly plan</p>
                    </div>
                  </div>
                  <StatusLabel
                    label={`This Month: ${monthlyStatus}`}
                    tone={getToneForStatus(monthlyStatus)}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['monthly', 'Fixed Monthly Charge'],
                      ['hourly', 'Per Hour Charge'],
                    ] as const
                  ).map(([typeKey, label]) => (
                    <button
                      key={typeKey}
                      type="button"
                      onClick={() => {
                        setEBillingType(typeKey);
                        if (typeKey === 'hourly') {
                          syncEditScheduleHours(eInTime, eOutTime, eDaysOfWeek);
                        }
                      }}
                      className={`min-h-[38px] px-3 py-1.5 rounded-2xl border text-xs font-semibold transition-all ${eBillingType === typeKey
                        ? 'bg-[#047857] border-[#047857] text-white'
                        : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-700'
                        }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {eBillingType === 'monthly' ? (
                  <div>
                    <FieldLabel label="Fixed Monthly Fee (₹)" required />
                    <input
                      type="number"
                      min={0}
                      required
                      value={eMonthlyFee}
                      onChange={(e) => setEMonthlyFee(e.target.value)}
                      className={inputClassName}
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <FieldLabel label="Charge Per Hour (₹)" required />
                        <input
                          type="number"
                          min={1}
                          required
                          value={eHourlyRate}
                          onChange={(e) => setEHourlyRate(e.target.value)}
                          className={inputClassName}
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label className="block text-xs font-semibold text-slate-700">
                            Monthly Billed Hours <span className="text-[#E11D48]">*</span>
                          </label>
                          {Number(eHoursBilled) !== scheduledMonthlyHours && (
                            <button
                              type="button"
                              onClick={() => setEHoursBilled(String(scheduledMonthlyHours))}
                              className="text-[11px] font-semibold text-[#047857] hover:underline"
                            >
                              Use {scheduledMonthlyHours}h
                            </button>
                          )}
                        </div>
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          required
                          value={eHoursBilled}
                          onChange={(e) => setEHoursBilled(e.target.value)}
                          className={inputClassName}
                        />
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[#065F46]">
                        {getDailyDurationHours(eInTime, eOutTime)} hrs/day × {scheduledDaysCount} days ({getMonthRangeLabel(currentMonthIso)} · {formatDaysSummary(eDaysOfWeek)}) = <strong>{scheduledMonthlyHours} hrs</strong>
                      </span>
                      <span className="font-bold text-[#047857] tabular-nums">
                        Auto Monthly Fee: {formatINR(Math.round((Number(eHourlyRate) || 0) * scheduledMonthlyHours))}
                      </span>
                    </div>
                    {editChildAttendance.filter(
                      (a) => a.date.startsWith(editingChild.billingMonth) && a.status === 'Present',
                    ).length > 0 && (
                      <div className="rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[#5B21B6]">
                          Attendance Hours ({formatMonthLabel(editingChild.billingMonth)}):{' '}
                          <strong>
                            {Math.round(
                              editChildAttendance
                                .filter(
                                  (a) =>
                                    a.date.startsWith(editingChild.billingMonth) &&
                                    a.status === 'Present',
                                )
                                .reduce((s, a) => s + (a.durationHours || 0), 0) * 100,
                            ) / 100}{' '}
                            hrs
                          </strong>{' '}
                          logged via In/Out Time
                        </span>
                        <span className="font-bold text-[#5B21B6] tabular-nums">
                          Billed: {formatINR(editingChild.totalBilled)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <FieldLabel label="Monthly Due Date" required />
                  <input
                    type="date"
                    required
                    value={eDueDate}
                    onChange={(e) => setEDueDate(e.target.value)}
                    className={inputClassName}
                  />
                </div>

                <div className="rounded-2xl bg-[#FAF9FC] border border-[#EAE6F0] p-3.5 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Calculated Monthly Total:</span>
                    <strong className="text-slate-900 tabular-nums">{formatINR(previewTotal)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#047857]">Already Paid:</span>
                    <strong className="text-[#047857] tabular-nums">
                      {formatINR(editingChild.paidAmount)}
                    </strong>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-[#EAE6F0]">
                    <span className="font-semibold text-slate-700">Remaining Balance:</span>
                    <strong className="text-[#BE123C] tabular-nums">
                      {formatINR(Math.max(0, previewTotal - editingChild.paidAmount))}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Save Actions Footer */}
          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setDetailTab('profile')}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" disabled={savingEdit} className={primaryButtonClassName}>
              <Save className="w-4 h-4" />
              <span>{savingEdit ? 'Saving Changes...' : 'Save All Changes'}</span>
            </button>
          </div>
        </form>
        )}

        {/* Child Attendance & Hourly Fee Log + Payment History (shown in Profile tab) */}
        {detailTab === 'profile' && (
          <div className="no-print space-y-5">
        <div className="luxury-card rounded-3xl overflow-hidden border-t-[3px] border-t-[#6EE7B7]">
          <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FAF9FC] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Attendance &amp; Time Log ({editChildAttendance.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Log daily In Time &amp; Out Time manually or scan the child&apos;s Gate Pass QR — hourly fee calculates automatically
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className={secondaryButtonClassName}
              >
                <QrCode className="w-3.5 h-3.5 text-[#6D28D9]" />
                <span>Scan Gate Pass QR</span>
              </button>
            {editingChild.billingType === 'hourly' && (
              <span className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-xs font-bold text-[#047857] tabular-nums">
                {Math.round(
                  editChildAttendance
                    .filter(
                      (a) =>
                        a.date.startsWith(editingChild.billingMonth) && a.status === 'Present',
                    )
                    .reduce((s, a) => s + (a.durationHours || 0), 0) * 100,
                ) / 100}{' '}
                hrs · {formatINR(editingChild.totalBilled)} ({formatMonthLabel(editingChild.billingMonth)})
              </span>
            )}
            </div>
          </div>

          <div className="p-4 sm:px-5 border-b border-[#EFEBF5] bg-white space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div>
                <FieldLabel label="Date" />
                <input
                  type="date"
                  value={editAttDate}
                  onChange={(e) => setEditAttDate(e.target.value)}
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel label="In Time" />
                <TimePicker12
                  ariaLabel="Child Log In Time"
                  value={editAttInTime}
                  onChange={setEditAttInTime}
                />
              </div>
              <div>
                <FieldLabel label="Out Time" />
                <TimePicker12
                  ariaLabel="Child Log Out Time"
                  value={editAttOutTime}
                  onChange={setEditAttOutTime}
                />
              </div>
              <div>
                <FieldLabel label="Note" />
                <input
                  type="text"
                  value={editAttNotes}
                  onChange={(e) => setEditAttNotes(e.target.value)}
                  placeholder="Optional remark"
                  className={inputClassName}
                />
              </div>
              <button
                type="button"
                disabled={savingEditAtt}
                onClick={async () => {
                  setEditAttError(null);
                  if (!editAttDate) {
                    setEditAttError('Select a date first.');
                    return;
                  }
                  if (editAttOutTime <= editAttInTime) {
                    setEditAttError('Out Time must be later than In Time.');
                    return;
                  }
                  setSavingEditAtt(true);
                  try {
                    const res = await saveDaycareAttendance({
                      childId: editingChild.id,
                      date: editAttDate,
                      status: 'Present',
                      inTime: editAttInTime,
                      outTime: editAttOutTime,
                      notes: editAttNotes,
                    });
                    setEditAttNotes('');
                    if (res.child.billingType === 'hourly') {
                      const hrs =
                        Math.round(
                          [
                            res.log,
                            ...editChildAttendance.filter((a) => a.date !== res.log.date),
                          ]
                            .filter(
                              (a) =>
                                a.date.startsWith(res.child.billingMonth) &&
                                a.status === 'Present',
                            )
                            .reduce((s, a) => s + (a.durationHours || 0), 0) * 100,
                        ) / 100;
                      setEHoursBilled(String(hrs));
                    }
                  } catch (err) {
                    setEditAttError(
                      err instanceof Error ? err.message : 'Unable to save attendance log.',
                    );
                  } finally {
                    setSavingEditAtt(false);
                  }
                }}
                className={primaryButtonClassName}
              >
                <Clock className="w-4 h-4" />
                <span>
                  {savingEditAtt
                    ? 'Saving...'
                    : `Save (${getDailyDurationHours(editAttInTime, editAttOutTime)}h${
                        editingChild.billingType === 'hourly'
                          ? ` · ${formatINR(
                              Math.round(
                                getDailyDurationHours(editAttInTime, editAttOutTime) *
                                  editingChild.hourlyRate,
                              ),
                            )}`
                          : ''
                      })`}
                </span>
              </button>
            </div>
            {editAttError && (
              <p className="text-xs font-medium text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-1.5">
                {editAttError}
              </p>
            )}
          </div>

          {editChildAttendance.length === 0 ? (
            <p className="px-5 py-6 text-xs text-slate-500 text-center">
              No In/Out attendance entries logged for {editingChild.childName} yet.
            </p>
          ) : (
            <div className="divide-y divide-[#F2EEF7]">
              {editChildAttendance.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">
                        {formatShortDate(log.date)}
                      </span>
                      <StatusLabel label={log.status} tone={getToneForStatus(log.status)} />
                    </div>
                    <p className="text-slate-500 mt-0.5">
                      {log.status === 'Absent'
                        ? 'Marked Absent'
                        : `${formatTime12(log.inTime)} – ${
                            log.outTime ? formatTime12(log.outTime) : 'Not checked out'
                          }`}
                      {log.notes ? ` · ${log.notes}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right tabular-nums">
                      <p className="font-bold text-slate-900">
                        {log.durationHours > 0 ? `${log.durationHours} hrs` : '—'}
                      </p>
                      <p className="text-[11px] font-semibold text-[#047857]">
                        {editingChild.billingType === 'hourly'
                          ? formatINR(log.hourlyFee)
                          : 'Monthly Plan'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteDaycareAttendance(log.id)}
                      aria-label={`Delete attendance on ${log.date}`}
                      className="min-h-[30px] w-8 inline-flex items-center justify-center rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Child Payment History */}
        {editChildPayments.length > 0 && (
          <div className="luxury-card rounded-3xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#EFEBF5] bg-[#FAF9FC]">
              <h3 className="text-sm font-bold text-slate-900">
                Payment Receipts for {editingChild.childName}
              </h3>
            </div>
            <div className="divide-y divide-[#F2EEF7]">
              {editChildPayments.map((p) => (
                <div
                  key={p.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {p.receiptNo} · {p.periodLabel}
                    </p>
                    <p className="text-slate-500">
                      {p.paymentMode} · {formatShortDate(p.date)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <strong className="text-sm text-[#047857] tabular-nums">
                      {formatINR(p.amount)}
                    </strong>
                    <button
                      type="button"
                      onClick={() => setReceipt(p)}
                      className={secondaryButtonClassName}
                    >
                      <Printer className="w-3.5 h-3.5 text-[#6D28D9]" />
                      <span>Receipt</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
          </div>
        )}

        {collectFeeModal}
        {receiptModal}
        {gatePassScannerModal}
        {manualAttendanceModal}
      </div>
    );
  }

  // ==========================================================
  // DEDICATED DAYCARE ATTENDANCE PAGE (#/daycare/attendance)
  // ==========================================================
  if (isAttendancePage) {
    if (!branchHeadDaycareAllowed) {
      return (
        <div className="space-y-5">
          <PageHeader
            eyebrow="Daycare · Attendance"
            title="Daycare Attendance"
            subtitle="Daycare availability is configured per branch"
            actions={
              <button type="button" onClick={closeEditPage} className={secondaryButtonClassName}>
                <ArrowLeft className="w-4 h-4 text-slate-600" />
                <span>Back to Daycare</span>
              </button>
            }
          />
          <EmptyState
            icon={Baby}
            title={`Daycare is not enabled for ${getBranchName(branchHeadBranchId)}`}
            description="Only branches marked as Daycare Available can access Daycare attendance."
          />
        </div>
      );
    }

    const activeKids = branchChildren.filter((c) => c.status === 'Active');
    const attLogsForDate = new Map(
      daycareAttendance.filter((a) => a.date === attDate).map((a) => [a.childId, a]),
    );
    const q = search.trim().toLowerCase();
    const filteredAttKids = activeKids.filter((c) => {
      const saved = attLogsForDate.get(c.id);
      if (attFilter === 'Present' && saved?.status !== 'Present') return false;
      if (
        attFilter === 'CheckedOut' &&
        !(saved?.status === 'Present' && Boolean(saved.outTime))
      ) {
        return false;
      }
      if (attFilter === 'NotMarked' && Boolean(saved)) return false;
      if (attFilter === 'Absent' && saved?.status !== 'Absent') return false;
      if (attFilter === 'Hourly' && c.billingType !== 'hourly') return false;
      if (!q) return true;
      return (
        c.childName.toLowerCase().includes(q) ||
        c.enrollmentNo.toLowerCase().includes(q) ||
        c.parentName.toLowerCase().includes(q) ||
        c.parentPhone.includes(q)
      );
    });

    const presentToday = activeKids.filter(
      (c) => attLogsForDate.get(c.id)?.status === 'Present',
    ).length;
    const checkedOutToday = activeKids.filter((c) => {
      const l = attLogsForDate.get(c.id);
      return l?.status === 'Present' && Boolean(l.outTime);
    }).length;
    const totalDateHours =
      Math.round(
        activeKids.reduce(
          (sum, c) => sum + (attLogsForDate.get(c.id)?.durationHours || 0),
          0,
        ) * 100,
      ) / 100;
    const totalDateHourlyFee = activeKids.reduce(
      (sum, c) => sum + (attLogsForDate.get(c.id)?.hourlyFee || 0),
      0,
    );
    const totalHourlyBilledMonth = activeKids
      .filter((c) => c.billingType === 'hourly')
      .reduce((sum, c) => sum + c.totalBilled, 0);

    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Daycare · Attendance"
          title="Daycare Attendance"
          subtitle="Scan Gate Pass QR or record manual In & Out timings for daily stay and hourly fees"
          actions={
            <button
              type="button"
              onClick={closeEditPage}
              className={secondaryButtonClassName}
            >
              <ArrowLeft className="w-4 h-4 text-slate-600" />
              <span>Back to Daycare</span>
            </button>
          }
        />

        {/* Top Row: Left = Highlighted Scan Gate Pass & Manual Attendance Cards | Right = Compact KPI Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Left Side: Highlighted Solid Action Buttons */}
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#7C3AED] via-[#6D28D9] to-[#4C1D95] p-4 text-left text-white shadow-[0_10px_24px_-10px_rgba(109,40,217,0.55)] hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-10px_rgba(109,40,217,0.65)] active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-xs text-white flex items-center justify-center shrink-0">
                  <QrCode className="w-4.5 h-4.5" />
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
                  <span>Open Scanner</span>
                  <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
              <div>
                <p className="text-sm font-bold text-white">Scan Gate Pass</p>
                <p className="text-[11px] text-white/85 mt-0.5 leading-snug">
                  Scan child QR card for instant In / Out attendance
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={openManualAttendanceModal}
              className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#059669] via-[#047857] to-[#065F46] p-4 text-left text-white shadow-[0_10px_24px_-10px_rgba(5,150,105,0.55)] hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-10px_rgba(5,150,105,0.65)] active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-xs text-white flex items-center justify-center shrink-0">
                  <Clock className="w-4.5 h-4.5" />
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
                  <span>Mark Now</span>
                  <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
              <div>
                <p className="text-sm font-bold text-white">Manual Attendance</p>
                <p className="text-[11px] text-white/85 mt-0.5 leading-snug">
                  Direct In/Out now or custom time entry per child
                </p>
              </div>
            </button>
          </div>

          {/* Right Side: Compact Attendance KPI Cards */}
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <KpiCard
              tone="lavender"
              icon={Baby}
              label="Present"
              value={`${presentToday} / ${activeKids.length}`}
              subtitle={`${formatShortDate(attDate)}`}
              size="xs"
            />
            <KpiCard
              tone="sky"
              icon={LogOut}
              label="Checked Out"
              value={`${checkedOutToday} Done`}
              subtitle={`${Math.max(0, presentToday - checkedOutToday)} in daycare`}
              size="xs"
            />
            <KpiCard
              tone="amber"
              icon={Clock}
              label="Logged Hours"
              value={`${totalDateHours} hrs`}
              subtitle={`Day total`}
              size="xs"
            />
            <KpiCard
              tone="emerald"
              icon={ReceiptIndianRupee}
              label="Hourly Fee"
              value={formatINR(totalDateHourlyFee)}
              subtitle={`Mo: ${formatINR(totalHourlyBilledMonth)}`}
              size="xs"
            />
          </div>
        </div>

        {/* Attendance Date & Filters */}
        <div className="luxury-card rounded-3xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <input
              type="date"
              aria-label="Attendance Date"
              value={attDate}
              onChange={(e) => {
                setAttError(null);
                setAttDate(e.target.value);
              }}
              className={inputClassName}
            />
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-[#6D28D9] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search child, ID, parent..."
              className={`${inputClassName} pl-10`}
            />
          </div>
          {role !== 'branch_head' && (
            <PastelSelect
              ariaLabel="Filter Attendance by Branch"
              value={activeBranchFilter}
              onChange={setBranchFilter}
              options={[
                {value: 'ALL', label: 'All Daycare Branches'},
                ...daycareBranches.map((b) => ({value: b.id, label: b.name})),
              ]}
            />
          )}
          <PastelSelect
            ariaLabel="Filter Attendance Status"
            value={attFilter}
            onChange={(v) =>
              setAttFilter(
                v as 'ALL' | 'Present' | 'CheckedOut' | 'NotMarked' | 'Absent' | 'Hourly',
              )
            }
            options={[
              {value: 'ALL', label: `All Active (${activeKids.length})`},
              {value: 'Hourly', label: 'Hourly Billing Only'},
              {value: 'Present', label: `Present (${presentToday})`},
              {value: 'CheckedOut', label: `Checked Out (${checkedOutToday})`},
              {value: 'NotMarked', label: 'Not Marked'},
              {value: 'Absent', label: 'Absent'},
            ]}
          />
        </div>

        {attError && (
          <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-3 text-xs font-medium text-[#BE123C]">
            {attError}
          </div>
        )}

        {filteredAttKids.length === 0 ? (
          <EmptyState
            icon={CalendarCheck2}
            title="No daycare children match"
            description="Adjust your branch, search query, or status filter to mark daily In Time and Out Time."
          />
        ) : (
          <>
            {/* Desktop Attendance Table */}
            <div className="hidden lg:block luxury-card rounded-3xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                      <th className="py-3.5 px-5">Child &amp; Plan</th>
                      <th className="py-3.5 px-4">In Time</th>
                      <th className="py-3.5 px-4">Out Time</th>
                      <th className="py-3.5 px-4">Hours &amp; Hourly Fee</th>
                      <th className="py-3.5 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2EEF7] text-sm">
                    {filteredAttKids.map((child) => {
                      const key = draftKeyFor(child.id, attDate);
                      const saved = attLogsForDate.get(child.id);
                      const draft = attDrafts[key];
                      const effectiveIn =
                        draft?.inTime ??
                        (saved?.status === 'Absent'
                          ? ''
                          : saved?.inTime || child.scheduledInTime || '09:00');
                      const effectiveOut =
                        draft?.outTime ??
                        (saved?.status === 'Absent' ? '' : saved?.outTime || '');
                      const effectiveNotes = draft?.notes ?? saved?.notes ?? '';
                      const liveHours =
                        effectiveIn && effectiveOut
                          ? getDailyDurationHours(effectiveIn, effectiveOut)
                          : 0;
                      const invalidRange = Boolean(
                        effectiveIn && effectiveOut && effectiveOut <= effectiveIn,
                      );
                      const liveFee =
                        child.billingType === 'hourly' && liveHours > 0
                          ? Math.round(liveHours * child.hourlyRate)
                          : 0;
                      const monthHours =
                        Math.round(
                          daycareAttendance
                            .filter(
                              (a) =>
                                a.childId === child.id &&
                                a.date.startsWith(child.billingMonth) &&
                                a.status === 'Present',
                            )
                            .reduce((s, a) => s + (a.durationHours || 0), 0) * 100,
                        ) / 100;
                      const isSaving = savingAttKey === key;
                      const isDirty = Boolean(draft);

                      return (
                        <tr key={child.id} className="hover:bg-[#FAF8FF] transition-colors">
                          <td className="py-3.5 px-5 align-top">
                            <div className="flex items-start gap-2.5">
                              <span
                                className={`w-9 h-9 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(
                                  child.id,
                                )}`}
                              >
                                {getInitials(child.childName)}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="font-bold text-slate-900">{child.childName}</p>
                                  {saved ? (
                                    <StatusLabel
                                      label={saved.status}
                                      tone={getToneForStatus(saved.status)}
                                    />
                                  ) : (
                                    <StatusLabel label="Not Marked" tone="slate" />
                                  )}
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {child.enrollmentNo} · {getBranchName(child.branchId)} ·{' '}
                                  {child.billingType === 'hourly' ? (
                                    <strong className="text-[#047857]">
                                      {formatINR(child.hourlyRate)}/hr
                                    </strong>
                                  ) : (
                                    <span>Monthly ({formatINR(child.monthlyFee)})</span>
                                  )}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <div className="flex items-center gap-1.5">
                              <div className="w-[126px]">
                                <TimePicker12
                                  ariaLabel={`In Time for ${child.childName}`}
                                  value={effectiveIn || child.scheduledInTime || '09:00'}
                                  onChange={(val) =>
                                    setDraftField(child, attDate, {inTime: val})
                                  }
                                />
                              </div>
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => {
                                  const now = getNowHHMM();
                                  void handleSaveAttendanceRow(child, {
                                    status: 'Present',
                                    inTime: now,
                                    outTime: effectiveOut || null,
                                    notes: effectiveNotes,
                                  });
                                }}
                                title="Mark In Time as current time"
                                className="h-9 px-2.5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-[11px] font-semibold text-[#5B21B6] hover:bg-[#EDE9FE] inline-flex items-center gap-1 shrink-0"
                              >
                                <LogIn className="w-3.5 h-3.5" />
                                <span>In Now</span>
                              </button>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            {effectiveOut ? (
                              <div className="flex items-center gap-1.5">
                                <div className="w-[126px]">
                                  <TimePicker12
                                    ariaLabel={`Out Time for ${child.childName}`}
                                    value={effectiveOut}
                                    onChange={(val) =>
                                      setDraftField(child, attDate, {outTime: val})
                                    }
                                  />
                                </div>
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() =>
                                    setDraftField(child, attDate, {outTime: ''})
                                  }
                                  className="h-9 px-2 rounded-xl border border-slate-200 bg-white text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                                  title="Clear Out Time"
                                >
                                  Clear
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => {
                                    const now = getNowHHMM();
                                    void handleSaveAttendanceRow(child, {
                                      status: 'Present',
                                      inTime:
                                        effectiveIn || child.scheduledInTime || '09:00',
                                      outTime: now,
                                      notes: effectiveNotes,
                                    });
                                  }}
                                  className="h-9 px-2.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[11px] font-semibold text-[#047857] hover:bg-[#D1FAE5] inline-flex items-center gap-1"
                                >
                                  <LogOut className="w-3.5 h-3.5" />
                                  <span>Out Now</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftField(child, attDate, {
                                      outTime: child.scheduledOutTime || '17:30',
                                    })
                                  }
                                  className="h-9 px-2.5 rounded-xl border border-[#EAE6F0] bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  Pick Time
                                </button>
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 align-top tabular-nums text-xs">
                            {saved?.status === 'Absent' && !isDirty ? (
                              <span className="text-[#BE123C] font-semibold">
                                Absent · 0 hrs · ₹0
                              </span>
                            ) : invalidRange ? (
                              <span className="text-[#BE123C] font-semibold">
                                Out Time must be after In Time
                              </span>
                            ) : liveHours > 0 ? (
                              <div>
                                <p className="font-bold text-slate-900">
                                  {liveHours} hrs{' '}
                                  {child.billingType === 'hourly' ? (
                                    <span className="text-[#047857]">
                                      → {formatINR(liveFee)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-500 font-medium">
                                      (Monthly Plan)
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                  {getDailyDurationLabel(effectiveIn, effectiveOut)}
                                  {isDirty ? ' · Unsaved' : ''}
                                </p>
                              </div>
                            ) : (
                              <span className="text-slate-400">
                                {saved?.status === 'Present' && saved.inTime
                                  ? 'Checked in · set Out Time'
                                  : 'Set In & Out Time'}
                              </span>
                            )}
                            {child.billingType === 'hourly' && (
                              <p className="text-[11px] text-[#5B21B6] font-semibold mt-1">
                                {formatMonthLabel(child.billingMonth)}: {monthHours} hrs ·{' '}
                                {formatINR(child.totalBilled)}
                              </p>
                            )}
                          </td>

                          <td className="py-3.5 px-5 align-top text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={isSaving || invalidRange}
                                onClick={() =>
                                  void handleSaveAttendanceRow(child, {
                                    status: 'Present',
                                    inTime:
                                      effectiveIn || child.scheduledInTime || '09:00',
                                    outTime: effectiveOut || null,
                                    notes: effectiveNotes,
                                  })
                                }
                                className={`min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                                  isDirty
                                    ? 'bg-gradient-to-r from-[#E11D48] via-[#DB2777] to-[#7C3AED] text-white'
                                    : 'border border-[#DDD6FE] bg-[#F5F3FF] text-[#5B21B6] hover:bg-[#EDE9FE]'
                                }`}
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>{isSaving ? 'Saving...' : 'Save'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() =>
                                  void handleSaveAttendanceRow(child, {
                                    status: 'Absent',
                                    notes: 'Marked absent',
                                  })
                                }
                                className="min-h-[34px] px-2.5 py-1.5 rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center gap-1"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Absent</span>
                              </button>
                              {saved && (
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => void deleteDaycareAttendance(saved.id)}
                                  aria-label={`Clear log for ${child.childName}`}
                                  className="min-h-[34px] w-8 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-[#BE123C]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Attendance Cards */}
            <div className="lg:hidden space-y-3">
              {filteredAttKids.map((child) => {
                const key = draftKeyFor(child.id, attDate);
                const saved = attLogsForDate.get(child.id);
                const draft = attDrafts[key];
                const effectiveIn =
                  draft?.inTime ??
                  (saved?.status === 'Absent'
                    ? ''
                    : saved?.inTime || child.scheduledInTime || '09:00');
                const effectiveOut =
                  draft?.outTime ??
                  (saved?.status === 'Absent' ? '' : saved?.outTime || '');
                const effectiveNotes = draft?.notes ?? saved?.notes ?? '';
                const liveHours =
                  effectiveIn && effectiveOut
                    ? getDailyDurationHours(effectiveIn, effectiveOut)
                    : 0;
                const invalidRange = Boolean(
                  effectiveIn && effectiveOut && effectiveOut <= effectiveIn,
                );
                const liveFee =
                  child.billingType === 'hourly' && liveHours > 0
                    ? Math.round(liveHours * child.hourlyRate)
                    : 0;
                const isSaving = savingAttKey === key;

                return (
                  <div
                    key={child.id}
                    className="luxury-card rounded-3xl p-4 space-y-3 border-t-[3px] border-t-[#6EE7B7]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {child.childName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {child.enrollmentNo} · {getBranchName(child.branchId)} ·{' '}
                          {child.billingType === 'hourly'
                            ? `${formatINR(child.hourlyRate)}/hr`
                            : 'Monthly Plan'}
                        </p>
                      </div>
                      <StatusLabel
                        label={saved ? saved.status : 'Not Marked'}
                        tone={saved ? getToneForStatus(saved.status) : 'slate'}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <FieldLabel label="In Time" />
                        <TimePicker12
                          ariaLabel={`Mobile In Time for ${child.childName}`}
                          value={effectiveIn || child.scheduledInTime || '09:00'}
                          onChange={(val) => setDraftField(child, attDate, {inTime: val})}
                        />
                      </div>
                      <div>
                        <FieldLabel label="Out Time" />
                        {effectiveOut ? (
                          <TimePicker12
                            ariaLabel={`Mobile Out Time for ${child.childName}`}
                            value={effectiveOut}
                            onChange={(val) => setDraftField(child, attDate, {outTime: val})}
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftField(child, attDate, {
                                outTime: getNowHHMM(),
                              })
                            }
                            className="w-full h-10 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-semibold text-[#047857]"
                          >
                            Set Out Time
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[#FAF8FF] border border-[#EFEBF5] p-2.5 flex items-center justify-between text-xs tabular-nums">
                      <span className="text-slate-600">
                        {invalidRange
                          ? 'Out Time must be after In Time'
                          : liveHours > 0
                            ? `Duration: ${liveHours} hrs`
                            : 'Set In & Out Time'}
                      </span>
                      {child.billingType === 'hourly' ? (
                        <strong className="text-[#047857]">
                          {formatINR(liveFee)} (Total: {formatINR(child.totalBilled)})
                        </strong>
                      ) : (
                        <span className="text-slate-500">Monthly Plan</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isSaving || invalidRange}
                        onClick={() =>
                          void handleSaveAttendanceRow(child, {
                            status: 'Present',
                            inTime: effectiveIn || child.scheduledInTime || '09:00',
                            outTime: effectiveOut || null,
                            notes: effectiveNotes,
                          })
                        }
                        className={`flex-1 ${primaryButtonClassName}`}
                      >
                        {isSaving ? 'Saving...' : 'Save Time'}
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          void handleSaveAttendanceRow(child, {
                            status: 'Absent',
                            notes: 'Marked absent',
                          })
                        }
                        className="min-h-[38px] px-3 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C]"
                      >
                        Absent
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {gatePassScannerModal}
        {manualAttendanceModal}
        {collectFeeModal}
        {receiptModal}
      </div>
    );
  }

  // ==========================================================
  // LIST VIEW: CLEAN TABLE + MOBILE LIST (SUBTLE & UNCLUTTERED)
  // ==========================================================
  if (!branchHeadDaycareAllowed) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Daycare"
          title="Daycare"
          subtitle="Daycare availability is configured per branch"
        />
        <EmptyState
          icon={Baby}
          title={`Daycare is not enabled for ${getBranchName(branchHeadBranchId)}`}
          description="Only branches marked as Daycare Available can access Daycare admissions, timing, and fees. Ask Super Admin or Admin to enable Daycare on this branch."
        />
      </div>
    );
  }

  const paidCount = branchChildren.filter(
    (c) => c.status === 'Active' && getDaycareMonthlyStatus(c) === 'Paid',
  ).length;
  const inactiveCount = branchChildren.filter((c) => c.status === 'Inactive').length;

  const isCalcFullMonth = calcScope === 'full_month';
  const calcTargetMonth = isCalcFullMonth ? calcMonth : currentMonthIso;
  const calcDailyHours = getDailyDurationHours(calcInTime, calcOutTime);
  const calcActiveDays = countScheduledDaysInMonth(calcTargetMonth, calcDays, isCalcFullMonth);
  const calcActiveHours = computeScheduledMonthlyHours(
    calcInTime,
    calcOutTime,
    calcDays,
    calcTargetMonth,
    isCalcFullMonth,
  );
  const calcHourlyRateNum = Number(calcRate) || 0;
  const calcEstimatedFee = Math.round(calcHourlyRateNum * calcActiveHours);
  const calcActiveRangeLabel = getMonthRangeLabel(calcTargetMonth, isCalcFullMonth);

  const openAdmitFromCalculator = () => {
    const defaultBr =
      activeBranchFilter !== 'ALL' && daycareBranches.some((b) => b.id === activeBranchFilter)
        ? activeBranchFilter
        : daycareBranches[0]?.id || 'br-main';
    setABranch(defaultBr);
    setAInTime(calcInTime);
    setAOutTime(calcOutTime);
    setADaysOfWeek(calcDays);
    setABillingType('hourly');
    setAHourlyRate(calcRate || '100');
    setAEstimatedHours(String(calcActiveHours));
    setCalcOpen(false);
    setAdmitOpen(true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Daycare"
        title="Daycare Children"
        subtitle="Daycare enrollments, daily stay timings, and monthly billing"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {daycareBranches.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const defaultBr =
                    activeBranchFilter !== 'ALL' &&
                      daycareBranches.some((b) => b.id === activeBranchFilter)
                      ? activeBranchFilter
                      : daycareBranches[0]?.id || 'br-main';
                  setABranch(defaultBr);
                  setAdmitOpen(true);
                }}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Admit Child</span>
              </button>
            )}
          </div>
        }
      />

      {/* Top Row: Left = Reduced-size KPI Cards | Right = Attendance, Fee Calculator & Collect Fee */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left Side: Reduced-size Daycare KPI Grid */}
        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <KpiCard
            tone="lavender"
            icon={Baby}
            label="Enrolled"
            value={`${activeCount} Active`}
            subtitle={`${inactiveCount} inactive`}
            size="xs"
          />

          <KpiCard
            tone="amber"
            icon={Clock}
            label="Monthly Status"
            value={`${overdueCount + dueCount} Unpaid`}
            subtitle={
              <span>
                <span className="text-[#BE123C] font-semibold">{overdueCount} overdue</span> ·{' '}
                <span className="text-[#B45309] font-semibold">{dueCount} due</span>
              </span>
            }
            size="xs"
          />

          <KpiCard
            tone="rose"
            icon={Wallet}
            label="Balance Pending"
            value={formatINR(pendingAmount)}
            subtitle="December 2026"
            size="xs"
          />

          <KpiCard
            tone="emerald"
            icon={ReceiptIndianRupee}
            label="Fees Collected"
            value={formatINR(collectedAmount)}
            subtitle={`${daycarePayments.length} receipts`}
            size="xs"
          />
        </div>

        {/* Right Side: Bold Action Buttons (Distinct from White KPI Stat Cards) */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={openAttendancePage}
            className="group rounded-2xl bg-gradient-to-br from-[#7C3AED] via-[#6D28D9] to-[#4C1D95] p-3.5 text-left text-white shadow-[0_10px_22px_-10px_rgba(109,40,217,0.55)] hover:-translate-y-0.5 hover:shadow-[0_14px_26px_-10px_rgba(109,40,217,0.65)] active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-8 h-8 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                <CalendarCheck2 className="w-4 h-4" />
              </span>
              <ArrowRight className="w-4 h-4 text-white/80 transition-transform group-hover:translate-x-0.5" />
            </div>
            <div>
              <p className="text-[13px] font-bold text-white leading-tight">Attendance</p>
              <p className="text-[10.5px] text-white/80 leading-tight mt-0.5">
                QR scan &amp; manual In/Out
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setCalcOpen(true)}
            className="group rounded-2xl bg-gradient-to-br from-[#2563EB] via-[#1D4ED8] to-[#1E40AF] p-3.5 text-left text-white shadow-[0_10px_22px_-10px_rgba(37,99,235,0.55)] hover:-translate-y-0.5 hover:shadow-[0_14px_26px_-10px_rgba(37,99,235,0.65)] active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-8 h-8 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                <Calculator className="w-4 h-4" />
              </span>
              <ArrowRight className="w-4 h-4 text-white/80 transition-transform group-hover:translate-x-0.5" />
            </div>
            <div>
              <p className="text-[13px] font-bold text-white leading-tight">Fee Calculator</p>
              <p className="text-[10.5px] text-white/80 leading-tight mt-0.5">
                Estimate hourly fee
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={openQuickCollectModal}
            className="group rounded-2xl bg-gradient-to-br from-[#059669] via-[#047857] to-[#065F46] p-3.5 text-left text-white shadow-[0_10px_22px_-10px_rgba(5,150,105,0.55)] hover:-translate-y-0.5 hover:shadow-[0_14px_26px_-10px_rgba(5,150,105,0.65)] active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-8 h-8 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                <ReceiptIndianRupee className="w-4 h-4" />
              </span>
              <ArrowRight className="w-4 h-4 text-white/80 transition-transform group-hover:translate-x-0.5" />
            </div>
            <div>
              <p className="text-[13px] font-bold text-white leading-tight">Collect Fee</p>
              <p className="text-[10.5px] text-white/80 leading-tight mt-0.5">
                Record daycare receipt
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Clean Search & Filter Bar */}
      <div className="luxury-card rounded-3xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#6D28D9] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search child, ID, parent, mobile..."
            className={`${inputClassName} pl-10`}
          />
        </div>

        {role !== 'branch_head' && (
          <PastelSelect
            ariaLabel="Filter Daycare by Branch"
            value={activeBranchFilter}
            onChange={setBranchFilter}
            options={[
              { value: 'ALL', label: 'All Daycare Branches' },
              ...daycareBranches.map((b) => ({ value: b.id, label: b.name })),
            ]}
          />
        )}

        <PastelSelect
          ariaLabel="Filter by Monthly Fee or Status"
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as 'ALL' | MonthlyFeeStatus | 'Inactive')}
          options={[
            { value: 'ALL', label: `All Children (${branchChildren.length})` },
            { value: 'Overdue', label: `Overdue Fees (${overdueCount})` },
            { value: 'Due', label: `Due Fees (${dueCount})` },
            { value: 'Paid', label: `Paid (${paidCount})` },
            { value: 'Inactive', label: `Inactive (${inactiveCount})` },
          ]}
        />
      </div>

      {/* Subtle Table & Mobile Rows */}
      {visibleChildren.length === 0 ? (
        <EmptyState
          icon={Baby}
          title="No daycare children found"
          description="Try clearing your search or switching the branch/status filter."
          action={
            <button
              type="button"
              onClick={() => setAdmitOpen(true)}
              className={primaryButtonClassName}
            >
              <Plus className="w-4 h-4" />
              <span>Admit Child</span>
            </button>
          }
        />
      ) : (
        <>
          <div className="hidden md:block luxury-card rounded-3xl overflow-hidden border border-[#EAE6F0]">
            {/* Desktop Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                    <th className="py-3 px-5">Child</th>
                    <th className="py-3 px-4">Branch &amp; Parent</th>
                    <th className="py-3 px-4">Schedule &amp; Plan</th>
                    <th className="py-3 px-4 text-right">Fee Balance</th>
                    <th className="py-3 px-5 text-right">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EEF7] text-sm">
                  {visibleChildren.map((child) => {
                    const monthlyStatus = getDaycareMonthlyStatus(child);
                    const balanceDue = Math.max(0, child.totalBilled - child.paidAmount);
                    const effectiveStatus =
                      child.status === 'Inactive' ? 'Inactive' : monthlyStatus;

                    return (
                      <tr
                        key={child.id}
                        onClick={() => openEditPage(child)}
                        className={`hover:bg-[#FAF8FF] cursor-pointer transition-colors ${
                          child.status === 'Inactive' ? 'opacity-65' : ''
                        }`}
                      >
                        <td className="py-3 px-5">
                          <div className="flex items-center gap-3">
                            {child.photoUrl ? (
                              <img
                                src={child.photoUrl}
                                alt={child.childName}
                                className="w-9 h-9 rounded-full object-cover border border-[#DDD6FE] shrink-0"
                              />
                            ) : (
                              <div
                                className={`w-9 h-9 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(child.id)}`}
                              >
                                {getInitials(child.childName)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="font-bold text-slate-900 truncate">
                                  {child.childName}
                                </p>
                                {child.status === 'Inactive' && (
                                  <StatusLabel label="Inactive" tone="slate" />
                                )}
                              </div>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {child.enrollmentNo}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{child.parentName}</p>
                          <p className="text-xs text-slate-500">
                            {getBranchName(child.branchId)} · <PhoneLink phone={child.parentPhone} />
                          </p>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[13px] font-semibold text-slate-900 whitespace-nowrap">
                              {formatTime12(child.scheduledInTime)} –{' '}
                              {formatTime12(child.scheduledOutTime)}
                            </span>
                            <span className="inline-flex items-center rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#5B21B6] tabular-nums">
                              {child.billingType === 'hourly'
                                ? `${formatINR(child.hourlyRate)}/hr`
                                : `${formatINR(child.monthlyFee)}/mo`}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {getDailyDurationLabel(child.scheduledInTime, child.scheduledOutTime)} ·{' '}
                            {formatDaysSummary(child.daysOfWeek)}
                          </p>
                        </td>

                        <td className="py-3 px-4 text-right tabular-nums">
                          <p className="font-bold text-slate-900">
                            {balanceDue > 0 ? formatINR(balanceDue) : formatINR(child.paidAmount)}
                          </p>
                          <div className="mt-0.5 flex items-center justify-end gap-1.5">
                            <StatusLabel
                              label={effectiveStatus}
                              tone={getToneForStatus(effectiveStatus)}
                            />
                            <span className="text-[11px] text-slate-500">
                              {balanceDue > 0
                                ? `Due ${formatShortDate(child.dueDate)}`
                                : formatMonthLabel(child.billingMonth)}
                            </span>
                          </div>
                        </td>

                        <td className="py-3 px-5 text-right">
                          <div
                            className="inline-flex items-center justify-end gap-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              title="View Details"
                              aria-label={`View details for ${child.childName}`}
                              onClick={() => openEditPage(child, 'profile')}
                              className="min-h-[34px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9] hover:bg-[#EDE9FE]"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Edit Details"
                              aria-label={`Edit ${child.childName}`}
                              onClick={() => openEditPage(child, 'edit')}
                              className="min-h-[34px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Delete"
                              onClick={() => {
                                if (window.confirm(`Delete "${child.childName}" from Daycare?`)) {
                                  deleteDaycareChild(child.id);
                                }
                              }}
                              aria-label={`Delete ${child.childName}`}
                              className="min-h-[34px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Daycare Cards */}
          <div className="md:hidden space-y-3">
            {visibleChildren.map((child) => {
              const monthlyStatus = getDaycareMonthlyStatus(child);
              const balanceDue = Math.max(0, child.totalBilled - child.paidAmount);

              return (
                <div
                  key={child.id}
                  onClick={() => openEditPage(child)}
                  className={`luxury-card luxury-card-hover rounded-3xl p-4 space-y-2.5 border-t-[3px] border-t-[#FDE68A] cursor-pointer ${
                    child.status === 'Inactive' ? 'opacity-65' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(child.id)}`}
                      >
                        {getInitials(child.childName)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {child.childName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {getBranchName(child.branchId)} · {formatTime12(child.scheduledInTime)}–
                          {formatTime12(child.scheduledOutTime)} · {formatDaysSummary(child.daysOfWeek)}
                        </p>
                      </div>
                    </div>
                    <StatusLabel
                      label={child.status === 'Inactive' ? 'Inactive' : monthlyStatus}
                      tone={getToneForStatus(child.status === 'Inactive' ? 'Inactive' : monthlyStatus)}
                    />
                  </div>

                  <div
                    className="flex items-center justify-between gap-2 pt-2 border-t border-[#F4F0F9] text-xs"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="tabular-nums text-slate-600">
                      {balanceDue > 0 ? (
                        <>
                          Due: <strong className="text-slate-900">{formatINR(balanceDue)}</strong>
                        </>
                      ) : (
                        <>
                          Paid: <strong className="text-[#047857]">{formatINR(child.paidAmount)}</strong>
                        </>
                      )}
                    </span>
                    <div className="flex items-center gap-2 justify-end">
                      <button
                        type="button"
                        title="View Details"
                        aria-label={`View details for ${child.childName}`}
                        onClick={() => openEditPage(child, 'profile')}
                        className="min-h-[32px] w-8 inline-flex items-center justify-center rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Edit Details"
                        aria-label={`Edit ${child.childName}`}
                        onClick={() => openEditPage(child, 'edit')}
                        className="min-h-[32px] w-8 inline-flex items-center justify-center rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => {
                          if (window.confirm(`Delete "${child.childName}" from Daycare?`)) {
                            deleteDaycareChild(child.id);
                          }
                        }}
                        aria-label={`Delete ${child.childName}`}
                        className="min-h-[32px] w-8 inline-flex items-center justify-center rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Minimal Admission Modal */}
      <Modal
        open={admitOpen}
        onClose={() => setAdmitOpen(false)}
        title="Minimal Daycare Admission"
        subtitle="Enroll a child in Daycare with daily In/Out timing and Per Hour or Fixed Monthly fee"
      >
        <form onSubmit={handleAdmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Child Name" required />
              <input
                required
                value={aName}
                onChange={(e) => setAName(e.target.value)}
                placeholder="e.g. Anvi Deshmukh"
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Date of Birth" required />
              <input
                type="date"
                required
                value={aDob}
                onChange={(e) => setADob(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <FieldLabel label="Branch" required />
              <PastelSelect
                ariaLabel="Branch"
                disabled={role === 'branch_head'}
                value={role === 'branch_head' ? branchHeadBranchId : aBranch}
                onChange={setABranch}
                options={daycareBranches.map((b) => ({ value: b.id, label: b.name }))}
              />
            </div>
            <div>
              <FieldLabel label="Parent Name" required />
              <input
                required
                value={aParentName}
                onChange={(e) => setAParentName(e.target.value)}
                placeholder="Parent full name"
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Mobile Number" required />
              <input
                required
                value={aPhone}
                onChange={(e) => setAPhone(e.target.value)}
                placeholder="+91 98220 12345"
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Parent Email" />
              <input
                type="email"
                data-no-autocase="true"
                value={aParentEmail}
                onChange={(e) => setAParentEmail(e.target.value)}
                placeholder="parent@example.com"
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Parent Occupation" />
              <input
                value={aParentOccupation}
                onChange={(e) => setAParentOccupation(e.target.value)}
                placeholder="e.g. Pediatrician, Consultant"
                className={inputClassName}
              />
            </div>
          </div>

          <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-3.5 space-y-3.5">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <FieldLabel label="Daily In Time" required />
                <TimePicker12
                  ariaLabel="Daily In Time"
                  value={aInTime}
                  onChange={(v) => {
                    setAInTime(v);
                    syncAdmitScheduleHours(v, aOutTime, aDaysOfWeek);
                  }}
                />
              </div>
              <div>
                <FieldLabel label="Daily Out Time" required />
                <TimePicker12
                  ariaLabel="Daily Out Time"
                  value={aOutTime}
                  onChange={(v) => {
                    setAOutTime(v);
                    syncAdmitScheduleHours(aInTime, v, aDaysOfWeek);
                  }}
                />
              </div>
            </div>
            <WeekdayPicker
              value={aDaysOfWeek}
              onChange={(nextDays) => {
                setADaysOfWeek(nextDays);
                syncAdmitScheduleHours(aInTime, aOutTime, nextDays);
              }}
              billingMonth={currentMonthIso}
            />
          </div>

          <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 space-y-3">
            <FieldLabel label="Daycare Fee Setup" required />
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['monthly', 'Fixed Monthly Fee'],
                  ['hourly', 'Per Hour Charge'],
                ] as const
              ).map(([typeKey, label]) => (
                <button
                  key={typeKey}
                  type="button"
                  onClick={() => {
                    setABillingType(typeKey);
                    if (typeKey === 'hourly') {
                      syncAdmitScheduleHours(aInTime, aOutTime, aDaysOfWeek);
                    }
                  }}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${aBillingType === typeKey
                    ? 'bg-[#047857] border-[#047857] text-white'
                    : 'bg-white border-[#D1FAE5] text-slate-700'
                    }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {aBillingType === 'monthly' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel label="Fixed Monthly Charge (₹)" required />
                  <input
                    type="number"
                    min={0}
                    required
                    value={aMonthlyFee}
                    onChange={(e) => setAMonthlyFee(e.target.value)}
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Monthly Due Date" required />
                  <input
                    type="date"
                    required
                    value={aDueDate}
                    onChange={(e) => setADueDate(e.target.value)}
                    className={inputClassName}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <FieldLabel label="Rate / Hour (₹)" required />
                    <input
                      type="number"
                      min={1}
                      required
                      value={aHourlyRate}
                      onChange={(e) => setAHourlyRate(e.target.value)}
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Monthly Hours" />
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      value={aEstimatedHours}
                      onChange={(e) => setAEstimatedHours(e.target.value)}
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Due Date" required />
                    <input
                      type="date"
                      required
                      value={aDueDate}
                      onChange={(e) => setADueDate(e.target.value)}
                      className={inputClassName}
                    />
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-[#A7F3D0] p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="text-slate-600">
                    <span className="font-semibold text-slate-800">
                      {getDailyDurationHours(aInTime, aOutTime)} hrs/day
                    </span>{' '}
                    × {countScheduledDaysInMonth(currentMonthIso, aDaysOfWeek)} days ({getMonthRangeLabel(currentMonthIso)} · {formatDaysSummary(aDaysOfWeek)}) ={' '}
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {Number(aEstimatedHours) || 0} hrs
                    </span>
                  </div>
                  <div className="font-bold text-sm text-[#047857] tabular-nums">
                    Total Monthly Fee: {formatINR(Math.round((Number(aHourlyRate) || 0) * (Number(aEstimatedHours) || 0)))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div>
            <FieldLabel label="Care / Allergy Note (Optional)" />
            <input
              value={aMedical}
              onChange={(e) => setAMedical(e.target.value)}
              className={inputClassName}
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAdmitOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" disabled={admitting} className={primaryButtonClassName}>
              {admitting ? 'Admitting...' : 'Admit to Daycare'}
            </button>
          </div>
        </form>
      </Modal>

      {collectFeeModal}
      {receiptModal}
      {gatePassScannerModal}
      {manualAttendanceModal}

      {/* Daycare Fee Calculator Popup */}
      <Modal
        open={calcOpen}
        onClose={() => setCalcOpen(false)}
        title="Daycare Fee Calculator"
        subtitle={
          isCalcFullMonth
            ? `Calculate monthly hours and fee (${formatMonthLabel(calcTargetMonth)})`
            : `Calculate hours and fee from today through end of month (${calcActiveRangeLabel})`
        }
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <button
              type="button"
              onClick={() => setCalcScope('from_today')}
              className={`h-10 px-3.5 rounded-xl border text-xs font-semibold transition-all whitespace-nowrap ${
                !isCalcFullMonth
                  ? 'flex-1 bg-[#047857] border-[#047857] text-white shadow-2xs'
                  : 'sm:shrink-0 bg-[#FAF9FC] border-[#E5E0EE] text-slate-700 hover:bg-white'
              }`}
            >
              From Current Date ({getMonthRangeLabel(currentMonthIso, false)})
            </button>
            <div className={`flex items-center gap-2 ${isCalcFullMonth ? 'flex-1' : 'sm:flex-1'}`}>
              <button
                type="button"
                onClick={() => setCalcScope('full_month')}
                className={`h-10 px-3.5 rounded-xl border text-xs font-semibold transition-all whitespace-nowrap ${
                  isCalcFullMonth
                    ? 'bg-[#047857] border-[#047857] text-white shadow-2xs shrink-0'
                    : 'w-full bg-[#FAF9FC] border-[#E5E0EE] text-slate-700 hover:bg-white'
                }`}
              >
                Monthly
              </button>
              {isCalcFullMonth && (
                <div className="flex-1 min-w-0">
                  <MonthPicker
                    ariaLabel="Select Month and Year"
                    value={calcMonth}
                    onChange={setCalcMonth}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <FieldLabel label="In Time" />
              <TimePicker12
                ariaLabel="Calculator In Time"
                value={calcInTime}
                onChange={setCalcInTime}
              />
            </div>
            <div>
              <FieldLabel label="Out Time" />
              <TimePicker12
                ariaLabel="Calculator Out Time"
                value={calcOutTime}
                onChange={setCalcOutTime}
              />
            </div>
            <div>
              <FieldLabel label="Per Hour Rate (₹)" />
              <input
                type="number"
                min={0}
                value={calcRate}
                onChange={(e) => setCalcRate(e.target.value)}
                placeholder="e.g. 100"
                className={inputClassName}
              />
            </div>
          </div>

          <div className="rounded-2xl bg-[#EFF6FF]/75 border border-[#BFDBFE] p-3.5">
            <WeekdayPicker
              value={calcDays}
              onChange={setCalcDays}
              billingMonth={calcTargetMonth}
              fullMonth={isCalcFullMonth}
            />
          </div>

          <div className="rounded-2xl bg-gradient-to-r from-[#ECFDF5] to-[#F0FDF9] border border-[#A7F3D0] p-4 grid grid-cols-2 sm:grid-cols-3 gap-3 items-center">
            <div>
              <span className="text-[11px] font-semibold text-[#065F46] block">Daily Stay</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                {calcDailyHours} hrs/day
              </span>
            </div>
            <div>
              <span className="text-[11px] font-semibold text-[#065F46] block">
                {isCalcFullMonth ? formatMonthLabel(calcTargetMonth) : calcActiveRangeLabel}
              </span>
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                {calcActiveDays} days ({calcActiveHours} hrs)
              </span>
            </div>
            <div className="col-span-2 sm:col-span-1 sm:text-right">
              <span className="text-[11px] font-bold text-[#047857] block">
                Total Fee
              </span>
              <span className="text-lg font-bold text-[#047857] tabular-nums">
                {formatINR(calcEstimatedFee)}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCalcOpen(false)}
              className={secondaryButtonClassName}
            >
              Close
            </button>
            {daycareBranches.length > 0 && (
              <button
                type="button"
                onClick={openAdmitFromCalculator}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Admit Child with Estimate</span>
              </button>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
};
