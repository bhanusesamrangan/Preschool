import React, { useState } from 'react';
import { ArrowRight, Building2, CalendarDays, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useERP } from '../../../shared/context/ERPContext';
import { NavSection } from '../../../shared/types/erp';
import {
  EmptyState,
  FieldLabel,
  Modal,
  PageHeader,
  StatusLabel,
  inputClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../../../shared/components/SharedUI';

const SESSION_ACCENTS = [
  'border-t-[#A78BFA]',
  'border-t-[#60A5FA]',
  'border-t-[#34D399]',
  'border-t-[#FBBF24]',
];

export const AcademicSessionsView: React.FC<{
  onNavigate?: (section: NavSection) => void;
}> = ({ onNavigate }) => {
  const {
    academicSessions,
    branches,
    hasRole,
    addAcademicSession,
    activateAcademicSession,
    deleteAcademicSession,
  } = useERP();

  const canManage = hasRole('super_admin') || hasRole('admin');

  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '2027-28',
    startDate: '2027-04-01',
    endDate: '2028-03-31',
    isActive: true,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.startDate || !form.endDate || submitting) return;
    setSubmitting(true);
    try {
      await addAcademicSession({
        name: form.name.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
        isActive: form.isActive,
      });
      setModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleActivate = async (sessionId: string) => {
    setActivatingId(sessionId);
    try {
      await activateAcademicSession(sessionId);
    } finally {
      setActivatingId(null);
    }
  };

  const formatDate = (value: string) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="School Setup"
        title="Academic Sessions"
        subtitle="Create and choose your school year first before adding branches, classes, and staff (Super Admin & Admin only)"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('branches')}
                className={secondaryButtonClassName}
              >
                <span>Next: Branches</span>
                <ArrowRight className="w-4 h-4 text-[#C2410C]" />
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Add Session</span>
              </button>
            )}
          </div>
        }
      />

      {!canManage ? (
        <EmptyState
          title="Restricted to Management"
          description="Only Super Admin and Admin can create or switch academic sessions."
        />
      ) : academicSessions.length === 0 ? (
        <EmptyState
          title="No academic sessions yet"
          description="Create your first school year (for example, 2026-27) to begin setting up branches."
          action={
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className={primaryButtonClassName}
            >
              <Plus className="w-4 h-4" />
              <span>Create First Session</span>
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {academicSessions.map((session, idx) => {
            const linkedBranches = branches.filter(
              (b) => b.academicYear === session.name,
            ).length;
            return (
              <div
                key={session.id}
                className={`luxury-card luxury-card-hover rounded-3xl border-t-[3px] ${SESSION_ACCENTS[idx % SESSION_ACCENTS.length]} p-5 flex flex-col justify-between gap-4`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-9 h-9 rounded-2xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                        <CalendarDays className="w-4 h-4" />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {session.name}
                        </p>
                        <p className="text-xs text-slate-500">School Year</p>
                      </div>
                    </div>
                    <StatusLabel
                      label={session.isActive ? 'Current Active' : 'Inactive'}
                      tone={session.isActive ? 'emerald' : 'slate'}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 bg-[#FAF9FC] rounded-2xl p-3 border border-[#EFEBF5]">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-400">
                        Starts On
                      </p>
                      <p className="text-xs font-semibold text-slate-700 mt-0.5">
                        {formatDate(session.startDate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-slate-400">
                        Ends On
                      </p>
                      <p className="text-xs font-semibold text-slate-700 mt-0.5">
                        {formatDate(session.endDate)}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#C2410C]" />
                    <span>
                      Linked Branches:{' '}
                      <span className="font-semibold text-slate-800">
                        {linkedBranches}
                      </span>
                    </span>
                  </p>
                </div>

                <div className="pt-3 border-t border-[#EFEBF5] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {session.isActive ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
                        <CheckCircle2 className="w-4 h-4" />
                        Active for school setup
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={activatingId === session.id}
                        onClick={() => handleActivate(session.id)}
                        className={secondaryButtonClassName}
                      >
                        {activatingId === session.id ? 'Switching...' : 'Set Active'}
                      </button>
                    )}

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Delete academic session "${session.name}"?`)) {
                            deleteAcademicSession(session.id);
                          }
                        }}
                        aria-label={`Delete ${session.name}`}
                        className="min-h-[38px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('branches')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#BE123C] hover:underline"
                    >
                      <span>Create Branch</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Academic Session"
        subtitle="Example: 2027-28 (April to March)"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <FieldLabel label="Session Name" required />
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. 2027-28"
              className={inputClassName}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Start Date" required />
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="End Date" required />
              <input
                type="date"
                required
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className={inputClassName}
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] cursor-pointer">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="w-4 h-4 rounded accent-[#6D28D9]"
            />
            <span className="text-xs font-medium text-slate-700">
              Make this the active session for new branches
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={primaryButtonClassName}
            >
              {submitting ? 'Saving...' : 'Save Session'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
