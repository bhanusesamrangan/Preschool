import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  History,
  IndianRupee,
  Package,
  PackageCheck,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Send,
  ShoppingBag,
  Trash2,
  XCircle,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  InventoryCategory,
  InventoryItem,
  InventoryTransfer,
  isSuperOrAdminRole,
  StorePurchaseReceipt,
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
import {StoreAuditPanel} from './StoreAuditPanel';
import {StoreCouponScannerPanel} from './StoreCouponScannerModal';
import {
  getStoreReceiptDisplayMeta,
  StorePurchaseReceiptModal,
} from '../../students/components/StorePurchaseReceiptModal';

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
    storePurchases,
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

  const [tab, setTab] = useState<'common' | 'branch' | 'transfers' | 'collections' | 'audit'>(
    () => {
      try {
        if (sessionStorage.getItem('sanskar_store_initial_tab') === 'audit') {
          return 'audit';
        }
      } catch {
        // Ignore storage errors
      }
      return isSingleBranchSelected ? 'branch' : 'common';
    },
  );
  useEffect(() => {
    try {
      if (sessionStorage.getItem('sanskar_store_initial_tab') === 'audit') {
        sessionStorage.removeItem('sanskar_store_initial_tab');
        setTab('audit');
      }
    } catch {
      // Ignore storage errors
    }
  }, []);
  const [collectionFilter, setCollectionFilter] = useState<'ALL' | 'Online' | 'COD'>('ALL');
  const [selectedStoreReceipt, setSelectedStoreReceipt] = useState<StorePurchaseReceipt | null>(
    null,
  );
  const [detailRefreshKey, setDetailRefreshKey] = useState(0);

  // Create New Item modal state
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [iFeeHeadId, setIFeeHeadId] = useState('');
  const [iCategory, setICategory] = useState<InventoryCategory>('Uniforms');
  const [iQty, setIQty] = useState('20');
  const [iHasSizes, setIHasSizes] = useState(false);
  const [iSizes, setISizes] = useState<Array<{sizeLabel: string; stockQty: string}>>([
    {sizeLabel: 'S', stockQty: '10'},
    {sizeLabel: 'M', stockQty: '10'},
  ]);
  const [iCreateError, setICreateError] = useState<string | null>(null);
  const [creatingItem, setCreatingItem] = useState(false);
  const [iReorder, setIReorder] = useState('10');
  const [iPrice, setIPrice] = useState('800');

  // Add Stock modal state
  const [addStockItem, setAddStockItem] = useState<InventoryItem | null>(null);
  const [addSizeLabel, setAddSizeLabel] = useState('');
  const [addNewSizeMode, setAddNewSizeMode] = useState(false);
  const [addCustomSize, setAddCustomSize] = useState('');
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
  const [tSizeLabel, setTSizeLabel] = useState('');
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

  const scopedStorePurchases = useMemo(
    () =>
      storePurchases
        .filter((p) => effectiveBranch === 'ALL' || p.branchId === effectiveBranch)
        .slice()
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    [storePurchases, effectiveBranch],
  );

  const storeCollectionStats = useMemo(() => {
    let onlinePaid = 0;
    let codCashPaid = 0;
    let codPending = 0;
    let codPendingCount = 0;
    for (const p of scopedStorePurchases) {
      const meta = getStoreReceiptDisplayMeta(p);
      if (meta.isCod) {
        codCashPaid += meta.paidAmount;
        codPending += meta.cashDueAmount;
        if (meta.cashDueAmount > 0) codPendingCount += 1;
      } else {
        onlinePaid += meta.paidAmount;
      }
    }
    return {
      onlinePaid,
      codCashPaid,
      codPending,
      codPendingCount,
      totalCollected: onlinePaid + codCashPaid,
    };
  }, [scopedStorePurchases]);

  const filteredStorePurchases = useMemo(
    () =>
      scopedStorePurchases.filter((p) => {
        if (collectionFilter === 'ALL') return true;
        const isCod = p.paymentMode === 'Cash on Delivery';
        return collectionFilter === 'COD' ? isCod : !isCod;
      }),
    [scopedStorePurchases, collectionFilter],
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
  const resolvedAddSize = addStockItem?.hasSizes
    ? (addNewSizeMode ? addCustomSize : addSizeLabel).trim()
    : '';
  const isAddQtyValid =
    Number.isInteger(parsedAddQty) &&
    parsedAddQty >= 1 &&
    (!addStockItem?.hasSizes || resolvedAddSize.length > 0);

  const selectedTransferSizeObj = useMemo(() => {
    if (!transferItem?.hasSizes) return null;
    return transferItem.sizes?.find((s) => s.sizeLabel === tSizeLabel) || null;
  }, [transferItem, tSizeLabel]);

  const transferAvailableQty = transferItem?.hasSizes
    ? selectedTransferSizeObj?.stockQty ?? 0
    : transferItem?.stockQty ?? 0;

  const parsedTransferQty = Number(tQty);
  const isTransferQtyValid =
    transferItem !== null &&
    (!transferItem.hasSizes || Boolean(selectedTransferSizeObj)) &&
    Number.isInteger(parsedTransferQty) &&
    parsedTransferQty >= 1 &&
    parsedTransferQty <= transferAvailableQty;

  const getStoreLabel = (branchId?: string | null, branchName?: string) => {
    if (branchName) return branchName;
    if (!branchId || branchId === 'COMMON') return 'Main Store';
    return getBranchName(branchId);
  };

  const openAddItemModal = () => {
    setIFeeHeadId(availableCouponFeeHeads[0]?.id || '');
    setIHasSizes(false);
    setISizes([
      {sizeLabel: 'S', stockQty: '10'},
      {sizeLabel: 'M', stockQty: '10'},
    ]);
    setIQty('20');
    setICreateError(null);
    setInvModalOpen(true);
  };

  const openAddStockModal = (item: InventoryItem) => {
    setAddStockItem(item);
    const hasSz = Boolean(item.hasSizes && item.sizes && item.sizes.length > 0);
    setAddSizeLabel(hasSz ? item.sizes![0].sizeLabel : '');
    setAddNewSizeMode(false);
    setAddCustomSize('');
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
    const firstAvailSz = item.hasSizes
      ? item.sizes?.find((s) => s.stockQty > 0)?.sizeLabel || item.sizes?.[0]?.sizeLabel || ''
      : '';
    setTSizeLabel(firstAvailSz);
    if (isCommonItem(item)) {
      setTBranch(branches[0]?.id || '');
    } else {
      const otherBranch = branches.find((b) => b.id !== item.branchId);
      setTBranch(otherBranch ? otherBranch.id : 'COMMON');
    }
    const maxStart = item.hasSizes
      ? item.sizes?.find((s) => s.sizeLabel === firstAvailSz)?.stockQty ?? 0
      : item.stockQty;
    setTQty(maxStart > 0 ? '1' : '0');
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
    if (!iFeeHeadId || !canManageCommon || creatingItem) return;
    setICreateError(null);

    let sizesPayload: Array<{sizeLabel: string; stockQty: number}> = [];
    let totalStock = Number(iQty) || 0;

    if (iHasSizes) {
      const seen = new Set<string>();
      for (const row of iSizes) {
        const lbl = row.sizeLabel.trim();
        if (!lbl) {
          setICreateError('Every size row needs a size name (or remove blank rows).');
          return;
        }
        const key = lbl.toLowerCase();
        if (seen.has(key)) {
          setICreateError(`Duplicate size "${lbl}" found. Please use unique size names.`);
          return;
        }
        seen.add(key);
        const qty = Number(row.stockQty);
        if (!Number.isInteger(qty) || qty < 0) {
          setICreateError(`Enter a valid non-negative count for size "${lbl}".`);
          return;
        }
        sizesPayload.push({sizeLabel: lbl, stockQty: qty});
      }
      if (sizesPayload.length === 0) {
        setICreateError('Add at least one size when "Sizes Available" is enabled.');
        return;
      }
      totalStock = sizesPayload.reduce((sum, s) => sum + s.stockQty, 0);
    }

    setCreatingItem(true);
    try {
      await addInventoryItem({
        branchId: 'COMMON',
        isCommon: true,
        feeHeadId: iFeeHeadId,
        category: iCategory,
        stockQty: totalStock,
        hasSizes: iHasSizes,
        sizes: iHasSizes ? sizesPayload : [],
        reorderLevel: Number(iReorder) || 10,
        unitPrice: Number(iPrice) || 500,
      });
      setIFeeHeadId('');
      setInvModalOpen(false);
      setTab('common');
    } catch (err) {
      setICreateError(err instanceof Error ? err.message : 'Unable to save store item.');
    } finally {
      setCreatingItem(false);
    }
  };

  const handleAddStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addStockItem || !isAddQtyValid || addingStock) return;
    setAddingStock(true);
    setAddError(null);
    try {
      await addInventoryStock(
        addStockItem.id,
        parsedAddQty,
        addNote.trim(),
        addStockItem.hasSizes ? resolvedAddSize : undefined,
      );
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
        sizeLabel: transferItem.hasSizes ? tSizeLabel : undefined,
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

  const activeMode: 'common' | 'branch' | 'transfers' | 'collections' | 'audit' =
    isSingleBranchSelected
      ? tab === 'collections' || tab === 'audit'
        ? tab
        : 'branch'
      : tab;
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
                            {item.hasSizes && item.sizes && item.sizes.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {item.sizes.slice(0, 5).map((sz) => (
                                  <span
                                    key={sz.id}
                                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                                      sz.stockQty === 0
                                        ? 'border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C]'
                                        : 'border-[#DDD6FE] bg-[#F5F3FF] text-[#5B21B6]'
                                    }`}
                                  >
                                    {sz.sizeLabel}: {sz.stockQty}
                                  </span>
                                ))}
                                {item.sizes.length > 5 && (
                                  <span className="text-[10px] font-semibold text-slate-400 self-center">
                                    +{item.sizes.length - 5} more
                                  </span>
                                )}
                              </div>
                            )}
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
                    {item.hasSizes && item.sizes && item.sizes.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {item.sizes.map((sz) => (
                          <span
                            key={sz.id}
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                              sz.stockQty === 0
                                ? 'border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C]'
                                : 'border-[#DDD6FE] bg-[#F5F3FF] text-[#5B21B6]'
                            }`}
                          >
                            {sz.sizeLabel}: {sz.stockQty}
                          </span>
                        ))}
                      </div>
                    )}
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

          {/* Sizes Available Toggle */}
          <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-900">Are sizes available for this item?</p>
                <p className="text-[11px] text-slate-500">
                  Group multiple sizes (e.g., S, M, L or 20, 22, 24) with separate stock counts under this item
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-[#DDD6FE] bg-white p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setIHasSizes(false);
                    setICreateError(null);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    !iHasSizes ? 'bg-[#6D28D9] text-white' : 'text-slate-600 hover:bg-[#F5F3FF]'
                  }`}
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIHasSizes(true);
                    if (iSizes.length === 0) {
                      setISizes([
                        {sizeLabel: 'S', stockQty: '10'},
                        {sizeLabel: 'M', stockQty: '10'},
                      ]);
                    }
                    setICreateError(null);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    iHasSizes ? 'bg-[#6D28D9] text-white' : 'text-slate-600 hover:bg-[#F5F3FF]'
                  }`}
                >
                  Yes
                </button>
              </div>
            </div>

            {iHasSizes && (
              <div className="space-y-2.5 pt-2 border-t border-[#E5E0EE]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10.5px] font-semibold text-slate-500">Presets:</span>
                    <button
                      type="button"
                      onClick={() =>
                        setISizes(
                          ['XS', 'S', 'M', 'L', 'XL'].map((s) => ({sizeLabel: s, stockQty: '0'})),
                        )
                      }
                      className="rounded-lg border border-[#DDD6FE] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#5B21B6] hover:bg-[#EDE9FE] cursor-pointer"
                    >
                      XS–XL
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setISizes(
                          ['20', '22', '24', '26', '28', '30'].map((s) => ({
                            sizeLabel: s,
                            stockQty: '0',
                          })),
                        )
                      }
                      className="rounded-lg border border-[#DDD6FE] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#5B21B6] hover:bg-[#EDE9FE] cursor-pointer"
                    >
                      20–30
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setISizes((prev) => [...prev, {sizeLabel: '', stockQty: '0'}])
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[#6D28D9] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#5B21B6] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Size</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-[200px] overflow-y-auto pr-0.5">
                  {iSizes.map((row, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-6">
                        <input
                          type="text"
                          maxLength={40}
                          placeholder="Size (e.g., S, 24)"
                          value={row.sizeLabel}
                          onChange={(e) =>
                            setISizes((prev) =>
                              prev.map((r, i) =>
                                i === idx ? {...r, sizeLabel: e.target.value} : r,
                              ),
                            )
                          }
                          className={`${inputClassName} py-1.5 text-xs font-semibold`}
                        />
                      </div>
                      <div className="col-span-4">
                        <input
                          type="number"
                          min={0}
                          placeholder="Qty"
                          value={row.stockQty}
                          onChange={(e) =>
                            setISizes((prev) =>
                              prev.map((r, i) =>
                                i === idx ? {...r, stockQty: e.target.value} : r,
                              ),
                            )
                          }
                          className={`${inputClassName} py-1.5 text-xs font-bold tabular-nums`}
                        />
                      </div>
                      <div className="col-span-2 flex justify-end">
                        <button
                          type="button"
                          disabled={iSizes.length <= 1}
                          onClick={() =>
                            setISizes((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="h-8 w-8 inline-flex items-center justify-center rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] disabled:opacity-40 cursor-pointer"
                          aria-label="Remove size"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs pt-1.5 border-t border-[#E5E0EE]">
                  <span className="font-semibold text-slate-600">
                    Total Starting Stock ({iSizes.length} size{iSizes.length === 1 ? '' : 's'})
                  </span>
                  <strong className="text-sm font-black text-[#5B21B6] tabular-nums">
                    {iSizes.reduce((s, r) => s + (Math.max(0, Number(r.stockQty) || 0)), 0)} pcs
                  </strong>
                </div>
              </div>
            )}
          </div>

          <div className={`grid gap-3 ${iHasSizes ? 'grid-cols-2' : 'grid-cols-3'}`}>
            {!iHasSizes && (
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
            )}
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

          {iCreateError && (
            <p className="text-xs font-semibold text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-2">
              {iCreateError}
            </p>
          )}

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
              disabled={!iFeeHeadId || availableCouponFeeHeads.length === 0 || creatingItem}
              className={primaryButtonClassName}
            >
              {creatingItem ? 'Saving...' : 'Save Item'}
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

            {addStockItem.hasSizes && (
              <div className="space-y-2 rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel label="Select Size" required />
                  <button
                    type="button"
                    onClick={() => {
                      setAddNewSizeMode((v) => !v);
                      setAddCustomSize('');
                    }}
                    className="text-[11px] font-semibold text-[#6D28D9] hover:underline cursor-pointer"
                  >
                    {addNewSizeMode ? 'Pick existing size' : '+ Add New Size'}
                  </button>
                </div>
                {addNewSizeMode ? (
                  <input
                    value={addCustomSize}
                    onChange={(e) => setAddCustomSize(e.target.value)}
                    maxLength={40}
                    placeholder="Enter new size label (e.g., XXL or 32)"
                    required
                    className={inputClassName}
                  />
                ) : (
                  <PastelSelect
                    ariaLabel="Select Size"
                    value={addSizeLabel}
                    onChange={setAddSizeLabel}
                    options={(addStockItem.sizes || []).map((sz) => ({
                      value: sz.sizeLabel,
                      label: `Size ${sz.sizeLabel} (Current: ${sz.stockQty})`,
                    }))}
                  />
                )}
              </div>
            )}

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
                <span className="font-bold text-slate-900">Updated Total Stock:</span>{' '}
                {addStockItem.stockQty} → {addStockItem.stockQty + parsedAddQty}
                {addStockItem.hasSizes && resolvedAddSize ? ` (Size ${resolvedAddSize}: +${parsedAddQty})` : ''}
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
                  {transferItem.hasSizes && tSizeLabel
                    ? `Size ${tSizeLabel} Stock`
                    : 'Available Stock'}
                </span>
                <span className="text-xl font-bold tabular-nums text-slate-900">
                  {transferAvailableQty}
                </span>
              </div>
            </div>

            {transferItem.hasSizes && transferItem.sizes && transferItem.sizes.length > 0 && (
              <div>
                <FieldLabel label="Select Size to Transfer" required />
                <PastelSelect
                  ariaLabel="Select Size to Transfer"
                  value={tSizeLabel}
                  onChange={(nextSz) => {
                    setTSizeLabel(nextSz);
                    const szObj = transferItem.sizes?.find((s) => s.sizeLabel === nextSz);
                    setTQty(szObj && szObj.stockQty > 0 ? '1' : '0');
                  }}
                  options={transferItem.sizes.map((sz) => ({
                    value: sz.sizeLabel,
                    label: `Size ${sz.sizeLabel} (Available: ${sz.stockQty})`,
                  }))}
                />
              </div>
            )}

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
                  max={Math.max(1, transferAvailableQty)}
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
                    {transferItem.hasSizes && tSizeLabel ? ` (Size ${tSizeLabel})` : ''}:
                  </span>{' '}
                  {transferAvailableQty} → {transferAvailableQty - parsedTransferQty}{' '}
                  <span className="text-[#B45309]">(deducted now, awaiting verification)</span>
                </p>
                <p>
                  <span className="font-bold text-slate-900">
                    {tBranch === 'COMMON' ? 'Main Store' : getBranchName(tBranch)}
                    {transferItem.hasSizes && tSizeLabel ? ` (Size ${tSizeLabel})` : ''}:
                  </span>{' '}
                  {matchingDestItem
                    ? `+${parsedTransferQty} added after verify & collect (Total: ${matchingDestItem.stockQty} → ${matchingDestItem.stockQty + parsedTransferQty})`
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
                  {verifyTarget.itemName}
                  {verifyTarget.sizeLabel ? ` [Size ${verifyTarget.sizeLabel}]` : ''} ({verifyTarget.category})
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
                    {trf.quantity} × {trf.itemName}
                    {trf.sizeLabel ? ` [Size ${trf.sizeLabel}]` : ''}{' '}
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

      <TabMenuBar
        className="mb-5"
        activeKey={activeMode}
        onChange={setTab}
        tabs={
          isSingleBranchSelected
            ? [
                {
                  key: 'branch',
                  label: 'Branch Store',
                  count: branchInventory.length,
                  icon: Building2,
                  activeTone: 'emerald',
                },
                {
                  key: 'collections',
                  label:
                    storeCollectionStats.codPendingCount > 0
                      ? `Other Collections (${storeCollectionStats.codPendingCount} COD Due)`
                      : 'Other Collections',
                  count: scopedStorePurchases.length,
                  icon: ShoppingBag,
                  activeTone: 'amber',
                },
                {
                  key: 'audit',
                  label: 'Stock Audit',
                  icon: ClipboardCheck,
                  activeTone: 'rose',
                },
              ]
            : [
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
                  label:
                    pendingTransfersCount > 0
                      ? `Transfers (${pendingTransfersCount} Pending)`
                      : 'Transfer History',
                  count: inventoryTransfers.length,
                  icon: History,
                  activeTone: 'sky',
                },
                {
                  key: 'collections',
                  label:
                    storeCollectionStats.codPendingCount > 0
                      ? `Other Collections (${storeCollectionStats.codPendingCount} COD Due)`
                      : 'Other Collections',
                  count: scopedStorePurchases.length,
                  icon: ShoppingBag,
                  activeTone: 'amber',
                },
                {
                  key: 'audit',
                  label: 'Stock Audit',
                  icon: ClipboardCheck,
                  activeTone: 'rose',
                },
              ]
        }
      />

      {activeMode === 'common' && renderStockTable(commonInventory, 'common')}
      {activeMode === 'branch' && renderStockTable(branchInventory, 'branch')}
      {activeMode === 'audit' && <StoreAuditPanel effectiveBranch={effectiveBranch} />}

      {activeMode === 'collections' && (
        <div className="space-y-4">
          {/* Summary KPIs (separate from School Fees & Daycare) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3.5">
              <p className="text-[11px] font-semibold text-[#065F46]">Collected Online</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[#047857]">
                {formatINR(storeCollectionStats.onlinePaid)}
              </p>
              <p className="text-[11px] text-[#065F46]/80 mt-0.5">
                UPI, Card &amp; Net Banking · Receipts auto-sent
              </p>
            </div>
            <div className="rounded-2xl border border-[#99F6E4] bg-[#F0FDFA] px-4 py-3.5">
              <p className="text-[11px] font-semibold text-[#115E59]">Cash Collected (COD)</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[#0F766E]">
                {formatINR(storeCollectionStats.codCashPaid)}
              </p>
              <p className="text-[11px] text-[#115E59]/80 mt-0.5">
                Collected at counter when scanning ₹ coupon
              </p>
            </div>
            <div
              className={`rounded-2xl border px-4 py-3.5 ${
                storeCollectionStats.codPending > 0
                  ? 'border-[#F59E0B] bg-[#FFFBEB] ring-1 ring-[#FDE68A]'
                  : 'border-[#E5E2EE] bg-white'
              }`}
            >
              <p
                className={`text-[11px] font-semibold ${
                  storeCollectionStats.codPending > 0 ? 'text-[#92400E]' : 'text-slate-500'
                }`}
              >
                Pending COD Cash
              </p>
              <p
                className={`mt-1 text-xl font-bold tabular-nums ${
                  storeCollectionStats.codPending > 0 ? 'text-[#B45309]' : 'text-slate-900'
                }`}
              >
                {formatINR(storeCollectionStats.codPending)}
              </p>
              <p
                className={`text-[11px] mt-0.5 ${
                  storeCollectionStats.codPending > 0 ? 'text-[#92400E]/85' : 'text-slate-500'
                }`}
              >
                {storeCollectionStats.codPendingCount} order(s) waiting for cash on pickup
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {key: 'ALL', label: 'All Orders'},
                  {key: 'Online', label: 'Online Pay'},
                  {key: 'COD', label: 'Cash on Delivery'},
                ] as const
              ).map((f) => {
                const active = collectionFilter === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setCollectionFilter(f.key)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? f.key === 'COD'
                          ? 'bg-[#B45309] border-[#B45309] text-white'
                          : 'bg-[#6D28D9] border-[#6D28D9] text-white'
                        : 'bg-white border-[#EAE6F0] text-slate-600 hover:bg-[#FAF8FF]'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500">
              Stored separately from regular school fees · Total collected:{' '}
              <strong className="text-slate-900 tabular-nums">
                {formatINR(storeCollectionStats.totalCollected)}
              </strong>
            </p>
          </div>

          {filteredStorePurchases.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="No store purchase records yet"
              description="Online and Cash on Delivery purchases made by parents appear here under Other Collections."
            />
          ) : (
            <>
              <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                        <th className="py-3.5 px-5">Receipt / Date</th>
                        <th className="py-3.5 px-4">Student &amp; Branch</th>
                        <th className="py-3.5 px-4">Items</th>
                        <th className="py-3.5 px-4">Mode</th>
                        <th className="py-3.5 px-4 text-right">Paid</th>
                        <th className="py-3.5 px-4 text-right">Cash Due</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-5 text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2EEF7] text-sm">
                      {filteredStorePurchases.map((pur) => {
                        const meta = getStoreReceiptDisplayMeta(pur);
                        const itemSummary = (pur.items || [])
                          .map((it) => `${it.quantity}× ${it.itemName}`)
                          .join(', ');
                        return (
                          <tr
                            key={pur.id}
                            className={
                              meta.isPendingCash
                                ? 'bg-[#FFFDF5] hover:bg-[#FFFBEB]'
                                : 'hover:bg-[#FAF8FF]'
                            }
                          >
                            <td className="py-3.5 px-5 whitespace-nowrap">
                              <p className="font-bold text-slate-900 text-xs">{pur.receiptNo}</p>
                              <p className="text-[11px] text-slate-500">
                                {pur.createdAt ? formatShortDate(pur.createdAt.slice(0, 10)) : '—'}
                              </p>
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-semibold text-slate-900 text-xs">
                                {pur.studentName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {pur.branchName || getBranchName(pur.branchId)}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-700 max-w-[220px] truncate">
                              {itemSummary || 'Store items'}
                            </td>
                            <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 font-semibold ${
                                  meta.isCod ? 'text-[#B45309]' : 'text-slate-700'
                                }`}
                              >
                                {meta.isCod && <IndianRupee className="w-3 h-3" />}
                                <span>{pur.paymentMode}</span>
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right font-bold tabular-nums text-[#047857] text-xs">
                              {formatINR(meta.paidAmount)}
                            </td>
                            <td
                              className={`py-3.5 px-4 text-right font-bold tabular-nums text-xs ${
                                meta.cashDueAmount > 0 ? 'text-[#B45309]' : 'text-slate-400'
                              }`}
                            >
                              {meta.cashDueAmount > 0 ? formatINR(meta.cashDueAmount) : '—'}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="flex flex-col items-start gap-1">
                                <StatusLabel
                                  label={meta.badgeLabel}
                                  tone={
                                    meta.isPendingCash
                                      ? 'amber'
                                      : meta.isPartialCash
                                        ? 'peach'
                                        : 'emerald'
                                  }
                                />
                                {meta.isForwarded && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1D4ED8]">
                                    <Send className="w-2.5 h-2.5" />
                                    <span>Sent to parent</span>
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedStoreReceipt(pur)}
                                className={`min-h-[32px] px-2.5 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                  meta.isPendingCash
                                    ? 'border-[#F59E0B] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]'
                                    : 'border-[#FDBA74] bg-[#FFF7ED] text-[#C2410C] hover:bg-[#FFEDD5]'
                                }`}
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>View</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="md:hidden space-y-3">
                {filteredStorePurchases.map((pur) => {
                  const meta = getStoreReceiptDisplayMeta(pur);
                  const itemSummary = (pur.items || [])
                    .map((it) => `${it.quantity}× ${it.itemName}`)
                    .join(', ');
                  return (
                    <div
                      key={pur.id}
                      className={`luxury-card rounded-3xl p-4 space-y-2.5 ${
                        meta.isPendingCash ? 'border-[#F59E0B] bg-[#FFFDF5]' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900">{pur.receiptNo}</p>
                          <p className="text-xs text-slate-500">
                            {pur.studentName} · {pur.branchName || getBranchName(pur.branchId)}
                          </p>
                        </div>
                        <StatusLabel
                          label={meta.badgeLabel}
                          tone={
                            meta.isPendingCash
                              ? 'amber'
                              : meta.isPartialCash
                                ? 'peach'
                                : 'emerald'
                          }
                        />
                      </div>
                      <p className="text-xs text-slate-700">{itemSummary || 'Store items'}</p>
                      <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-[#F2EEF7]">
                        <div className="tabular-nums">
                          <span className="font-bold text-[#047857]">
                            Paid {formatINR(meta.paidAmount)}
                          </span>
                          {meta.cashDueAmount > 0 && (
                            <span className="ml-2 font-bold text-[#B45309]">
                              Due {formatINR(meta.cashDueAmount)}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedStoreReceipt(pur)}
                          className="min-h-[32px] px-3 py-1 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] text-xs font-semibold text-[#C2410C] inline-flex items-center gap-1"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Receipt</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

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
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="font-bold text-slate-900">{trf.itemName}</p>
                                {trf.sizeLabel && (
                                  <span className="rounded-full bg-[#F5F3FF] border border-[#DDD6FE] px-2 py-0.5 text-[10px] font-bold text-[#5B21B6]">
                                    Size {trf.sizeLabel}
                                  </span>
                                )}
                              </div>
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-bold text-slate-900">{trf.itemName}</p>
                            {trf.sizeLabel && (
                              <span className="rounded-full bg-[#F5F3FF] border border-[#DDD6FE] px-2 py-0.5 text-[10px] font-bold text-[#5B21B6]">
                                Size {trf.sizeLabel}
                              </span>
                            )}
                          </div>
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
      <StorePurchaseReceiptModal
        receipt={selectedStoreReceipt}
        onClose={() => setSelectedStoreReceipt(null)}
      />
    </div>
  );
};
