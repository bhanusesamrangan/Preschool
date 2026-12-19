import React, { useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  FileCheck2,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useERP } from '../../../shared/context/ERPContext';
import { StudentDocumentRequirement } from '../../../shared/types/erp';
import {
  EmptyState,
  FieldLabel,
  inputClassName,
  KpiCard,
  Modal,
  PageHeader,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

export const DocumentSetupView: React.FC = () => {
  const {
    documentRequirements,
    createDocumentRequirement,
    updateDocumentRequirement,
    deleteDocumentRequirement,
  } = useERP();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingReq, setEditingReq] = useState<StudentDocumentRequirement | null>(null);
  const [fName, setFName] = useState('');
  const [fDesc, setFDesc] = useState('');
  const [fMandatory, setFMandatory] = useState(true);
  const [fActive, setFActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mandatoryActive = documentRequirements.filter((r) => r.isActive && r.isMandatory).length;
  const optionalActive = documentRequirements.filter((r) => r.isActive && !r.isMandatory).length;
  const hiddenCount = documentRequirements.filter((r) => !r.isActive).length;

  const openAdd = () => {
    setEditingReq(null);
    setFName('');
    setFDesc('');
    setFMandatory(true);
    setFActive(true);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEdit = (req: StudentDocumentRequirement) => {
    setEditingReq(req);
    setFName(req.name);
    setFDesc(req.description);
    setFMandatory(req.isMandatory);
    setFActive(req.isActive);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = fName.trim();
    if (!clean || saving) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      if (editingReq) {
        await updateDocumentRequirement(editingReq.id, {
          name: clean,
          description: fDesc.trim(),
          isMandatory: fMandatory,
          isActive: fActive,
        });
      } else {
        await createDocumentRequirement({
          name: clean,
          description: fDesc.trim(),
          isMandatory: fMandatory,
          isActive: fActive,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save document requirement.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleMandatory = async (req: StudentDocumentRequirement) => {
    if (busyId) return;
    setErrorMsg(null);
    setBusyId(req.id);
    try {
      await updateDocumentRequirement(req.id, { isMandatory: !req.isMandatory });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update requirement.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (req: StudentDocumentRequirement) => {
    if (busyId) return;
    setErrorMsg(null);
    setBusyId(req.id);
    try {
      await updateDocumentRequirement(req.id, { isActive: !req.isActive });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update visibility.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (req: StudentDocumentRequirement) => {
    if (busyId) return;
    if (
      !window.confirm(
        `Delete document requirement "${req.name}"? Any student files uploaded under this category will also be removed.`,
      )
    ) {
      return;
    }
    setErrorMsg(null);
    setBusyId(req.id);
    try {
      await deleteDocumentRequirement(req.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete requirement.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="School Setup"
        title="Student Documents"
        subtitle="Configure required vs optional documents that Parents upload in Student Profile"
        actions={
          <button type="button" onClick={openAdd} className={primaryButtonClassName}>
            <Plus className="w-4 h-4" />
            <span>Add Document Requirement</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <KpiCard
          size="xs"
          tone="rose"
          icon={ShieldAlert}
          label="Mandatory Docs"
          value={String(mandatoryActive)}
          subtitle="Required from parents"
        />
        <KpiCard
          size="xs"
          tone="sky"
          icon={FileCheck2}
          label="Optional Docs"
          value={String(optionalActive)}
          subtitle="Optional parent upload"
        />
        <KpiCard
          size="xs"
          tone="lavender"
          icon={CheckCircle2}
          label="Total Configured"
          value={String(documentRequirements.length)}
          subtitle={hiddenCount > 0 ? `${hiddenCount} hidden` : 'All visible to parents'}
        />
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-3 text-xs font-medium text-[#BE123C]">
          {errorMsg}
        </div>
      )}

      {documentRequirements.length === 0 ? (
        <div className="luxury-card rounded-3xl p-8">
          <EmptyState
            icon={FileCheck2}
            title="No document requirements configured yet"
            description="Add document categories like Birth Certificate or ID Proof and mark whether they are mandatory."
            action={
              <button type="button" onClick={openAdd} className={primaryButtonClassName}>
                <Plus className="w-4 h-4" />
                <span>Add First Document</span>
              </button>
            }
          />
        </div>
      ) : (
        <div className="luxury-card rounded-3xl border border-[#EAE6F0] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                  <th className="py-3 px-5">Document Name &amp; Instructions</th>
                  <th className="py-3 px-4">Requirement</th>
                  <th className="py-3 px-4">Visibility</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEF7] text-sm">
                {documentRequirements.map((req) => {
                  const isBusy = busyId === req.id;
                  return (
                    <tr key={req.id} className="hover:bg-[#FAF8FF]/70 transition-colors">
                      <td className="py-3 px-5">
                        <p
                          className={`font-bold ${
                            req.isActive ? 'text-slate-900' : 'text-slate-400 line-through'
                          }`}
                        >
                          {req.name}
                        </p>
                        {req.description && (
                          <p className="text-xs text-slate-500 mt-0.5">{req.description}</p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel
                          label={req.isMandatory ? 'Mandatory' : 'Optional'}
                          tone={req.isMandatory ? 'rose' : 'sky'}
                        />
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel
                          label={req.isActive ? 'Visible to Parents' : 'Hidden'}
                          tone={req.isActive ? 'emerald' : 'slate'}
                        />
                      </td>
                      <td className="py-3 px-5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleMandatory(req)}
                            className={`min-h-[32px] px-2.5 py-1 rounded-xl border text-xs font-semibold transition-colors ${
                              req.isMandatory
                                ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]'
                                : 'border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]'
                            }`}
                          >
                            {req.isMandatory ? 'Make Optional' : 'Mark Mandatory'}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleActive(req)}
                            className={`min-h-[32px] px-2.5 py-1 rounded-xl border text-xs font-semibold ${
                              req.isActive
                                ? 'border-[#E5E0EE] bg-white text-slate-600 hover:bg-slate-50'
                                : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                            }`}
                          >
                            {req.isActive ? 'Hide' : 'Show'}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openEdit(req)}
                            aria-label={`Edit ${req.name}`}
                            className="min-h-[32px] px-2.5 py-1 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-xs font-semibold text-[#5B21B6] hover:bg-[#EDE9FE] inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(req)}
                            aria-label={`Delete ${req.name}`}
                            className="min-h-[32px] w-8 inline-flex items-center justify-center rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingReq ? 'Edit Document Requirement' : 'Add Document Requirement'}
        subtitle="Set whether this student document is Mandatory or Optional for parents"
      >
        <form onSubmit={handleSaveModal} className="space-y-4">
          <div>
            <FieldLabel label="Document Name" required />
            <input
              required
              value={fName}
              onChange={(e) => setFName(e.target.value)}
              placeholder="e.g. Birth Certificate, Parent ID Proof"
              className={inputClassName}
            />
          </div>

          <div>
            <FieldLabel label="Instructions for Parents" />
            <input
              value={fDesc}
              onChange={(e) => setFDesc(e.target.value)}
              placeholder="e.g. Upload clear front & back scan (PDF or JPG)"
              className={inputClassName}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel label="Requirement Type" />
              <div className="grid grid-cols-2 gap-2">
                {[true, false].map((isMand) => (
                  <button
                    key={String(isMand)}
                    type="button"
                    onClick={() => setFMandatory(isMand)}
                    className={`min-h-[40px] rounded-2xl border text-xs font-semibold transition-all ${
                      fMandatory === isMand
                        ? isMand
                          ? 'bg-[#FFF1F3] border-[#FECDD6] text-[#BE123C]'
                          : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                        : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600'
                    }`}
                  >
                    {isMand ? 'Mandatory' : 'Optional'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <FieldLabel label="Visibility" />
              <div className="grid grid-cols-2 gap-2">
                {[true, false].map((act) => (
                  <button
                    key={String(act)}
                    type="button"
                    onClick={() => setFActive(act)}
                    className={`min-h-[40px] rounded-2xl border text-xs font-semibold transition-all ${
                      fActive === act
                        ? act
                          ? 'bg-[#D1FAE5] border-[#6EE7B7] text-[#047857]'
                          : 'bg-slate-200 border-slate-300 text-slate-700'
                        : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600'
                    }`}
                  >
                    {act ? 'Visible' : 'Hidden'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className={primaryButtonClassName}>
              {saving ? 'Saving...' : editingReq ? 'Save Document' : 'Create Document'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
