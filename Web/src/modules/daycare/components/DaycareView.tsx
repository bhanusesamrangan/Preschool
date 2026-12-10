import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  Baby,
  Clock,
  Edit3,
  Plus,
  Printer,
  ReceiptIndianRupee,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  DaycareBillingType,
  DaycareChild,
  DaycarePayment,
  PaymentMode,
} from '../../../shared/types/erp';
import {
  formatINR,
  formatShortDate,
  getInitials,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {
  EmptyState,
  FieldLabel,
  getPastelAvatarClass,
  getToneForStatus,
  inputClassName,
  Modal,
  PageHeader,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

const PAYMENT_MODES: PaymentMode[] = ['UPI', 'Bank Transfer', 'Cash', 'Cheque'];

type MonthlyFeeStatus = 'Paid' | 'Due' | 'Overdue';

function getDaycareMonthlyStatus(child: DaycareChild): MonthlyFeeStatus {
  const balance = Math.max(0, child.totalBilled - child.paidAmount);
  if (balance <= 0) return 'Paid';
  if (child.dueDate && child.dueDate < TODAY_ISO) return 'Overdue';
  return 'Due';
}

function formatTime12(time24: string): string {
  if (!time24 || !time24.includes(':')) return time24 || '—';
  const [hhStr, mmStr] = time24.split(':');
  const hh = Number(hhStr);
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${mmStr} ${suffix}`;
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
  return d.toLocaleDateString('en-IN', {month: 'long', year: 'numeric'});
}

export const DaycareView: React.FC<{
  selectedChildId?: string | null;
  onEditChild?: (childId: string) => void;
  onCloseEdit?: () => void;
}> = ({selectedChildId, onEditChild, onCloseEdit}) => {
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
  const [eBillingType, setEBillingType] = useState<DaycareBillingType>('monthly');
  const [eHourlyRate, setEHourlyRate] = useState('150');
  const [eHoursBilled, setEHoursBilled] = useState('20');
  const [eMonthlyFee, setEMonthlyFee] = useState('6000');
  const [eBillingMonth, setEBillingMonth] = useState('2026-12');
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
  const [aBillingType, setABillingType] = useState<DaycareBillingType>('monthly');
  const [aMonthlyFee, setAMonthlyFee] = useState('6000');
  const [aHourlyRate, setAHourlyRate] = useState('150');
  const [aEstimatedHours, setAEstimatedHours] = useState('20');
  const [aDueDate, setADueDate] = useState('2026-12-15');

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
    setEInTime(editingChild.scheduledInTime || '09:00');
    setEOutTime(editingChild.scheduledOutTime || '17:30');
    setEBillingType(editingChild.billingType);
    setEHourlyRate(String(editingChild.hourlyRate || 150));
    const estHrs =
      editingChild.billingType === 'hourly' && editingChild.hourlyRate > 0
        ? Math.round(editingChild.totalBilled / editingChild.hourlyRate)
        : 20;
    setEHoursBilled(String(estHrs));
    setEMonthlyFee(String(editingChild.monthlyFee || 6000));
    setEBillingMonth(editingChild.billingMonth || '2026-12');
    setEDueDate(editingChild.dueDate || '2026-12-10');
    setEStatus(editingChild.status);
  }, [editingChild]);

  const openEditPage = (child: DaycareChild) => {
    if (onEditChild) {
      onEditChild(child.id);
    } else {
      setLocalEditingChildId(child.id);
      window.scrollTo({top: 0, behavior: 'smooth'});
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
        billingType: eBillingType,
        hourlyRate: eBillingType === 'hourly' ? Number(eHourlyRate) || 0 : 0,
        monthlyFee: eBillingType === 'monthly' ? Number(eMonthlyFee) || 0 : 0,
        hoursBilled: eBillingType === 'hourly' ? Number(eHoursBilled) || 0 : 0,
        billingMonth: eBillingMonth,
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
        billingType: aBillingType,
        hourlyRate: aBillingType === 'hourly' ? Number(aHourlyRate) || 0 : 0,
        monthlyFee: aBillingType === 'monthly' ? Number(aMonthlyFee) || 0 : 0,
        estimatedHours: aBillingType === 'hourly' ? Number(aEstimatedHours) || 0 : 0,
        billingMonth: '2026-12',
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
    const previewTotal =
      eBillingType === 'monthly'
        ? Number(eMonthlyFee) || 0
        : (Number(eHourlyRate) || 0) * (Number(eHoursBilled) || 0);

    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Daycare · Edit Child Details"
          title={`${editingChild.childName} (${editingChild.enrollmentNo})`}
          subtitle="Edit child profile, daily In/Out timing, Per Hour or Fixed Monthly charges, and Active / Inactive status"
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
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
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
                  className={`min-h-[38px] px-4 py-1.5 rounded-2xl border text-xs font-semibold transition-all ${
                    eStatus === st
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
                    options={daycareBranches.map((b) => ({value: b.id, label: b.name}))}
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
                    <input
                      type="time"
                      required
                      value={eInTime}
                      onChange={(e) => setEInTime(e.target.value)}
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Out Time" required />
                    <input
                      type="time"
                      required
                      value={eOutTime}
                      onChange={(e) => setEOutTime(e.target.value)}
                      className={inputClassName}
                    />
                  </div>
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
                      onClick={() => setEBillingType(typeKey)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-2xl border text-xs font-semibold transition-all ${
                        eBillingType === typeKey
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
                      <FieldLabel label="Monthly Billed Hours" required />
                      <input
                        type="number"
                        min={0}
                        required
                        value={eHoursBilled}
                        onChange={(e) => setEHoursBilled(e.target.value)}
                        className={inputClassName}
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <FieldLabel label="Billing Month" required />
                    <input
                      type="month"
                      required
                      value={eBillingMonth}
                      onChange={(e) => setEBillingMonth(e.target.value)}
                      className={inputClassName}
                    />
                  </div>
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

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Daycare"
        title="Daycare Children"
        subtitle="Select any child to edit timing, charges, or status — or collect Due and Overdue monthly fees"
        actions={
          daycareBranches.length > 0 ? (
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
          ) : undefined
        }
      />

      {/* Quiet Unified Summary Bar */}
      <div className="luxury-card rounded-3xl px-5 py-4 grid grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 lg:divide-x divide-[#EFEBF5]">
        <div className="pt-1 sm:pt-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Enrolled
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">
            {activeCount} Active
          </p>
          <p className="text-xs text-slate-500">{inactiveCount} inactive</p>
        </div>

        <div className="pt-3 sm:pt-0 lg:pl-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Monthly Status
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">
            {overdueCount + dueCount} Unpaid
          </p>
          <p className="text-xs text-slate-500">
            <span className="text-[#BE123C] font-medium">{overdueCount} overdue</span> ·{' '}
            <span className="text-[#B45309] font-medium">{dueCount} due</span>
          </p>
        </div>

        <div className="pt-3 lg:pt-0 lg:pl-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Balance Pending
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-[#BE123C]">
            {formatINR(pendingAmount)}
          </p>
          <p className="text-xs text-slate-500">December 2026</p>
        </div>

        <div className="pt-3 lg:pt-0 lg:pl-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Fees Collected
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-[#047857]">
            {formatINR(collectedAmount)}
          </p>
          <p className="text-xs text-slate-500">{daycarePayments.length} receipts</p>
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
              {value: 'ALL', label: 'All Daycare Branches'},
              ...daycareBranches.map((b) => ({value: b.id, label: b.name})),
            ]}
          />
        )}

        <PastelSelect
          ariaLabel="Filter by Monthly Fee or Status"
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as 'ALL' | MonthlyFeeStatus | 'Inactive')}
          options={[
            {value: 'ALL', label: `All Children (${branchChildren.length})`},
            {value: 'Overdue', label: `Overdue Fees (${overdueCount})`},
            {value: 'Due', label: `Due Fees (${dueCount})`},
            {value: 'Paid', label: `Paid (${paidCount})`},
            {value: 'Inactive', label: `Inactive (${inactiveCount})`},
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
        <div className="luxury-card rounded-3xl overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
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
                      className={`hover:bg-[#FAF8FF] cursor-pointer transition-colors ${
                        child.status === 'Inactive' ? 'opacity-65' : ''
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
                          {getDailyDurationLabel(child.scheduledInTime, child.scheduledOutTime)}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 tabular-nums">
                        <p className="text-slate-800 font-medium">
                          {child.billingType === 'hourly'
                            ? `${formatINR(child.hourlyRate)} / hr`
                            : `${formatINR(child.monthlyFee)} / mo`}
                        </p>
                        <p className="text-xs text-slate-500">
                          {child.billingType === 'hourly' ? 'Hourly' : 'Fixed Monthly'}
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

          {/* Mobile Clean List */}
          <div className="md:hidden divide-y divide-[#F2EEF7]">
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
                  className={`p-4 space-y-2.5 hover:bg-[#FAF8FF] transition-colors ${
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
                          {formatTime12(child.scheduledOutTime)}
                        </p>
                      </div>
                    </div>
                    <StatusLabel
                      label={child.status === 'Inactive' ? 'Inactive' : monthlyStatus}
                      tone={getToneForStatus(child.status === 'Inactive' ? 'Inactive' : monthlyStatus)}
                    />
                  </div>

                  <div
                    className="flex items-center justify-between gap-2 pt-1 text-xs"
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
        </div>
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
                options={daycareBranches.map((b) => ({value: b.id, label: b.name}))}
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

          <div className="grid grid-cols-2 gap-4 bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-3.5">
            <div>
              <FieldLabel label="Daily In Time" required />
              <input
                type="time"
                required
                value={aInTime}
                onChange={(e) => setAInTime(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Daily Out Time" required />
              <input
                type="time"
                required
                value={aOutTime}
                onChange={(e) => setAOutTime(e.target.value)}
                className={inputClassName}
              />
            </div>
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
                  onClick={() => setABillingType(typeKey)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                    aBillingType === typeKey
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
                  options={PAYMENT_MODES.map((m) => ({value: m, label: m}))}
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
    </div>
  );
};
