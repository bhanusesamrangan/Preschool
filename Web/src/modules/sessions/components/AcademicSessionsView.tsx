import React, { useState } from 'react';
import { ArrowRight, Building2, CalendarDays, CheckCircle2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useERP } from '../../../shared/context/ERPContext';
import { AcademicSession, NavSection } from '../../../shared/types/erp';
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
    updateAcademicSession,
    activateAcademicSession,
    deleteAcademicSession,
  } = useERP();

  const canManage = hasRole('super_admin') || hasRole('admin');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<AcademicSession | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '2027-28',
    startDate: '2027-04-01',
    endDate: '2028-03-31',
    isActive: true,
  });

  const openCreateModal = () => {
    setEditingSession(null);
    setForm({
      name: '2027-28',
      startDate: '2027-04-01',
      endDate: '2028-03-31',
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (session: AcademicSession) => {
    setEditingSession(session);
    setForm({
      name: session.name,
      startDate: session.startDate,
      endDate: session.endDate,
      isActive: session.isActive,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.startDate || !form.endDate || submitting) return;
    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
        isActive: form.isActive,
      };
      if (editingSession) {
        await updateAcademicSession(editingSession.id, payload);
      } else {
        await addAcademicSession(payload);
      }
      setModalOpen(false);
      setEditingSession(null);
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
                onClick={openCreateModal}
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
              onClick={openCreateModal}
              className={primaryButtonClassName}
            >
              <Plus className="w-4 h-4" />
              <span>Create First Session</span>
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {academicSessions.map((session, idx) => {
            const linkedBranches = branches.filter(
              (b) => b.academicYear === session.name,
            ).length;
            return (
              <div
                key={session.id}
                className={`luxury-card luxury-card-hover rounded-3xl border-t-[3px] ${SESSION_ACCENTS[idx % SESSION_ACCENTS.length]} p-5 flex flex-col justify-between gap-4 transition-all`}
              >
                <div className="space-y-3.5">
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-full bg-[#EDE9FE] border border-[#DDD6FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                        <CalendarDays className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-slate-900 truncate">
                          {session.name}
                        </h3>
                        <p className="text-xs text-slate-500 font-medium truncate">
                          {formatDate(session.startDate)} – {formatDate(session.endDate)}
                        </p>
                      </div>
                    </div>
                    <StatusLabel
                      label={session.isActive ? 'Active' : 'Inactive'}
                      tone={session.isActive ? 'emerald' : 'slate'}
                    />
                  </div>

                  {/* Clean Metadata Line */}
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#C2410C]" />
                      <span>
                        <strong className="text-slate-900">{linkedBranches}</strong>{' '}
                        {linkedBranches === 1 ? 'branch' : 'branches'} linked
                      </span>
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">
                      {session.isActive ? 'Default School Year' : 'Standby Year'}
                    </span>
                  </div>
                </div>

                {/* Quiet Balanced Footer */}
                <div className="pt-3 border-t border-[#F2EEF7] flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    {session.isActive ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#047857]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Active Year</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={activatingId === session.id}
                        onClick={() => handleActivate(session.id)}
                        className="min-h-[32px] px-3 py-1 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9] font-semibold hover:bg-[#EDE9FE] transition-colors"
                      >
                        {activatingId === session.id ? 'Switching...' : 'Set Active'}
                      </button>
                    )}
                  </div>

                  <div className="inline-flex items-center gap-1.5">
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(session)}
                          aria-label={`Edit ${session.name}`}
                          className="h-7 w-7 rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] text-[#6D28D9] hover:bg-[#EDE9FE] inline-flex items-center justify-center transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete academic session "${session.name}"?`)) {
                              deleteAcademicSession(session.id);
                            }
                          }}
                          aria-label={`Delete ${session.name}`}
                          className="h-7 w-7 rounded-xl border border-[#EFEBF5] bg-white text-slate-400 hover:border-[#FECDD6] hover:bg-[#FFF1F3] hover:text-[#BE123C] inline-flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('branches')}
                        className="ml-1 inline-flex items-center gap-1 font-semibold text-[#C2410C] hover:text-[#9A3412]"
                      >
                        <span>Branches</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingSession(null);
        }}
        title={editingSession ? `Edit Academic Session · ${editingSession.name}` : 'Add Academic Session'}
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
              onClick={() => {
                setModalOpen(false);
                setEditingSession(null);
              }}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={primaryButtonClassName}
            >
              {submitting ? 'Saving...' : editingSession ? 'Save Changes' : 'Save Session'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
