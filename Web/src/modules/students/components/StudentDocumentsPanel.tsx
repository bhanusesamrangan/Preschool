import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { resolveStorageUrl } from '../../../shared/api/client';
import { useERP } from '../../../shared/context/ERPContext';
import { readStudentDocumentDataUrl } from '../../../shared/utils/media';
import { formatShortDate } from '../../../shared/utils/formatters';
import { StatusLabel } from '../../../shared/components/SharedUI';

interface StudentDocumentsPanelProps {
  studentId: string;
  studentName: string;
  canUpload: boolean;
  canDelete: boolean;
  layout?: 'grid' | 'vertical';
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const StudentDocumentsPanel: React.FC<StudentDocumentsPanelProps> = ({
  studentId,
  studentName,
  canUpload,
  canDelete,
  layout = 'grid',
}) => {
  const isVertical = layout === 'vertical';
  const {
    documentRequirements,
    studentDocuments,
    uploadStudentDocument,
    deleteStudentDocument,
  } = useERP();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const targetReqIdRef = useRef<string | null>(null);
  const [busyReqId, setBusyReqId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeRequirements = useMemo(
    () =>
      documentRequirements
        .filter((r) => r.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [documentRequirements],
  );

  const docsByReqId = useMemo(() => {
    const map = new Map<string, (typeof studentDocuments)[number]>();
    for (const d of studentDocuments) {
      if (d.studentId === studentId) {
        map.set(d.requirementId, d);
      }
    }
    return map;
  }, [studentDocuments, studentId]);

  const mandatoryReqs = activeRequirements.filter((r) => r.isMandatory);
  const uploadedMandatoryCount = mandatoryReqs.filter((r) => docsByReqId.has(r.id)).length;
  const uploadedTotalCount = activeRequirements.filter((r) => docsByReqId.has(r.id)).length;
  const allMandatoryComplete =
    mandatoryReqs.length === 0 || uploadedMandatoryCount >= mandatoryReqs.length;

  const triggerUpload = (requirementId: string) => {
    if (!canUpload || busyReqId) return;
    setErrorMsg(null);
    targetReqIdRef.current = requirementId;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const reqId = targetReqIdRef.current;
    if (!file || !reqId) return;

    setErrorMsg(null);
    setBusyReqId(reqId);
    try {
      const prepared = await readStudentDocumentDataUrl(file);
      await uploadStudentDocument({
        studentId,
        requirementId: reqId,
        fileName: prepared.fileName,
        dataUrl: prepared.dataUrl,
        mimeType: prepared.mimeType,
        fileSize: prepared.fileSize,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload document.');
    } finally {
      setBusyReqId(null);
      targetReqIdRef.current = null;
    }
  };

  const handleDelete = async (reqId: string, docId: string, docName: string) => {
    if (!canDelete || busyReqId) return;
    if (!window.confirm(`Remove uploaded file "${docName}" for ${studentName}?`)) return;
    setErrorMsg(null);
    setBusyReqId(reqId);
    try {
      await deleteStudentDocument(studentId, docId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove document.');
    } finally {
      setBusyReqId(null);
    }
  };

  return (
    <div className="luxury-card rounded-3xl border border-[#EAE6F0] border-t-[3px] border-t-[#8B5CF6] bg-white overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,application/pdf,image/jpeg,image/png"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className={isVertical ? 'px-4 py-3 border-b border-[#EFEBF5] bg-[#FAF9FC] space-y-2' : 'px-4 sm:px-5 py-3.5 border-b border-[#EFEBF5] bg-[#FAF9FC] flex flex-wrap items-center justify-between gap-2.5'}>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">Student Documents</h3>
            <StatusLabel
              label={
                allMandatoryComplete
                  ? `All ${mandatoryReqs.length} Mandatory Complete`
                  : `${uploadedMandatoryCount}/${mandatoryReqs.length} Mandatory`
              }
              tone={allMandatoryComplete ? 'emerald' : 'amber'}
            />
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              ({uploadedTotalCount}/{activeRequirements.length})
            </span>
          </div>
          <p className="text-[11.5px] text-slate-500 mt-0.5">
            {canUpload
              ? 'PDF, JPG, PNG, or Word (Max 7 MB).'
              : 'Uploaded by parent or administrator.'}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="mx-4 mt-3 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
          {errorMsg}
        </div>
      )}

      <div className={isVertical ? 'p-3.5' : 'p-4 sm:p-5'}>
        {activeRequirements.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-4">
            No active document requirements configured by school administration yet.
          </p>
        ) : (
          <div className={isVertical ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-1 md:grid-cols-2 gap-3'}>
            {activeRequirements.map((req) => {
              const doc = docsByReqId.get(req.id);
              const isBusy = busyReqId === req.id;
              const fileHref = doc ? resolveStorageUrl(doc.fileUrl) : '';

              return (
                <div
                  key={req.id}
                  className={`rounded-2xl border ${isVertical ? 'p-3 gap-2' : 'p-3.5 gap-3'} flex flex-col justify-between transition-colors ${
                    doc
                      ? 'border-[#A7F3D0] bg-[#ECFDF5]/35'
                      : req.isMandatory
                        ? 'border-[#FECDD6] bg-[#FFF8F9]'
                        : 'border-[#EAE6F0] bg-[#FAF9FC]/70'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <FileText
                          className={`w-4 h-4 shrink-0 ${
                            doc
                              ? 'text-[#047857]'
                              : req.isMandatory
                                ? 'text-[#BE123C]'
                                : 'text-[#6D28D9]'
                          }`}
                        />
                        <p className="text-xs sm:text-sm font-bold text-slate-900">{req.name}</p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <StatusLabel
                          label={req.isMandatory ? 'Mandatory' : 'Optional'}
                          tone={req.isMandatory ? 'rose' : 'sky'}
                        />
                        {doc ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#D1FAE5] px-2 py-0.5 text-[10px] font-bold text-[#047857]">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Uploaded</span>
                          </span>
                        ) : req.isMandatory ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FFE4E8] px-2 py-0.5 text-[10px] font-bold text-[#BE123C]">
                            <ShieldAlert className="w-3 h-3" />
                            <span>Pending</span>
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {req.description && (
                      <p className="text-[11px] text-slate-500 leading-snug">{req.description}</p>
                    )}
                  </div>

                  {doc ? (
                    <div className="space-y-2 pt-2 border-t border-[#D1FAE5]">
                      <div className="text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-1">
                        <span className="font-semibold text-slate-800 truncate max-w-[230px]">
                          {doc.fileName}
                          {doc.fileSize > 0 ? ` (${formatFileSize(doc.fileSize)})` : ''}
                        </span>
                        <span className="text-[10.5px] text-slate-500">
                          {formatShortDate(doc.uploadedAt.slice(0, 10))} · by {doc.uploadedBy}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href={fileHref}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[30px] px-2.5 py-1 rounded-xl border border-[#BFDBFE] bg-white text-[11px] font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>View</span>
                        </a>

                        <a
                          href={fileHref}
                          download={doc.fileName}
                          className="min-h-[30px] px-2.5 py-1 rounded-xl border border-[#A7F3D0] bg-white text-[11px] font-semibold text-[#047857] hover:bg-[#ECFDF5] inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>Download</span>
                        </a>

                        {canUpload && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => triggerUpload(req.id)}
                            className="min-h-[30px] px-2.5 py-1 rounded-xl border border-[#DDD6FE] bg-white text-[11px] font-semibold text-[#5B21B6] hover:bg-[#F5F3FF] inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3 h-3 ${isBusy ? 'animate-spin' : ''}`} />
                            <span>{isBusy ? 'Uploading...' : 'Replace'}</span>
                          </button>
                        )}

                        {canDelete && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(req.id, doc.id, doc.fileName)}
                            aria-label={`Remove ${req.name}`}
                            className="min-h-[30px] px-2 py-1 rounded-xl border border-[#FECDD6] bg-white text-[11px] font-semibold text-[#BE123C] hover:bg-[#FFF1F3] inline-flex items-center gap-1 ml-auto disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="pt-2 border-t border-dashed border-[#E5E0EE] flex items-center justify-between gap-2">
                      {canUpload ? (
                        <>
                          <span className="text-[11px] font-medium text-slate-500">
                            {req.isMandatory ? 'Upload required document' : 'Optional upload'}
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => triggerUpload(req.id)}
                            className="min-h-[32px] px-3 py-1 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white text-xs font-semibold shadow-2xs hover:opacity-95 inline-flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>{isBusy ? 'Uploading...' : 'Upload File'}</span>
                          </button>
                        </>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">
                          Not uploaded yet by parent
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
