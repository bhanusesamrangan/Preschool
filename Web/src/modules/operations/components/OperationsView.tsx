import React, {useMemo, useState} from 'react';
import {
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  ChevronRight,
  History,
  IndianRupee,
  Package,
  PackageCheck,
  Pencil,
  Plus,
  QrCode,
  Trash2,
  XCircle,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  InventoryCategory,
  InventoryItem,
  InventoryTransfer,
  isSuperOrAdminRole,
} from '../../../shared/types/erp';
import {formatINR, formatShortDate} from '../../../shared/utils/formatters';
import {
  EmptyState,
  FieldLabel,
  inputClassName,
  Modal,
  PageHeader,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
  TabMenuBar,
} from '../../../shared/components/SharedUI';
import {InventoryItemDetailView} from './InventoryItemDetailView';
import {StoreCouponScannerPanel} from './StoreCouponScannerModal';

const INV_CATEGORIES: InventoryCategory[] = [
  'Uniforms',
  'Books',
  'Bags',
  'Stationery Kits',
];

function isCommonItem(item: InventoryItem): boolean {
  return Boolean(item.isCommon || item.branchId === 'COMMON');
}

function formatTransferDate(iso: string): string {
  const datePart = iso.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return formatShortDate(datePart);
  }
  return iso;
}

export const OperationsView: React.FC<{
  selectedItemId?: string | null;
  onSelectItem?: (itemId: string) => void;
  onCloseItem?: () => void;
}> = ({selectedItemId, onSelectItem, onCloseItem}) => {
  const {
    role,
    selectedBranchId,
    branchHeadBranchId,
    branches,
    feeHeads,
    inventory,
    inventoryTransfers,
    canScanStoreQr,
    getBranchName,
    addInventoryItem,
    updateInventoryPrice,
    addInventoryStock,
    transferInventoryStock,
    verifyInventoryTransfer,
    rejectInventoryTransfer,
    deleteInventoryItem,
  } = useERP();

  const effectiveBranch = role === 'branch_head' ? branchHeadBranchId : selectedBranchId;
  const isSingleBranchSelected = effectiveBranch !== 'ALL';
  const isAdminTier = isSuperOrAdminRole(role);
  const canManageCommon = isAdminTier;
  const canManageBranch = isAdminTier || role === 'branch_head';

  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);
  const activeDetailId = selectedItemId !== undefined ? selectedItemId : localSelectedId;
  const openDetail = (itemId: string) => {
    if (onSelectItem) {
      onSelectItem(itemId);
    } else {
      setLocalSelectedId(itemId);
    }
  };
  const closeDetail = () => {
    if (onCloseItem) {
      onCloseItem();
    } else {
      setLocalSelectedId(null);
    }
  };

  const [tab, setTab] = useState<'common' | 'branch' | 'transfers'>(
    isSingleBranchSelected ? 'branch' : 'common',
  );
  const [detailRefreshKey, setDetailRefreshKey] = useState(0);

  // Create New Item modal state
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [iFeeHeadId, setIFeeHeadId] = useState('');
  const [iCategory, setICategory] = useState<InventoryCategory>('Uniforms');
  const [iQty, setIQty] = useState('20');
  const [iReorder, setIReorder] = useState('10');
  const [iPrice, setIPrice] = useState('800');

  // Add Stock modal state
  const [addStockItem, setAddStockItem] = useState<InventoryItem | null>(null);
  const [addQty, setAddQty] = useState('1');
  const [addNote, setAddNote] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [addingStock, setAddingStock] = useState(false);

  // Edit Item Cost modal state
  const [editPriceItem, setEditPriceItem] = useState<InventoryItem | null>(null);
  const [editPriceVal, setEditPriceVal] = useState('');
  const [editPriceError, setEditPriceError] = useState<string | null>(null);
  const [savingPrice, setSavingPrice] = useState(false);

  // Transfer Stock modal state
  const [transferItem, setTransferItem] = useState<InventoryItem | null>(null);
  const [tBranch, setTBranch] = useState('');
  const [tQty, setTQty] = useState('1');
  const [tNote, setTNote] = useState('');
  const [tError, setTError] = useState<string | null>(null);
  const [transferring, setTransferring] = useState(false);

  // Verify / Reject transfer modal state
  const [verifyTarget, setVerifyTarget] = useState<InventoryTransfer | null>(null);
  const [verifyNote, setVerifyNote] = useState('');
  const [rejectingTransfer, setRejectingTransfer] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const canVerifyTransfer = (trf: InventoryTransfer) => {
    if (trf.status !== 'Pending') return false;
    if (role === 'branch_head') return trf.toBranchId === branchHeadBranchId;
    return isAdminTier;
  };

  const commonInventory = useMemo(
    () => inventory.filter((i) => isCommonItem(i)),
    [inventory],
  );

  const couponFeeHeads = useMemo(
    () => feeHeads.filter((h) => h.isActive && Boolean(h.isStoreCoupon)),
    [feeHeads],
  );

  const mainStoreFeeHeadIds = useMemo(
    () =>
      new Set(
        commonInventory
          .map((i) => i.feeHeadId)
          .filter((id): id is string => Boolean(id)),
      ),
    [commonInventory],
  );

  const availableCouponFeeHeads = useMemo(
    () => couponFeeHeads.filter((h) => !mainStoreFeeHeadIds.has(h.id)),
    [couponFeeHeads, mainStoreFeeHeadIds],
  );

  const branchInventory = useMemo(
    () =>
      inventory.filter(
        (i) =>
          !isCommonItem(i) && (effectiveBranch === 'ALL' || i.branchId === effectiveBranch),
      ),
    [inventory, effectiveBranch],
  );

  const incomingPendingForBranch = useMemo(
    () =>
      isSingleBranchSelected
        ? inventoryTransfers.filter(
            (t) => t.status === 'Pending' && t.toBranchId === effectiveBranch,
          )
        : [],
    [inventoryTransfers, isSingleBranchSelected, effectiveBranch],
  );

  const pendingTransfersCount = useMemo(
    () => inventoryTransfers.filter((t) => t.status === 'Pending').length,
    [inventoryTransfers],
  );

  const transferDestinationOptions = useMemo(() => {
    if (!transferItem) return [];
    if (isCommonItem(transferItem)) {
      return branches.map((b) => ({value: b.id, label: b.name}));
    }
    return [
      {value: 'COMMON', label: 'Main Store (Central Stock)'},
      ...branches
        .filter((b) => b.id !== transferItem.branchId)
        .map((b) => ({value: b.id, label: b.name})),
    ];
  }, [transferItem, branches]);

  const matchingDestItem = useMemo(() => {
    if (!transferItem || !tBranch) return null;
    const targetName = transferItem.itemName.trim().toLowerCase();
    const targetCategory = transferItem.category.trim().toLowerCase();
    if (tBranch === 'COMMON') {
      return (
        inventory.find(
          (i) =>
            isCommonItem(i) &&
            i.itemName.trim().toLowerCase() === targetName &&
            i.category.trim().toLowerCase() === targetCategory,
        ) ?? null
      );
    }
    return (
      inventory.find(
        (i) =>
          !isCommonItem(i) &&
          i.branchId === tBranch &&
          i.itemName.trim().toLowerCase() === targetName &&
          i.category.trim().toLowerCase() === targetCategory,
      ) ?? null
    );
  }, [inventory, transferItem, tBranch]);

  const parsedAddQty = Number(addQty);
  const isAddQtyValid = Number.isInteger(parsedAddQty) && parsedAddQty >= 1;

  const parsedTransferQty = Number(tQty);
  const isTransferQtyValid =
    transferItem !== null &&
    Number.isInteger(parsedTransferQty) &&
    parsedTransferQty >= 1 &&
    parsedTransferQty <= transferItem.stockQty;

  const getStoreLabel = (branchId?: string | null, branchName?: string) => {
    if (branchName) return branchName;
    if (!branchId || branchId === 'COMMON') return 'Main Store';
    return getBranchName(branchId);
  };

  const openAddItemModal = () => {
    setIFeeHeadId(availableCouponFeeHeads[0]?.id || '');
    setInvModalOpen(true);
  };

  const openAddStockModal = (item: InventoryItem) => {
    setAddStockItem(item);
    setAddQty('1');
    setAddNote('');
    setAddError(null);
  };

  const openEditPriceModal = (item: InventoryItem) => {
    setEditPriceItem(item);
    setEditPriceVal(String(item.unitPrice ?? 0));
    setEditPriceError(null);
  };

  const handleSavePriceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPriceItem || savingPrice) return;
    const parsed = Number(editPriceVal);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setEditPriceError('Enter a valid non-negative item cost.');
      return;
    }
    setSavingPrice(true);
    setEditPriceError(null);
    try {
      await updateInventoryPrice(editPriceItem.id, Math.round(parsed));
      setEditPriceItem(null);
      setDetailRefreshKey((k) => k + 1);
    } catch (err) {
      setEditPriceError(
        err instanceof Error ? err.message : 'Unable to update item cost.',
      );
    } finally {
      setSavingPrice(false);
    }
  };

  const openTransferModal = (item: InventoryItem) => {
    setTransferItem(item);
    if (isCommonItem(item)) {
      setTBranch(branches[0]?.id || '');
    } else {
      const otherBranch = branches.find((b) => b.id !== item.branchId);
      setTBranch(otherBranch ? otherBranch.id : 'COMMON');
    }
    setTQty(item.stockQty > 0 ? '1' : '0');
    setTNote('');
    setTError(null);
  };

  const openVerifyModal = (trf: InventoryTransfer, startReject = false) => {
    setVerifyTarget(trf);
    setVerifyNote('');
    setRejectingTransfer(startReject);
    setRejectReason('');
    setVerifyError(null);
  };

  const handleCreateInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!iFeeHeadId || !canManageCommon) return;
    await addInventoryItem({
      branchId: 'COMMON',
      isCommon: true,
      feeHeadId: iFeeHeadId,
      category: iCategory,
      stockQty: Number(iQty) || 0,
      reorderLevel: Number(iReorder) || 10,
      unitPrice: Number(iPrice) || 500,
    });
    setIFeeHeadId('');
    setInvModalOpen(false);
    setTab('common');
  };

  const handleAddStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addStockItem || !isAddQtyValid || addingStock) return;
    setAddingStock(true);
    setAddError(null);
    try {
      await addInventoryStock(addStockItem.id, parsedAddQty, addNote.trim());
      setAddStockItem(null);
      setDetailRefreshKey((k) => k + 1);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Unable to add stock.');
    } finally {
      setAddingStock(false);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferItem || !tBranch || !isTransferQtyValid || transferring) return;
    setTransferring(true);
    setTError(null);
    try {
      await transferInventoryStock({
        sourceItemId: transferItem.id,
        toBranchId: tBranch,
        quantity: parsedTransferQty,
        note: tNote.trim(),
      });
      setTransferItem(null);
      setDetailRefreshKey((k) => k + 1);
    } catch (err) {
      setTError(err instanceof Error ? err.message : 'Unable to transfer stock.');
    } finally {
      setTransferring(false);
    }
  };

  const handleVerifySubmit = async () => {
    if (!verifyTarget || verifying) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      await verifyInventoryTransfer(verifyTarget.id, verifyNote.trim());
      setVerifyTarget(null);
      setDetailRefreshKey((k) => k + 1);
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : 'Unable to verify and collect transfer.',
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleRejectTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTarget || verifying || !rejectReason.trim()) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      await rejectInventoryTransfer(verifyTarget.id, rejectReason.trim());
      setVerifyTarget(null);
      setDetailRefreshKey((k) => k + 1);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Unable to reject transfer.');
    } finally {
      setVerifying(false);
    }
  };

  const handleDeleteItem = async (item: InventoryItem) => {
    const storeLabel = isCommonItem(item) ? 'Main Store' : getBranchName(item.branchId);
    if (!window.confirm(`Delete "${item.itemName}" from ${storeLabel}?`)) return;
    await deleteInventoryItem(item.id);
    if (activeDetailId === item.id) {
      closeDetail();
    }
  };

  const activeMode: 'common' | 'branch' | 'transfers' = isSingleBranchSelected ? 'branch' : tab;
  const showAddButton = activeMode === 'common' && canManageCommon;

  const renderStockTable = (items: InventoryItem[], mode: 'common' | 'branch') => {
    const isCommonMode = mode === 'common';
    const canManage = isCommonMode ? canManageCommon : canManageBranch;
    const showBranchColumn = !isCommonMode && !isSingleBranchSelected;

    if (items.length === 0) {
      return (
        <EmptyState
          icon={isCommonMode ? Package : Building2}
          title={
            isCommonMode
              ? 'No Main Store items yet'
              : isSingleBranchSelected
                ? `No items in ${getBranchName(effectiveBranch)} Store yet`
                : 'No branch store items found'
          }
          description={
            isCommonMode
              ? canManageCommon
                ? 'Add central stock items to the Main Store, then transfer stock to branches as needed.'
                : 'Central stock managed in the Main Store will appear here once added by Super Admin or Admin.'
              : 'Stock is added in Main Store and transferred to branches. Verify & collect incoming transfers to populate this store.'
          }
          action={
            isCommonMode && canManage ? (
              <button
                type="button"
                onClick={openAddItemModal}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Add Item</span>
              </button>
            ) : undefined
          }
        />
      );
    }

    return (
      <>
        {/* Desktop Table */}
        <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                  <th className="py-3.5 px-5">Item</th>
                  {showBranchColumn && <th className="py-3.5 px-4">Branch</th>}
                  <th className="py-3.5 px-4 text-right">Stock</th>
                  <th className="py-3.5 px-4 text-right">Low Alert</th>
                  <th className="py-3.5 px-4 text-right">Price</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEF7] text-sm">
                {items.map((item) => {
                  const isLow = item.stockQty <= item.reorderLevel;
                  return (
                    <tr
                      key={item.id}
                      onClick={() => openDetail(item.id)}
                      className="cursor-pointer hover:bg-[#FAF8FF] transition-colors group"
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 group-hover:text-[#6D28D9] transition-colors">
                              {item.itemName}
                            </p>
                            <p className="text-xs text-slate-500">{item.category}</p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#6D28D9] shrink-0 transition-colors" />
                        </div>
                      </td>
                      {showBranchColumn && (
                        <td className="py-3.5 px-4 text-xs font-semibold text-slate-700">
                          {getBranchName(item.branchId)}
                        </td>
                      )}
                      <td className="py-3.5 px-4 text-right font-bold tabular-nums text-slate-900">
                        {item.stockQty}
                      </td>
                      <td className="py-3.5 px-4 text-right text-xs tabular-nums text-slate-500">
                        {item.reorderLevel}
                      </td>
                      <td
                        className="py-3.5 px-4 text-right text-xs font-semibold tabular-nums text-slate-700"
                        onClick={(e) => {
                          if (canManageCommon && isCommonMode) {
                            e.stopPropagation();
                            openEditPriceModal(item);
                          }
                        }}
                      >
                        {canManageCommon && isCommonMode ? (
                          <button
                            type="button"
                            title="Edit item cost"
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-[#EDE9FE] transition-colors ${
                              item.unitPrice > 0 ? 'text-slate-800' : 'text-[#B45309] bg-[#FEF9E7]'
                            }`}
                          >
                            <span>{item.unitPrice > 0 ? formatINR(item.unitPrice) : 'Set Cost'}</span>
                            <Pencil className="w-3 h-3 text-[#6D28D9]" />
                          </button>
                        ) : (
                          formatINR(item.unitPrice)
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusLabel
                          label={isLow ? 'Low Stock' : 'In Stock'}
                          tone={isLow ? 'rose' : 'emerald'}
                        />
                      </td>
                      <td
                        className="py-3.5 px-5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canManage ? (
                          <div className="inline-flex items-center gap-1.5">
                            {isCommonMode && (
                              <button
                                type="button"
                                onClick={() => openAddStockModal(item)}
                                className="min-h-[34px] inline-flex items-center gap-1 rounded-xl border border-[#86EFAC] bg-[#D1FAE5] px-2.5 py-1 text-xs font-semibold text-[#065F46] hover:bg-[#A7F3D0] transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={item.stockQty <= 0}
                              onClick={() => openTransferModal(item)}
                              className="min-h-[34px] inline-flex items-center gap-1 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-1 text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                              <span>Transfer</span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${item.itemName}`}
                              onClick={() => void handleDeleteItem(item)}
                              className="h-[34px] w-[34px] inline-flex items-center justify-center rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-400">
                            View only
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Mobile List */}
        <div className="md:hidden space-y-3">
          {items.map((item) => {
            const isLow = item.stockQty <= item.reorderLevel;
            return (
              <div
                key={item.id}
                onClick={() => openDetail(item.id)}
                className={`luxury-card rounded-3xl p-4 space-y-3 cursor-pointer border-t-[3px] ${
                  isLow ? 'border-t-[#FDA4AF]' : 'border-t-[#86EFAC]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900">{item.itemName}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {item.category}
                      {showBranchColumn ? ` · ${getBranchName(item.branchId)}` : ''} ·{' '}
                      {formatINR(item.unitPrice)}
                    </p>
                  </div>
                  <StatusLabel
                    label={isLow ? 'Low Stock' : 'In Stock'}
                    tone={isLow ? 'rose' : 'emerald'}
                  />
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                  <span>
                    Stock:{' '}
                    <strong className="text-base text-slate-900">{item.stockQty}</strong>
                  </span>
                  <span>Low Alert: {item.reorderLevel}</span>
                </div>

                {canManage && (
                  <div
                    className="pt-2.5 border-t border-[#F2EEF7] flex items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isCommonMode && canManageCommon && (
                      <button
                        type="button"
                        onClick={() => openEditPriceModal(item)}
                        className="min-h-[36px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#FDE68A] bg-[#FEF9E7] px-2.5 py-1.5 text-xs font-semibold text-[#92400E]"
                      >
                        <IndianRupee className="w-3.5 h-3.5" />
                        <span>Cost</span>
                      </button>
                    )}
                    {isCommonMode && (
                      <button
                        type="button"
                        onClick={() => openAddStockModal(item)}
                        className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#86EFAC] bg-[#D1FAE5] px-3 py-1.5 text-xs font-semibold text-[#065F46]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={item.stockQty <= 0}
                      onClick={() => openTransferModal(item)}
                      className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-semibold text-[#6D28D9] disabled:opacity-45"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>Transfer</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${item.itemName}`}
                      onClick={() => void handleDeleteItem(item)}
                      className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </>
    );
  };

  const renderTransferStatusBadge = (trf: InventoryTransfer) => {
    if (trf.status === 'Pending') {
      return <StatusLabel label="Pending Verification" tone="amber" />;
    }
    if (trf.status === 'Rejected') {
      return <StatusLabel label="Rejected" tone="rose" />;
    }
    return <StatusLabel label="Collected" tone="emerald" />;
  };

  const sharedModals = (
    <>
      {/* Add New Item Modal (Main Store only — mapped strictly to Store Item / Coupon fee heads) */}
      <Modal
        open={invModalOpen}
        onClose={() => setInvModalOpen(false)}
        title="Add Main Store Item"
        subtitle="Select a fee head marked as Store Item / Coupon in Fee Setup"
      >
        <form onSubmit={handleCreateInventory} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Store Location" />
              <div className="h-[42px] px-3.5 rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] text-xs font-semibold text-[#6D28D9] flex items-center">
                Main Store (Central Stock)
              </div>
            </div>
            <div>
              <FieldLabel label="Category" required />
              <PastelSelect
                ariaLabel="Category"
                value={iCategory}
                onChange={(v) => setICategory(v as InventoryCategory)}
                options={INV_CATEGORIES.map((c) => ({value: c, label: c}))}
              />
            </div>
          </div>

          <div>
            <FieldLabel label="Store Item (Coupon Fee Head)" required />
            {availableCouponFeeHeads.length === 0 ? (
              <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF9E7] px-3.5 py-3 text-xs text-[#92400E]">
                {couponFeeHeads.length === 0
                  ? 'No active fee heads are marked as Store Item / Coupon yet. Enable the Coupon checkbox on a fee head in Fee Setup first.'
                  : 'All Store Item / Coupon fee heads are already added in Main Store. Use the Add button on the item row to restock.'}
              </div>
            ) : (
              <PastelSelect
                ariaLabel="Store Item Fee Head"
                value={iFeeHeadId}
                onChange={setIFeeHeadId}
                options={availableCouponFeeHeads.map((h) => ({
                  value: h.id,
                  label: `${h.name} (Qty ${h.qtyPerStudent || 1}/student)`,
                }))}
              />
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <FieldLabel label="Starting Stock" />
              <input
                type="number"
                min={0}
                value={iQty}
                onChange={(e) => setIQty(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Low Stock Alert At" />
              <input
                type="number"
                min={0}
                value={iReorder}
                onChange={(e) => setIReorder(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Price Each (₹)" />
              <input
                type="number"
                min={0}
                value={iPrice}
                onChange={(e) => setIPrice(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInvModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!iFeeHeadId || availableCouponFeeHeads.length === 0}
              className={primaryButtonClassName}
            >
              Save Item
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Stock Modal */}
      <Modal
        open={addStockItem !== null}
        onClose={() => {
          if (!addingStock) {
            setAddStockItem(null);
            setAddError(null);
          }
        }}
        title="Add Stock"
        subtitle="Add new stock to Main Store and record this addition in the item's history"
      >
        {addStockItem && (
          <form onSubmit={handleAddStockSubmit} className="space-y-4">
            <div className="rounded-2xl border border-[#86EFAC] bg-[#ECFDF5] p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {addStockItem.itemName}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {addStockItem.category} · Main Store
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[11px] font-semibold text-[#047857] block">
                  Current Stock
                </span>
                <span className="text-xl font-bold tabular-nums text-slate-900">
                  {addStockItem.stockQty}
                </span>
              </div>
            </div>

            <div>
              <FieldLabel label="Quantity to Add" required />
              <input
                type="number"
                min={1}
                value={addQty}
                onChange={(e) => setAddQty(e.target.value)}
                required
                className={inputClassName}
              />
            </div>

            <div>
              <FieldLabel label="Note / Reference (Optional)" />
              <input
                value={addNote}
                onChange={(e) => setAddNote(e.target.value)}
                maxLength={300}
                placeholder="e.g. Vendor invoice #1042"
                className={inputClassName}
              />
            </div>

            {isAddQtyValid && (
              <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 text-xs text-slate-700 tabular-nums">
                <span className="font-bold text-slate-900">Updated Stock:</span>{' '}
                {addStockItem.stockQty} → {addStockItem.stockQty + parsedAddQty}
              </div>
            )}

            {addError && (
              <p className="text-xs font-semibold text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-2">
                {addError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={addingStock}
                onClick={() => {
                  setAddStockItem(null);
                  setAddError(null);
                }}
                className={secondaryButtonClassName}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!isAddQtyValid || addingStock}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>{addingStock ? 'Adding...' : 'Add Stock'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Transfer Stock Modal */}
      <Modal
        open={transferItem !== null}
        onClose={() => {
          if (!transferring) {
            setTransferItem(null);
            setTError(null);
          }
        }}
        title="Transfer Stock"
        subtitle="Deducts stock now and notifies the receiver to verify and collect before adding it to their store"
      >
        {transferItem && (
          <form onSubmit={handleTransferSubmit} className="space-y-4">
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {transferItem.itemName}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {transferItem.category} · From{' '}
                  {isCommonItem(transferItem)
                    ? 'Main Store'
                    : getBranchName(transferItem.branchId)}
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[11px] font-semibold text-[#6D28D9] block">
                  Available Stock
                </span>
                <span className="text-xl font-bold tabular-nums text-slate-900">
                  {transferItem.stockQty}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel label="Transfer To" required />
                <PastelSelect
                  ariaLabel="Transfer To"
                  value={tBranch}
                  onChange={setTBranch}
                  options={transferDestinationOptions}
                />
              </div>
              <div>
                <FieldLabel label="Quantity to Transfer" required />
                <input
                  type="number"
                  min={1}
                  max={transferItem.stockQty}
                  value={tQty}
                  onChange={(e) => setTQty(e.target.value)}
                  required
                  className={inputClassName}
                />
              </div>
            </div>

            <div>
              <FieldLabel label="Note / Reference (Optional)" />
              <input
                value={tNote}
                onChange={(e) => setTNote(e.target.value)}
                maxLength={300}
                placeholder="e.g. Sent with morning delivery"
                className={inputClassName}
              />
            </div>

            {tBranch && isTransferQtyValid && (
              <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF9E7] p-3.5 text-xs text-slate-700 space-y-1 tabular-nums">
                <p>
                  <span className="font-bold text-slate-900">
                    {isCommonItem(transferItem)
                      ? 'Main Store'
                      : getBranchName(transferItem.branchId)}
                    :
                  </span>{' '}
                  {transferItem.stockQty} → {transferItem.stockQty - parsedTransferQty}{' '}
                  <span className="text-[#B45309]">(deducted now, awaiting verification)</span>
                </p>
                <p>
                  <span className="font-bold text-slate-900">
                    {tBranch === 'COMMON' ? 'Main Store' : getBranchName(tBranch)}:
                  </span>{' '}
                  {matchingDestItem
                    ? `+${parsedTransferQty} added after verify & collect (${matchingDestItem.stockQty} → ${matchingDestItem.stockQty + parsedTransferQty})`
                    : `Creates new store item with ${parsedTransferQty} after verify & collect`}
                </p>
              </div>
            )}

            {tError && (
              <p className="text-xs font-semibold text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-2">
                {tError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={transferring}
                onClick={() => {
                  setTransferItem(null);
                  setTError(null);
                }}
                className={secondaryButtonClassName}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!tBranch || !isTransferQtyValid || transferring}
                className={primaryButtonClassName}
              >
                <ArrowRightLeft className="w-4 h-4" />
                <span>{transferring ? 'Sending...' : 'Send for Verification'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Verify / Reject Transfer Modal */}
      <Modal
        open={verifyTarget !== null}
        onClose={() => {
          if (!verifying) {
            setVerifyTarget(null);
            setVerifyError(null);
          }
        }}
        title={rejectingTransfer ? 'Reject Stock Transfer' : 'Verify & Collect Stock'}
        subtitle={
          rejectingTransfer
            ? 'Stock will be returned back to the sending store'
            : 'Confirm received quantity to add this stock to the receiving store'
        }
      >
        {verifyTarget && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-900">
                  {verifyTarget.itemName} ({verifyTarget.category})
                </p>
                <StatusLabel label={`${verifyTarget.quantity} pcs`} tone="sky" />
              </div>
              <p className="text-slate-600">
                <strong>From:</strong>{' '}
                {getStoreLabel(verifyTarget.fromBranchId, verifyTarget.fromBranchName)} →{' '}
                <strong>To:</strong>{' '}
                {getStoreLabel(verifyTarget.toBranchId, verifyTarget.toBranchName)}
              </p>
              <p className="text-slate-500">
                Sent by {verifyTarget.transferredBy} on{' '}
                {formatTransferDate(verifyTarget.createdAt)}
              </p>
              {verifyTarget.note && (
                <p className="text-slate-700 bg-white border border-[#EFEBF5] rounded-xl px-3 py-2">
                  {verifyTarget.note}
                </p>
              )}
            </div>

            {rejectingTransfer ? (
              <form onSubmit={handleRejectTransferSubmit} className="space-y-3">
                <div>
                  <FieldLabel label="Reason for Rejection" required />
                  <textarea
                    rows={3}
                    required
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="e.g. Quantity mismatch or damaged items"
                    className={`${inputClassName} h-auto py-2.5`}
                  />
                </div>
                {verifyError && (
                  <p className="text-xs font-semibold text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-2">
                    {verifyError}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => {
                      setRejectingTransfer(false);
                      setVerifyError(null);
                    }}
                    className={secondaryButtonClassName}
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={verifying || !rejectReason.trim()}
                    className="min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#BE123C] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#9F1239] disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>{verifying ? 'Rejecting...' : 'Confirm Reject & Return'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div>
                  <FieldLabel label="Verification Note (Optional)" />
                  <input
                    value={verifyNote}
                    onChange={(e) => setVerifyNote(e.target.value)}
                    maxLength={300}
                    placeholder="e.g. Verified count at reception"
                    className={inputClassName}
                  />
                </div>
                {verifyError && (
                  <p className="text-xs font-semibold text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-2">
                    {verifyError}
                  </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => setVerifyTarget(null)}
                    className={secondaryButtonClassName}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => {
                      setRejectingTransfer(true);
                      setVerifyError(null);
                    }}
                    className="min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-2 text-[13px] font-semibold text-[#BE123C] hover:bg-[#FFE4E8]"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Reject &amp; Return</span>
                  </button>
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => void handleVerifySubmit()}
                    className={primaryButtonClassName}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{verifying ? 'Collecting...' : 'Verify & Collect'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Edit Item Cost Modal */}
      <Modal
        open={editPriceItem !== null}
        onClose={() => {
          if (!savingPrice) {
            setEditPriceItem(null);
            setEditPriceError(null);
          }
        }}
        title="Update Item Cost"
        subtitle={
          editPriceItem
            ? `${editPriceItem.itemName} · Synced across Main Store, branches & Parent Store Purchase`
            : undefined
        }
        maxWidth="max-w-sm"
      >
        {editPriceItem && (
          <form onSubmit={handleSavePriceSubmit} className="space-y-4">
            <div>
              <FieldLabel label="Item Cost per Unit (₹)" required />
              <input
                type="number"
                min={0}
                step={1}
                required
                value={editPriceVal}
                onChange={(e) => setEditPriceVal(e.target.value)}
                className={`${inputClassName} font-bold tabular-nums`}
              />
              <p className="text-[11px] text-slate-500 mt-1.5">
                Parents see this price when purchasing this item directly from the Home screen. Set
                a price above ₹0 to enable parent purchase.
              </p>
            </div>
            {editPriceError && (
              <p className="text-xs font-semibold text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-2">
                {editPriceError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingPrice}
                onClick={() => setEditPriceItem(null)}
                className={secondaryButtonClassName}
              >
                Cancel
              </button>
              <button type="submit" disabled={savingPrice} className={primaryButtonClassName}>
                <IndianRupee className="w-4 h-4" />
                <span>{savingPrice ? 'Saving...' : 'Save Item Cost'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );

  // Item Detail Page
  if (activeDetailId) {
    return (
      <>
        <InventoryItemDetailView
          itemId={activeDetailId}
          refreshKey={detailRefreshKey}
          onBack={closeDetail}
          onOpenAddStock={openAddStockModal}
          onOpenEditPrice={canManageCommon ? openEditPriceModal : undefined}
          onOpenTransfer={openTransferModal}
          onDeleteItem={handleDeleteItem}
        />
        {sharedModals}
      </>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title={isSingleBranchSelected ? `${getBranchName(effectiveBranch)} Store` : 'School Store'}
        subtitle={
          role === 'owner'
            ? isSingleBranchSelected
              ? 'View-only branch store stock · Click any item row to view full stock history and students provided'
              : 'View-only Main Store and branch stores · Click any item row for full stock history and student distribution'
            : isSingleBranchSelected
              ? 'Branch store stock · Click any item row to view full stock history and students provided'
              : 'Manage Main Store and branch stores · Click any item row for full stock history and student distribution'
        }
        actions={
          showAddButton || canScanStoreQr ? (
            <div className="flex flex-wrap items-center gap-2">
              {canScanStoreQr && (
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className={secondaryButtonClassName}
                >
                  <QrCode className="w-4 h-4 text-[#6D28D9]" />
                  <span>Scan Coupon QR</span>
                </button>
              )}
              {showAddButton && (
                <button type="button" onClick={openAddItemModal} className={primaryButtonClassName}>
                  <Plus className="w-4 h-4" />
                  <span>Add Item</span>
                </button>
              )}
            </div>
          ) : undefined
        }
      />

      {/* Incoming pending transfers for the selected branch */}
      {isSingleBranchSelected && incomingPendingForBranch.length > 0 && (
        <div className="luxury-card rounded-3xl overflow-hidden mb-5">
          <div className="h-[3px] w-full bg-gradient-to-r from-[#86EFAC] to-[#10B981]" />
          <div className="px-5 py-3.5 border-b border-[#EFEBF5] bg-[#ECFDF5]/60 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-[#D1FAE5] text-[#047857] flex items-center justify-center shrink-0">
                <PackageCheck className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900">
                  Incoming Stock to Verify &amp; Collect
                </h2>
                <p className="text-xs text-slate-500">
                  Stock will be added to {getBranchName(effectiveBranch)} once verified
                </p>
              </div>
            </div>
            <StatusLabel label={`${incomingPendingForBranch.length} pending`} tone="amber" />
          </div>
          <div className="divide-y divide-[#F2EEF7]">
            {incomingPendingForBranch.map((trf) => (
              <div
                key={trf.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    {trf.quantity} × {trf.itemName}{' '}
                    <span className="text-xs font-medium text-slate-500">({trf.category})</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    From {getStoreLabel(trf.fromBranchId, trf.fromBranchName)} · Sent by{' '}
                    {trf.transferredBy} · {formatTransferDate(trf.createdAt)}
                    {trf.note ? ` · ${trf.note}` : ''}
                  </p>
                </div>
                {canVerifyTransfer(trf) && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openVerifyModal(trf, true)}
                      className="min-h-[34px] inline-flex items-center gap-1 rounded-xl border border-[#FECDD6] bg-[#FFF1F3] px-3 py-1 text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8]"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openVerifyModal(trf, false)}
                      className="min-h-[34px] inline-flex items-center gap-1 rounded-xl border border-[#86EFAC] bg-[#D1FAE5] px-3 py-1 text-xs font-semibold text-[#065F46] hover:bg-[#A7F3D0]"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verify &amp; Collect</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {!isSingleBranchSelected && (
        <TabMenuBar
          className="mb-5"
          activeKey={tab}
          onChange={setTab}
          tabs={[
            {
              key: 'common',
              label: 'Main Store',
              count: commonInventory.length,
              icon: Package,
              activeTone: 'lavender',
            },
            {
              key: 'branch',
              label: 'Branch Stores',
              count: branchInventory.length,
              icon: Building2,
              activeTone: 'emerald',
            },
            {
              key: 'transfers',
              label: pendingTransfersCount > 0 ? `Transfers (${pendingTransfersCount} Pending)` : 'Transfer History',
              count: inventoryTransfers.length,
              icon: History,
              activeTone: 'sky',
            },
          ]}
        />
      )}

      {activeMode === 'common' && renderStockTable(commonInventory, 'common')}
      {activeMode === 'branch' && renderStockTable(branchInventory, 'branch')}

      {activeMode === 'transfers' && (
        <div>
          {inventoryTransfers.length === 0 ? (
            <EmptyState
              icon={History}
              title="No stock transfers yet"
              description="Transfers between Main Store and branch stores will be recorded here."
            />
          ) : (
            <>
              <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                        <th className="py-3.5 px-5">Date</th>
                        <th className="py-3.5 px-4">Item</th>
                        <th className="py-3.5 px-4">Route</th>
                        <th className="py-3.5 px-4 text-right">Qty</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4">Note / Verified By</th>
                        <th className="py-3.5 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2EEF7] text-sm">
                      {inventoryTransfers.map((trf) => {
                        const fromLabel = getStoreLabel(trf.fromBranchId, trf.fromBranchName);
                        const toLabel = getStoreLabel(trf.toBranchId, trf.toBranchName);
                        return (
                          <tr key={trf.id} className="hover:bg-[#FAF8FF]">
                            <td className="py-3.5 px-5 text-xs text-slate-600 whitespace-nowrap">
                              {formatTransferDate(trf.createdAt)}
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-bold text-slate-900">{trf.itemName}</p>
                              <p className="text-xs text-slate-500">
                                {trf.category} · By {trf.transferredBy}
                              </p>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                                <span className="px-2 py-0.5 rounded-full bg-[#F5F3FF] text-[#6D28D9]">
                                  {fromLabel}
                                </span>
                                <span className="text-slate-400">→</span>
                                <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857]">
                                  {toLabel}
                                </span>
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right font-bold tabular-nums text-slate-900">
                              {trf.quantity}
                            </td>
                            <td className="py-3.5 px-4">{renderTransferStatusBadge(trf)}</td>
                            <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                              {trf.note && <p className="truncate">{trf.note}</p>}
                              {trf.status === 'Rejected' && trf.rejectionReason && (
                                <p className="text-[#BE123C] truncate">
                                  Reason: {trf.rejectionReason}
                                </p>
                              )}
                              {trf.verifiedBy && (
                                <p className="text-slate-400">
                                  {trf.status === 'Rejected' ? 'Rejected' : 'Collected'} by{' '}
                                  {trf.verifiedBy}
                                </p>
                              )}
                              {!trf.note && !trf.verifiedBy && '—'}
                            </td>
                            <td className="py-3.5 px-5 text-right whitespace-nowrap">
                              {canVerifyTransfer(trf) ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openVerifyModal(trf, false)}
                                    className="min-h-[32px] inline-flex items-center gap-1 rounded-xl border border-[#86EFAC] bg-[#D1FAE5] px-2.5 py-1 text-xs font-semibold text-[#065F46] hover:bg-[#A7F3D0]"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Verify &amp; Collect</span>
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Reject transfer ${trf.itemName}`}
                                    onClick={() => openVerifyModal(trf, true)}
                                    className="h-8 w-8 inline-flex items-center justify-center rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="md:hidden space-y-3">
                {inventoryTransfers.map((trf) => {
                  const fromLabel = getStoreLabel(trf.fromBranchId, trf.fromBranchName);
                  const toLabel = getStoreLabel(trf.toBranchId, trf.toBranchName);
                  return (
                    <div key={trf.id} className="luxury-card rounded-3xl p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900">{trf.itemName}</p>
                          <p className="text-xs text-slate-500">
                            {trf.category} · {formatTransferDate(trf.createdAt)} ·{' '}
                            {trf.quantity} pcs
                          </p>
                        </div>
                        {renderTransferStatusBadge(trf)}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                        <span className="px-2 py-0.5 rounded-full bg-[#F5F3FF] text-[#6D28D9]">
                          {fromLabel}
                        </span>
                        <span className="text-slate-400">→</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857]">
                          {toLabel}
                        </span>
                      </div>
                      {trf.note && <p className="text-xs text-slate-600">{trf.note}</p>}
                      {trf.status === 'Rejected' && trf.rejectionReason && (
                        <p className="text-xs text-[#BE123C]">Reason: {trf.rejectionReason}</p>
                      )}
                      <p className="text-[11px] text-slate-400">
                        Sent by {trf.transferredBy}
                        {trf.verifiedBy
                          ? ` · ${trf.status === 'Rejected' ? 'Rejected' : 'Collected'} by ${trf.verifiedBy}`
                          : ''}
                      </p>
                      {canVerifyTransfer(trf) && (
                        <div className="pt-2 border-t border-[#F2EEF7] flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openVerifyModal(trf, false)}
                            className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#86EFAC] bg-[#D1FAE5] px-3 py-1.5 text-xs font-semibold text-[#065F46]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Verify &amp; Collect</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openVerifyModal(trf, true)}
                            className="min-h-[36px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#FECDD6] bg-[#FFF1F3] px-3 py-1.5 text-xs font-semibold text-[#BE123C]"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {sharedModals}
      <StoreCouponScannerPanel
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onRedeemed={() => setDetailRefreshKey((k) => k + 1)}
      />
    </div>
  );
};
