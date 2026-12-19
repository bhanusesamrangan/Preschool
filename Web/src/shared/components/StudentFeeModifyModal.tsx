import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { FeeHead, FeeHeadDiscount, FeeStructure } from '../types/erp';
import {
  computeFeeHeadDiscountRupees,
  formatINR,
  getStructureHeadAmount,
  getStructureTotal,
  splitTermAmount,
} from '../utils/formatters';
import {
  inputClassName,
  Modal,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
} from './SharedUI';

export interface StudentFeeModifyResult {
  feeMode: 'structure' | 'custom';
  feeStructureId: string | null;
  feeHeadAmounts?: Record<string, number>;
  feeHeadDiscounts?: Record<string, FeeHeadDiscount>;
  annualFee: number;
  discountAmount: number;
}

export interface StudentFeeModifyModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle: string;
  branchId: string;
  branchName: string;
  className: string;
  feeStructureId?: string | null;
  paidAmount?: number;
  fallbackAnnualFee?: number;
  fallbackHeadAmounts?: Record<string, number>;
  initialHeadDiscounts: Record<string, FeeHeadDiscount>;
  initialFlatDiscount?: number;
  feeHeads: FeeHead[];
  feeStructures: FeeStructure[];
  submitLabel?: string;
  saving?: boolean;
  error?: string | null;
  onSave: (result: StudentFeeModifyResult) => Promise<void> | void;
}

export const StudentFeeModifyModal: React.FC<StudentFeeModifyModalProps> = ({
  open,
  onClose,
  title = 'Modify Student Fee',
  subtitle,
  branchId,
  branchName,
  className,
  feeStructureId,
  paidAmount = 0,
  fallbackAnnualFee = 0,
  fallbackHeadAmounts = {},
  initialHeadDiscounts,
  initialFlatDiscount = 0,
  feeHeads,
  feeStructures,
  submitLabel = 'Save Student Fee',
  saving = false,
  error = null,
  onSave,
}) => {
  const [headDiscounts, setHeadDiscounts] = useState<Record<string, FeeHeadDiscount>>({});
  const [flatDiscount, setFlatDiscount] = useState('0');
  const [localError, setLocalError] = useState<string | null>(null);

  const activeFeeHeads = useMemo(() => feeHeads.filter((h) => h.isActive), [feeHeads]);

  const modalFs = useMemo(() => {
    if (feeStructureId) {
      const byId = feeStructures.find((f) => f.id === feeStructureId);
      if (byId) return byId;
    }
    return (
      feeStructures.find(
        (f) =>
          f.branchId === branchId &&
          f.className.trim().toLowerCase() === className.trim().toLowerCase(),
      ) || null
    );
  }, [feeStructures, feeStructureId, branchId, className]);

  useEffect(() => {
    if (!open) return;
    setLocalError(null);
    setHeadDiscounts(initialHeadDiscounts || {});
    setFlatDiscount(String(initialFlatDiscount || 0));
  }, [open, initialHeadDiscounts, initialFlatDiscount]);

  const hasHeadInputs = activeFeeHeads.length > 0;
  const modalFsTotal = modalFs ? getStructureTotal(modalFs, activeFeeHeads) : 0;

  const getHeadAmount = (headId: string): number =>
    modalFs
      ? getStructureHeadAmount(modalFs, headId)
      : Math.max(0, Math.round(Number(fallbackHeadAmounts[headId]) || 0));

  const fallbackHeadsTotal = activeFeeHeads.reduce(
    (sum, h) => sum + Math.max(0, Math.round(Number(fallbackHeadAmounts[h.id]) || 0)),
    0,
  );

  const computedHeadDiscountTotal = activeFeeHeads.reduce(
    (sum, h) => sum + computeFeeHeadDiscountRupees(getHeadAmount(h.id), headDiscounts[h.id]),
    0,
  );

  const previewAnnual = modalFs
    ? modalFsTotal
    : hasHeadInputs
      ? fallbackHeadsTotal || Math.max(0, Math.round(fallbackAnnualFee))
      : Math.max(0, Math.round(fallbackAnnualFee));
  const previewDiscount = hasHeadInputs
    ? computedHeadDiscountTotal
    : Math.max(0, Number(flatDiscount) || 0);
  const previewNet = Math.max(0, previewAnnual - previewDiscount);
  const previewBalance = Math.max(0, previewNet - paidAmount);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setLocalError(null);

    const effectiveMode: 'structure' | 'custom' = modalFs ? 'structure' : 'custom';
    const feeNum = previewAnnual;
    const discNum = hasHeadInputs ? computedHeadDiscountTotal : Number(flatDiscount);

    if (!Number.isFinite(feeNum) || feeNum < 0 || !Number.isFinite(discNum) || discNum < 0) {
      setLocalError('Annual fee and discount must be valid non-negative numbers.');
      return;
    }

    const cleanHeadAmounts =
      effectiveMode === 'custom' && hasHeadInputs
        ? Object.fromEntries(activeFeeHeads.map((h) => [h.id, getHeadAmount(h.id)]))
        : undefined;

    const cleanHeadDiscounts = hasHeadInputs
      ? Object.fromEntries(
          activeFeeHeads
            .map((h) => {
              const rule = headDiscounts[h.id];
              if (!rule) return null;
              const val =
                rule.type === 'percent'
                  ? Math.min(100, Math.max(0, Number(rule.value) || 0))
                  : Math.min(getHeadAmount(h.id), Math.max(0, Math.round(Number(rule.value) || 0)));
              if (val <= 0) return null;
              return [h.id, { type: rule.type, value: val }] as const;
            })
            .filter(Boolean) as Array<readonly [string, FeeHeadDiscount]>,
        )
      : undefined;

    await onSave({
      feeMode: effectiveMode,
      feeStructureId: modalFs?.id ?? null,
      feeHeadAmounts: cleanHeadAmounts,
      feeHeadDiscounts: cleanHeadDiscounts,
      annualFee: Math.round(feeNum),
      discountAmount: Math.round(discNum),
    });
  };

  const displayError = error || localError;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) {
          setLocalError(null);
          onClose();
        }
      }}
      title={title}
      subtitle={subtitle}
      headerRight={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="rounded-xl border border-[#BFDBFE] bg-white px-3 py-1.5 text-right">
            <span className="text-[10px] font-semibold text-slate-500 block leading-tight">
              Decided Fee
            </span>
            <span className="text-xs sm:text-sm font-bold text-[#1D4ED8] tabular-nums">
              {formatINR(previewNet)}
            </span>
          </div>
          <div
            className={`rounded-xl border bg-white px-3 py-1.5 text-right ${
              previewBalance > 0 ? 'border-[#FECDD6]' : 'border-[#A7F3D0]'
            }`}
          >
            <span className="text-[10px] font-semibold text-slate-500 block leading-tight">
              Balance Amount
            </span>
            <span
              className={`text-xs sm:text-sm font-bold tabular-nums ${
                previewBalance > 0 ? 'text-[#BE123C]' : 'text-[#047857]'
              }`}
            >
              {formatINR(previewBalance)}
            </span>
          </div>
        </div>
      }
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {displayError && (
          <div className="rounded-xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-semibold text-[#BE123C] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{displayError}</span>
          </div>
        )}

        {!modalFs && className && (
          <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
            No fee structure configured in Fee Management for {branchName} · {className}.
          </div>
        )}

        {hasHeadInputs ? (
          <div className="rounded-2xl border border-[#EAE6F0] bg-white overflow-hidden">
            <div className="bg-[#FAF8FF] border-b border-[#EFEBF5] px-4 py-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Fee Head Wise Discounts ({activeFeeHeads.length})
              </span>
              {Object.values(headDiscounts).some((d) => (d?.value ?? 0) > 0) && (
                <button
                  type="button"
                  onClick={() => setHeadDiscounts({})}
                  className="text-[11px] font-semibold text-[#BE123C] hover:underline"
                >
                  Clear All Discounts
                </button>
              )}
            </div>

            <div className="hidden sm:grid sm:grid-cols-12 sm:gap-3 px-4 py-2 border-b border-[#EFEBF5] bg-[#FCFBFE] text-[11px] font-semibold text-slate-500">
              <div className="col-span-4">Fee Head</div>
              <div className="col-span-2 text-right">Amount</div>
              <div className="col-span-2">Discount Type</div>
              <div className="col-span-2">Discount Value</div>
              <div className="col-span-2 text-right">Net Amount</div>
            </div>

            <div className="divide-y divide-[#F2EEF7]">
              {activeFeeHeads.map((head) => {
                const currentVal = getHeadAmount(head.id);
                const discRule: FeeHeadDiscount = headDiscounts[head.id] || {
                  type: 'fixed',
                  value: 0,
                };
                const discRs = computeFeeHeadDiscountRupees(currentVal, discRule);
                const netHead = Math.max(0, currentVal - discRs);

                return (
                  <div
                    key={head.id}
                    className={`px-4 py-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3 sm:items-center transition-colors ${
                      discRs > 0 ? 'bg-[#ECFDF5]/35' : 'bg-white'
                    }`}
                  >
                    <div className="sm:col-span-4 min-w-0 flex items-center justify-between sm:block">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">{head.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {head.frequency}
                          {head.isOptional ? ' · Optional' : ''}
                        </p>
                        {head.frequency === 'Term' && netHead > 0 && (() => {
                          const ts = splitTermAmount(netHead);
                          return (
                            <p className="text-[10px] font-medium text-[#5B21B6] tabular-nums mt-0.5">
                              1st Term (Till 31 Oct): {formatINR(ts.term1)} · 2nd Term (Nov Onwards): {formatINR(ts.term2)}
                            </p>
                          );
                        })()}
                      </div>
                      <div className="sm:hidden text-right shrink-0 ml-2">
                        <span className="text-[10px] text-slate-500 block">Amount</span>
                        <span className="text-xs font-semibold text-slate-900 tabular-nums">
                          {formatINR(currentVal)}
                        </span>
                      </div>
                    </div>

                    <div className="hidden sm:block sm:col-span-2 text-right">
                      <span className="inline-flex items-center justify-end rounded-lg bg-[#FAF8FF] border border-[#EFEBF5] px-2.5 py-1 text-xs font-semibold text-slate-800 tabular-nums">
                        {formatINR(currentVal)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:contents gap-2">
                      <div className="sm:col-span-2">
                        <label className="sm:hidden block text-[10.5px] font-semibold text-slate-600 mb-1">
                          Discount Type
                        </label>
                        <PastelSelect
                          size="xs"
                          compactMenu
                          ariaLabel={`${head.name} discount type`}
                          value={discRule.type}
                          onChange={(nextMode) => {
                            const mode = nextMode === 'percent' ? 'percent' : 'fixed';
                            setHeadDiscounts((prev) => {
                              const curVal = Number(prev[head.id]?.value) || 0;
                              return {
                                ...prev,
                                [head.id]: {
                                  type: mode,
                                  value:
                                    mode === 'percent'
                                      ? Math.min(100, curVal)
                                      : Math.min(currentVal, Math.round(curVal)),
                                },
                              };
                            });
                          }}
                          options={[
                            { value: 'fixed', label: 'Fixed (₹)' },
                            { value: 'percent', label: 'Percent (%)' },
                          ]}
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="sm:hidden block text-[10.5px] font-semibold text-slate-600 mb-1">
                          Discount Value
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={discRule.type === 'percent' ? 100 : currentVal}
                          step={discRule.type === 'percent' ? '0.5' : '1'}
                          placeholder={discRule.type === 'percent' ? '0%' : '₹0'}
                          value={discRule.value || ''}
                          onChange={(e) => {
                            const raw = Math.max(0, Number(e.target.value) || 0);
                            const clamped =
                              discRule.type === 'percent'
                                ? Math.min(100, raw)
                                : Math.min(currentVal, Math.round(raw));
                            setHeadDiscounts((prev) => ({
                              ...prev,
                              [head.id]: {
                                type: discRule.type,
                                value: clamped,
                              },
                            }));
                          }}
                          className={`${inputClassName} h-8 min-h-[32px] py-1 text-xs tabular-nums`}
                        />
                      </div>
                    </div>

                    <div className="sm:col-span-2 flex items-center justify-between sm:block sm:text-right pt-1 sm:pt-0 border-t sm:border-t-0 border-[#F2EEF7]">
                      <span className="sm:hidden text-[11px] font-medium text-slate-500">
                        Net Amount
                      </span>
                      <div>
                        <span className="text-xs font-bold text-slate-900 tabular-nums block">
                          {formatINR(netHead)}
                        </span>
                        {discRs > 0 && (
                          <span className="text-[10.5px] font-semibold text-[#047857] tabular-nums block">
                            -{formatINR(discRs)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Annual Fee (View Only)
              </label>
              <div className="h-10 rounded-lg border border-[#E5E0EE] bg-[#FAF9FC] px-3 flex items-center text-[13px] font-semibold text-slate-800 tabular-nums">
                {formatINR(previewAnnual)}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Discount (₹)
              </label>
              <input
                type="number"
                min="0"
                max={previewAnnual}
                value={flatDiscount}
                onChange={(e) => setFlatDiscount(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF8FF] p-3.5 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div>
            <span className="text-slate-500 block">Gross Annual Fee</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {formatINR(previewAnnual)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Total Discount</span>
            <span className="font-bold text-[#047857] tabular-nums">
              -{formatINR(previewDiscount)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Decided Fee</span>
            <span className="font-bold text-[#5B21B6] tabular-nums">
              {formatINR(previewNet)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Already Paid</span>
            <span className="font-bold text-[#047857] tabular-nums">
              {formatINR(paidAmount)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Updated Balance</span>
            <span
              className={`font-bold tabular-nums ${
                previewBalance > 0 ? 'text-[#BE123C]' : 'text-[#047857]'
              }`}
            >
              {formatINR(previewBalance)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setLocalError(null);
              onClose();
            }}
            className={secondaryButtonClassName}
          >
            <span>Cancel</span>
          </button>
          <button type="submit" disabled={saving} className={primaryButtonClassName}>
            <span>{saving ? 'Saving Fee...' : submitLabel}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
