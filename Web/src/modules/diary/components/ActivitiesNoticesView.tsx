import React, {useMemo, useRef, useState} from 'react';
import {
  Camera,
  ImagePlus,
  Megaphone,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {uploadStorageFile} from '../../../shared/api/client';
import {useERP} from '../../../shared/context/ERPContext';
import {
  CLASS_NAMES,
  ClassName,
  DIVISION_NAMES,
  isSuperOrAdminRole,
  ROLE_LABELS,
} from '../../../shared/types/erp';
import {
  formatShortDate,
  getDistinctClasses,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {readCompressedImageDataUrl} from '../../../shared/utils/media';
import {
  EmptyState,
  FieldLabel,
  getToneForStatus,
  inputClassName,
  Modal,
  PageHeader,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
  TabMenuBar,
} from '../../../shared/components/SharedUI';

const MAX_PHOTOS = 6;

const PhotoPickerField: React.FC<{
  photos: string[];
  onChange: (next: string[]) => void;
  label?: string;
}> = ({photos, onChange, label = 'Photos (Optional, up to 6)'}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const remainingSlots = MAX_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      setError(`Maximum ${MAX_PHOTOS} photos allowed.`);
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const nextUrls: string[] = [];
      for (const file of files.slice(0, remainingSlots)) {
        const dataUrl = await readCompressedImageDataUrl(file, 1024);
        const uploaded = await uploadStorageFile({
          category: 'images',
          folder: 'diary',
          fileName: file.name,
          dataUrl,
        });
        nextUrls.push(uploaded.url);
      }
      onChange([...photos, ...nextUrls]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload photo(s).');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <FieldLabel label={label} />
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => void handleFiles(e)}
        className="hidden"
      />
      <div className="flex flex-wrap items-center gap-2">
        {photos.map((url, idx) => (
          <div
            key={`${url}-${idx}`}
            className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#EAE6F0] bg-[#FAF9FC] shrink-0"
          >
            <img src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
            <button
              type="button"
              aria-label="Remove photo"
              onClick={() => onChange(photos.filter((_, i) => i !== idx))}
              className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-rose-600"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="w-20 h-20 rounded-xl border-2 border-dashed border-[#DDD6FE] bg-[#FAF8FF] text-[#6D28D9] hover:bg-[#F5F3FF] flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors disabled:opacity-60"
          >
            <ImagePlus className="w-5 h-5" />
            <span>{uploading ? 'Uploading...' : 'Add Photo'}</span>
          </button>
        )}
      </div>
      {error && <p className="text-[11px] font-medium text-[#BE123C]">{error}</p>}
    </div>
  );
};

export const ActivitiesNoticesView: React.FC = () => {
  const {
    role,
    selectedBranchId,
    branchHeadBranchId,
    teacherScope,
    parentStudentId,
    branches,
    divisions,
    students,
    schoolActivities,
    circulars,
    getBranchName,
    addSchoolActivity,
    deleteSchoolActivity,
    addCircular,
    deleteCircular,
  } = useERP();

  const isOwner = role === 'owner';
  const isParent = role === 'parent';
  const canPostActivity =
    !isOwner && !isParent && (isSuperOrAdminRole(role) || role === 'branch_head' || role === 'teacher');
  const canPostNotice =
    isOwner || isSuperOrAdminRole(role) || role === 'branch_head';
  const effectiveBranch = role === 'branch_head' ? branchHeadBranchId : selectedBranchId;

  const [tab, setTab] = useState<'activities' | 'notices'>(isOwner ? 'notices' : 'activities');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Activity Modal State
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [aTitle, setATitle] = useState('');
  const [aDesc, setADesc] = useState('');
  const [aBranch, setABranch] = useState(
    role === 'teacher'
      ? teacherScope.branchId
      : role === 'branch_head'
        ? branchHeadBranchId
        : effectiveBranch === 'ALL'
          ? branches[0]?.id || 'ALL'
          : effectiveBranch,
  );
  const [aClass, setAClass] = useState('ALL');
  const [aDiv, setADiv] = useState('ALL');
  const [aDate, setADate] = useState(TODAY_ISO);
  const [aPhotos, setAPhotos] = useState<string[]>([]);
  const [savingActivity, setSavingActivity] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);

  // Notice Modal State
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [cTitle, setCTitle] = useState('');
  const [cBody, setCBody] = useState('');
  const [cBranch, setCBranch] = useState<string>(
    role === 'branch_head' ? branchHeadBranchId : 'ALL',
  );
  const [cClass, setCClass] = useState<string>('ALL');
  const [cDiv, setCDiv] = useState<string>('ALL');
  const [cPriority, setCPriority] = useState<'Standard' | 'Important'>('Standard');
  const [cAudience, setCAudience] = useState<'all' | 'staff_only'>(
    isOwner ? 'staff_only' : 'all',
  );
  const [cPhotos, setCPhotos] = useState<string[]>([]);
  const [savingNotice, setSavingNotice] = useState(false);
  const [noticeError, setNoticeError] = useState<string | null>(null);

  const parentChild =
    isParent ? students.find((s) => s.id === parentStudentId) || students[0] : null;

  const visibleActivities = useMemo(() => {
    if (isOwner) return [];
    return schoolActivities.filter((a) => {
      if (isParent && parentChild) {
        return (
          (a.branchId === 'ALL' || a.branchId === parentChild.branchId) &&
          (a.className === 'ALL' || a.className === parentChild.className) &&
          (a.divisionName === 'ALL' || !a.divisionName || a.divisionName === parentChild.divisionName)
        );
      }
      if (role === 'teacher') {
        return a.branchId === 'ALL' || a.branchId === teacherScope.branchId;
      }
      return effectiveBranch === 'ALL' || a.branchId === 'ALL' || a.branchId === effectiveBranch;
    });
  }, [isOwner, isParent, parentChild, role, teacherScope, effectiveBranch, schoolActivities]);

  const visibleNotices = useMemo(() => {
    return circulars.filter((c) => {
      // Strictly hide Owner / staff-only notices from parents
      if (isParent && (c.audience === 'staff_only' || c.publishedByRole === 'owner')) {
        return false;
      }
      if (isParent && parentChild) {
        return (
          (c.targetBranchId === 'ALL' || c.targetBranchId === parentChild.branchId) &&
          (c.targetClass === 'ALL' || c.targetClass === parentChild.className) &&
          (c.targetDivision === 'ALL' || c.targetDivision === parentChild.divisionName)
        );
      }
      if (role === 'teacher') {
        return (
          (c.targetBranchId === 'ALL' || c.targetBranchId === teacherScope.branchId) &&
          (c.targetClass === 'ALL' || c.targetClass === teacherScope.className || c.audience === 'staff_only')
        );
      }
      return (
        effectiveBranch === 'ALL' ||
        c.targetBranchId === 'ALL' ||
        c.targetBranchId === effectiveBranch
      );
    });
  }, [circulars, isParent, parentChild, role, teacherScope, effectiveBranch]);

  const openActivityModal = () => {
    setATitle('');
    setADesc('');
    setABranch(
      role === 'teacher'
        ? teacherScope.branchId
        : role === 'branch_head'
          ? branchHeadBranchId
          : effectiveBranch === 'ALL'
            ? 'ALL'
            : effectiveBranch,
    );
    setAClass(role === 'teacher' ? teacherScope.className : 'ALL');
    setADiv(role === 'teacher' ? teacherScope.divisionName : 'ALL');
    setADate(TODAY_ISO);
    setAPhotos([]);
    setActivityError(null);
    setActivityModalOpen(true);
  };

  const openNoticeModal = () => {
    setCTitle('');
    setCBody('');
    setCBranch(role === 'branch_head' ? branchHeadBranchId : 'ALL');
    setCClass('ALL');
    setCDiv('ALL');
    setCPriority('Standard');
    setCAudience(isOwner ? 'staff_only' : 'all');
    setCPhotos([]);
    setNoticeError(null);
    setNoticeModalOpen(true);
  };

  const handlePostActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingActivity || !aTitle.trim() || !aDesc.trim()) return;
    setSavingActivity(true);
    setActivityError(null);
    try {
      await addSchoolActivity({
        title: aTitle.trim(),
        description: aDesc.trim(),
        branchId:
          role === 'teacher'
            ? teacherScope.branchId
            : role === 'branch_head'
              ? branchHeadBranchId
              : aBranch,
        className: role === 'teacher' ? teacherScope.className : aClass,
        divisionName: role === 'teacher' ? teacherScope.divisionName : aDiv,
        activityDate: aDate || TODAY_ISO,
        photos: aPhotos,
      });
      setActivityModalOpen(false);
    } catch (err) {
      setActivityError(err instanceof Error ? err.message : 'Unable to post activity.');
    } finally {
      setSavingActivity(false);
    }
  };

  const handlePublishNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingNotice || !cTitle.trim() || !cBody.trim()) return;
    setSavingNotice(true);
    setNoticeError(null);
    try {
      await addCircular({
        title: cTitle.trim(),
        body: cBody.trim(),
        targetBranchId: role === 'branch_head' ? branchHeadBranchId : cBranch,
        targetClass: isOwner ? 'ALL' : cClass,
        targetDivision: isOwner ? 'ALL' : cDiv,
        publishedBy:
          role === 'super_admin'
            ? 'Super Admin'
            : role === 'owner'
              ? 'Owner'
              : role === 'branch_head'
                ? 'Branch Head'
                : ROLE_LABELS[role],
        priority: cPriority,
        audience: isOwner ? 'staff_only' : cAudience,
        photos: cPhotos,
      });
      setNoticeModalOpen(false);
    } catch (err) {
      setNoticeError(err instanceof Error ? err.message : 'Unable to publish notice.');
    } finally {
      setSavingNotice(false);
    }
  };

  const activeTab = isOwner ? 'notices' : tab;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={isOwner ? 'Owner Communication' : 'School Updates'}
        title={isOwner ? 'Notices' : 'Activities & Notices'}
        subtitle={
          isOwner
            ? 'Publish notices visible to all staff and admins only (never shown to parents)'
            : isParent
              ? 'View school activities, event photos, and official notices'
              : 'Share school activities with photos and publish notices to parents or staff'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'activities' && canPostActivity && (
              <button type="button" onClick={openActivityModal} className={primaryButtonClassName}>
                <Camera className="w-4 h-4" />
                <span>Add Activity</span>
              </button>
            )}
            {activeTab === 'notices' && canPostNotice && (
              <button type="button" onClick={openNoticeModal} className={primaryButtonClassName}>
                <Plus className="w-4 h-4" />
                <span>Send Notice</span>
              </button>
            )}
          </div>
        }
      />

      {!isOwner && (
        <TabMenuBar
          className="mb-1"
          activeKey={activeTab}
          onChange={setTab}
          tabs={[
            {
              key: 'activities',
              label: 'Activities',
              count: visibleActivities.length,
              icon: Sparkles,
              activeTone: 'rose',
            },
            {
              key: 'notices',
              label: 'Notices',
              count: visibleNotices.length,
              icon: Megaphone,
              activeTone: 'peach',
            },
          ]}
        />
      )}

      {isOwner && (
        <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 text-xs text-[#5B21B6] flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            Notices published by <strong>Owner</strong> are automatically sent to{' '}
            <strong>all staff and admins only</strong> — they are never visible to parents.
          </span>
        </div>
      )}

      {activeTab === 'activities' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visibleActivities.length === 0 ? (
            <div className="lg:col-span-2">
              <EmptyState
                icon={Camera}
                title="No activities posted yet"
                description="Share classroom celebrations, craft activities, and event photos with parents here."
                action={
                  canPostActivity ? (
                    <button
                      type="button"
                      onClick={openActivityModal}
                      className={primaryButtonClassName}
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Activity</span>
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            visibleActivities.map((act) => (
              <article
                key={act.id}
                className="luxury-card luxury-card-hover rounded-3xl overflow-hidden flex flex-col"
              >
                {act.photos && act.photos.length > 0 && (
                  <div
                    className={`grid gap-1 bg-[#FAF8FF] border-b border-[#EFEBF5] ${
                      act.photos.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                    }`}
                  >
                    {act.photos.slice(0, 4).map((url, idx) => (
                      <button
                        key={`${act.id}-p-${idx}`}
                        type="button"
                        onClick={() => setLightboxUrl(url)}
                        className={`relative overflow-hidden bg-slate-100 ${
                          act.photos.length === 1 ? 'aspect-[16/9]' : 'aspect-[4/3]'
                        }`}
                      >
                        <img
                          src={url}
                          alt={`${act.title} photo ${idx + 1}`}
                          className="w-full h-full object-cover hover:scale-[1.03] transition-transform"
                        />
                        {idx === 3 && act.photos.length > 4 && (
                          <span className="absolute inset-0 bg-slate-900/55 text-white font-bold text-sm flex items-center justify-center">
                            +{act.photos.length - 4} more
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-900">{act.title}</h3>
                      {canPostActivity && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete activity "${act.title}"?`)) {
                              void deleteSchoolActivity(act.id);
                            }
                          }}
                          aria-label={`Delete ${act.title}`}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8] shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-[13px] text-slate-700 leading-relaxed whitespace-pre-line">
                      {act.description}
                    </p>
                  </div>
                  <div className="pt-2.5 border-t border-[#F2EEF7] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="font-semibold text-[#6D28D9] bg-[#F5F3FF] px-2.5 py-0.5 rounded-full">
                      {act.branchId === 'ALL' ? 'All Branches' : getBranchName(act.branchId)}
                      {act.className !== 'ALL' ? ` · ${act.className}` : ''}
                      {act.divisionName && act.divisionName !== 'ALL' ? ` · ${act.divisionName}` : ''}
                    </span>
                    <span>
                      {formatShortDate(act.activityDate)} · {act.createdBy}
                    </span>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {activeTab === 'notices' && (
        <div className="space-y-3">
          {visibleNotices.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title="No notices sent yet"
              description={
                isOwner
                  ? 'Publish important internal announcements for all staff and admins.'
                  : 'Notices published for your branch or role will appear here and in Notifications.'
              }
            />
          ) : (
            visibleNotices.map((cir) => {
              const isStaffOnly =
                cir.audience === 'staff_only' || cir.publishedByRole === 'owner';
              const canDeleteThis =
                isOwner
                  ? cir.publishedByRole === 'owner'
                  : isSuperOrAdminRole(role) || role === 'branch_head';
              return (
                <article
                  key={cir.id}
                  className={`luxury-card luxury-card-hover rounded-3xl p-4 sm:p-5 border-l-4 space-y-3 ${
                    isStaffOnly
                      ? 'border-l-[#8B5CF6]'
                      : cir.priority === 'Important'
                        ? 'border-l-[#FDBA74]'
                        : 'border-l-[#93C5FD]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-base font-bold text-slate-900">{cir.title}</h3>
                        {isStaffOnly && (
                          <StatusLabel label="Staff & Admin Only" tone="lavender" />
                        )}
                        {cir.publishedByRole === 'owner' && (
                          <StatusLabel label="From Owner" tone="rose" />
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        Sent to:{' '}
                        {cir.targetBranchId === 'ALL'
                          ? 'All Branches'
                          : getBranchName(cir.targetBranchId)}
                        {!isStaffOnly && (
                          <>
                            {' · '}
                            {cir.targetClass === 'ALL' ? 'All Classes' : cir.targetClass}
                            {' · '}
                            {cir.targetDivision === 'ALL' ? 'All Divisions' : cir.targetDivision}
                          </>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-slate-400">
                        {formatShortDate(cir.publishedDate)}
                      </span>
                      <StatusLabel label={cir.priority} tone={getToneForStatus(cir.priority)} />
                      {canDeleteThis && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete notice "${cir.title}"?`)) {
                              void deleteCircular(cir.id);
                            }
                          }}
                          aria-label={`Delete ${cir.title}`}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                    {cir.body}
                  </p>

                  {cir.photos && cir.photos.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {cir.photos.map((url, idx) => (
                        <button
                          key={`${cir.id}-np-${idx}`}
                          type="button"
                          onClick={() => setLightboxUrl(url)}
                          className="w-24 h-24 rounded-2xl overflow-hidden border border-[#EAE6F0] bg-slate-100"
                        >
                          <img
                            src={url}
                            alt={`${cir.title} attachment ${idx + 1}`}
                            className="w-full h-full object-cover hover:scale-105 transition-transform"
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-slate-400">Published by {cir.publishedBy}</p>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Add Activity Modal */}
      <Modal
        open={activityModalOpen}
        onClose={() => !savingActivity && setActivityModalOpen(false)}
        title="Add School Activity"
        subtitle="Share events, celebrations, and photos with parents & notifications"
      >
        <form onSubmit={handlePostActivity} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel label="Activity Title" required />
              <input
                value={aTitle}
                onChange={(e) => setATitle(e.target.value)}
                required
                placeholder="e.g. Colour Day Celebration"
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Date" required />
              <input
                type="date"
                value={aDate}
                onChange={(e) => setADate(e.target.value)}
                required
                className={inputClassName}
              />
            </div>
          </div>

          {role !== 'teacher' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <FieldLabel label="Branch" />
                <PastelSelect
                  ariaLabel="Branch"
                  disabled={role === 'branch_head'}
                  value={role === 'branch_head' ? branchHeadBranchId : aBranch}
                  onChange={setABranch}
                  options={[
                    ...(role !== 'branch_head' ? [{value: 'ALL', label: 'All Branches'}] : []),
                    ...branches.map((b) => ({value: b.id, label: b.name})),
                  ]}
                />
              </div>
              <div>
                <FieldLabel label="Class" />
                <PastelSelect
                  ariaLabel="Class"
                  value={aClass}
                  onChange={(v) => setAClass(v as ClassName | 'ALL')}
                  options={[
                    {value: 'ALL', label: 'All Classes'},
                    ...getDistinctClasses(
                      divisions,
                      role === 'branch_head' ? branchHeadBranchId : aBranch,
                      CLASS_NAMES,
                    ).map((c) => ({value: c, label: c})),
                  ]}
                />
              </div>
              <div>
                <FieldLabel label="Division" />
                <PastelSelect
                  ariaLabel="Division"
                  value={aDiv}
                  onChange={setADiv}
                  options={[
                    {value: 'ALL', label: 'All Divisions'},
                    ...DIVISION_NAMES.map((d) => ({value: d, label: d})),
                  ]}
                />
              </div>
            </div>
          )}

          <div>
            <FieldLabel label="Description" required />
            <textarea
              rows={3}
              required
              value={aDesc}
              onChange={(e) => setADesc(e.target.value)}
              placeholder="Write details about the activity..."
              className={`${inputClassName} h-auto py-2.5`}
            />
          </div>

          <PhotoPickerField photos={aPhotos} onChange={setAPhotos} />

          {activityError && (
            <p className="text-xs font-semibold text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-2">
              {activityError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={savingActivity}
              onClick={() => setActivityModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" disabled={savingActivity} className={primaryButtonClassName}>
              {savingActivity ? 'Posting...' : 'Post Activity'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Send Notice Modal */}
      <Modal
        open={noticeModalOpen}
        onClose={() => !savingNotice && setNoticeModalOpen(false)}
        title={isOwner ? 'Send Staff & Admin Notice' : 'Send School Notice'}
        subtitle={
          isOwner
            ? 'This notice will be visible to all staff and admins only (not parents)'
            : 'Attach optional photos and choose audience'
        }
      >
        <form onSubmit={handlePublishNotice} className="space-y-4">
          {isOwner && (
            <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-2.5 text-xs font-medium text-[#5B21B6] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Audience locked: All Staff &amp; Admins Only</span>
            </div>
          )}

          <div>
            <FieldLabel label="Notice Title" required />
            <input
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              required
              placeholder="e.g. Monthly Staff Review Meeting"
              className={inputClassName}
            />
          </div>

          <div className={`grid grid-cols-1 ${isOwner ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3`}>
            <div>
              <FieldLabel label="Send to Branch" />
              <PastelSelect
                ariaLabel="Send to Branch"
                disabled={role === 'branch_head'}
                value={role === 'branch_head' ? branchHeadBranchId : cBranch}
                onChange={setCBranch}
                options={[
                  {value: 'ALL', label: 'All Branches'},
                  ...branches.map((b) => ({value: b.id, label: b.name})),
                ]}
              />
            </div>
            {!isOwner && (
              <>
                <div>
                  <FieldLabel label="Send to Class" />
                  <PastelSelect
                    ariaLabel="Send to Class"
                    value={cClass}
                    onChange={setCClass}
                    options={[
                      {value: 'ALL', label: 'All Classes'},
                      ...getDistinctClasses(
                        divisions,
                        role === 'branch_head' ? branchHeadBranchId : cBranch,
                        CLASS_NAMES,
                      ).map((c) => ({value: c, label: c})),
                    ]}
                  />
                </div>
                <div>
                  <FieldLabel label="Send to Division" />
                  <PastelSelect
                    ariaLabel="Send to Division"
                    value={cDiv}
                    onChange={setCDiv}
                    options={[
                      {value: 'ALL', label: 'All Divisions'},
                      ...DIVISION_NAMES.map((d) => ({value: d, label: d})),
                    ]}
                  />
                </div>
              </>
            )}
            <div>
              <FieldLabel label="Importance" />
              <PastelSelect
                ariaLabel="Importance"
                value={cPriority}
                onChange={(v) => setCPriority(v as 'Standard' | 'Important')}
                options={[
                  {value: 'Standard', label: 'Normal'},
                  {value: 'Important', label: 'Important'},
                ]}
              />
            </div>
          </div>

          {!isOwner && (
            <div>
              <FieldLabel label="Who Can See This Notice" />
              <PastelSelect
                ariaLabel="Audience"
                value={cAudience}
                onChange={(v) => setCAudience(v as 'all' | 'staff_only')}
                options={[
                  {value: 'all', label: 'Parents, Staff & Admins'},
                  {value: 'staff_only', label: 'Staff & Admins Only (Hide from Parents)'},
                ]}
              />
            </div>
          )}

          <div>
            <FieldLabel label="Notice Message" required />
            <textarea
              rows={4}
              required
              value={cBody}
              onChange={(e) => setCBody(e.target.value)}
              placeholder="Write the full notice message..."
              className={`${inputClassName} h-auto py-2.5`}
            />
          </div>

          <PhotoPickerField photos={cPhotos} onChange={setCPhotos} />

          {noticeError && (
            <p className="text-xs font-semibold text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] rounded-xl px-3 py-2">
              {noticeError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={savingNotice}
              onClick={() => setNoticeModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" disabled={savingNotice} className={primaryButtonClassName}>
              {savingNotice ? 'Sending...' : 'Send Notice'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Photo Lightbox */}
      <Modal
        open={Boolean(lightboxUrl)}
        onClose={() => setLightboxUrl(null)}
        title="Photo Preview"
        maxWidth="max-w-2xl"
      >
        {lightboxUrl && (
          <img
            src={lightboxUrl}
            alt="Full preview"
            className="w-full max-h-[75dvh] object-contain rounded-2xl bg-slate-50"
          />
        )}
      </Modal>
    </div>
  );
};
