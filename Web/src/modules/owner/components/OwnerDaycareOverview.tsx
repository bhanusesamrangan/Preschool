import React, {useMemo} from 'react';
import {
  Baby,
  Building2,
  CalendarCheck2,
  Clock,
  ReceiptIndianRupee,
  Wallet,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  computeDaycareHourlyChargeSnapshot,
  formatINR,
  formatShortDate,
  formatTime12,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {
  EmptyState,
  getToneForStatus,
  KpiCard,
  PageHeader,
  StatusLabel,
} from '../../../shared/components/SharedUI';

export const OwnerDaycareOverview: React.FC = () => {
  const {
    selectedBranchId,
    branches,
    daycareChildren,
    daycarePayments,
    daycareAttendance,
    getBranchName,
  } = useERP();

  const daycareBranches = useMemo(
    () =>
      branches.filter(
        (b) => b.daycareAvailable && (selectedBranchId === 'ALL' || b.id === selectedBranchId),
      ),
    [branches, selectedBranchId],
  );

  const scopedChildren = useMemo(
    () =>
      daycareChildren.filter(
        (c) => selectedBranchId === 'ALL' || c.branchId === selectedBranchId,
      ),
    [daycareChildren, selectedBranchId],
  );

  const activeChildren = useMemo(
    () => scopedChildren.filter((c) => c.status === 'Active'),
    [scopedChildren],
  );

  const scopedPayments = useMemo(
    () =>
      daycarePayments.filter(
        (p) => selectedBranchId === 'ALL' || p.branchId === selectedBranchId,
      ),
    [daycarePayments, selectedBranchId],
  );

  const todayLogs = useMemo(
    () =>
      daycareAttendance.filter(
        (a) =>
          a.date === TODAY_ISO &&
          (selectedBranchId === 'ALL' || a.branchId === selectedBranchId),
      ),
    [daycareAttendance, selectedBranchId],
  );

  const financeSummary = useMemo(() => {
    let billed = 0;
    let collected = 0;
    let pending = 0;
    let monthlyCount = 0;
    let hourlyCount = 0;

    for (const child of activeChildren) {
      if (child.billingType === 'hourly') {
        hourlyCount += 1;
        const snap = computeDaycareHourlyChargeSnapshot(child, daycareAttendance);
        billed += snap.chargedTillNow;
        collected += child.paidAmount;
        pending += snap.balanceTillNow;
      } else {
        monthlyCount += 1;
        billed += child.totalBilled;
        collected += child.paidAmount;
        pending += Math.max(0, child.totalBilled - child.paidAmount);
      }
    }

    return {billed, collected, pending, monthlyCount, hourlyCount};
  }, [activeChildren, daycareAttendance]);

  const presentToday = todayLogs.filter((l) => l.status === 'Present').length;
  const checkedInNow = todayLogs.filter(
    (l) => l.status === 'Present' && l.inTime && !l.outTime,
  ).length;
  const absentToday = todayLogs.filter((l) => l.status === 'Absent').length;
  const totalCollectedPayments = scopedPayments.reduce((s, p) => s + p.amount, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Owner Overview · Read-Only"
        title="Daycare Overview Dashboard"
        subtitle={`${getBranchName(selectedBranchId)} · Live snapshot of daycare enrollment, attendance, and billing · ${formatShortDate(TODAY_ISO)}`}
      />

      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <KpiCard
          tone="peach"
          icon={Baby}
          label="Active Daycare Children"
          value={activeChildren.length}
          subtitle={`${financeSummary.monthlyCount} Monthly · ${financeSummary.hourlyCount} Hourly`}
        />
        <KpiCard
          tone="emerald"
          icon={CalendarCheck2}
          label="Present Today"
          value={presentToday}
          subtitle={`${checkedInNow} currently checked in · ${absentToday} absent`}
        />
        <KpiCard
          tone="sky"
          icon={ReceiptIndianRupee}
          label="Fees Collected"
          value={formatINR(totalCollectedPayments || financeSummary.collected)}
          subtitle={`${scopedPayments.length} payment receipt(s)`}
        />
        <KpiCard
          tone={financeSummary.pending > 0 ? 'amber' : 'emerald'}
          icon={Wallet}
          label="Pending Daycare Dues"
          value={formatINR(financeSummary.pending)}
          subtitle={`Total billed: ${formatINR(financeSummary.billed)}`}
        />
      </div>

      {/* Branch-wise Daycare Summary */}
      <div className="luxury-card rounded-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EFEBF5] pastel-table-head flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-[#FFE8D9] text-[#C2410C] flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Branch-Wise Daycare Summary</h2>
            <p className="text-xs text-slate-500">
              Enrollment, attendance today, fees collected, and pending dues per daycare campus
            </p>
          </div>
        </div>

        {daycareBranches.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Baby}
              title="No daycare-enabled branches"
              description="Enable daycare on a branch in setup to view its overview metrics here."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFEBF5] text-xs font-bold text-slate-500 bg-[#FAF9FC]">
                  <th className="py-3 px-5">Branch</th>
                  <th className="py-3 px-4 text-right">Active Kids</th>
                  <th className="py-3 px-4 text-right">Present Today</th>
                  <th className="py-3 px-4 text-right">Collected</th>
                  <th className="py-3 px-5 text-right">Pending Dues</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEF7] text-sm">
                {daycareBranches.map((br) => {
                  const brKids = activeChildren.filter((c) => c.branchId === br.id);
                  const brPresent = todayLogs.filter(
                    (l) => l.branchId === br.id && l.status === 'Present',
                  ).length;
                  const brCollected = scopedPayments
                    .filter((p) => p.branchId === br.id)
                    .reduce((s, p) => s + p.amount, 0);
                  const brPending = brKids.reduce((sum, c) => {
                    if (c.billingType === 'hourly') {
                      return sum + computeDaycareHourlyChargeSnapshot(c, daycareAttendance).balanceTillNow;
                    }
                    return sum + Math.max(0, c.totalBilled - c.paidAmount);
                  }, 0);
                  return (
                    <tr key={br.id} className="hover:bg-[#FAF8FF]">
                      <td className="py-3.5 px-5">
                        <p className="font-bold text-slate-900">{br.name}</p>
                        <p className="text-xs text-slate-500">{br.code}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums font-semibold text-slate-800">
                        {brKids.length}
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums font-semibold text-[#047857]">
                        {brPresent}
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums font-bold text-[#1D4ED8]">
                        {formatINR(brCollected)}
                      </td>
                      <td className="py-3.5 px-5 text-right tabular-nums font-semibold text-[#B45309]">
                        {formatINR(brPending)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bottom Split: Today's Check-In Snapshot & Recent Payments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FAF9FC] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#047857]" />
              <h2 className="text-sm font-bold text-slate-900">Today&apos;s Attendance Activity</h2>
            </div>
            <span className="text-xs font-medium text-slate-500">{formatShortDate(TODAY_ISO)}</span>
          </div>
          {todayLogs.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">
              No daycare attendance logs recorded for today yet.
            </p>
          ) : (
            <div className="divide-y divide-[#F2EEF7]">
              {todayLogs.slice(0, 8).map((log) => {
                const child = daycareChildren.find((c) => c.id === log.childId);
                return (
                  <div
                    key={log.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {child?.childName || 'Daycare Child'}
                      </p>
                      <p className="text-slate-500">
                        {getBranchName(log.branchId)}
                        {log.inTime ? ` · In ${formatTime12(log.inTime)}` : ''}
                        {log.outTime ? ` · Out ${formatTime12(log.outTime)}` : ''}
                      </p>
                    </div>
                    <StatusLabel label={log.status} tone={getToneForStatus(log.status)} />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="luxury-card rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EFEBF5] bg-[#FAF9FC] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ReceiptIndianRupee className="w-4 h-4 text-[#1D4ED8]" />
              <h2 className="text-sm font-bold text-slate-900">Recent Daycare Payments</h2>
            </div>
            <span className="text-xs font-medium text-slate-500">
              Last {Math.min(8, scopedPayments.length)}
            </span>
          </div>
          {scopedPayments.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">
              No daycare payments recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-[#F2EEF7]">
              {scopedPayments.slice(0, 8).map((p) => {
                const child = daycareChildren.find((c) => c.id === p.childId);
                return (
                  <div
                    key={p.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {child?.childName || 'Daycare Child'} · {p.receiptNo}
                      </p>
                      <p className="text-slate-500">
                        {getBranchName(p.branchId)} · {p.paymentMode} · {formatShortDate(p.date)}
                      </p>
                    </div>
                    <span className="tabular-nums font-bold text-[#047857] shrink-0">
                      {formatINR(p.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
