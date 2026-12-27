import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, CalendarOff, Camera, ChevronRight, Clock, Megaphone, PackageCheck, ReceiptIndianRupee, Ticket, UserCheck } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useERP } from '../context/ERPContext';
import { isSuperOrAdminRole, NavSection, StaffLeaveRequestItem } from '../types/erp';
import { formatINR, formatShortDate, formatTime12 } from '../utils/formatters';

interface ShortNoticeItem {
  id: string;
  label: string;
  title: string;
  meta: string;
  badgeClass: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NotificationMenu: React.FC<{
  activeSection: NavSection;
  onNavigate: (section: NavSection, tab?: string | null) => void;
}> = ({ activeSection, onNavigate }) => {
  const {
    role,
    selectedBranchId,
    branchHeadBranchId,
    transactions,
    students,
    staff,
    circulars,
    schoolActivities,
    staffRegularizations,
    inventoryTransfers,
    couponTransferRequests,
    getBranchName,
  } = useERP();

  const [hovered, setHovered] = useState(false);
  const [ownerLeaveItems, setOwnerLeaveItems] = useState<StaffLeaveRequestItem[]>([]);
  const closeTimerRef = useRef<number | null>(null);

  const isOwner = role === 'owner';
  const effectiveBranch = role === 'branch_head' ? branchHeadBranchId : selectedBranchId;
  const isAdminTier = isSuperOrAdminRole(role);
  const canSeeRequests = isAdminTier || role === 'branch_head';

  const fetchOwnerLeaves = useCallback(async () => {
    if (!isOwner) return;
    try {
      const res = await apiRequest<{ requests: StaffLeaveRequestItem[] }>('/operations/leaves');
      setOwnerLeaveItems(res.requests || []);
    } catch {
      // Silent background refresh
    }
  }, [isOwner]);

  useEffect(() => {
    if (!isOwner) {
      setOwnerLeaveItems([]);
      return;
    }
    void fetchOwnerLeaves();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchOwnerLeaves();
      }
    }, 20000);
    return () => window.clearInterval(timer);
  }, [isOwner, fetchOwnerLeaves, staff]);

  const items = useMemo<ShortNoticeItem[]>(() => {
    const list: ShortNoticeItem[] = [];
    if (isOwner) {
      const pendingFromApi = ownerLeaveItems.filter(
        (r) =>
          r.status === 'Pending' &&
          (effectiveBranch === 'ALL' || r.branchId === effectiveBranch),
      );
      if (pendingFromApi.length > 0) {
        for (const req of pendingFromApi) {
          list.push({
            id: `owner-lv-${req.id}`,
            label: 'Leave Req',
            title: `${req.applicantName}${req.designation ? ` (${req.designation})` : ''}`,
            meta: `${req.leaveType} · ${formatShortDate(req.startDate)} · ${req.branchName}`,
            badgeClass: 'bg-[#FFE8D9] text-[#C2410C]',
            icon: CalendarOff,
          });
        }
      } else {
        for (const st of staff) {
          if (
            st.leaveStatus === 'Pending' &&
            (effectiveBranch === 'ALL' || st.branchId === effectiveBranch)
          ) {
            list.push({
              id: `owner-st-lv-${st.id}`,
              label: 'Leave Req',
              title: `${st.name} (${st.designation})`,
              meta: st.leaveReason || getBranchName(st.branchId),
              badgeClass: 'bg-[#FFE8D9] text-[#C2410C]',
              icon: CalendarOff,
            });
          }
        }
      }
      return list;
    }

    if (canSeeRequests) {
      for (const tx of transactions) {
        if (
          tx.status === 'Pending Cancellation' &&
          (effectiveBranch === 'ALL' || tx.branchId === effectiveBranch)
        ) {
          const stu = students.find((s) => s.id === tx.studentId);
          list.push({
            id: `tx-${tx.id}`,
            label: 'Cancel Req',
            title: `${tx.receiptNo} · ${stu?.name || 'Student'}`,
            meta: `${formatINR(tx.amount)} · ${getBranchName(tx.branchId)}`,
            badgeClass: 'bg-[#FFF1F3] text-[#BE123C]',
            icon: ReceiptIndianRupee,
          });
        }
      }
      for (const st of staff) {
        if (
          st.leaveStatus === 'Pending' &&
          (effectiveBranch === 'ALL' || st.branchId === effectiveBranch)
        ) {
          list.push({
            id: `lv-${st.id}`,
            label: 'Leave',
            title: `${st.name} (${st.designation})`,
            meta: st.leaveReason || getBranchName(st.branchId),
            badgeClass: 'bg-[#F5F3FF] text-[#6D28D9]',
            icon: UserCheck,
          });
        }
      }
      if (isAdminTier) {
        for (const reg of staffRegularizations) {
          if (
            reg.status === 'Pending' &&
            (effectiveBranch === 'ALL' || reg.branchId === effectiveBranch)
          ) {
            list.push({
              id: `reg-${reg.id}`,
              label: 'Regularise',
              title: `${reg.userName} · ${formatShortDate(reg.date)}`,
              meta: `${formatTime12(reg.requestedInTime)} - ${formatTime12(reg.requestedOutTime)} · ${reg.branchName}`,
              badgeClass: 'bg-[#E0E7FF] text-[#4338CA]',
              icon: Clock,
            });
          }
        }
      }
      for (const trf of inventoryTransfers) {
        const isIncomingForActor =
          trf.status === 'Pending' &&
          (role === 'branch_head'
            ? trf.toBranchId === branchHeadBranchId
            : effectiveBranch === 'ALL' || trf.toBranchId === effectiveBranch);
        if (isIncomingForActor) {
          const fromLabel =
            trf.fromBranchName ||
            (trf.fromBranchId && trf.fromBranchId !== 'COMMON'
              ? getBranchName(trf.fromBranchId)
              : 'Main Store');
          const toLabel =
            trf.toBranchName ||
            (trf.toBranchId === 'COMMON' ? 'Main Store' : getBranchName(trf.toBranchId));
          list.push({
            id: `trf-${trf.id}`,
            label: 'Verify Stock',
            title: `${trf.quantity} × ${trf.itemName}`,
            meta: `${fromLabel} → ${toLabel}`,
            badgeClass: 'bg-[#D1FAE5] text-[#047857]',
            icon: PackageCheck,
          });
        }
      }
      for (const req of couponTransferRequests) {
        const isVisible =
          req.status === 'Pending' &&
          (role === 'branch_head'
            ? req.branchId === branchHeadBranchId
            : effectiveBranch === 'ALL' || req.branchId === effectiveBranch);
        if (isVisible) {
          list.push({
            id: `cpntrf-${req.id}`,
            label: 'Coupon→Fee',
            title: `${req.studentName} · ${req.feeHeadName}`,
            meta: `${req.couponCode} · ${formatINR(req.amount)} · ${req.branchName}`,
            badgeClass: 'bg-[#EDE9FE] text-[#6D28D9]',
            icon: Ticket,
          });
        }
      }
    }
    return list;
  }, [isOwner, ownerLeaveItems, canSeeRequests, isAdminTier, role, branchHeadBranchId, transactions, students, staff, staffRegularizations, inventoryTransfers, couponTransferRequests, effectiveBranch, getBranchName]);

  const fallbackNotices = useMemo<ShortNoticeItem[]>(() => {
    if (isOwner || items.length > 0) return [];
    const feed: ShortNoticeItem[] = [];
    for (const act of schoolActivities.slice(0, 2)) {
      if (
        act.branchId === 'ALL' ||
        effectiveBranch === 'ALL' ||
        act.branchId === effectiveBranch
      ) {
        feed.push({
          id: `act-${act.id}`,
          label: 'Activity',
          title: act.title,
          meta: act.description,
          badgeClass: 'bg-[#FFE4E8] text-[#BE123C]',
          icon: Camera,
        });
      }
    }
    for (const c of circulars) {
      if (role === 'parent' && (c.audience === 'staff_only' || c.publishedByRole === 'owner')) {
        continue;
      }
      if (
        c.targetBranchId === 'ALL' ||
        effectiveBranch === 'ALL' ||
        c.targetBranchId === effectiveBranch ||
        c.audience === 'staff_only'
      ) {
        feed.push({
          id: `cir-${c.id}`,
          label:
            c.publishedByRole === 'owner'
              ? 'Owner Notice'
              : c.priority === 'Important'
                ? 'Important'
                : 'Notice',
          title: c.title,
          meta: c.body,
          badgeClass:
            c.publishedByRole === 'owner' || c.audience === 'staff_only'
              ? 'bg-[#EDE9FE] text-[#6D28D9]'
              : 'bg-[#EFF6FF] text-[#1D4ED8]',
          icon: Megaphone,
        });
      }
    }
    return feed.slice(0, 4);
  }, [isOwner, items.length, schoolActivities, circulars, effectiveBranch, role]);

  const previewItems = (items.length > 0 ? items : fallbackNotices).slice(0, 4);
  const pendingCount = role === 'parent' ? fallbackNotices.length : items.length;
  const isActive = activeSection === 'notifications';

  const handleMouseEnter = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setHovered(true);
  };

  const handleMouseLeave = () => {
    closeTimerRef.current = window.setTimeout(() => {
      setHovered(false);
    }, 150);
  };

  const handleOpenPage = () => {
    setHovered(false);
    if (isOwner) {
      onNavigate('staff', 'leaves');
      return;
    }
    onNavigate('notifications');
  };

  return (
    <div
      className="relative"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        onClick={handleOpenPage}
        aria-label={isOwner ? 'Staff leave request notifications' : 'Requests and notifications'}
        className={`relative h-9 w-9 rounded-full border inline-flex items-center justify-center transition-all ${
          isActive || (isOwner && activeSection === 'staff' && pendingCount > 0)
            ? 'border-[#BE123C] bg-[#FFF1F3] text-[#BE123C] shadow-xs'
            : 'border-[#EAE6F0] bg-[#FAF9FC] text-slate-600 hover:bg-[#FFF1F3] hover:text-[#BE123C] hover:border-[#FECDD6]'
        }`}
      >
        <Bell className="w-[17px] h-[17px]" />
        {pendingCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#E11D48] text-white text-[10px] font-bold tabular-nums flex items-center justify-center shadow-xs">
            {pendingCount > 9 ? '9+' : pendingCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="hidden sm:block absolute right-0 mt-2 w-80 rounded-2xl bg-white border border-[#EAE6F0] shadow-xl overflow-hidden z-50"
          >
            <div className="px-4 py-2.5 bg-gradient-to-r from-[#FFF5F7] via-[#FAF8FF] to-[#EFFBF6] border-b border-[#EFEBF5] flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">
                {isOwner
                  ? 'Leave Requests'
                  : pendingCount > 0
                    ? 'Pending Requests'
                    : 'Notifications'}
              </span>
              {pendingCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#FFE4E8] text-[#BE123C] text-[10px] font-bold">
                  {pendingCount} pending
                </span>
              )}
            </div>

            {previewItems.length === 0 ? (
              <p className="px-4 py-4 text-xs text-slate-500 text-center">
                {isOwner
                  ? 'No pending leave requests right now.'
                  : 'No pending requests or notices right now.'}
              </p>
            ) : (
              <div className="divide-y divide-[#F2EEF7]">
                {previewItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={handleOpenPage}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-[#FAF8FF] flex items-start gap-2.5 transition-colors"
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${item.badgeClass}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {item.title}
                          </p>
                          <span className="text-[10px] font-bold text-slate-400 shrink-0">
                            {item.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">{item.meta}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={handleOpenPage}
              className="w-full px-4 py-2 bg-[#FAF9FC] border-t border-[#EFEBF5] text-[11px] font-bold text-[#6D28D9] hover:bg-[#F5F3FF] flex items-center justify-between"
            >
              <span>
                {isOwner
                  ? pendingCount > 0
                    ? `Review ${pendingCount} Leave Request${pendingCount === 1 ? '' : 's'}`
                    : 'Open Leave Requests'
                  : items.length > previewItems.length
                    ? `View all ${items.length} requests`
                    : 'Open Requests & Notifications'}
              </span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
