import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Megaphone,
  PackageCheck,
  ReceiptIndianRupee,
  ShieldCheck,
  Ticket,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  CouponFeeTransferRequest,
  FeeTransaction,
  InventoryTransfer,
  isSuperOrAdminRole,
  NavSection,
  ROLE_LABELS,
  StaffAttendanceRegularizationRequest,
  StaffMember,
  UserRole,
} from '../../../shared/types/erp';
import { useERP } from '../../../shared/context/ERPContext';
import { formatINR, formatShortDate, formatTime12 } from '../../../shared/utils/formatters';
import {
  FieldLabel,
  inputClassName,
  KpiCard,
  Modal,
  PageHeader,
  PhoneLink,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

type SelectedRequest =
  | { kind: 'cancellation'; item: FeeTransaction }
  | { kind: 'leave'; item: StaffMember }
  | { kind: 'regularization'; item: StaffAttendanceRegularizationRequest }
  | { kind: 'transfer'; item: InventoryTransfer }
  | { kind: 'coupon_transfer'; item: CouponFeeTransferRequest };

export const NotificationsView: React.FC<{
  onNavigate: (section: NavSection) => void;
}> = ({ onNavigate }) => {
  const {
    role,
    selectedBranchId,
    branchHeadBranchId,
    parentStudentId,
    transactions,
    students,
    staff,
    circulars,
    schoolActivities,
    staffRegularizations,
    inventoryTransfers,
    couponTransferRequests,
    getBranchName,
    requestOrApproveReceiptCancel,
    rejectReceiptCancel,
    updateStaffLeave,
    decideStaffRegularization,
    verifyInventoryTransfer,
    rejectInventoryTransfer,
    decideCouponFeeTransfer,
  } = useERP();

  const [selectedReq, setSelectedReq] = useState<SelectedRequest | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [verifyNote, setVerifyNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const effectiveBranch = role === 'branch_head' ? branchHeadBranchId : selectedBranchId;
  const isAdminTier = isSuperOrAdminRole(role);
  const canSeeRequests = isAdminTier || role === 'branch_head';

  const pendingCancellations = useMemo(
    () =>
      canSeeRequests
        ? transactions.filter(
            (t) =>
              t.status === 'Pending Cancellation' &&
              (effectiveBranch === 'ALL' || t.branchId === effectiveBranch),
          )
        : [],
    [canSeeRequests, transactions, effectiveBranch],
  );

  const pendingLeaves = useMemo(
    () =>
      canSeeRequests
        ? staff.filter(
            (st) =>
              st.leaveStatus === 'Pending' &&
              (effectiveBranch === 'ALL' || st.branchId === effectiveBranch),
          )
        : [],
    [canSeeRequests, staff, effectiveBranch],
  );

  const pendingRegularizations = useMemo(
    () =>
      isAdminTier
        ? staffRegularizations.filter(
            (r) =>
              r.status === 'Pending' &&
              (effectiveBranch === 'ALL' || r.branchId === effectiveBranch),
          )
        : [],
    [isAdminTier, staffRegularizations, effectiveBranch],
  );

  const pendingTransfers = useMemo(
    () =>
      canSeeRequests
        ? inventoryTransfers.filter(
            (trf) =>
              trf.status === 'Pending' &&
              (role === 'branch_head'
                ? trf.toBranchId === branchHeadBranchId
                : effectiveBranch === 'ALL' || trf.toBranchId === effectiveBranch),
          )
        : [],
    [canSeeRequests, inventoryTransfers, role, branchHeadBranchId, effectiveBranch],
  );

  const pendingCouponTransfers = useMemo(
    () =>
      canSeeRequests
        ? couponTransferRequests.filter(
            (req) =>
              req.status === 'Pending' &&
              (role === 'branch_head'
                ? req.branchId === branchHeadBranchId
                : effectiveBranch === 'ALL' || req.branchId === effectiveBranch),
          )
        : [],
    [canSeeRequests, couponTransferRequests, role, branchHeadBranchId, effectiveBranch],
  );

  const parentForwardedReceipts = useMemo(() => {
    if (role !== 'parent') return [];
    const child = students.find((s) => s.id === parentStudentId) || students[0];
    if (!child) return [];
    return transactions.filter((t) => t.studentId === child.id && t.status !== 'Cancelled');
  }, [role, students, parentStudentId, transactions]);

  const scopedCirculars = useMemo(
    () =>
      circulars
        .filter((c) => {
          if (role === 'parent' && (c.audience === 'staff_only' || c.publishedByRole === 'owner')) {
            return false;
          }
          return (
            c.targetBranchId === 'ALL' ||
            effectiveBranch === 'ALL' ||
            c.targetBranchId === effectiveBranch ||
            c.audience === 'staff_only'
          );
        })
        .slice(0, 8),
    [circulars, effectiveBranch, role],
  );

  const scopedActivities = useMemo(
    () =>
      role === 'owner'
        ? []
        : schoolActivities
            .filter(
              (a) =>
                a.branchId === 'ALL' ||
                effectiveBranch === 'ALL' ||
                a.branchId === effectiveBranch,
            )
            .slice(0, 4),
    [schoolActivities, effectiveBranch, role],
  );

  const approvalsCount = pendingCancellations.length;

  const openRequestModal = (req: SelectedRequest) => {
    setSelectedReq(req);
    setRejecting(false);
    setRejectReason('');
    setVerifyNote('');
  };

  const closeModal = () => {
    if (submitting) return;
    setSelectedReq(null);
    setRejecting(false);
    setRejectReason('');
    setVerifyNote('');
  };

  const canActOnSelected =
    selectedReq?.kind === 'leave'
      ? canSeeRequests
      : selectedReq?.kind === 'regularization'
        ? isAdminTier
        : selectedReq?.kind === 'transfer'
          ? role === 'branch_head'
            ? selectedReq.item.toBranchId === branchHeadBranchId
            : isAdminTier
          : selectedReq?.kind === 'coupon_transfer'
            ? role === 'branch_head'
              ? selectedReq.item.branchId === branchHeadBranchId
              : isAdminTier
            : role === 'super_admin';

  const handleApprove = async () => {
    if (!selectedReq || submitting) return;
    setSubmitting(true);
    try {
      if (selectedReq.kind === 'cancellation') {
        await requestOrApproveReceiptCancel(selectedReq.item.id);
      } else if (selectedReq.kind === 'regularization') {
        await decideStaffRegularization(selectedReq.item.id, 'Approved');
      } else if (selectedReq.kind === 'transfer') {
        await verifyInventoryTransfer(selectedReq.item.id, verifyNote.trim());
      } else if (selectedReq.kind === 'coupon_transfer') {
        await decideCouponFeeTransfer(selectedReq.item.id, 'Approved', verifyNote.trim());
      } else {
        await updateStaffLeave(selectedReq.item.id, 'Approved');
      }
      setSelectedReq(null);
      setRejecting(false);
      setRejectReason('');
      setVerifyNote('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    const reason = rejectReason.trim();
    if (!selectedReq || submitting || !reason) return;
    setSubmitting(true);
    try {
      if (selectedReq.kind === 'cancellation') {
        await rejectReceiptCancel(selectedReq.item.id, reason);
      } else if (selectedReq.kind === 'regularization') {
        await decideStaffRegularization(selectedReq.item.id, 'Rejected', reason);
      } else if (selectedReq.kind === 'transfer') {
        await rejectInventoryTransfer(selectedReq.item.id, reason);
      } else if (selectedReq.kind === 'coupon_transfer') {
        await decideCouponFeeTransfer(selectedReq.item.id, 'Rejected', reason);
      } else {
        await updateStaffLeave(selectedReq.item.id, 'Rejected', reason);
      }
      setSelectedReq(null);
      setRejecting(false);
      setRejectReason('');
      setVerifyNote('');
    } finally {
      setSubmitting(false);
    }
  };

  const modalTitle =
    selectedReq?.kind === 'cancellation'
      ? 'Receipt Cancellation Details'
      : selectedReq?.kind === 'leave'
        ? 'Staff Leave Request Details'
        : selectedReq?.kind === 'regularization'
          ? 'Attendance Regularisation Request'
          : selectedReq?.kind === 'transfer'
            ? 'Verify & Collect Stock Transfer'
            : selectedReq?.kind === 'coupon_transfer'
              ? 'Coupon → Academic Fee Request'
              : 'Request Details';

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Notifications"
        title="Requests & Notifications"
        subtitle="Pending approvals, staff leave requests, and school notices"
        actions={
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className={secondaryButtonClassName}
          >
            <ArrowLeft className="w-4 h-4 text-slate-600" />
            <span>Back to Home</span>
          </button>
        }
      />

      {canSeeRequests && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <KpiCard
            tone="emerald"
            icon={PackageCheck}
            label="Store & Coupons"
            value={pendingTransfers.length + pendingCouponTransfers.length}
            subtitle="Stock & coupon→fee requests"
            compact
          />
          <KpiCard
            tone="rose"
            icon={ReceiptIndianRupee}
            label="Cancel Requests"
            value={pendingCancellations.length}
            subtitle="Fee receipt cancellations"
            compact
          />
          <KpiCard
            tone="lavender"
            icon={UserCheck}
            label="Staff Requests"
            value={pendingLeaves.length + pendingRegularizations.length}
            subtitle={isAdminTier ? 'Leaves & attendance regularisation' : 'Pending staff leaves'}
            compact
          />
          <KpiCard
            tone="sky"
            icon={Megaphone}
            label="Notices"
            value={scopedCirculars.length}
            subtitle="Recent announcements"
            compact
          />
        </div>
      )}

      {/* Coupon to Academic Fee Transfer Requests */}
      {canSeeRequests && pendingCouponTransfers.length > 0 && (
        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="h-[3px] w-full bg-gradient-to-r from-[#C4B5FD] to-[#7C3AED]" />
          <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#F5F3FF]/60 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                <Ticket className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900">
                  Coupon → Academic Fee Requests
                </h2>
                <p className="text-xs text-slate-500 truncate">
                  Approve to convert an unredeemed store coupon into Academic Fee credit
                </p>
              </div>
            </div>
            <StatusLabel label={`${pendingCouponTransfers.length} pending`} tone="amber" />
          </div>

          <div className="divide-y divide-[#F2EEF7]">
            {pendingCouponTransfers.map((req) => (
              <button
                key={req.id}
                type="button"
                onClick={() => openRequestModal({ kind: 'coupon_transfer', item: req })}
                className="w-full px-5 py-3.5 text-left hover:bg-[#FAF8FF] transition-colors flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusLabel label="Coupon Transfer" tone="lavender" />
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {req.studentName} · {req.feeHeadName}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {req.couponCode} · {req.branchName} · {formatShortDate(req.createdAt.slice(0, 10))}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-bold tabular-nums text-slate-900">
                    {formatINR(req.amount)}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Incoming Stock Transfers to Verify & Collect */}
      {canSeeRequests && pendingTransfers.length > 0 && (
        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="h-[3px] w-full bg-gradient-to-r from-[#86EFAC] to-[#10B981]" />
          <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#ECFDF5]/60 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#D1FAE5] text-[#047857] flex items-center justify-center shrink-0">
                <PackageCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900">
                  Incoming Stock Transfers
                </h2>
                <p className="text-xs text-slate-500 truncate">
                  Verify and collect transferred stock to add it to your store
                </p>
              </div>
            </div>
            <StatusLabel label={`${pendingTransfers.length} pending`} tone="amber" />
          </div>

          <div className="divide-y divide-[#F2EEF7]">
            {pendingTransfers.map((trf) => {
              const fromLabel =
                trf.fromBranchName ||
                (trf.fromBranchId && trf.fromBranchId !== 'COMMON'
                  ? getBranchName(trf.fromBranchId)
                  : 'Main Store');
              const toLabel =
                trf.toBranchName ||
                (trf.toBranchId === 'COMMON'
                  ? 'Main Store'
                  : getBranchName(trf.toBranchId));
              return (
                <button
                  key={trf.id}
                  type="button"
                  onClick={() => openRequestModal({ kind: 'transfer', item: trf })}
                  className="w-full px-5 py-3.5 text-left hover:bg-[#FAF8FF] transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <StatusLabel label="Verify & Collect" tone="emerald" />
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {trf.quantity} × {trf.itemName}
                      </p>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {fromLabel} → {toLabel} · Sent by {trf.transferredBy} ·{' '}
                      {formatShortDate(trf.createdAt.slice(0, 10))}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusLabel label={`${trf.quantity} pcs`} tone="sky" />
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Side-by-Side Approvals & Staff Requests Sections */}
      {canSeeRequests && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* Left Column: Approvals Section */}
          <div className="luxury-card rounded-3xl overflow-hidden">
            <div className="h-[3px] w-full pastel-ribbon" />
            <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FFFDF8] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#FFE4E8] text-[#BE123C] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-slate-900">Approvals</h2>
                  <p className="text-xs text-slate-500 truncate">
                    Fee receipt cancellations
                  </p>
                </div>
              </div>
              <StatusLabel
                label={`${approvalsCount} pending`}
                tone={approvalsCount > 0 ? 'amber' : 'emerald'}
              />
            </div>

            {approvalsCount === 0 ? (
              <div className="p-7 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
                <span className="w-10 h-10 rounded-full bg-[#ECFDF5] text-[#047857] flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </span>
                <span>No pending approvals right now.</span>
              </div>
            ) : (
              <>
                {/* Desktop Compact Clickable List (No description initially) */}
                <div className="hidden md:block divide-y divide-[#F2EEF7]">
                  {pendingCancellations.map((tx) => {
                    const stu = students.find((s) => s.id === tx.studentId);
                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => openRequestModal({ kind: 'cancellation', item: tx })}
                        className="w-full px-5 py-3.5 text-left hover:bg-[#FAF8FF] transition-colors flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <StatusLabel label="Cancel Req" tone="rose" />
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {tx.receiptNo} · {stu?.name || 'Student'}
                            </p>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {getBranchName(tx.branchId)} · {formatShortDate(tx.date)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="text-sm font-bold tabular-nums text-slate-900">
                            {formatINR(tx.amount)}
                          </span>
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Mobile Compact Cards (No description initially) */}
                <div className="md:hidden p-3 space-y-2.5 bg-[#FAF8FF]/70">
                  {pendingCancellations.map((tx) => {
                    const stu = students.find((s) => s.id === tx.studentId);
                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => openRequestModal({ kind: 'cancellation', item: tx })}
                        className="w-full text-left rounded-2xl bg-white border border-[#EAE6F0] border-t-[3px] border-t-[#FDA4AF] shadow-sm p-3.5 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <StatusLabel label="Cancel Req" tone="rose" />
                            <span className="text-sm font-bold text-slate-900 truncate">
                              {tx.receiptNo}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1 truncate">
                            {stu?.name || 'Student'} · {getBranchName(tx.branchId)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-sm font-bold tabular-nums text-slate-900">
                            {formatINR(tx.amount)}
                          </span>
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Right Column: Staff Requests Section */}
          <div className="luxury-card rounded-3xl overflow-hidden">
            <div className="h-[3px] w-full bg-gradient-to-r from-[#C4B5FD] to-[#7C3AED]" />
            <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FAF8FF] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-slate-900">Staff Requests</h2>
                  <p className="text-xs text-slate-500 truncate">
                    {isAdminTier
                      ? 'Leave & attendance regularisation requests'
                      : 'Staff leave requests'}
                  </p>
                </div>
              </div>
              <StatusLabel
                label={`${pendingLeaves.length + pendingRegularizations.length} pending`}
                tone={pendingLeaves.length + pendingRegularizations.length > 0 ? 'amber' : 'emerald'}
              />
            </div>

            {pendingLeaves.length + pendingRegularizations.length === 0 ? (
              <div className="p-7 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
                <span className="w-10 h-10 rounded-full bg-[#ECFDF5] text-[#047857] flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </span>
                <span>No pending staff requests right now.</span>
              </div>
            ) : (
              <>
                {/* Desktop Compact Clickable List (No leave reason initially) */}
                <div className="hidden md:block divide-y divide-[#F2EEF7]">
                  {pendingRegularizations.map((reg) => (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() => openRequestModal({ kind: 'regularization', item: reg })}
                      className="w-full px-5 py-3.5 text-left hover:bg-[#FAF8FF] transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <StatusLabel label="Regularise" tone="sky" />
                          <p className="text-sm font-bold text-slate-900 truncate">{reg.userName}</p>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {formatShortDate(reg.date)} · {formatTime12(reg.requestedInTime)} - {formatTime12(reg.requestedOutTime)} · {reg.branchName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <StatusLabel label="Pending" tone="amber" />
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>
                  ))}
                  {pendingLeaves.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => openRequestModal({ kind: 'leave', item: st })}
                      className="w-full px-5 py-3.5 text-left hover:bg-[#FAF8FF] transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold text-slate-900 truncate">{st.name}</p>
                          <span className="text-[11px] font-semibold text-[#6D28D9] bg-[#F5F3FF] px-2 py-0.5 rounded-full">
                            {st.employeeCode}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {st.designation} · {getBranchName(st.branchId)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <StatusLabel label="Pending" tone="amber" />
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>
                  ))}
                </div>

                {/* Mobile Compact Cards (No leave reason initially) */}
                <div className="md:hidden p-3 space-y-2.5 bg-[#FAF8FF]/70">
                  {pendingRegularizations.map((reg) => (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() => openRequestModal({ kind: 'regularization', item: reg })}
                      className="w-full text-left rounded-2xl bg-white border border-[#EAE6F0] border-t-[3px] border-t-[#818CF8] shadow-sm p-3.5 flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <StatusLabel label="Regularise" tone="sky" />
                          <p className="text-sm font-bold text-slate-900 truncate">{reg.userName}</p>
                        </div>
                        <p className="text-xs text-slate-500 mt-1 truncate">
                          {formatShortDate(reg.date)} · {formatTime12(reg.requestedInTime)} - {formatTime12(reg.requestedOutTime)}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                  {pendingLeaves.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => openRequestModal({ kind: 'leave', item: st })}
                      className="w-full text-left rounded-2xl bg-white border border-[#EAE6F0] border-t-[3px] border-t-[#C4B5FD] shadow-sm p-3.5 flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold text-slate-900 truncate">{st.name}</p>
                          <span className="text-[11px] font-semibold text-[#6D28D9] bg-[#F5F3FF] px-2 py-0.5 rounded-full">
                            {st.employeeCode}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1 truncate">
                          {st.designation} · {getBranchName(st.branchId)}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {role === 'parent' && (
        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#ECFDF5]/60 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#D1FAE5] text-[#047857] flex items-center justify-center shrink-0">
                <ReceiptIndianRupee className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Forwarded Fee Receipts</h2>
                <p className="text-xs text-slate-500">
                  Auto-generated official receipts sent to your parent login
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('fees')}
              className="text-xs font-bold text-[#047857] hover:underline"
            >
              Open Fees &amp; Receipts →
            </button>
          </div>
          {parentForwardedReceipts.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No fee receipts forwarded yet.
            </div>
          ) : (
            <div className="divide-y divide-[#F2EEF7]">
              {parentForwardedReceipts.slice(0, 6).map((tx) => (
                <div
                  key={tx.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{tx.receiptNo}</span>
                      <StatusLabel
                        label={tx.status}
                        tone={tx.status === 'Completed' ? 'emerald' : tx.status === 'Cancelled' ? 'rose' : 'amber'}
                      />
                    </div>
                    <p className="text-slate-600 mt-0.5 truncate">
                      {tx.feeHead} · {formatShortDate(tx.date)} · {tx.paymentMode}
                    </p>
                  </div>
                  <strong className="text-sm font-bold text-[#047857] tabular-nums shrink-0">
                    {formatINR(tx.amount)}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Recent Activities with Photos (Parents, Staff & Admins) */}
      {role !== 'owner' && scopedActivities.length > 0 && (
        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FFF5F7]/70 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#FFE4E8] text-[#BE123C] flex items-center justify-center shrink-0">
                <Camera className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Recent School Activities</h2>
                <p className="text-xs text-slate-500">Latest classroom highlights &amp; photos</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('activities-notices')}
              className="text-xs font-bold text-[#BE123C] hover:underline shrink-0"
            >
              Open Activities →
            </button>
          </div>
          <div className="divide-y divide-[#F2EEF7]">
            {scopedActivities.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => onNavigate('activities-notices')}
                className="w-full text-left px-5 py-3.5 hover:bg-[#FAF8FF] flex items-start gap-3 transition-colors"
              >
                {act.photos?.[0] ? (
                  <img
                    src={act.photos[0]}
                    alt={act.title}
                    className="w-14 h-14 rounded-xl object-cover border border-[#EAE6F0] shrink-0"
                  />
                ) : (
                  <span className="w-14 h-14 rounded-xl bg-[#FFE4E8] text-[#BE123C] flex items-center justify-center shrink-0">
                    <Camera className="w-5 h-5" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 truncate">{act.title}</p>
                  <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">{act.description}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {formatShortDate(act.activityDate)} · {act.createdBy}
                    {act.photos && act.photos.length > 0
                      ? ` · ${act.photos.length} photo${act.photos.length === 1 ? '' : 's'}`
                      : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Recent School Circulars / Notices */}
      <div className="luxury-card rounded-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#F5F3FF]/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent Circulars &amp; Notices</h2>
              <p className="text-xs text-slate-500">Latest announcements across branches</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('activities-notices')}
            className="text-xs font-bold text-[#6D28D9] hover:underline shrink-0"
          >
            Open Activities &amp; Notices →
          </button>
        </div>

        {scopedCirculars.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">No circulars posted yet.</div>
        ) : (
          <div className="divide-y divide-[#F2EEF7]">
            {scopedCirculars.map((cir) => (
              <div key={cir.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-sm font-bold text-slate-900 truncate">{cir.title}</p>
                    {cir.publishedByRole === 'owner' && (
                      <StatusLabel label="From Owner" tone="rose" />
                    )}
                    {(cir.audience === 'staff_only' || cir.publishedByRole === 'owner') && (
                      <StatusLabel label="Staff & Admin" tone="lavender" />
                    )}
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">{cir.body}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {cir.targetBranchId === 'ALL'
                      ? 'All Branches'
                      : getBranchName(cir.targetBranchId)}{' '}
                    · {formatShortDate(cir.publishedDate)}
                    {cir.photos && cir.photos.length > 0
                      ? ` · ${cir.photos.length} photo${cir.photos.length === 1 ? '' : 's'}`
                      : ''}
                  </p>
                </div>
                {cir.priority === 'Important' && <StatusLabel label="Important" tone="peach" />}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Request Details + Approve / Reject with Reason Popup */}
      <Modal
        open={!!selectedReq}
        onClose={closeModal}
        title={modalTitle}
        maxWidth="max-w-lg"
      >
        {selectedReq && (
          <div className="space-y-4">
            {selectedReq.kind === 'cancellation' && (() => {
              const stu = students.find((s) => s.id === selectedReq.item.studentId);
              return (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <StatusLabel label="Receipt Cancellation" tone="rose" />
                    <span className="text-lg font-bold tabular-nums text-slate-900">
                      {formatINR(selectedReq.item.amount)}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#FAF8FF] border border-[#EAE6F0] p-3.5 grid grid-cols-2 gap-2.5">
                    <div>
                      <span className="text-slate-500 block">Receipt No.</span>
                      <strong className="text-slate-900">{selectedReq.item.receiptNo}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Student</span>
                      <strong className="text-slate-900">{stu?.name || 'Student'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Branch</span>
                      <strong className="text-slate-900">
                        {getBranchName(selectedReq.item.branchId)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Date · Mode</span>
                      <strong className="text-slate-900">
                        {formatShortDate(selectedReq.item.date)} · {selectedReq.item.paymentMode}
                      </strong>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#FFF1F3] border border-[#FECDD6] p-3.5">
                    <span className="text-[11px] font-bold text-[#BE123C] block mb-1">
                      Cancellation Remarks
                    </span>
                    <p className="text-sm font-medium text-slate-900">
                      {selectedReq.item.remarks || 'No remarks provided.'}
                    </p>
                  </div>
                </div>
              );
            })()}

            {selectedReq.kind === 'leave' && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <StatusLabel label="Staff Leave Request" tone="lavender" />
                  <span className="text-xs font-semibold text-[#6D28D9] bg-[#F5F3FF] px-2.5 py-0.5 rounded-full">
                    {selectedReq.item.employeeCode}
                  </span>
                </div>
                <div className="rounded-2xl bg-[#FAF8FF] border border-[#EAE6F0] p-3.5 grid grid-cols-2 gap-2.5">
                  <div>
                    <span className="text-slate-500 block">Staff Name</span>
                    <strong className="text-slate-900">{selectedReq.item.name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Designation</span>
                    <strong className="text-slate-900">{selectedReq.item.designation}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Branch</span>
                    <strong className="text-slate-900">
                      {getBranchName(selectedReq.item.branchId)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Phone</span>
                    <strong className="text-slate-900">
                      <PhoneLink phone={selectedReq.item.phone} />
                    </strong>
                  </div>
                </div>
                <div className="rounded-2xl bg-[#FEF9E7] border border-[#FDE68A] p-3.5">
                  <span className="text-[11px] font-bold text-[#B45309] block mb-1">
                    Leave Reason
                  </span>
                  <p className="text-sm font-medium text-slate-900">
                    {selectedReq.item.leaveReason || 'No reason provided.'}
                  </p>
                </div>
              </div>
            )}

            {selectedReq.kind === 'regularization' && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <StatusLabel label="Attendance Regularisation" tone="sky" />
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                    <Clock className="h-3 w-3" />
                    {formatShortDate(selectedReq.item.date)}
                  </span>
                </div>
                <div className="rounded-2xl bg-[#FAF8FF] border border-[#EAE6F0] p-3.5 grid grid-cols-2 gap-2.5">
                  <div>
                    <span className="text-slate-500 block">Staff Name</span>
                    <strong className="text-slate-900">{selectedReq.item.userName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Role</span>
                    <strong className="text-slate-900">
                      {ROLE_LABELS[selectedReq.item.userRole as UserRole] || selectedReq.item.userRole}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Branch</span>
                    <strong className="text-slate-900">{selectedReq.item.branchName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Recorded Timing</span>
                    <strong className="text-slate-900">
                      {formatTime12(selectedReq.item.originalInTime)} –{' '}
                      {selectedReq.item.originalOutTime
                        ? formatTime12(selectedReq.item.originalOutTime)
                        : 'Pending'}
                    </strong>
                  </div>
                  <div className="col-span-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-2.5">
                    <span className="text-[11px] font-medium text-indigo-700 block">
                      Requested Regularised Timing
                    </span>
                    <strong className="text-sm text-indigo-950">
                      {formatTime12(selectedReq.item.requestedInTime)} –{' '}
                      {formatTime12(selectedReq.item.requestedOutTime)}
                    </strong>
                  </div>
                </div>
                {selectedReq.item.reason && (
                  <div className="rounded-2xl bg-[#FEF9E7] border border-[#FDE68A] p-3.5">
                    <span className="text-[11px] font-bold text-[#B45309] block mb-1">
                      Reason / Remarks
                    </span>
                    <p className="text-sm font-medium text-slate-900">
                      {selectedReq.item.reason}
                    </p>
                  </div>
                )}
              </div>
            )}

            {selectedReq.kind === 'coupon_transfer' && (() => {
              const req = selectedReq.item;
              return (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <StatusLabel label="Coupon → Academic Fee" tone="lavender" />
                    <span className="text-lg font-bold tabular-nums text-slate-900">
                      {formatINR(req.amount)}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#FAF8FF] border border-[#EAE6F0] p-3.5 grid grid-cols-2 gap-2.5">
                    <div>
                      <span className="text-slate-500 block">Student</span>
                      <strong className="text-slate-900">{req.studentName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Branch</span>
                      <strong className="text-slate-900">{req.branchName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Store Item</span>
                      <strong className="text-slate-900">{req.feeHeadName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Coupon Code</span>
                      <strong className="text-[#6D28D9]">{req.couponCode}</strong>
                    </div>
                  </div>
                  {req.reason && (
                    <div className="rounded-2xl bg-[#FEF9E7] border border-[#FDE68A] p-3.5">
                      <span className="text-[11px] font-bold text-[#B45309] block mb-1">
                        Parent Reason
                      </span>
                      <p className="text-sm font-medium text-slate-900">{req.reason}</p>
                    </div>
                  )}
                  {!rejecting && canActOnSelected && (
                    <div>
                      <FieldLabel label="Approval Note (Optional)" />
                      <input
                        value={verifyNote}
                        onChange={(e) => setVerifyNote(e.target.value)}
                        maxLength={300}
                        placeholder="e.g. Credited against Term 2 Academic Fee"
                        className={inputClassName}
                      />
                    </div>
                  )}
                  <p className="text-[11px] text-slate-500">
                    Approving will permanently invalidate coupon <strong>{req.couponCode}</strong> and credit{' '}
                    <strong>{formatINR(req.amount)}</strong> toward {req.studentName}&apos;s Academic Fee balance.
                  </p>
                </div>
              );
            })()}

            {selectedReq.kind === 'transfer' && (() => {
              const trf = selectedReq.item;
              const fromLabel =
                trf.fromBranchName ||
                (trf.fromBranchId && trf.fromBranchId !== 'COMMON'
                  ? getBranchName(trf.fromBranchId)
                  : 'Main Store');
              const toLabel =
                trf.toBranchName ||
                (trf.toBranchId === 'COMMON'
                  ? 'Main Store'
                  : getBranchName(trf.toBranchId));
              return (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <StatusLabel label="Stock Transfer Verification" tone="emerald" />
                    <span className="text-lg font-bold tabular-nums text-slate-900">
                      {trf.quantity} pcs
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#FAF8FF] border border-[#EAE6F0] p-3.5 grid grid-cols-2 gap-2.5">
                    <div className="col-span-2">
                      <span className="text-slate-500 block">Item</span>
                      <strong className="text-sm text-slate-900">
                        {trf.itemName} ({trf.category})
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">From</span>
                      <strong className="text-slate-900">{fromLabel}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">To (Receiver)</span>
                      <strong className="text-slate-900">{toLabel}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Sent By</span>
                      <strong className="text-slate-900">{trf.transferredBy}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Date</span>
                      <strong className="text-slate-900">
                        {formatShortDate(trf.createdAt.slice(0, 10))}
                      </strong>
                    </div>
                  </div>
                  {trf.note && (
                    <div className="rounded-2xl bg-[#FEF9E7] border border-[#FDE68A] p-3.5">
                      <span className="text-[11px] font-bold text-[#B45309] block mb-1">
                        Sender Note
                      </span>
                      <p className="text-sm font-medium text-slate-900">{trf.note}</p>
                    </div>
                  )}
                  {!rejecting && canActOnSelected && (
                    <div>
                      <FieldLabel label="Verification / Collection Note (Optional)" />
                      <input
                        value={verifyNote}
                        onChange={(e) => setVerifyNote(e.target.value)}
                        maxLength={300}
                        placeholder="e.g. Counted and verified at reception"
                        className={inputClassName}
                      />
                    </div>
                  )}
                  <p className="text-[11px] text-slate-500">
                    Collecting will add <strong>{trf.quantity}</strong> to{' '}
                    <strong>{toLabel}</strong>. Rejecting will return the stock back to{' '}
                    <strong>{fromLabel}</strong>.
                  </p>
                </div>
              );
            })()}

            {!canActOnSelected ? (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EFEBF5]">
                <StatusLabel label="Awaiting Super Admin Approval" tone="amber" />
                <button type="button" onClick={closeModal} className={secondaryButtonClassName}>
                  Close
                </button>
              </div>
            ) : rejecting ? (
              <form
                onSubmit={handleConfirmReject}
                className="space-y-3 pt-3 border-t border-[#EFEBF5]"
              >
                <div>
                  <FieldLabel label="Reason for Rejection" required />
                  <textarea
                    rows={3}
                    required
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Write why this request is rejected..."
                    className={`${inputClassName} h-auto py-2.5`}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setRejecting(false);
                      setRejectReason('');
                    }}
                    className={secondaryButtonClassName}
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !rejectReason.trim()}
                    className="min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#BE123C] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#9F1239] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>{submitting ? 'Rejecting...' : 'Confirm Reject'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-[#EFEBF5]">
                <button type="button" onClick={closeModal} className={secondaryButtonClassName}>
                  Close
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setRejecting(true)}
                  className="min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-2 text-[13px] font-semibold text-[#BE123C] hover:bg-[#FFE4E8] transition-all"
                >
                  <XCircle className="w-4 h-4" />
                  <span>
                    {selectedReq.kind === 'transfer' ? 'Reject & Return' : 'Reject'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleApprove}
                  className={primaryButtonClassName}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {selectedReq.kind === 'transfer'
                      ? submitting
                        ? 'Collecting...'
                        : 'Verify & Collect'
                      : submitting
                        ? 'Approving...'
                        : 'Approve'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
