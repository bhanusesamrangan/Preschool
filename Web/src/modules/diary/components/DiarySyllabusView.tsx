import React, {useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  BookOpenCheck,
  CalendarDays,
  ChevronRight,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  ImagePlus,
  Link2,
  Paperclip,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {resolveStorageUrl, uploadStorageFile} from '../../../shared/api/client';
import {useERP} from '../../../shared/context/ERPContext';
import {
  CLASS_NAMES,
  ClassName,
  DiaryEntry,
  DIVISION_NAMES,
  DivisionName,
  StudyNoteAttachment,
} from '../../../shared/types/erp';
import {
  formatShortDate,
  getDistinctClasses,
  getInitials,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {
  readCompressedImageDataUrl,
  readStudentDocumentDataUrl,
} from '../../../shared/utils/media';
import {
  EmptyState,
  FieldLabel,
  inputClassName,
  Modal,
  PageHeader,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../../../shared/components/SharedUI';

const MAX_ATTACHMENTS = 5;

interface NotePalette {
  card: string;
  bar: string;
  iconBg: string;
  avatar: string;
  pill: string;
}

const NOTE_PALETTES: NotePalette[] = [
  {
    card: 'border-[#FECDD6] bg-gradient-to-br from-[#FFF8FA] via-white to-white',
    bar: 'from-[#FB7185] to-[#F43F5E]',
    iconBg: 'bg-[#FFE4E8] text-[#BE123C]',
    avatar: 'bg-[#FFE4E8] text-[#BE123C] border-[#FECDD6]',
    pill: 'bg-[#FFF1F3] text-[#9F1239] border-[#FECDD6]',
  },
  {
    card: 'border-[#DDD6FE] bg-gradient-to-br from-[#FAF8FF] via-white to-white',
    bar: 'from-[#A78BFA] to-[#7C3AED]',
    iconBg: 'bg-[#EDE9FE] text-[#6D28D9]',
    avatar: 'bg-[#EDE9FE] text-[#6D28D9] border-[#DDD6FE]',
    pill: 'bg-[#F5F3FF] text-[#5B21B6] border-[#DDD6FE]',
  },
  {
    card: 'border-[#A7F3D0] bg-gradient-to-br from-[#F3FDF8] via-white to-white',
    bar: 'from-[#34D399] to-[#059669]',
    iconBg: 'bg-[#D1FAE5] text-[#047857]',
    avatar: 'bg-[#D1FAE5] text-[#047857] border-[#A7F3D0]',
    pill: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  },
  {
    card: 'border-[#BFDBFE] bg-gradient-to-br from-[#F4F9FF] via-white to-white',
    bar: 'from-[#60A5FA] to-[#2563EB]',
    iconBg: 'bg-[#DBEAFE] text-[#1D4ED8]',
    avatar: 'bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]',
    pill: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
  },
  {
    card: 'border-[#FED7AA] bg-gradient-to-br from-[#FFF9F2] via-white to-white',
    bar: 'from-[#FB923C] to-[#EA580C]',
    iconBg: 'bg-[#FFEDD5] text-[#C2410C]',
    avatar: 'bg-[#FFEDD5] text-[#C2410C] border-[#FED7AA]',
    pill: 'bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA]',
  },
];

function getPaletteForNote(id: string): NotePalette {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) % NOTE_PALETTES.length;
  }
  return NOTE_PALETTES[Math.abs(hash) % NOTE_PALETTES.length];
}

function safeExternalHref(raw?: string): string | null {
  const s = (raw || '').trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return null;
  return `https://${s}`;
}

function formatLinkHost(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./i, '');
  } catch {
    return href.replace(/^https?:\/\//i, '').slice(0, 32);
  }
}

function getFileExtBadge(name: string): string {
  const ext = name.split('.').pop()?.trim().toUpperCase();
  return ext && ext.length <= 4 ? ext : 'DOC';
}

function getRelativeDayTag(dateKey: string): string | null {
  if (dateKey === TODAY_ISO) return 'Today';
  const todayMs = Date.parse(TODAY_ISO);
  const dateMs = Date.parse(dateKey);
  if (!Number.isNaN(todayMs) && !Number.isNaN(dateMs)) {
    const diff = Math.round((todayMs - dateMs) / 86_400_000);
    if (diff === 1) return 'Yesterday';
  }
  return null;
}

export const DiarySyllabusView: React.FC = () => {
  const {
    role,
    hasRole,
    selectedBranchId,
    branchHeadBranchId,
    teacherScope,
    parentStudentId,
    branches,
    divisions,
    students,
    diaryEntries,
    getBranchName,
    addDiaryEntry,
    deleteDiaryEntry,
  } = useERP();

  const effectiveBranch = role === 'branch_head' ? branchHeadBranchId : selectedBranchId;
  const canWriteStudyNote = role !== 'parent' && role !== 'owner';

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  const [dBranch, setDBranch] = useState(
    role === 'teacher'
      ? teacherScope.branchId
      : effectiveBranch === 'ALL'
        ? branches[0]?.id || 'br-main'
        : effectiveBranch,
  );
  const [dClass, setDClass] = useState<ClassName>(
    hasRole('teacher') ? teacherScope.className : 'Nursery',
  );
  const [dDiv, setDDiv] = useState<DivisionName>(
    hasRole('teacher') ? teacherScope.divisionName : 'Division A',
  );
  const [dDate, setDDate] = useState<string>(TODAY_ISO);
  const [dNote, setDNote] = useState('');
  const [dLink, setDLink] = useState('');
  const [dAttachments, setDAttachments] = useState<StudyNoteAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const noteRef = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const parentChild =
    role === 'parent'
      ? students.find((s) => s.id === parentStudentId) || students[0]
      : null;

  const targetBranchForForm =
    role === 'teacher'
      ? teacherScope.branchId
      : role === 'branch_head'
        ? branchHeadBranchId
        : dBranch;
  const targetClassForForm = role === 'teacher' ? teacherScope.className : dClass;

  const visibleNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return diaryEntries.filter((d) => {
      if (role === 'parent' && parentChild) {
        const matchesChild =
          d.studentId === parentChild.id ||
          (d.branchId === parentChild.branchId &&
            d.className === parentChild.className &&
            (!d.divisionName || d.divisionName === parentChild.divisionName));
        if (!matchesChild) return false;
      } else if (role === 'teacher') {
        if (
          d.branchId !== teacherScope.branchId ||
          d.className !== teacherScope.className ||
          (d.divisionName && d.divisionName !== teacherScope.divisionName)
        ) {
          return false;
        }
      } else if (effectiveBranch !== 'ALL' && d.branchId !== effectiveBranch) {
        return false;
      }

      if (dateFilter && d.date !== dateFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (d.activityNote || '').toLowerCase().includes(q) ||
        (d.teacherName || '').toLowerCase().includes(q) ||
        (d.externalLink || '').toLowerCase().includes(q) ||
        (d.attachments || []).some((a) => a.name.toLowerCase().includes(q))
      );
    });
  }, [diaryEntries, role, parentChild, teacherScope, effectiveBranch, dateFilter, search]);

  const selectedNote = useMemo(
    () => (selectedNoteId ? diaryEntries.find((d) => d.id === selectedNoteId) || null : null),
    [diaryEntries, selectedNoteId],
  );

  const groupedByDate = useMemo(() => {
    const map = new Map<string, DiaryEntry[]>();
    for (const note of visibleNotes) {
      const key = note.date || TODAY_ISO;
      const list = map.get(key) || [];
      list.push(note);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [visibleNotes]);

  const openModal = () => {
    setDBranch(
      role === 'teacher'
        ? teacherScope.branchId
        : role === 'branch_head'
          ? branchHeadBranchId
          : effectiveBranch === 'ALL'
            ? branches[0]?.id || 'br-main'
            : effectiveBranch,
    );
    setDClass(hasRole('teacher') ? teacherScope.className : 'Nursery');
    setDDiv(hasRole('teacher') ? teacherScope.divisionName : 'Division A');
    setDDate(dateFilter || TODAY_ISO);
    setDNote('');
    setDLink('');
    setDAttachments([]);
    setUploadError(null);
    setFormError(null);
    setModalOpen(true);
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = MAX_ATTACHMENTS - dAttachments.length;
    if (remaining <= 0) {
      setUploadError(`Maximum ${MAX_ATTACHMENTS} files allowed per study note.`);
      return;
    }

    setUploading(true);
    setUploadError(null);
    try {
      const uploadedItems: StudyNoteAttachment[] = [];
      for (const file of files.slice(0, remaining)) {
        const isImage = file.type.startsWith('image/');
        if (isImage) {
          const dataUrl = await readCompressedImageDataUrl(file, 1024);
          const up = await uploadStorageFile({
            category: 'images',
            folder: 'diary',
            fileName: file.name,
            dataUrl,
          });
          uploadedItems.push({
            url: up.url,
            name: file.name,
            kind: 'image',
            mimeType: file.type || 'image/jpeg',
          });
        } else {
          const doc = await readStudentDocumentDataUrl(file);
          const up = await uploadStorageFile({
            category: 'documents',
            folder: 'diary',
            fileName: doc.fileName,
            dataUrl: doc.dataUrl,
          });
          uploadedItems.push({
            url: up.url,
            name: doc.fileName,
            kind: 'document',
            mimeType: doc.mimeType,
          });
        }
      }
      setDAttachments((prev) => [...prev, ...uploadedItems]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to upload file(s).');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || uploading) return;
    if (!dNote.trim()) {
      setFormError('Please enter the study note.');
      noteRef.current?.focus();
      return;
    }
    const trimmedLink = dLink.trim();
    if (trimmedLink && !safeExternalHref(trimmedLink)) {
      setFormError('Please enter a valid http:// or https:// link.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await addDiaryEntry({
        branchId: targetBranchForForm,
        className: targetClassForForm,
        divisionName: role === 'teacher' ? teacherScope.divisionName : dDiv,
        date: dDate || TODAY_ISO,
        activityNote: dNote.trim(),
        attachments: dAttachments,
        externalLink: trimmedLink,
        teacherName: hasRole('teacher') ? teacherScope.teacherName : 'Class Teacher',
      });
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save study note.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteNote = async (note: DiaryEntry) => {
    if (!window.confirm('Delete this study note?')) return;
    await deleteDiaryEntry(note.id);
    if (selectedNoteId === note.id) {
      setSelectedNoteId(null);
    }
  };

  const lightboxModal = (
    <Modal
      open={Boolean(lightboxUrl)}
      onClose={() => setLightboxUrl(null)}
      title="Photo Preview"
      maxWidth="max-w-2xl"
    >
      {lightboxUrl && (
        <img
          src={lightboxUrl}
          alt="Study note attachment preview"
          className="w-full max-h-[75dvh] object-contain rounded-2xl bg-slate-50"
        />
      )}
    </Modal>
  );

  // =========================================================================
  // STUDY NOTE DETAIL PAGE
  // =========================================================================
  if (selectedNote) {
    const palette = getPaletteForNote(selectedNote.id);
    const images = (selectedNote.attachments || []).filter((a) => a.kind === 'image');
    const docs = (selectedNote.attachments || []).filter((a) => a.kind === 'document');
    const linkHref = safeExternalHref(selectedNote.externalLink);
    const relTag = getRelativeDayTag(selectedNote.date);

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedNoteId(null)}
            className={secondaryButtonClassName}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Study Notes</span>
          </button>

          {canWriteStudyNote && (
            <button
              type="button"
              onClick={() => void handleDeleteNote(selectedNote)}
              className="min-h-[42px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-2 text-[13px] font-semibold text-[#BE123C] hover:bg-[#FFE4E8] active:scale-[0.98] transition-all"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete</span>
            </button>
          )}
        </div>

        <article
          className={`relative rounded-3xl border ${palette.card} shadow-[0_14px_34px_-16px_rgba(30,41,59,0.2)] overflow-hidden`}
        >
          <div className={`h-[5px] w-full bg-gradient-to-r ${palette.bar}`} />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 w-48 h-48 opacity-30"
            style={{
              backgroundImage:
                'radial-gradient(rgba(148,163,184,0.35) 1px, transparent 1px)',
              backgroundSize: '14px 14px',
            }}
          />

          <div className="relative p-5 sm:p-7 space-y-5">
            {/* Header Info */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EFEBF5]">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${palette.iconBg}`}
                >
                  <BookOpenCheck className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-base sm:text-lg font-bold text-slate-900">
                      Study Note · {formatShortDate(selectedNote.date)}
                    </h1>
                    {relTag && (
                      <span className="rounded-full bg-[#FFE4E8] px-2.5 py-0.5 text-[10.5px] font-bold text-[#BE123C]">
                        {relTag}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedNote.className}
                    {selectedNote.divisionName ? ` · ${selectedNote.divisionName}` : ''} ·{' '}
                    {getBranchName(selectedNote.branchId)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`w-8 h-8 rounded-full border text-xs font-bold flex items-center justify-center ${palette.avatar}`}
                >
                  {getInitials(selectedNote.teacherName || 'T')}
                </span>
                <div className="text-xs">
                  <p className="font-bold text-slate-900 leading-tight">
                    {selectedNote.teacherName}
                  </p>
                  <p className="text-[10.5px] text-slate-500 leading-tight">Posted by</p>
                </div>
              </div>
            </div>

            {/* Full Study Note Text */}
            <div className="rounded-2xl bg-white border border-[#EFEBF5] p-4 sm:p-5 shadow-2xs">
              <p className="text-sm sm:text-[15px] text-slate-800 leading-relaxed whitespace-pre-line">
                {selectedNote.activityNote}
              </p>
            </div>

            {/* Photos Section */}
            {images.length > 0 && (
              <div className="space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#BE123C]" />
                  <span>Photos ({images.length})</span>
                </h2>
                <div
                  className={`grid gap-3 ${
                    images.length === 1 ? 'grid-cols-1 max-w-2xl' : 'grid-cols-1 sm:grid-cols-2'
                  }`}
                >
                  {images.map((img, idx) => {
                    const resolved = resolveStorageUrl(img.url);
                    return (
                      <button
                        key={`${selectedNote.id}-dimg-${idx}`}
                        type="button"
                        onClick={() => setLightboxUrl(resolved)}
                        className="group rounded-2xl overflow-hidden border border-[#EAE6F0] bg-slate-100 shadow-sm text-left"
                      >
                        <div className={images.length === 1 ? 'aspect-[16/10]' : 'aspect-[4/3]'}>
                          <img
                            src={resolved}
                            alt={img.name || `Photo ${idx + 1}`}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        </div>
                        {img.name && (
                          <div className="px-3 py-2 bg-white text-[11px] font-medium text-slate-600 truncate border-t border-[#EFEBF5]">
                            {img.name}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Documents Section */}
            {docs.length > 0 && (
              <div className="space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#6D28D9]" />
                  <span>Documents ({docs.length})</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {docs.map((doc, idx) => (
                    <a
                      key={`${selectedNote.id}-ddoc-${idx}`}
                      href={resolveStorageUrl(doc.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#DDD6FE] bg-white px-4 py-3 hover:bg-[#FAF8FF] hover:border-[#A78BFA] transition-colors group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 truncate group-hover:text-[#5B21B6]">
                            {doc.name}
                          </p>
                          <span className="text-[10.5px] font-semibold text-[#6D28D9]/80 uppercase">
                            {getFileExtBadge(doc.name)} Document · Tap to open
                          </span>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-[#6D28D9] shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* External Link Section */}
            {linkHref && (
              <div className="space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  <span>Shared Link</span>
                </h2>
                <a
                  href={linkHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#BFDBFE] bg-gradient-to-r from-[#EFF6FF] to-white px-4 py-3.5 hover:from-[#DBEAFE] hover:to-[#EFF6FF] transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center shrink-0">
                      <Link2 className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1D4ED8] truncate">
                        {formatLinkHost(linkHref)}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{linkHref}</p>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                </a>
              </div>
            )}
          </div>
        </article>

        {lightboxModal}
      </div>
    );
  }

  // =========================================================================
  // COMPACT DATE-WISE CARD LIST
  // =========================================================================
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Academics"
        title="Study Note"
        subtitle={
          role === 'parent' && parentChild
            ? `Date-wise study notes for ${parentChild.name} · Tap any card to view full details`
            : 'Share date-wise study notes · Tap any card to view full note, photos, docs & link'
        }
        actions={
          canWriteStudyNote ? (
            <button type="button" onClick={openModal} className={primaryButtonClassName}>
              <Plus className="w-4 h-4" />
              <span>Add Study Note</span>
            </button>
          ) : undefined
        }
      />

      {/* Search & Date Filter */}
      <div className="luxury-card rounded-2xl p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search study notes or teacher..."
            className={`${inputClassName} pl-10`}
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input
            type="date"
            aria-label="Filter by date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className={`${inputClassName} sm:w-44`}
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="min-h-[40px] px-3 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] whitespace-nowrap"
            >
              All Dates
            </button>
          )}
        </div>
      </div>

      {/* Date-Wise Study Note Timeline */}
      {groupedByDate.length === 0 ? (
        <EmptyState
          icon={BookOpenCheck}
          title="No study notes yet"
          description={
            canWriteStudyNote
              ? 'Click "Add Study Note" to share date-wise notes with optional photos, documents, or links.'
              : 'When your class teacher posts a study note, it will appear here date-wise and on your Home screen.'
          }
          action={
            canWriteStudyNote ? (
              <button type="button" onClick={openModal} className={primaryButtonClassName}>
                <Plus className="w-4 h-4" />
                <span>Add Study Note</span>
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          {groupedByDate.map(([dateKey, notes]) => {
            const relTag = getRelativeDayTag(dateKey);
            return (
              <section key={dateKey} className="space-y-3">
                {/* Editorial Date Divider */}
                <div className="flex items-center gap-3">
                  <div className="inline-flex items-center gap-2 rounded-2xl bg-white border border-[#EAE6F0] px-3.5 py-1.5 shadow-[0_4px_14px_-8px_rgba(109,40,217,0.2)] shrink-0">
                    <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#FB7185] to-[#E11D48] text-white flex items-center justify-center shrink-0">
                      <CalendarDays className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-xs sm:text-[13px] font-bold text-slate-900">
                      {formatShortDate(dateKey)}
                    </span>
                    {relTag && (
                      <span className="rounded-full bg-[#FFE4E8] px-2 py-0.5 text-[10px] font-bold text-[#BE123C]">
                        {relTag}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 h-px bg-gradient-to-r from-[#EAE6F0] via-[#EFEBF5] to-transparent" />
                  <span className="rounded-full bg-[#F5F3FF] border border-[#DDD6FE] px-2.5 py-0.5 text-[10.5px] font-bold text-[#6D28D9] tabular-nums shrink-0">
                    {notes.length} note{notes.length === 1 ? '' : 's'}
                  </span>
                </div>

                {/* Compact Summary Cards (Click to Open Detail Page) */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {notes.map((entry) => {
                    const palette = getPaletteForNote(entry.id);
                    const imgCount = (entry.attachments || []).filter(
                      (a) => a.kind === 'image',
                    ).length;
                    const docCount = (entry.attachments || []).filter(
                      (a) => a.kind === 'document',
                    ).length;
                    const hasLink = Boolean(safeExternalHref(entry.externalLink));

                    return (
                      <article
                        key={entry.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedNoteId(entry.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedNoteId(entry.id);
                          }
                        }}
                        className={`group relative rounded-2xl border ${palette.card} shadow-[0_6px_18px_-12px_rgba(30,41,59,0.16)] overflow-hidden flex flex-col justify-between cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_26px_-14px_rgba(109,40,217,0.22)] active:scale-[0.99]`}
                      >
                        <div className={`h-[3px] w-full bg-gradient-to-r ${palette.bar}`} />

                        <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-3">
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${palette.pill}`}
                              >
                                <Sparkles className="w-2.5 h-2.5 shrink-0" />
                                <span>
                                  {entry.className}
                                  {entry.divisionName ? ` · ${entry.divisionName}` : ''}
                                </span>
                              </span>

                              <div className="flex items-center gap-1 shrink-0">
                                {canWriteStudyNote && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleDeleteNote(entry);
                                    }}
                                    aria-label="Delete study note"
                                    className="h-7 w-7 inline-flex items-center justify-center rounded-lg border border-[#FECDD6] bg-white/90 text-[#BE123C] hover:bg-[#FFF1F3]"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#6D28D9] group-hover:translate-x-0.5 transition-all" />
                              </div>
                            </div>

                            <p className="text-[13px] text-slate-800 leading-relaxed line-clamp-2">
                              {entry.activityNote}
                            </p>
                          </div>

                          {/* Minimal Footer: Author + Tiny Attachment Badges */}
                          <div className="pt-2.5 border-t border-[#F1EDF7] flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`w-6 h-6 rounded-full border text-[9.5px] font-bold flex items-center justify-center shrink-0 ${palette.avatar}`}
                              >
                                {getInitials(entry.teacherName || 'T')}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-600 truncate">
                                {entry.teacherName}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0 text-[10px] font-bold">
                              {imgCount > 0 && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FFE4E8] text-[#BE123C] px-1.5 py-0.5 tabular-nums">
                                  <ImageIcon className="w-2.5 h-2.5" />
                                  {imgCount}
                                </span>
                              )}
                              {docCount > 0 && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#EDE9FE] text-[#6D28D9] px-1.5 py-0.5 tabular-nums">
                                  <FileText className="w-2.5 h-2.5" />
                                  {docCount}
                                </span>
                              )}
                              {hasLink && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#DBEAFE] text-[#1D4ED8] px-1.5 py-0.5">
                                  <Link2 className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Add Study Note Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !submitting && setModalOpen(false)}
        title="Add Study Note"
        subtitle="Enter date-wise study note with optional photo, document, or link"
      >
        <form onSubmit={handleSaveNote} className="space-y-4">
          {role !== 'teacher' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <FieldLabel label="Branch" required />
                <PastelSelect
                  ariaLabel="Branch"
                  disabled={role === 'branch_head'}
                  value={role === 'branch_head' ? branchHeadBranchId : dBranch}
                  onChange={setDBranch}
                  options={branches.map((b) => ({value: b.id, label: b.name}))}
                />
              </div>
              <div>
                <FieldLabel label="Class" required />
                <PastelSelect
                  ariaLabel="Class"
                  value={dClass}
                  onChange={(v) => setDClass(v as ClassName)}
                  options={getDistinctClasses(
                    divisions,
                    role === 'branch_head' ? branchHeadBranchId : dBranch,
                    CLASS_NAMES,
                  ).map((c) => ({value: c, label: c}))}
                />
              </div>
              <div>
                <FieldLabel label="Division" />
                <PastelSelect
                  ariaLabel="Division"
                  value={dDiv}
                  onChange={(v) => setDDiv(v as DivisionName)}
                  options={DIVISION_NAMES.map((d) => ({value: d, label: d}))}
                />
              </div>
            </div>
          )}

          <div>
            <FieldLabel label="Date" required />
            <input
              type="date"
              value={dDate}
              onChange={(e) => setDDate(e.target.value)}
              required
              className={inputClassName}
            />
          </div>

          <div>
            <FieldLabel label="Study Note" required />
            <textarea
              ref={noteRef}
              rows={4}
              required
              value={dNote}
              onChange={(e) => setDNote(e.target.value)}
              placeholder="Write today's study note, homework, or instructions for parents..."
              className={`${inputClassName} h-auto py-2.5`}
            />
          </div>

          {/* Optional Photo or Document Upload */}
          <div className="space-y-2">
            <FieldLabel label={`Photo or Document (Optional, up to ${MAX_ATTACHMENTS})`} />
            <input
              ref={fileRef}
              type="file"
              accept="image/*,.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              multiple
              onChange={(e) => void handleFilePick(e)}
              className="hidden"
            />

            <div className="flex flex-wrap items-center gap-2">
              {dAttachments.map((att, idx) => (
                <div
                  key={`${att.url}-${idx}`}
                  className="relative flex items-center gap-2 rounded-xl border border-[#EAE6F0] bg-[#FAF9FC] px-2.5 py-2 pr-7 text-[11px] max-w-[200px]"
                >
                  {att.kind === 'image' ? (
                    <img
                      src={resolveStorageUrl(att.url)}
                      alt={att.name}
                      className="w-8 h-8 rounded-lg object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-8 h-8 rounded-lg bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </span>
                  )}
                  <span className="font-medium text-slate-700 truncate">{att.name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${att.name}`}
                    onClick={() =>
                      setDAttachments((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-slate-200 text-slate-700 hover:bg-rose-600 hover:text-white flex items-center justify-center"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}

              {dAttachments.length < MAX_ATTACHMENTS && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-[#DDD6FE] bg-[#FAF8FF] px-3.5 py-2 text-xs font-semibold text-[#6D28D9] hover:bg-[#F5F3FF] disabled:opacity-60"
                >
                  {uploading ? (
                    <Paperclip className="w-4 h-4 animate-pulse" />
                  ) : (
                    <ImagePlus className="w-4 h-4" />
                  )}
                  <span>{uploading ? 'Uploading...' : 'Upload Photo / Doc'}</span>
                </button>
              )}
            </div>
            {uploadError && (
              <p className="text-[11px] font-medium text-[#BE123C]">{uploadError}</p>
            )}
          </div>

          {/* Optional Link */}
          <div>
            <FieldLabel label="Link (Optional)" />
            <div className="relative">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={dLink}
                onChange={(e) => setDLink(e.target.value)}
                placeholder="https://youtube.com/... or worksheet link"
                className={`${inputClassName} pl-10`}
              />
            </div>
          </div>

          {formError && (
            <p className="text-xs font-semibold text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-2">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploading}
              className={primaryButtonClassName}
            >
              {submitting ? 'Saving...' : 'Save Study Note'}
            </button>
          </div>
        </form>
      </Modal>

      {lightboxModal}
    </div>
  );
};
