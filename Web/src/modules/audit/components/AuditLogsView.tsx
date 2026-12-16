import React, {useMemo, useState} from 'react';
import {FileSearch, Lock, Search} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {formatTimestamp12} from '../../../shared/utils/formatters';
import {
  BadgeTone,
  EmptyState,
  inputClassName,
  PageHeader,
  PastelSelect,
  StatusLabel,
} from '../../../shared/components/SharedUI';

function getRoleBadgeTone(actorRole: string): BadgeTone {
  switch (actorRole) {
    case 'Super Admin':
      return 'rose';
    case 'Admin':
    case 'Principal':
    case 'Vice Principal':
      return 'sky';
    case 'Branch Head':
    case 'Branch Head & Class Teacher':
      return 'peach';
    case 'Class Teacher':
      return 'emerald';
    default:
      return 'slate';
  }
}

export const AuditLogsView: React.FC = () => {
  const {role, auditLogs} = useERP();
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('ALL');

  const modules = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.module))),
    [auditLogs],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (moduleFilter !== 'ALL' && l.module !== moduleFilter) return false;
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.branchName.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, search, moduleFilter]);

  return (
    <div>
      <PageHeader
        eyebrow="Activity Record"
        title="Activity History"
        subtitle={
          role === 'branch_head'
            ? 'Branch activity across fees, leave approvals, receipts, and expenses'
            : 'Activity log across branches, fees, approvals, and expenses'
        }
        actions={
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6D28D9] px-3.5 py-2 rounded-full bg-[#F5F3FF] border border-[#DDD6FE]">
            <Lock className="w-3.5 h-3.5" />
            <span>Safe &amp; Uneditable Record</span>
          </span>
        }
      />

      <div className="luxury-card rounded-3xl p-4 mb-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-[#6D28D9] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search activity, person name, branch, or details..."
            className={`${inputClassName} pl-10`}
          />
        </div>
        <PastelSelect
          ariaLabel="Filter activity by section"
          value={moduleFilter}
          onChange={setModuleFilter}
          options={[
            {value: 'ALL', label: 'All Sections'},
            ...modules.map((m) => ({value: m, label: m})),
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={FileSearch}
          title="No matching activity found"
          description="Important changes across branches are saved here automatically."
        />
      ) : (
        <>
          <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                  <th className="py-3.5 px-5">Date &amp; Time</th>
                  <th className="py-3.5 px-4">Action &amp; Section</th>
                  <th className="py-3.5 px-4">Done By</th>
                  <th className="py-3.5 px-4">Branch</th>
                  <th className="py-3.5 px-5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEF7] text-sm">
                {filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAF8FF]">
                    <td className="py-3.5 px-5 text-xs font-medium text-slate-500 whitespace-nowrap">
                      {formatTimestamp12(log.timestamp)}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-slate-900">{log.action}</p>
                      <p className="text-xs text-slate-500">{log.module}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-slate-900 font-semibold">{log.actorName}</p>
                      <div className="mt-0.5">
                        <StatusLabel
                          label={log.actorRole}
                          tone={getRoleBadgeTone(log.actorRole)}
                        />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {log.branchName}
                    </td>
                    <td className="py-3.5 px-5 text-xs text-slate-700 max-w-md">{log.details}</td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          </div>

          <div className="md:hidden space-y-3">
            {filtered.map((log) => (
              <div
                key={log.id}
                className="luxury-card luxury-card-hover rounded-3xl p-4 space-y-2.5 border-t-[3px] border-t-[#DDD6FE]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">{log.action}</p>
                    <p className="text-xs text-slate-500">
                      {log.module} · {log.branchName}
                    </p>
                  </div>
                  <StatusLabel label={log.actorRole} tone={getRoleBadgeTone(log.actorRole)} />
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{log.details}</p>
                <p className="text-xs text-slate-400 pt-1 border-t border-[#F4F0F9]">
                  {log.actorName} · {formatTimestamp12(log.timestamp)}
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
