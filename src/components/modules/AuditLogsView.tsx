import React, {useMemo, useState} from 'react';
import {Lock, Search} from 'lucide-react';
import {useERP} from '../../context/ERPContext';
import {EmptyState, inputClassName, PageHeader, selectClassName, StatusLabel} from '../ui/SharedUI';

export const AuditLogsView: React.FC = () => {
  const {auditLogs} = useERP();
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
        title="Immutable Audit Logs"
        subtitle="Super Admin governance ledger — read-only record of fee edits, discounts, receipt cancellations, and expense actions"
        actions={
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200">
            <Lock className="w-3.5 h-3.5 text-slate-500" />
            <span>Append-Only · Cannot Be Deleted</span>
          </span>
        }
      />

      <div className="rounded-2xl bg-white border border-slate-200 p-4 mb-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action, user, branch, or details..."
            className={`${inputClassName} pl-10`}
          />
        </div>
        <select
          aria-label="Filter audit logs by module"
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          className={selectClassName}
        >
          <option value="ALL">All Modules</option>
          {modules.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No audit events match your search"
          description="Sensitive actions across all branches are logged automatically."
        />
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Timestamp</th>
                  <th className="py-3 px-4">Action &amp; Module</th>
                  <th className="py-3 px-4">User &amp; Role</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-900">{log.action}</p>
                      <p className="text-xs text-slate-500">{log.module}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-slate-900">{log.actorName}</p>
                      <div className="mt-0.5">
                        <StatusLabel
                          label={log.actorRole}
                          tone={log.actorRole === 'Super Admin' ? 'teal' : 'slate'}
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

          <div className="md:hidden divide-y divide-slate-100">
            {filtered.map((log) => (
              <div key={log.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{log.action}</p>
                    <p className="text-xs text-slate-500">
                      {log.module} · {log.branchName}
                    </p>
                  </div>
                  <StatusLabel
                    label={log.actorRole}
                    tone={log.actorRole === 'Super Admin' ? 'teal' : 'slate'}
                  />
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{log.details}</p>
                <p className="text-xs font-mono text-slate-400">
                  {log.actorName} · {log.timestamp}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
