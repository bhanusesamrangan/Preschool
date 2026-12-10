import React, {useMemo, useState} from 'react';
import {BookOpenCheck, CheckSquare, Megaphone, Plus, Square, Trash2} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  CLASS_NAMES,
  ClassName,
  DIVISION_NAMES,
  DivisionName,
  MoodOption,
} from '../../../shared/types/erp';
import {
  ACTIVITY_IMAGES,
  formatShortDate,
  getDistinctClasses,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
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
} from '../../../shared/components/SharedUI';

const MOODS: MoodOption[] = ['Cheerful', 'Calm', 'Curious', 'Sleepy', 'Needs Comfort'];

const PHOTO_PRESETS = [
  {label: 'Art & Painting Corner', url: ACTIVITY_IMAGES.art},
  {label: 'Montessori Blocks & Counting', url: ACTIVITY_IMAGES.blocks},
  {label: 'Outdoor Sensory Garden', url: ACTIVITY_IMAGES.garden},
  {label: 'No Photo', url: ''},
];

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
    syllabusItems,
    circulars,
    getBranchName,
    addDiaryEntry,
    deleteDiaryEntry,
    toggleSyllabusItem,
    addSyllabusItem,
    deleteSyllabusItem,
    addCircular,
    deleteCircular,
  } = useERP();

  const effectiveBranch = role === 'branch_head' ? branchHeadBranchId : selectedBranchId;

  const [tab, setTab] = useState<'diary' | 'syllabus' | 'circulars'>('diary');
  const [syllabusClass, setSyllabusClass] = useState<ClassName>(
    hasRole('teacher') ? teacherScope.className : 'Nursery',
  );

  const [diaryModalOpen, setDiaryModalOpen] = useState(false);
  const [circularModalOpen, setCircularModalOpen] = useState(false);
  const [syllabusModalOpen, setSyllabusModalOpen] = useState(false);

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
  const [dMeals, setDMeals] = useState('Finished morning fruit bowl and warm lunch.');
  const [dNap, setDNap] = useState('12:45 PM – 1:45 PM');
  const [dMood, setDMood] = useState<MoodOption>('Cheerful');
  const [dNote, setDNote] = useState('');
  const [dPhoto, setDPhoto] = useState<string>(ACTIVITY_IMAGES.art);

  const [cTitle, setCTitle] = useState('');
  const [cBody, setCBody] = useState('');
  const [cBranch, setCBranch] = useState<string>(
    role === 'branch_head' ? branchHeadBranchId : 'ALL',
  );
  const [cClass, setCClass] = useState<string>('ALL');
  const [cDiv, setCDiv] = useState<string>('ALL');
  const [cPriority, setCPriority] = useState<'Standard' | 'Important'>('Standard');

  const [sDomain, setSDomain] = useState('Literacy');
  const [sTopic, setSTopic] = useState('');

  const parentChild =
    role === 'parent'
      ? students.find((s) => s.id === parentStudentId) || students[0]
      : null;

  const visibleDiary = useMemo(() => {
    return diaryEntries.filter((d) => {
      if (role === 'parent' && parentChild) {
        return (
          d.studentId === parentChild.id ||
          (d.branchId === parentChild.branchId &&
            d.className === parentChild.className &&
            d.divisionName === parentChild.divisionName)
        );
      }
      if (role === 'teacher') {
        return (
          d.branchId === teacherScope.branchId &&
          d.className === teacherScope.className &&
          d.divisionName === teacherScope.divisionName
        );
      }
      return effectiveBranch === 'ALL' || d.branchId === effectiveBranch;
    });
  }, [diaryEntries, role, parentChild, teacherScope, effectiveBranch]);

  const activeSyllabusClass =
    role === 'parent' && parentChild
      ? parentChild.className
      : role === 'teacher'
        ? teacherScope.className
        : syllabusClass;

  const visibleSyllabus = useMemo(
    () => syllabusItems.filter((s) => s.className === activeSyllabusClass),
    [syllabusItems, activeSyllabusClass],
  );

  const visibleCirculars = useMemo(() => {
    return circulars.filter((c) => {
      if (role === 'parent' && parentChild) {
        return (
          (c.targetBranchId === 'ALL' || c.targetBranchId === parentChild.branchId) &&
          (c.targetClass === 'ALL' || c.targetClass === parentChild.className) &&
          (c.targetDivision === 'ALL' || c.targetDivision === parentChild.divisionName)
        );
      }
      if (role === 'teacher') {
        return (
          (c.targetBranchId === 'ALL' || c.targetBranchId === teacherScope.branchId) &&
          (c.targetClass === 'ALL' || c.targetClass === teacherScope.className)
        );
      }
      return (
        effectiveBranch === 'ALL' ||
        c.targetBranchId === 'ALL' ||
        c.targetBranchId === effectiveBranch
      );
    });
  }, [circulars, role, parentChild, teacherScope, effectiveBranch]);

  const handlePostDiary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dNote.trim()) return;
    await addDiaryEntry({
      branchId:
        role === 'teacher'
          ? teacherScope.branchId
          : role === 'branch_head'
            ? branchHeadBranchId
            : dBranch,
      className: role === 'teacher' ? teacherScope.className : dClass,
      divisionName: role === 'teacher' ? teacherScope.divisionName : dDiv,
      date: TODAY_ISO,
      meals: dMeals,
      napTime: dNap,
      mood: dMood,
      activityNote: dNote,
      photoUrl: dPhoto || undefined,
      teacherName: hasRole('teacher') ? teacherScope.teacherName : 'Class Teacher',
    });
    setDNote('');
    setDiaryModalOpen(false);
  };

  const handlePublishCircular = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cTitle.trim() || !cBody.trim()) return;
    await addCircular({
      title: cTitle,
      body: cBody,
      targetBranchId: role === 'branch_head' ? branchHeadBranchId : cBranch,
      targetClass: cClass,
      targetDivision: cDiv,
      publishedBy:
        role === 'super_admin'
          ? 'Super Admin'
          : role === 'branch_head'
            ? 'Branch Head'
            : 'Admin Operations',
      priority: cPriority,
    });
    setCTitle('');
    setCBody('');
    setCircularModalOpen(false);
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sTopic.trim()) return;
    await addSyllabusItem({
      className: activeSyllabusClass,
      month: 'December 2026',
      domain: sDomain,
      topic: sTopic,
      completed: false,
    });
    setSTopic('');
    setSyllabusModalOpen(false);
  };

  const completedCount = visibleSyllabus.filter((i) => i.completed).length;
  const progressPct = visibleSyllabus.length
    ? Math.round((completedCount / visibleSyllabus.length) * 100)
    : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Diary, Syllabus & Notices"
        title="Daily Diary, Syllabus & Notices"
        subtitle={
          role === 'parent' && parentChild
            ? `Daily updates and school notices for ${parentChild.name} (${parentChild.className} · ${parentChild.divisionName})`
            : 'Share daily updates with parents, track learning topics, and send notices'
        }
        actions={
          role !== 'parent' ? (
            <>
              {tab === 'diary' && (
                <button
                  type="button"
                  onClick={() => setDiaryModalOpen(true)}
                  className={primaryButtonClassName}
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Daily Update</span>
                </button>
              )}
              {tab === 'syllabus' && (
                <button
                  type="button"
                  onClick={() => setSyllabusModalOpen(true)}
                  className={primaryButtonClassName}
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Topic</span>
                </button>
              )}
              {tab === 'circulars' &&
                (role === 'super_admin' || role === 'admin' || role === 'branch_head') && (
                  <button
                    type="button"
                    onClick={() => {
                      setCBranch(role === 'branch_head' ? branchHeadBranchId : 'ALL');
                      setCircularModalOpen(true);
                    }}
                    className={primaryButtonClassName}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Send Notice</span>
                  </button>
                )}
            </>
          ) : undefined
        }
      />

      <div className="flex items-center gap-1 p-1.5 rounded-2xl bg-[#F2EFF8] border border-[#E6E0F2] mb-6 overflow-x-auto max-w-full w-fit">
        <button
          type="button"
          onClick={() => setTab('diary')}
          className={`min-h-[36px] px-4 py-1.5 rounded-xl text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
            tab === 'diary'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BookOpenCheck className="w-4 h-4 text-[#BE123C]" />
          <span>Daily Diary</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('syllabus')}
          className={`min-h-[36px] px-4 py-1.5 rounded-xl text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
            tab === 'syllabus'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CheckSquare className="w-4 h-4 text-[#047857]" />
          <span>Class Syllabus</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('circulars')}
          className={`min-h-[36px] px-4 py-1.5 rounded-xl text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
            tab === 'circulars'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Megaphone className="w-4 h-4 text-[#C2410C]" />
          <span>Notices ({visibleCirculars.length})</span>
        </button>
      </div>

      {tab === 'diary' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {visibleDiary.length === 0 ? (
            <div className="lg:col-span-2">
              <EmptyState
                title="No diary updates posted yet"
                description="Class Teachers can log meals, naps, mood, and classroom activity photos here."
              />
            </div>
          ) : (
            visibleDiary.map((entry) => (
              <article
                key={entry.id}
                className="luxury-card luxury-card-hover rounded-3xl overflow-hidden flex flex-col"
              >
                {entry.photoUrl && (
                  <div className="aspect-[16/10] w-full bg-[#FAF8FF] overflow-hidden border-b border-[#EFEBF5]">
                    <img
                      src={entry.photoUrl}
                      alt={`${entry.className} classroom activity`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-[#6D28D9] bg-[#F5F3FF] px-2.5 py-0.5 rounded-full">
                        {entry.className} · {entry.divisionName} · {getBranchName(entry.branchId)}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{formatShortDate(entry.date)}</span>
                        {role !== 'parent' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm('Delete this diary entry?')) {
                                deleteDiaryEntry(entry.id);
                              }
                            }}
                            aria-label="Delete diary entry"
                            className="h-7 w-7 inline-flex items-center justify-center rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="mt-3 text-[13px] text-slate-700 leading-relaxed">
                      {entry.activityNote}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-[#F2EEF7] text-xs">
                    <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-2.5">
                      <span className="text-[#047857] font-semibold block">Meals</span>
                      <span className="font-semibold text-slate-900 mt-0.5 block">
                        {entry.meals}
                      </span>
                    </div>
                    <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] p-2.5">
                      <span className="text-[#1D4ED8] font-semibold block">Nap Time</span>
                      <span className="font-semibold text-slate-900 mt-0.5 block">
                        {entry.napTime}
                      </span>
                    </div>
                    <div className="rounded-2xl bg-[#FFF1F3] border border-[#FECDD6] p-2.5">
                      <span className="text-[#BE123C] font-semibold block">Mood · Teacher</span>
                      <span className="font-semibold text-slate-900 mt-0.5 block">
                        {entry.mood} · {entry.teacherName}
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {tab === 'syllabus' && (
        <div className="space-y-4">
          {role !== 'teacher' && role !== 'parent' && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {getDistinctClasses(divisions, effectiveBranch, CLASS_NAMES).map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setSyllabusClass(cls)}
                  className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs font-semibold border transition-all whitespace-nowrap shrink-0 ${
                    activeSyllabusClass === cls
                      ? 'bg-[#D1FAE5] text-[#065F46] border-[#6EE7B7] shadow-2xs'
                      : 'bg-white text-slate-700 border-[#EAE6F0] hover:bg-[#FAF8FF]'
                  }`}
                >
                  {cls}
                </button>
              ))}
            </div>
          )}

          <div className="luxury-card rounded-3xl p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {activeSyllabusClass} — Monthly Syllabus (December 2026)
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  {completedCount} of {visibleSyllabus.length} topics covered ({progressPct}%)
                </p>
              </div>
              <div className="w-full sm:w-48 h-2.5 bg-[#F4F3F8] rounded-full overflow-hidden">
                <div
                  className="h-full pastel-ribbon transition-all duration-300"
                  style={{width: `${progressPct}%`}}
                />
              </div>
            </div>

            <div className="divide-y divide-[#F2EEF7]">
              {visibleSyllabus.map((item) => (
                <div
                  key={item.id}
                  className="w-full min-h-[52px] py-3 flex items-center justify-between gap-3 px-2.5 rounded-2xl hover:bg-[#FAF8FF] transition-colors"
                >
                  <button
                    type="button"
                    disabled={role === 'parent'}
                    onClick={() => toggleSyllabusItem(item.id)}
                    className="flex-1 flex items-center gap-3 min-w-0 text-left disabled:cursor-default"
                  >
                    {item.completed ? (
                      <CheckSquare className="w-5 h-5 text-[#047857] shrink-0" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-semibold ${
                          item.completed ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {item.topic}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.domain} · {item.month}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusLabel
                      label={item.completed ? 'Completed' : 'In Progress'}
                      tone={item.completed ? 'emerald' : 'lavender'}
                    />
                    {role !== 'parent' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Delete syllabus topic "${item.topic}"?`)) {
                            deleteSyllabusItem(item.id);
                          }
                        }}
                        aria-label={`Delete ${item.topic}`}
                        className="h-8 w-8 inline-flex items-center justify-center rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'circulars' && (
        <div className="space-y-3">
          {visibleCirculars.length === 0 ? (
            <EmptyState
              title="No notices sent yet"
              description="Send announcements to All Branches or pick a specific Branch, Class, or Division."
            />
          ) : (
            visibleCirculars.map((cir) => (
              <div
                key={cir.id}
                className={`luxury-card luxury-card-hover rounded-3xl p-5 border-l-4 ${
                  cir.priority === 'Important' ? 'border-l-[#FDBA74]' : 'border-l-[#93C5FD]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{cir.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Sent to:{' '}
                      {cir.targetBranchId === 'ALL'
                        ? 'All Branches'
                        : getBranchName(cir.targetBranchId)}{' '}
                      · {cir.targetClass === 'ALL' ? 'All Classes' : cir.targetClass} ·{' '}
                      {cir.targetDivision === 'ALL' ? 'All Divisions' : cir.targetDivision}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs text-slate-400">
                      {formatShortDate(cir.publishedDate)}
                    </span>
                    <StatusLabel label={cir.priority} tone={getToneForStatus(cir.priority)} />
                    {(role === 'super_admin' || role === 'admin' || role === 'branch_head') && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Delete notice "${cir.title}"?`)) {
                            deleteCircular(cir.id);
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
                <p className="mt-3 text-sm text-slate-700 leading-relaxed">{cir.body}</p>
                <p className="mt-3 text-xs text-slate-400">Published by {cir.publishedBy}</p>
              </div>
            ))
          )}
        </div>
      )}

      {/* Modals */}
      <Modal
        open={diaryModalOpen}
        onClose={() => setDiaryModalOpen(false)}
        title="Add Daily Diary Update"
        subtitle="Share meals, nap time, mood, and classroom photo with parents"
      >
        <form onSubmit={handlePostDiary} className="space-y-4">
          {role !== 'teacher' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <FieldLabel label="Branch" />
                <PastelSelect
                  ariaLabel="Branch"
                  disabled={role === 'branch_head'}
                  value={role === 'branch_head' ? branchHeadBranchId : dBranch}
                  onChange={setDBranch}
                  options={branches.map((b) => ({value: b.id, label: b.name}))}
                />
              </div>
              <div>
                <FieldLabel label="Class" />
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Meals Update" required />
              <input
                value={dMeals}
                onChange={(e) => setDMeals(e.target.value)}
                required
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Nap Time" required />
              <input
                value={dNap}
                onChange={(e) => setDNap(e.target.value)}
                required
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Child / Class Mood" />
              <PastelSelect
                ariaLabel="Child / Class Mood"
                value={dMood}
                onChange={(v) => setDMood(v as MoodOption)}
                options={MOODS.map((m) => ({value: m, label: m}))}
              />
            </div>
            <div>
              <FieldLabel label="Activity Photo" />
              <PastelSelect
                ariaLabel="Activity Photo"
                value={dPhoto}
                onChange={setDPhoto}
                options={PHOTO_PRESETS.map((p) => ({value: p.url, label: p.label}))}
              />
            </div>
          </div>

          <div>
            <FieldLabel label="What We Did Today" required />
            <textarea
              rows={3}
              required
              value={dNote}
              onChange={(e) => setDNote(e.target.value)}
              placeholder="Write about today's play, rhymes, drawing, or outdoor games..."
              className="w-full rounded-2xl border border-[#E5E0EE] bg-[#FCFBFE] px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FB7185] focus:ring-4 focus:ring-[#FFE4E8]/70"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDiaryModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" className={primaryButtonClassName}>
              Save &amp; Share
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={circularModalOpen}
        onClose={() => setCircularModalOpen(false)}
        title="Send School Notice"
        subtitle="Send to All Branches or choose a specific Branch, Class, and Division"
      >
        <form onSubmit={handlePublishCircular} className="space-y-4">
          <div>
            <FieldLabel label="Notice Title" required />
            <input
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              placeholder="e.g. Parent-Teacher Meeting Schedule"
              required
              className={inputClassName}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
          </div>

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

          <div>
            <FieldLabel label="Notice Message" required />
            <textarea
              rows={4}
              required
              value={cBody}
              onChange={(e) => setCBody(e.target.value)}
              placeholder="Write the full message for parents and staff..."
              className="w-full rounded-2xl border border-[#E5E0EE] bg-[#FCFBFE] px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FB7185] focus:ring-4 focus:ring-[#FFE4E8]/70"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCircularModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" className={primaryButtonClassName}>
              Send Notice
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={syllabusModalOpen}
        onClose={() => setSyllabusModalOpen(false)}
        title={`Add ${activeSyllabusClass} Learning Topic`}
      >
        <form onSubmit={handleAddMilestone} className="space-y-4">
          <div>
            <FieldLabel label="Learning Area" required />
            <PastelSelect
              ariaLabel="Learning Area"
              value={sDomain}
              onChange={setSDomain}
              options={[
                {value: 'Literacy', label: 'Reading & Writing'},
                {value: 'Numeracy', label: 'Numbers & Counting'},
                {value: 'Sensory & Motor', label: 'Play & Movement'},
                {value: 'Creative Arts', label: 'Art & Craft'},
                {value: 'Life Skills', label: 'Good Habits & Life Skills'},
              ]}
            />
          </div>
          <div>
            <FieldLabel label="Topic Name" required />
            <input
              value={sTopic}
              onChange={(e) => setSTopic(e.target.value)}
              placeholder="e.g. Tracing curved lines and letter S"
              required
              className={inputClassName}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSyllabusModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" className={primaryButtonClassName}>
              Add Topic
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
