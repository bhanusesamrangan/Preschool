import React, {useMemo, useState} from 'react';
import {BookOpen, CheckSquare, Megaphone, Plus, Square} from 'lucide-react';
import {useERP} from '../../context/ERPContext';
import {
  CLASS_NAMES,
  ClassName,
  DIVISION_NAMES,
  DivisionName,
  MoodOption,
} from '../../types/erp';
import {ACTIVITY_IMAGES, TODAY_ISO} from '../../data/seedData';
import {formatShortDate} from '../../lib/formatters';
import {
  EmptyState,
  FieldLabel,
  getToneForStatus,
  inputClassName,
  Modal,
  PageHeader,
  selectClassName,
  StatusLabel,
} from '../ui/SharedUI';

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
    selectedBranchId,
    teacherScope,
    parentStudentId,
    branches,
    students,
    diaryEntries,
    syllabusItems,
    circulars,
    getBranchName,
    addDiaryEntry,
    toggleSyllabusItem,
    addSyllabusItem,
    addCircular,
  } = useERP();

  const [tab, setTab] = useState<'diary' | 'syllabus' | 'circulars'>('diary');
  const [syllabusClass, setSyllabusClass] = useState<ClassName>(
    role === 'teacher' ? teacherScope.className : 'Nursery',
  );

  // Modals
  const [diaryModalOpen, setDiaryModalOpen] = useState(false);
  const [circularModalOpen, setCircularModalOpen] = useState(false);
  const [syllabusModalOpen, setSyllabusModalOpen] = useState(false);

  // Diary form
  const [dBranch, setDBranch] = useState(
    role === 'teacher'
      ? teacherScope.branchId
      : selectedBranchId === 'ALL'
        ? branches[0]?.id || 'br-main'
        : selectedBranchId,
  );
  const [dClass, setDClass] = useState<ClassName>(
    role === 'teacher' ? teacherScope.className : 'Nursery',
  );
  const [dDiv, setDDiv] = useState<DivisionName>(
    role === 'teacher' ? teacherScope.divisionName : 'Division A',
  );
  const [dMeals, setDMeals] = useState('Finished morning fruit bowl and warm lunch.');
  const [dNap, setDNap] = useState('12:45 PM – 1:45 PM');
  const [dMood, setDMood] = useState<MoodOption>('Cheerful');
  const [dNote, setDNote] = useState('');
  const [dPhoto, setDPhoto] = useState<string>(ACTIVITY_IMAGES.art);

  // Circular form
  const [cTitle, setCTitle] = useState('');
  const [cBody, setCBody] = useState('');
  const [cBranch, setCBranch] = useState<string>('ALL');
  const [cClass, setCClass] = useState<string>('ALL');
  const [cDiv, setCDiv] = useState<string>('ALL');
  const [cPriority, setCPriority] = useState<'Standard' | 'Important'>('Standard');

  // Syllabus form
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
      return selectedBranchId === 'ALL' || d.branchId === selectedBranchId;
    });
  }, [diaryEntries, role, parentChild, teacherScope, selectedBranchId]);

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
        selectedBranchId === 'ALL' ||
        c.targetBranchId === 'ALL' ||
        c.targetBranchId === selectedBranchId
      );
    });
  }, [circulars, role, parentChild, teacherScope, selectedBranchId]);

  const handlePostDiary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dNote.trim()) return;
    await addDiaryEntry({
      branchId: role === 'teacher' ? teacherScope.branchId : dBranch,
      className: role === 'teacher' ? teacherScope.className : dClass,
      divisionName: role === 'teacher' ? teacherScope.divisionName : dDiv,
      date: TODAY_ISO,
      meals: dMeals,
      napTime: dNap,
      mood: dMood,
      activityNote: dNote,
      photoUrl: dPhoto || undefined,
      teacherName: role === 'teacher' ? teacherScope.teacherName : 'Class Teacher',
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
      targetBranchId: cBranch,
      targetClass: cClass,
      targetDivision: cDiv,
      publishedBy: role === 'super_admin' ? 'Super Admin' : 'Admin Operations',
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
        title="Daily Diary, Class-Wise Syllabus & Circulars"
        subtitle={
          role === 'parent' && parentChild
            ? `Read-only classroom updates and circulars for ${parentChild.name} (${parentChild.className} · ${parentChild.divisionName})`
            : 'Share daily care updates, track Class-Wise monthly milestones, and broadcast circulars'
        }
        actions={
          role !== 'parent' ? (
            <>
              {tab === 'diary' && (
                <button
                  type="button"
                  onClick={() => setDiaryModalOpen(true)}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Post Daily Diary</span>
                </button>
              )}
              {tab === 'syllabus' && (
                <button
                  type="button"
                  onClick={() => setSyllabusModalOpen(true)}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Milestone</span>
                </button>
              )}
              {tab === 'circulars' && (role === 'super_admin' || role === 'admin') && (
                <button
                  type="button"
                  onClick={() => setCircularModalOpen(true)}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Publish Circular</span>
                </button>
              )}
            </>
          ) : undefined
        }
      />

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 mb-6 overflow-x-auto max-w-full w-fit">
        <button
          type="button"
          onClick={() => setTab('diary')}
          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            tab === 'diary' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Daily Care Diary</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('syllabus')}
          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            tab === 'syllabus' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CheckSquare className="w-4 h-4" />
          <span>Class-Wise Syllabus</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('circulars')}
          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            tab === 'circulars' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Megaphone className="w-4 h-4" />
          <span>Circulars ({visibleCirculars.length})</span>
        </button>
      </div>

      {/* TAB 1: DAILY CARE DIARY */}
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
                className="rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col"
              >
                {entry.photoUrl && (
                  <div className="aspect-[16/10] w-full bg-slate-100 overflow-hidden border-b border-slate-100">
                    <img
                      src={entry.photoUrl}
                      alt={`${entry.className} classroom activity`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        {entry.className} · {entry.divisionName} · {getBranchName(entry.branchId)}
                      </span>
                      <span className="font-mono">{formatShortDate(entry.date)}</span>
                    </div>
                    <p className="mt-2.5 text-sm text-slate-800 leading-relaxed">
                      {entry.activityNote}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-slate-100 text-xs">
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <span className="text-slate-500 block">Meals</span>
                      <span className="font-medium text-slate-900 mt-0.5 block">{entry.meals}</span>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <span className="text-slate-500 block">Nap Time</span>
                      <span className="font-medium text-slate-900 mt-0.5 block">{entry.napTime}</span>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <span className="text-slate-500 block">Mood · Teacher</span>
                      <span className="font-medium text-teal-800 mt-0.5 block">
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

      {/* TAB 2: CLASS-WISE SYLLABUS */}
      {tab === 'syllabus' && (
        <div className="space-y-4">
          {role !== 'teacher' && role !== 'parent' && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {CLASS_NAMES.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setSyllabusClass(cls)}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    activeSyllabusClass === cls
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cls}
                </button>
              ))}
            </div>
          )}

          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {activeSyllabusClass} — Class-Wise Syllabus (December 2026)
                </h2>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {completedCount} of {visibleSyllabus.length} milestones completed ({progressPct}%)
                </p>
              </div>
              <div className="w-full sm:w-44 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-600 transition-all duration-200"
                  style={{width: `${progressPct}%`}}
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {visibleSyllabus.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={role === 'parent'}
                  onClick={() => toggleSyllabusItem(item.id)}
                  className="w-full min-h-[52px] py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 px-2 rounded-xl transition-colors disabled:cursor-default"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.completed ? (
                      <CheckSquare className="w-5 h-5 text-teal-700 shrink-0" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium ${
                          item.completed ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {item.topic}
                      </p>
                      <p className="text-xs text-slate-500">{item.domain} · {item.month}</p>
                    </div>
                  </div>
                  <StatusLabel
                    label={item.completed ? 'Completed' : 'In Progress'}
                    tone={item.completed ? 'emerald' : 'slate'}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CIRCULARS */}
      {tab === 'circulars' && (
        <div className="space-y-3">
          {visibleCirculars.length === 0 ? (
            <EmptyState
              title="No circulars published"
              description="Publish announcements targeted to All Branches or a specific Branch, Class, or Division."
            />
          ) : (
            visibleCirculars.map((cir) => (
              <div key={cir.id} className="rounded-2xl bg-white border border-slate-200 p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{cir.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Audience: {cir.targetBranchId === 'ALL' ? 'All Branches' : getBranchName(cir.targetBranchId)} ·{' '}
                      {cir.targetClass === 'ALL' ? 'All Classes' : cir.targetClass} ·{' '}
                      {cir.targetDivision === 'ALL' ? 'All Divisions' : cir.targetDivision}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-mono text-slate-400">
                      {formatShortDate(cir.publishedDate)}
                    </span>
                    <StatusLabel label={cir.priority} tone={getToneForStatus(cir.priority)} />
                  </div>
                </div>
                <p className="mt-3 text-sm text-slate-700 leading-relaxed">{cir.body}</p>
                <p className="mt-3 text-xs text-slate-400">Published by {cir.publishedBy}</p>
              </div>
            ))
          )}
        </div>
      )}

      {/* Post Diary Modal */}
      <Modal
        open={diaryModalOpen}
        onClose={() => setDiaryModalOpen(false)}
        title="Post Daily Care Diary"
        subtitle="Log meals, nap times, mood, and classroom activity photo"
      >
        <form onSubmit={handlePostDiary} className="space-y-4">
          {role !== 'teacher' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <FieldLabel label="Branch" />
                <select
                  value={dBranch}
                  onChange={(e) => setDBranch(e.target.value)}
                  className={selectClassName}
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel label="Class" />
                <select
                  value={dClass}
                  onChange={(e) => setDClass(e.target.value as ClassName)}
                  className={selectClassName}
                >
                  {CLASS_NAMES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel label="Division" />
                <select
                  value={dDiv}
                  onChange={(e) => setDDiv(e.target.value as DivisionName)}
                  className={selectClassName}
                >
                  {DIVISION_NAMES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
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
              <select
                value={dMood}
                onChange={(e) => setDMood(e.target.value as MoodOption)}
                className={selectClassName}
              >
                {MOODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel label="Activity Photo" />
              <select
                value={dPhoto}
                onChange={(e) => setDPhoto(e.target.value)}
                className={selectClassName}
              >
                {PHOTO_PRESETS.map((p) => (
                  <option key={p.label} value={p.url}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <FieldLabel label="Classroom Activity Summary" required />
            <textarea
              rows={3}
              required
              value={dNote}
              onChange={(e) => setDNote(e.target.value)}
              placeholder="Describe today's sensory play, phonics circle, art, or outdoor activity..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDiaryModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
            >
              Publish Diary Entry
            </button>
          </div>
        </form>
      </Modal>

      {/* Publish Circular Modal */}
      <Modal
        open={circularModalOpen}
        onClose={() => setCircularModalOpen(false)}
        title="Publish School Circular"
        subtitle="Target All Branches or a specific Branch, Class, and Division"
      >
        <form onSubmit={handlePublishCircular} className="space-y-4">
          <div>
            <FieldLabel label="Circular Title" required />
            <input
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              placeholder="e.g. PTM Schedule — Term 2"
              required
              className={inputClassName}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <FieldLabel label="Target Branch" />
              <select
                value={cBranch}
                onChange={(e) => setCBranch(e.target.value)}
                className={selectClassName}
              >
                <option value="ALL">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel label="Target Class" />
              <select
                value={cClass}
                onChange={(e) => setCClass(e.target.value)}
                className={selectClassName}
              >
                <option value="ALL">All Classes</option>
                {CLASS_NAMES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel label="Target Division" />
              <select
                value={cDiv}
                onChange={(e) => setCDiv(e.target.value)}
                className={selectClassName}
              >
                <option value="ALL">All Divisions</option>
                {DIVISION_NAMES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <FieldLabel label="Priority" />
            <select
              value={cPriority}
              onChange={(e) => setCPriority(e.target.value as 'Standard' | 'Important')}
              className={selectClassName}
            >
              <option value="Standard">Standard</option>
              <option value="Important">Important</option>
            </select>
          </div>

          <div>
            <FieldLabel label="Message Body" required />
            <textarea
              rows={4}
              required
              value={cBody}
              onChange={(e) => setCBody(e.target.value)}
              placeholder="Write the full circular announcement for parents and staff..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCircularModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
            >
              Publish Circular
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Syllabus Milestone Modal */}
      <Modal
        open={syllabusModalOpen}
        onClose={() => setSyllabusModalOpen(false)}
        title={`Add ${activeSyllabusClass} Syllabus Milestone`}
      >
        <form onSubmit={handleAddMilestone} className="space-y-4">
          <div>
            <FieldLabel label="Learning Domain" required />
            <select
              value={sDomain}
              onChange={(e) => setSDomain(e.target.value)}
              className={selectClassName}
            >
              <option value="Literacy">Literacy</option>
              <option value="Numeracy">Numeracy</option>
              <option value="Sensory & Motor">Sensory &amp; Motor</option>
              <option value="Creative Arts">Creative Arts</option>
              <option value="Life Skills">Life Skills</option>
            </select>
          </div>
          <div>
            <FieldLabel label="Milestone Topic" required />
            <input
              value={sTopic}
              onChange={(e) => setSTopic(e.target.value)}
              placeholder="e.g. Tracing curved strokes and letter S"
              required
              className={inputClassName}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSyllabusModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 text-sm font-medium text-white hover:bg-teal-800"
            >
              Add Milestone
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
