import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Baby,
  Calculator,
  Clock,
  Edit3,
  Plus,
  Printer,
  ReceiptIndianRupee,
  Save,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useERP } from '../../../shared/context/ERPContext';
import {
  DaycareBillingType,
  DaycareChild,
  DaycarePayment,
  DaycareWeekday,
  PaymentMode,
} from '../../../shared/types/erp';
import {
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
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
  TimePicker12,
} from '../../../shared/components/SharedUI';

const PAYMENT_MODES: PaymentMode[] = ['UPI', 'Bank Transfer', 'Cash', 'Cheque'];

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
  onEditChild?: (childId: string) => void;
  onCloseEdit?: () => void;
}> = ({ selectedChildId, onEditChild, onCloseEdit }) => {
  const {
    role,
    selectedBranchId,
    branchHeadBranchId,
    branches,
    daycareChildren,
    daycarePayments,
    getBranchName,
    admitDaycareChild,
    updateDaycareChild,
    deleteDaycareChild,
    collectDaycarePayment,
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
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MonthlyFeeStatus | 'Inactive'>('ALL');
  const activeBranchFilter =
    role === 'branch_head'
      ? branchHeadBranchId
      : branchFilter === 'ALL' || daycareBranches.some((b) => b.id === branchFilter)
        ? branchFilter
        : 'ALL';

  // Next-page Edit Child state (prefers parent URL route prop when provided, falls back to local state)
  const [localEditingChildId, setLocalEditingChildId] = useState<string | null>(null);
  const activeEditingChildId =
    selectedChildId !== undefined ? selectedChildId : localEditingChildId;

  const editingChild = useMemo(
    () => daycareChildren.find((c) => c.id === activeEditingChildId) || null,
    [daycareChildren, activeEditingChildId],
  );

  // Edit Page Form State
  const [eName, setEName] = useState('');
  const [eDob, setEDob] = useState('');
  const [eBranch, setEBranch] = useState('');
  const [eParentName, setEParentName] = useState('');
  const [ePhone, setEPhone] = useState('');
  const [eEmergency, setEEmergency] = useState('');
  const [eMedical, setEMedical] = useState('');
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
  const [collectTarget, setCollectTarget] = useState<DaycareChild | null>(null);
  const [cHours, setCHours] = useState('0');
  const [cAmount, setCAmount] = useState('');
  const [cMode, setCMode] = useState<PaymentMode>('UPI');
  const [cPeriod, setCPeriod] = useState('December 2026 Daycare Fee');
  const [cRemarks, setCRemarks] = useState('');
  const [collecting, setCollecting] = useState(false);
  const [receipt, setReceipt] = useState<DaycarePayment | null>(null);

  useEffect(() => {
    if (!editingChild) return;
    setEName(editingChild.childName);
    setEDob(editingChild.dob);
    setEBranch(editingChild.branchId);
    setEParentName(editingChild.parentName);
    setEPhone(editingChild.parentPhone);
    setEEmergency(editingChild.emergencyContact || editingChild.parentPhone);
    setEMedical(editingChild.medicalNotes || 'No known allergies.');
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

  const openEditPage = (child: DaycareChild) => {
    if (onEditChild) {
      onEditChild(child.id);
    } else {
      setLocalEditingChildId(child.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const closeEditPage = () => {
    if (onCloseEdit) {
      onCloseEdit();
    } else {
      setLocalEditingChildId(null);
    }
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
        emergencyContact: eEmergency.trim() || ePhone.trim(),
        medicalNotes: eMedical.trim() || 'No known allergies.',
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
      closeEditPage();
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAdmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aName.trim() || !aParentName.trim() || !aPhone.trim() || admitting) return;
    setAdmitting(true);
    try {
      await admitDaycareChild({
        childName: aName.trim(),
        dob: aDob,
        branchId: role === 'branch_head' ? branchHeadBranchId : aBranch,
        parentName: aParentName.trim(),
        parentPhone: aPhone.trim(),
        medicalNotes: aMedical.trim() || 'No known allergies.',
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
      setAName('');
      setAParentName('');
      setAPhone('');
      setAMedical('No known allergies.');
      setAdmitOpen(false);
    } finally {
      setAdmitting(false);
    }
  };

  const openCollectModal = (child: DaycareChild) => {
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

  // ==========================================================
  // NEXT PAGE: FULL DAYCARE CHILD EDIT VIEW (All Details)
  // ==========================================================
  if (editingChild) {
    const monthlyStatus = getDaycareMonthlyStatus(editingChild);
    const balanceDue = Math.max(0, editingChild.totalBilled - editingChild.paidAmount);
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

    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Daycare · Edit Child Details"
          title={`${editingChild.childName} (${editingChild.enrollmentNo})`}
          subtitle="Child profile, daily stay timings, billing plan, and status"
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
                  <p className="text-xs text-slate-500">Basic information and parent contact</p>
                </div>
              </div>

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
                  <FieldLabel label="Parent Name" required />
                  <input
                    required
                    value={eParentName}
                    onChange={(e) => setEParentName(e.target.value)}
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
              onClick={closeEditPage}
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
            <button
              type="button"
              onClick={() => setCalcOpen(true)}
              className={secondaryButtonClassName}
            >
              <Calculator className="w-4 h-4 text-[#047857]" />
              <span>Fee Calculator</span>
            </button>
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

      {/* Daycare KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          tone="lavender"
          icon={Baby}
          label="Enrolled"
          value={`${activeCount} Active`}
          subtitle={`${inactiveCount} inactive`}
          compact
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
          compact
        />

        <KpiCard
          tone="rose"
          icon={Wallet}
          label="Balance Pending"
          value={formatINR(pendingAmount)}
          subtitle="December 2026"
          compact
        />

        <KpiCard
          tone="emerald"
          icon={ReceiptIndianRupee}
          label="Fees Collected"
          value={formatINR(collectedAmount)}
          subtitle={`${daycarePayments.length} receipts`}
          compact
        />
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
          <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
            {/* Desktop Table */}
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                  <th className="py-3.5 px-5">Child</th>
                  <th className="py-3.5 px-4">Parent &amp; Branch</th>
                  <th className="py-3.5 px-4">Timing</th>
                  <th className="py-3.5 px-4">Charges</th>
                  <th className="py-3.5 px-4 text-right">Monthly Fee</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEF7] text-sm">
                {visibleChildren.map((child) => {
                  const monthlyStatus = getDaycareMonthlyStatus(child);
                  const balanceDue = Math.max(0, child.totalBilled - child.paidAmount);
                  const canCollect =
                    child.status === 'Active' &&
                    (monthlyStatus === 'Due' || monthlyStatus === 'Overdue');

                  return (
                    <tr
                      key={child.id}
                      onClick={() => openEditPage(child)}
                      className={`hover:bg-[#FAF8FF] cursor-pointer transition-colors ${child.status === 'Inactive' ? 'opacity-65' : ''
                        }`}
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(child.id)}`}
                          >
                            {getInitials(child.childName)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-bold text-slate-900">{child.childName}</p>
                              {child.status === 'Inactive' && (
                                <StatusLabel label="Inactive" tone="slate" />
                              )}
                            </div>
                            <p className="text-xs text-slate-500">{child.enrollmentNo}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <p className="text-slate-800 font-medium">{child.parentName}</p>
                        <p className="text-xs text-slate-500">
                          {getBranchName(child.branchId)} · {child.parentPhone}
                        </p>
                      </td>

                      <td className="py-3.5 px-4">
                        <p className="text-slate-800 text-[13px] font-medium whitespace-nowrap">
                          {formatTime12(child.scheduledInTime)} – {formatTime12(child.scheduledOutTime)}
                        </p>
                        <p className="text-xs text-slate-500">
                          {getDailyDurationLabel(child.scheduledInTime, child.scheduledOutTime)} · {formatDaysSummary(child.daysOfWeek)}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 tabular-nums">
                        <p className="text-slate-800 font-medium">
                          {child.billingType === 'hourly'
                            ? `${formatINR(child.hourlyRate)} / hr`
                            : `${formatINR(child.monthlyFee)} / mo`}
                        </p>
                        <p className="text-xs text-slate-500">
                          {child.billingType === 'hourly'
                            ? `Hourly · Total ${formatINR(child.totalBilled)}`
                            : 'Fixed Monthly'}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 text-right tabular-nums">
                        <div className="flex items-center justify-end gap-2">
                          <span className="font-bold text-slate-900">
                            {balanceDue > 0 ? formatINR(balanceDue) : formatINR(child.paidAmount)}
                          </span>
                          <StatusLabel
                            label={monthlyStatus}
                            tone={getToneForStatus(monthlyStatus)}
                          />
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {balanceDue > 0
                            ? `Due ${formatShortDate(child.dueDate)}`
                            : formatMonthLabel(child.billingMonth)}
                        </p>
                      </td>

                      <td className="py-3.5 px-5 text-right">
                        <div
                          className="inline-flex items-center justify-end gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {canCollect && (
                            <button
                              type="button"
                              onClick={() => openCollectModal(child)}
                              className="min-h-[34px] px-3 py-1.5 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-semibold text-[#047857] hover:bg-[#D1FAE5] inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <ReceiptIndianRupee className="w-3.5 h-3.5" />
                              <span>Collect Fee</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditPage(child)}
                            className="min-h-[34px] px-3 py-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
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
              const canCollect =
                child.status === 'Active' &&
                (monthlyStatus === 'Due' || monthlyStatus === 'Overdue');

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
                    <div className="flex items-center gap-2">
                      {canCollect && (
                        <button
                          type="button"
                          onClick={() => openCollectModal(child)}
                          className="min-h-[32px] px-3 py-1 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-semibold text-[#047857]"
                        >
                          Collect
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditPage(child)}
                        className="min-h-[32px] px-3 py-1 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-xs font-semibold text-[#6D28D9]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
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

      {/* Collect Fee Modal */}
      <Modal
        open={!!collectTarget}
        onClose={() => setCollectTarget(null)}
        title="Collect Daycare Fee"
        subtitle={
          collectTarget ? `${collectTarget.childName} · ${collectTarget.enrollmentNo}` : undefined
        }
      >
        {collectTarget && (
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
                  onChange={(v) => setCMode(v as PaymentMode)}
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
                onClick={() => setCollectTarget(null)}
                className={secondaryButtonClassName}
              >
                Cancel
              </button>
              <button type="submit" disabled={collecting} className={primaryButtonClassName}>
                {collecting ? 'Saving...' : 'Generate Daycare Receipt'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable Daycare Receipt Modal */}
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
