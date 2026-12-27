import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Minus,
  Package,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Ticket,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  StoreCatalogItem,
  StoreCoupon,
  StorePurchaseReceipt,
  Student,
} from '../../../shared/types/erp';
import {formatINR} from '../../../shared/utils/formatters';
import {
  FieldLabel,
  inputClassName,
  Modal,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

const CATEGORIES = ['ALL', 'Uniforms', 'Books', 'Bags', 'Stationery Kits'] as const;

function getItemIcon(name: string, category: string) {
  const lower = `${name} ${category}`.toLowerCase();
  if (lower.includes('book')) return BookOpen;
  if (lower.includes('uniform') || lower.includes('bag')) return ShoppingBag;
  return Package;
}

export const StorePurchaseModal: React.FC<{
  open: boolean;
  student: Student;
  onClose: () => void;
}> = ({open, student, onClose}) => {
  const {fetchStoreCatalog, purchaseStoreItems, getBranchName} = useERP();

  const [step, setStep] = useState<'browse' | 'checkout' | 'success'>('browse');
  const [catalog, setCatalog] = useState<StoreCatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('ALL');
  const [cartQty, setCartQty] = useState<Record<string, number>>({});
  const [paymentMode, setPaymentMode] = useState<'UPI' | 'Card' | 'Net Banking'>('UPI');
  const [processing, setProcessing] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [completedReceipt, setCompletedReceipt] = useState<StorePurchaseReceipt | null>(null);
  const [issuedCoupons, setIssuedCoupons] = useState<StoreCoupon[]>([]);

  useEffect(() => {
    if (!open) return;
    setStep('browse');
    setSearch('');
    setCategory('ALL');
    setCartQty({});
    setPaymentMode('UPI');
    setCheckoutError(null);
    setCompletedReceipt(null);
    setIssuedCoupons([]);
    setLoading(true);
    setLoadError(null);
    let cancelled = false;
    void fetchStoreCatalog()
      .then((rows) => {
        if (!cancelled) setCatalog(rows);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Unable to load store items right now.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, fetchStoreCatalog]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((item) => {
      if (category !== 'ALL' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.itemName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [catalog, search, category]);

  const selectedLines = useMemo(() => {
    return catalog
      .map((item) => ({item, qty: cartQty[item.feeHeadId] || 0}))
      .filter((line) => line.qty > 0);
  }, [catalog, cartQty]);

  const totalQty = selectedLines.reduce((sum, l) => sum + l.qty, 0);
  const totalAmount = selectedLines.reduce(
    (sum, l) => sum + l.qty * l.item.unitPrice,
    0,
  );

  const setItemQty = (item: StoreCatalogItem, next: number) => {
    const maxAllowed = Math.min(item.totalStockQty, 20);
    const clamped = Math.max(0, Math.min(maxAllowed, next));
    setCartQty((prev) => {
      if (clamped === 0) {
        const copy = {...prev};
        delete copy[item.feeHeadId];
        return copy;
      }
      return {...prev, [item.feeHeadId]: clamped};
    });
  };

  const handleCompletePurchase = async () => {
    if (selectedLines.length === 0 || processing) return;
    setProcessing(true);
    setCheckoutError(null);
    try {
      await new Promise((resolve) => setTimeout(resolve, 450));
      const res = await purchaseStoreItems({
        items: selectedLines.map((l) => ({
          feeHeadId: l.item.feeHeadId,
          quantity: l.qty,
        })),
        paymentMode,
      });
      setCompletedReceipt(res.purchase);
      setIssuedCoupons(res.coupons);
      setStep('success');
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Unable to complete purchase.',
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !processing && onClose()}
      title={
        step === 'browse'
          ? 'School Store · Purchase Items'
          : step === 'checkout'
            ? 'Store Checkout · SanskarPay'
            : 'Order Confirmed · Coupons Ready!'
      }
      subtitle={
        step === 'browse'
          ? `Select items & quantity for ${student.name} · Receive instant QR coupons after payment`
          : step === 'checkout'
            ? 'Simulated test payment gateway · No real bank or card charges are made'
            : completedReceipt
              ? `Receipt ${completedReceipt.receiptNo} · Show QR coupon at any store branch to collect`
              : undefined
      }
      maxWidth={step === 'browse' ? 'max-w-3xl' : 'max-w-lg'}
    >
      {step === 'browse' && (
        <div className="space-y-4">
          {/* Search & Category Chips */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search books, uniform, school bag, stationery..."
                className={`${inputClassName} pl-10`}
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5 -mx-1 px-1 snap-x">
              {CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`shrink-0 snap-start whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors active:scale-95 ${
                      active
                        ? 'bg-[#6D28D9] text-white border-[#6D28D9]'
                        : 'bg-[#FAF8FF] text-slate-600 border-[#EAE6F0] hover:border-[#DDD6FE] hover:text-[#6D28D9]'
                    }`}
                  >
                    {cat === 'ALL' ? 'All Items' : cat}
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs font-medium text-slate-500">
              Loading store items...
            </div>
          ) : loadError ? (
            <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] p-4 text-xs font-medium text-[#BE123C]">
              {loadError}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-10 text-center space-y-1.5 text-xs text-slate-500">
              <Package className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="font-semibold text-slate-700">No store items match your search</p>
              <p>Try clearing filters or contact the school office to add items to the store.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 max-h-[48dvh] sm:max-h-[52vh] overflow-y-auto overscroll-contain pr-0.5">
              {filteredItems.map((item) => {
                const Icon = getItemIcon(item.itemName, item.category);
                const qty = cartQty[item.feeHeadId] || 0;
                const maxAllowed = Math.min(item.totalStockQty, 20);
                const canBuy = item.hasPrice && item.inStock;
                return (
                  <div
                    key={item.feeHeadId}
                    className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-all ${
                      qty > 0
                        ? 'border-[#6D28D9] bg-[#FAF8FF] ring-2 ring-[#EDE9FE]'
                        : 'border-[#EAE6F0] bg-white hover:border-[#DDD6FE]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                          canBuy
                            ? 'bg-[#EDE9FE] text-[#6D28D9]'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-bold text-slate-900 leading-snug">
                          {item.itemName}
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">{item.category}</p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          {!item.hasPrice ? (
                            <StatusLabel label="Price Not Set" tone="amber" />
                          ) : !item.inStock ? (
                            <StatusLabel label="Out of Stock" tone="rose" />
                          ) : item.totalStockQty <= 5 ? (
                            <StatusLabel
                              label={`Only ${item.totalStockQty} left`}
                              tone="amber"
                            />
                          ) : (
                            <StatusLabel
                              label={`In Stock (${item.totalStockQty})`}
                              tone="emerald"
                            />
                          )}
                          {item.branchStockQty > 0 && item.inStock && (
                            <span className="text-[10px] font-semibold text-[#047857]">
                              {item.branchStockQty} at your branch
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-[#EFEBF5] flex items-center justify-between gap-2">
                      <div>
                        <span className="block text-[10px] text-slate-400 font-semibold uppercase tracking-wide">
                          Item Cost
                        </span>
                        <strong className="text-base font-black text-slate-900 tabular-nums">
                          {item.hasPrice ? formatINR(item.unitPrice) : '—'}
                        </strong>
                      </div>

                      {!canBuy ? (
                        <button
                          type="button"
                          disabled
                          className="min-h-[34px] rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-400 cursor-not-allowed"
                        >
                          {!item.hasPrice ? 'Unavailable' : 'Sold Out'}
                        </button>
                      ) : qty === 0 ? (
                        <button
                          type="button"
                          onClick={() => setItemQty(item, 1)}
                          className="min-h-[34px] inline-flex items-center gap-1 rounded-xl bg-[#6D28D9] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#5B21B6] transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-1 rounded-xl border border-[#DDD6FE] bg-white p-1">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.itemName}`}
                            onClick={() => setItemQty(item, qty - 1)}
                            className="w-8 h-8 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center text-slate-700 hover:bg-[#F5F3FF] active:scale-95"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center text-xs font-black tabular-nums text-[#6D28D9]">
                            {qty}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase ${item.itemName}`}
                            disabled={qty >= maxAllowed}
                            onClick={() => setItemQty(item, qty + 1)}
                            className="w-8 h-8 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center text-[#6D28D9] hover:bg-[#F5F3FF] disabled:opacity-40 active:scale-95"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Sticky Cart Summary Bar */}
          <div className="pt-3 border-t border-[#EFEBF5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <span className="w-9 h-9 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                <ShoppingCart className="w-4 h-4" />
              </span>
              <div>
                <p className="font-bold text-slate-900 tabular-nums">
                  {selectedLines.length === 0
                    ? 'Cart is empty'
                    : `${totalQty} item${totalQty === 1 ? '' : 's'} selected · ${formatINR(totalAmount)}`}
                </p>
                <p className="text-[11px] text-slate-500">
                  Stock is reserved &amp; deducted once you redeem your coupon at the store
                </p>
              </div>
            </div>

            <div className="w-full sm:w-auto grid grid-cols-2 sm:flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className={secondaryButtonClassName}
              >
                Close
              </button>
              <button
                type="button"
                disabled={selectedLines.length === 0}
                onClick={() => {
                  setCheckoutError(null);
                  setStep('checkout');
                }}
                className={`${primaryButtonClassName} disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                <span className="truncate">
                  Checkout {totalAmount > 0 ? `(${formatINR(totalAmount)})` : ''}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 'checkout' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#DDD6FE] bg-gradient-to-br from-[#FAF8FF] to-white p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs pb-2 border-b border-[#EFEBF5]">
              <span className="font-semibold text-slate-600">Student</span>
              <span className="font-bold text-slate-900">
                {student.name} ({getBranchName(student.branchId)})
              </span>
            </div>

            <div className="space-y-1.5">
              {selectedLines.map(({item, qty}) => (
                <div
                  key={item.feeHeadId}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-slate-700 font-medium">
                    {qty} × {item.itemName}{' '}
                    <span className="text-slate-400">
                      ({formatINR(item.unitPrice)} each)
                    </span>
                  </span>
                  <strong className="text-slate-900 tabular-nums shrink-0">
                    {formatINR(qty * item.unitPrice)}
                  </strong>
                </div>
              ))}
            </div>

            <div className="pt-2.5 border-t border-[#EFEBF5] flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Total Payable</span>
              <strong className="text-xl font-black text-[#4C1D95] tabular-nums">
                {formatINR(totalAmount)}
              </strong>
            </div>
          </div>

          <div className="space-y-2">
            <FieldLabel label="Choose Payment Method (Test Mode)" />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {channel: 'UPI' as const, title: 'UPI', detail: 'parent@okaxis'},
                  {channel: 'Card' as const, title: 'Card', detail: '•••• 4242 (Test)'},
                  {
                    channel: 'Net Banking' as const,
                    title: 'Net Banking',
                    detail: 'Demo Bank Ltd.',
                  },
                ] as const
              ).map((opt) => {
                const active = paymentMode === opt.channel;
                return (
                  <button
                    key={opt.channel}
                    type="button"
                    onClick={() => setPaymentMode(opt.channel)}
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
              After payment, QR store coupon(s) appear immediately on your Home screen and can
              be redeemed at any school store branch.
            </span>
          </div>

          {checkoutError && (
            <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
              {checkoutError}
            </div>
          )}

          <div className="flex flex-wrap justify-between gap-2 pt-2">
            <button
              type="button"
              disabled={processing}
              onClick={() => setStep('browse')}
              className={secondaryButtonClassName}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Items</span>
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={() => void handleCompletePurchase()}
              className={`${primaryButtonClassName} disabled:opacity-60`}
            >
              <CreditCard className="w-4 h-4" />
              <span>
                {processing
                  ? 'Processing Payment...'
                  : `Pay ${formatINR(totalAmount)} & Get Coupons`}
              </span>
            </button>
          </div>
        </div>
      )}

      {step === 'success' && completedReceipt && (
        <div className="space-y-4 text-center">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#059669] to-[#0D9488] text-white mx-auto flex items-center justify-center shadow-md">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <p className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#047857]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Payment Successful</span>
            </p>
            <p className="text-sm font-bold text-slate-900">
              {formatINR(completedReceipt.totalAmount)} paid via {completedReceipt.paymentMode}
            </p>
            <p className="text-xs text-slate-500">
              Receipt: <strong className="text-slate-800">{completedReceipt.receiptNo}</strong>
            </p>
          </div>

          <div className="space-y-2 text-left">
            {issuedCoupons.map((cpn) => (
              <div
                key={cpn.id}
                className="rounded-2xl border border-[#DDD6FE] bg-gradient-to-r from-[#FAF8FF] to-[#ECFDF5] px-4 py-3 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-[#6D28D9] text-white flex items-center justify-center shrink-0">
                    <Ticket className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {cpn.feeHeadName}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Qty: {cpn.quantity} · {formatINR(cpn.paidAmount)}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-black tracking-wider text-[#6D28D9] shrink-0">
                  {cpn.couponCode}
                </span>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-slate-500">
            Your new QR coupon{issuedCoupons.length === 1 ? ' is' : 's are'} now
            ready on your Home screen.
          </p>

          <button type="button" onClick={onClose} className={`w-full ${primaryButtonClassName}`}>
            <Ticket className="w-4 h-4" />
            <span>View My Coupons</span>
          </button>
        </div>
      )}
    </Modal>
  );
};
