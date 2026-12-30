import React from 'react';
import {
  CheckCircle2,
  Clock,
  IndianRupee,
  Printer,
  Send,
  ShoppingBag,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {StorePurchaseReceipt} from '../../../shared/types/erp';
import {
  formatINR,
  formatShortDate,
  formatTimestamp12,
} from '../../../shared/utils/formatters';
import {
  Modal,
  PhoneLink,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../../../shared/components/SharedUI';

export function getStoreReceiptDisplayMeta(receipt: StorePurchaseReceipt) {
  const isCod = receipt.paymentMode === 'Cash on Delivery';
  const rawStatus =
    receipt.paymentStatus || (isCod ? 'Pending Cash' : 'Paid');
  const paidAmount =
    typeof receipt.paidAmount === 'number'
      ? receipt.paidAmount
      : rawStatus === 'Pending Cash'
        ? 0
        : receipt.totalAmount;
  const cashDueAmount =
    typeof receipt.cashDueAmount === 'number'
      ? receipt.cashDueAmount
      : Math.max(0, receipt.totalAmount - paidAmount);
  const isPendingCash = rawStatus === 'Pending Cash' || (isCod && paidAmount === 0 && cashDueAmount > 0);
  const isPartialCash = rawStatus === 'Partial Cash' || (isCod && paidAmount > 0 && cashDueAmount > 0);
  const isFullyPaid = !isPendingCash && !isPartialCash;
  const isForwarded = Boolean(receipt.forwardedToParent) || (!isCod && isFullyPaid);

  const badgeLabel = isPendingCash
    ? 'Pending Cash'
    : isPartialCash
      ? 'Partial Cash'
      : isCod
        ? 'Cash Paid'
        : 'Paid';

  return {
    isCod,
    rawStatus,
    paidAmount,
    cashDueAmount,
    isPendingCash,
    isPartialCash,
    isFullyPaid,
    isForwarded,
    badgeLabel,
  };
}

export const StorePurchaseReceiptModal: React.FC<{
  receipt: StorePurchaseReceipt | null;
  onClose: () => void;
}> = ({receipt, onClose}) => {
  const {branches, students, getBranchName} = useERP();

  if (!receipt) return null;

  const branch = branches.find((b) => b.id === receipt.branchId);
  const student = students.find((s) => s.id === receipt.studentId);
  const meta = getStoreReceiptDisplayMeta(receipt);
  const createdDatePart = receipt.createdAt ? receipt.createdAt.slice(0, 10) : '';

  return (
    <Modal
      open={!!receipt}
      onClose={onClose}
      title={
        meta.isPendingCash
          ? 'COD Order Slip · School Store'
          : 'Other Collections Receipt · School Store'
      }
      maxWidth="max-w-lg"
    >
      <div
        className={`printable-document relative bg-white rounded-3xl border overflow-hidden ${
          meta.isCod && !meta.isFullyPaid
            ? 'border-[#F59E0B]'
            : meta.isCod
              ? 'border-[#6EE7B7]'
              : 'border-[#EAE6F0]'
        }`}
      >
        <div
          className={`h-[4px] w-full ${
            meta.isCod && !meta.isFullyPaid
              ? 'bg-gradient-to-r from-[#B45309] via-[#F59E0B] to-[#D97706]'
              : meta.isCod
                ? 'bg-gradient-to-r from-[#059669] via-[#D97706] to-[#047857]'
                : 'pastel-ribbon'
          }`}
        />

        <div className="relative z-10 p-5 sm:p-6 space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-[#EFEBF5] pb-4">
            <div className="min-w-0">
              <img
                src="/logo.jpg"
                alt="Sanskar Pre-school and Daycare"
                className="h-10 w-auto object-contain mb-1.5"
              />
              <p className="text-sm font-bold text-slate-900">
                Sanskar Pre-school and Daycare
              </p>
              <p className="text-[11px] font-semibold text-[#C2410C] flex items-center gap-1 mt-0.5">
                <ShoppingBag className="w-3 h-3 shrink-0" />
                <span>Other Collections · School Store</span>
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {receipt.branchName || branch?.name || getBranchName(receipt.branchId)}
              </p>
              {branch?.address && (
                <p className="text-[11px] text-slate-500 mt-0.5">{branch.address}</p>
              )}
              {branch?.phone && (
                <p className="text-[11px] text-slate-500">
                  <PhoneLink phone={branch.phone} fallback="" />
                </p>
              )}
            </div>

            <div className="text-right shrink-0">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold mb-1.5 ${
                  meta.isPendingCash
                    ? 'bg-[#FFFBEB] border-[#F59E0B] text-[#B45309]'
                    : meta.isPartialCash
                      ? 'bg-[#FFF7ED] border-[#FDBA74] text-[#C2410C]'
                      : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                }`}
              >
                {meta.isPendingCash ? (
                  <IndianRupee className="w-3 h-3" />
                ) : (
                  <CheckCircle2 className="w-3 h-3" />
                )}
                <span>{meta.badgeLabel}</span>
              </span>
              <p className="text-[11px] font-bold text-slate-400">
                {meta.isPendingCash ? 'Order Ref.' : 'Receipt No.'}
              </p>
              <p
                className={`text-sm font-bold ${
                  meta.isPendingCash ? 'text-[#B45309]' : 'text-[#C2410C]'
                }`}
              >
                {receipt.receiptNo}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {createdDatePart ? formatShortDate(createdDatePart) : '—'}
              </p>
            </div>
          </div>

          {/* Student Details */}
          <div className="grid grid-cols-2 gap-3 text-xs rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3.5">
            <div>
              <span className="text-slate-500 block">Student Name</span>
              <span className="font-bold text-slate-900 text-sm">
                {receipt.studentName || student?.name || 'Student'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Admission No.</span>
              <span className="font-bold text-slate-900">
                {student?.admissionNo || '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Class &amp; Division</span>
              <span className="font-semibold text-slate-900">
                {student ? `${student.className} · ${student.divisionName}` : '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Academic Year</span>
              <span className="font-semibold text-slate-900">
                {receipt.academicYear || branch?.academicYear || '2026-27'}
              </span>
            </div>
          </div>

          {/* Line Items */}
          <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF8FF] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#EFEBF5] bg-white/70 flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wide">
              <span>Store Item</span>
              <span>Amount</span>
            </div>
            <div className="divide-y divide-[#EFEBF5]">
              {(receipt.items || []).map((line, idx) => {
                const lineStatus =
                  line.paymentStatus || (meta.isPendingCash ? 'Pending Cash' : 'Paid');
                const lineIsPending = lineStatus === 'Pending Cash';
                return (
                  <div
                    key={`${line.feeHeadId}-${idx}`}
                    className="px-4 py-3 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900">
                        {line.quantity} × {line.itemName}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {line.category} · {formatINR(line.unitPrice)} each
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            lineIsPending
                              ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                              : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                          }`}
                        >
                          {lineIsPending ? 'Cash Pending' : 'Paid'}
                        </span>
                        {line.cashCollectedAt && (
                          <span className="text-[10px] text-slate-500">
                            Cash collected {formatTimestamp12(line.cashCollectedAt)}
                            {line.cashCollectedBy ? ` by ${line.cashCollectedBy}` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    <strong className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                      {formatINR(line.lineTotal)}
                    </strong>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Payment Summary */}
          <div
            className={`rounded-2xl border p-4 space-y-2 text-sm ${
              meta.isPendingCash
                ? 'border-[#F59E0B] bg-[#FFFBEB]'
                : meta.isPartialCash
                  ? 'border-[#FDBA74] bg-[#FFF7ED]'
                  : 'border-[#A7F3D0] bg-[#ECFDF5]/60'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-700">
              <span>Payment Mode</span>
              <strong className="font-bold text-slate-900">{receipt.paymentMode}</strong>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-700">
              <span>Order Total</span>
              <strong className="font-bold text-slate-900 tabular-nums">
                {formatINR(receipt.totalAmount)}
              </strong>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-black/10 font-bold">
              <span className="text-slate-900">Amount Paid</span>
              <span
                className={`tabular-nums text-base ${
                  meta.paidAmount > 0 ? 'text-[#047857]' : 'text-slate-600'
                }`}
              >
                {formatINR(meta.paidAmount)}
              </span>
            </div>
            {meta.cashDueAmount > 0 && (
              <div className="flex items-center justify-between font-bold text-[#B45309]">
                <span className="inline-flex items-center gap-1">
                  <IndianRupee className="w-4 h-4" />
                  <span>Cash Due on Pickup</span>
                </span>
                <span className="tabular-nums text-base">
                  {formatINR(meta.cashDueAmount)}
                </span>
              </div>
            )}
          </div>

          {/* Cash Collection & Receipt Forward Status */}
          <div className="space-y-2 text-xs">
            {receipt.cashCollectedAt && (
              <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2 text-[#065F46] flex items-center justify-between gap-2">
                <span>Cash received on {formatTimestamp12(receipt.cashCollectedAt)}</span>
                {receipt.cashCollectedBy && (
                  <strong className="font-semibold">By {receipt.cashCollectedBy}</strong>
                )}
              </div>
            )}

            {meta.isForwarded ? (
              <div className="rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] px-3.5 py-2 text-[#1D4ED8] flex items-center gap-2">
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Receipt sent to parent
                  {receipt.forwardedAt ? ` · ${formatTimestamp12(receipt.forwardedAt)}` : ''}
                </span>
              </div>
            ) : (
              <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2 text-[#92400E] flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Final receipt will be auto-sent to parent once cash is collected at the store counter.
                </span>
              </div>
            )}
          </div>

          <p className="text-[11px] text-slate-500">
            Stored under <strong>Other Collections (School Store)</strong> — separate from
            regular school fees and daycare payments.
          </p>

          {/* Actions (hidden during print) */}
          <div className="no-print pt-1 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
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
        </div>
      </div>
    </Modal>
  );
};
