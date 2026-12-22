export const TODAY_ISO = '2026-12-08';

export const ACTIVITY_IMAGES = {
  art: '/images/activity_art_painting_1796729512950.jpg',
  blocks: '/images/activity_montessori_blocks_1796729514859.jpg',
  garden: '/images/activity_garden_sensory_1796729514883.jpg',
} as const;

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatShortDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTime12(timeStr?: string | null): string {
  const raw = (timeStr || '').trim();
  if (!raw) return '—';
  const amPmMatch = /^(\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(raw);
  if (amPmMatch) {
    const h = Number(amPmMatch[1]);
    const h12 = h === 0 ? 12 : h > 12 ? h % 12 : h;
    return `${h12}:${amPmMatch[2]} ${amPmMatch[3].toUpperCase()}`;
  }
  const m24 = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(raw);
  if (!m24) return raw;
  const hh = Number(m24[1]);
  const mm = m24[2];
  if (Number.isNaN(hh) || hh < 0 || hh > 23) return raw;
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${mm} ${suffix}`;
}

export interface ParsedClassShift {
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  totalMinutes: number;
  label: string;
}

function to24From12Str(time12: string): string | null {
  const m = /^(\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(time12.trim());
  if (!m) return null;
  let hh = Number(m[1]);
  const mm = Number(m[2]);
  const suffix = m[3].toUpperCase();
  if (Number.isNaN(hh) || Number.isNaN(mm) || hh < 1 || hh > 12 || mm < 0 || mm > 59) {
    return null;
  }
  if (suffix === 'PM' && hh < 12) hh += 12;
  if (suffix === 'AM' && hh === 12) hh = 0;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function time24ToMinutes(time24: string): number {
  const [hh, mm] = time24.split(':').map(Number);
  return (hh || 0) * 60 + (mm || 0);
}

export function parseClassShiftTimes(shift?: string | null): ParsedClassShift | null {
  const raw = (shift || '').trim();
  if (!raw) return null;

  let startTime: string | null = null;
  let endTime: string | null = null;

  const m12 = /(\d{1,2}:\d{2}\s*[AP]M)\s*[-–—]\s*(\d{1,2}:\d{2}\s*[AP]M)/i.exec(raw);
  if (m12) {
    startTime = to24From12Str(m12[1]);
    endTime = to24From12Str(m12[2]);
  } else {
    const m24 = /(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})/.exec(raw);
    if (m24) {
      const [sh, sm] = m24[1].split(':').map(Number);
      const [eh, em] = m24[2].split(':').map(Number);
      if (sh <= 23 && sm <= 59 && eh <= 23 && em <= 59) {
        startTime = `${String(sh).padStart(2, '0')}:${String(sm).padStart(2, '0')}`;
        endTime = `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
      }
    }
  }

  if (!startTime || !endTime) return null;
  const startMinutes = time24ToMinutes(startTime);
  const endMinutes = time24ToMinutes(endTime);
  if (endMinutes <= startMinutes) return null;

  return {
    startTime,
    endTime,
    startMinutes,
    endMinutes,
    totalMinutes: endMinutes - startMinutes,
    label: raw,
  };
}

export function formatDurationCompact(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

export function formatTimestamp12(ts?: string | null): string {
  const raw = (ts || '').trim();
  if (!raw) return '—';
  const spaceMatch = /^(\d{4}-\d{2}-\d{2})[T\s](\d{1,2}:\d{2})(?::\d{2})?/.exec(raw);
  if (spaceMatch) {
    return `${formatShortDate(spaceMatch[1])} · ${formatTime12(spaceMatch[2])}`;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  const datePart = parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = parsed.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart} · ${timePart}`;
}

export function daysOverdue(dueDateIso: string, referenceIso = TODAY_ISO): number {
  const due = new Date(`${dueDateIso}T00:00:00`).getTime();
  const ref = new Date(`${referenceIso}T00:00:00`).getTime();
  if (Number.isNaN(due) || Number.isNaN(ref)) return 0;
  const diff = Math.floor((ref - due) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

export function getFeeStatus(
  annualFee: number,
  discountAmount: number,
  paidAmount: number,
  dueDate: string,
): 'Paid' | 'Pending' | 'Overdue' {
  const net = Math.max(0, annualFee - discountAmount);
  const balance = Math.max(0, net - paidAmount);
  if (balance <= 0) return 'Paid';
  if (daysOverdue(dueDate) > 0) return 'Overdue';
  return 'Pending';
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getGreeting(name?: string, suffix?: string, now = new Date()): string {
  const hour = now.getHours();
  const base = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return base;
  const shortName = parts[0].endsWith('.') && parts[1] ? `${parts[0]} ${parts[1]}` : parts[0];
  const cleanSuffix = (suffix || '').trim();
  const displayName =
    cleanSuffix && shortName.toLowerCase() !== cleanSuffix.toLowerCase()
      ? `${shortName} ${cleanSuffix}`
      : shortName;
  return `${base}, ${displayName}`;
}

const FEMALE_FIRST_NAMES = new Set([
  'aditi', 'aishwarya', 'ananya', 'anita', 'anjali', 'anushka', 'archana', 'asha', 'aarti', 'arti',
  'bhavna', 'deepa', 'devika', 'divya', 'gauri', 'geeta', 'jyoti', 'kalyani', 'kavita', 'ketaki',
  'komal', 'lakshmi', 'madhuri', 'manisha', 'meera', 'megha', 'monika', 'mrunal', 'mugdha',
  'namrata', 'neha', 'nidhi', 'nisha', 'pallavi', 'pooja', 'prajakta', 'prachi', 'priya',
  'radhika', 'rashmi', 'rasika', 'rekha', 'ritu', 'rohini', 'roshni', 'rupali', 'sakshi',
  'samruddhi', 'sana', 'sayali', 'seema', 'shalini', 'shilpa', 'shraddha', 'shruti', 'shweta',
  'smita', 'sneha', 'sonali', 'sujata', 'sunita', 'supriya', 'swati', 'tanvi', 'tejal',
  'vaishali', 'vandana', 'varsha', 'vidya', 'sarika', 'suvarna', 'pallavi', 'priyanka',
]);

const MALE_FIRST_NAMES = new Set([
  'abhijeet', 'abhishek', 'ajay', 'akash', 'alok', 'amit', 'amol', 'anirban', 'ankit', 'arjun',
  'ashish', 'avinash', 'chinmay', 'deepak', 'dev', 'dinesh', 'farhan', 'ganesh', 'gaurav',
  'girish', 'harish', 'harsh', 'hemant', 'kamlesh', 'karthik', 'kunal', 'mahesh', 'makarand',
  'mandar', 'manish', 'manoj', 'mayur', 'milind', 'mohit', 'mukesh', 'nachiket', 'naresh',
  'neeraj', 'nikhil', 'nitin', 'omkar', 'pankaj', 'paresh', 'pranav', 'prasad', 'prashant',
  'pratik', 'rahul', 'raj', 'rajeev', 'rajesh', 'rakesh', 'ramesh', 'rohan', 'rohit',
  'sachin', 'sameer', 'sandeep', 'sandesh', 'sanjay', 'sanjeev', 'satish', 'saurabh',
  'shrikant', 'siddharth', 'sumit', 'suresh', 'swapnil', 'tarun', 'tushar', 'umesh',
  'varun', 'vijay', 'vikram', 'vinayak', 'vishal', 'vivek', 'yash', 'yogesh',
]);

export function inferParentRelation(student?: {
  parentName?: string;
  parentRelation?: string;
}): 'Father' | 'Mother' | '' {
  if (!student) return '';
  const explicitRel = (student.parentRelation || '').trim().toLowerCase();
  if (explicitRel === 'mother' || explicitRel === 'mom') return 'Mother';
  if (explicitRel === 'father' || explicitRel === 'dad') return 'Father';

  const name = (student.parentName || '').trim();
  const normalizedName = name.toLowerCase();
  const tokens = normalizedName.split(/\s+/).filter(Boolean);
  const firstToken = tokens[0] || '';

  if (/^(mrs|ms|miss|smt)\.?$/.test(firstToken)) return 'Mother';
  if (/^(mr|shri)\.?$/.test(firstToken)) return 'Father';

  const firstNameClean = firstToken.replace(/[^a-z]/g, '');
  if (FEMALE_FIRST_NAMES.has(firstNameClean)) return 'Mother';
  if (MALE_FIRST_NAMES.has(firstNameClean)) return 'Father';

  return '';
}

export function getParentHonorific(
  parentName?: string,
  student?: {
    parentName?: string;
    parentRelation?: string;
  },
): 'Sir' | 'Mam' | 'Sir/Mam' {
  const effectiveStudent = student
    ? {
        ...student,
        parentName: parentName || student.parentName,
        // If overriding parentName differs from stored student.parentName, don't let stored parentRelation override name check
        parentRelation:
          parentName &&
          student.parentName &&
          parentName.trim().toLowerCase() !== student.parentName.trim().toLowerCase()
            ? ''
            : student.parentRelation,
      }
    : {parentName};

  const inferred = inferParentRelation(effectiveStudent);
  if (inferred === 'Father') return 'Sir';
  if (inferred === 'Mother') return 'Mam';
  return 'Sir/Mam';
}

/**
 * Formats free-text input into Title Case (each word capitalized) while
 * preserving whitespace and punctuation.
 */
export function toTitleCaseInput(value: string): string {
  return value.replace(
    /(^|[\s,(/-])([A-Za-z])([A-Za-z']*)/g,
    (_m, sep: string, first: string, rest: string) =>
      `${sep}${first.toUpperCase()}${rest.toLowerCase()}`,
  );
}

/**
 * Returns distinct class names created in class divisions (or fallback defaults),
 * keeping standard preschool classes ordered first followed by custom classes.
 */
export function getDistinctClasses(
  divisions: Array<{branchId: string; className: string}>,
  branchId?: string,
  fallbackDefaults: readonly string[] = [],
): string[] {
  const DEFAULT_ORDER = ['Playgroup', 'Nursery', 'Jr. KG', 'Sr. KG'];
  const filtered =
    branchId && branchId !== 'ALL'
      ? divisions.filter((d) => d.branchId === branchId)
      : divisions;
  const set = new Set<string>(
    filtered.map((d) => d.className.trim()).filter(Boolean),
  );
  if (set.size === 0) {
    for (const def of fallbackDefaults) set.add(def);
  }
  return Array.from(set).sort((a, b) => {
    const ia = DEFAULT_ORDER.indexOf(a);
    const ib = DEFAULT_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

export function getStructureHeadAmount(
  fs: {
    admissionFee: number;
    tuitionFee: number;
    termFee: number;
    kitActivityFee: number;
    transportFee: number;
    headAmounts?: Record<string, number>;
  },
  headId: string,
): number {
  if (fs.headAmounts && fs.headAmounts[headId] !== undefined) {
    return Number(fs.headAmounts[headId]) || 0;
  }
  switch (headId) {
    case 'fh-academic':
      return fs.tuitionFee || 0;
    case 'fh-fitkids':
      return fs.transportFee || 0;
    default:
      return 0;
  }
}

export function splitFullName(fullName: string): {first: string; middle: string; surname: string} {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return {first: '', middle: '', surname: ''};
  if (parts.length === 1) return {first: parts[0], middle: '', surname: ''};
  if (parts.length === 2) return {first: parts[0], middle: '', surname: parts[1]};
  return {
    first: parts[0],
    middle: parts.slice(1, -1).join(' '),
    surname: parts[parts.length - 1],
  };
}

export function joinFullName(first: string, middle: string, surname: string): string {
  return [first.trim(), middle.trim(), surname.trim()].filter(Boolean).join(' ');
}

export function getStructureTotal(
  fs: {
    admissionFee: number;
    tuitionFee: number;
    termFee: number;
    kitActivityFee: number;
    transportFee: number;
    headAmounts?: Record<string, number>;
  },
  activeHeads?: Array<{id: string}>,
): number {
  if (activeHeads && activeHeads.length > 0) {
    return activeHeads.reduce((sum, h) => sum + getStructureHeadAmount(fs, h.id), 0);
  }
  if (fs.headAmounts && Object.keys(fs.headAmounts).length > 0) {
    return Object.values(fs.headAmounts).reduce((sum, v) => sum + (Number(v) || 0), 0);
  }
  return (
    (fs.admissionFee || 0) +
    (fs.tuitionFee || 0) +
    (fs.termFee || 0) +
    (fs.kitActivityFee || 0) +
    (fs.transportFee || 0)
  );
}

export function computeFeeHeadDiscountRupees(
  headAmount: number,
  rule?: {type: 'percent' | 'fixed'; value: number} | null,
): number {
  const safeAmt = Math.max(0, Math.round(Number(headAmount) || 0));
  if (!rule || safeAmt <= 0) return 0;
  const rawVal = Math.max(0, Number(rule.value) || 0);
  if (rawVal <= 0) return 0;
  if (rule.type === 'percent') {
    const pct = Math.min(100, rawVal);
    return Math.min(safeAmt, Math.round((safeAmt * pct) / 100));
  }
  return Math.min(safeAmt, Math.round(rawVal));
}

export const DEFAULT_ANNUAL_DUE_DATE = '2027-03-31';

export interface AcademicTermSchedule {
  sessionStartDate: string;
  sessionEndDate: string;
  term1EndDate: string;
  term2StartDate: string;
  term2EndDate: string;
  isTerm2Period: boolean;
  isTerm1PastDue: boolean;
}

export function splitTermAmount(totalAmount: number): {term1: number; term2: number} {
  const safe = Math.max(0, Math.round(Number(totalAmount) || 0));
  const term1 = Math.ceil(safe / 2);
  const term2 = Math.max(0, safe - term1);
  return {term1, term2};
}

export function getAcademicSessionTermSchedule(
  branchAcademicYear?: string | null,
  academicSessions: Array<{
    name: string;
    startDate?: string;
    endDate: string;
    isActive?: boolean;
  }> = [],
  referenceIso = TODAY_ISO,
): AcademicTermSchedule {
  const matched = branchAcademicYear
    ? academicSessions.find(
        (s) => s.name.trim().toLowerCase() === branchAcademicYear.trim().toLowerCase(),
      )
    : undefined;
  const active = matched || academicSessions.find((s) => s.isActive) || academicSessions[0];
  const sessionEndDate = active?.endDate || DEFAULT_ANNUAL_DUE_DATE;

  const endYearMatch = /^(\d{4})-(\d{2})/.exec(sessionEndDate);
  const endYear = endYearMatch ? Number(endYearMatch[1]) : 2027;
  const defaultStartYear = endYear - 1;
  const sessionStartDate = active?.startDate || `${defaultStartYear}-04-01`;

  const startMatch = /^(\d{4})-(\d{2})/.exec(sessionStartDate);
  const startYear = startMatch ? Number(startMatch[1]) : defaultStartYear;
  const startMonth = startMatch ? Number(startMatch[2]) : 4;
  // First Term covers up to October end; Second Term starts November 1 onwards.
  const term1Year = startMonth >= 11 ? startYear + 1 : startYear;
  const term1EndDate = `${term1Year}-10-31`;
  const term2StartDate = `${term1Year}-11-01`;
  const term2EndDate = sessionEndDate;

  return {
    sessionStartDate,
    sessionEndDate,
    term1EndDate,
    term2StartDate,
    term2EndDate,
    isTerm2Period: referenceIso >= term2StartDate,
    isTerm1PastDue: referenceIso > term1EndDate,
  };
}

export function getAcademicYearEndDate(
  branchAcademicYear?: string | null,
  academicSessions: Array<{name: string; endDate: string; isActive?: boolean}> = [],
): string {
  return getAcademicSessionTermSchedule(branchAcademicYear, academicSessions).sessionEndDate;
}

export interface LedgerFeeHeadInput {
  id: string;
  ownerId: string;
  name: string;
  frequency: 'One-Time' | 'Annual' | 'Term' | 'Monthly';
  isOptional: boolean;
  isActive: boolean;
  sortOrder: number;
  description: string;
}

export interface LedgerTransactionInput {
  id: string;
  studentId: string;
  academicYear?: string;
  amount: number;
  feeHead: string;
  date: string;
  status: string;
}

export interface StudentHeadLedgerRow {
  head: LedgerFeeHeadInput;
  baseHeadId: string;
  baseHeadName: string;
  termPhase: 'term1' | 'term2' | null;
  periodLabel: string;
  dueDate: string;
  gross: number;
  rule?: {type: 'percent' | 'fixed'; value: number};
  discountRupees: number;
  net: number;
  alreadyPaid: number;
  remaining: number;
  carryForwardFromId?: string;
  carryForwardAmount: number;
  carriedForwardToTerm2: boolean;
  effectiveRemaining: number;
}

function allocateLedgerCandidates(
  candidates: Array<{id: string; orderIdx: number; priority?: number}>,
  remainingByHead: Record<string, number>,
  totalAmount: number,
  targetAlloc: Record<string, number>,
): number {
  let rem = Math.max(0, Math.round(totalAmount));
  if (rem <= 0) return 0;

  const sorted = [...candidates]
    .filter((c) => (remainingByHead[c.id] ?? 0) > 0)
    .sort((a, b) => {
      const pDiff = (a.priority ?? 0) - (b.priority ?? 0);
      if (pDiff !== 0) return pDiff;
      const diff = (remainingByHead[a.id] ?? 0) - (remainingByHead[b.id] ?? 0);
      return diff !== 0 ? diff : a.orderIdx - b.orderIdx;
    });

  for (const c of sorted) {
    if (rem <= 0) break;
    const due = remainingByHead[c.id] ?? 0;
    const take = Math.min(due, rem);
    remainingByHead[c.id] = due - take;
    targetAlloc[c.id] = (targetAlloc[c.id] ?? 0) + take;
    rem -= take;
  }
  return rem;
}

export function buildStudentHeadLedger<
  TFs extends {
    id: string;
    branchId: string;
    className: string;
    admissionFee: number;
    tuitionFee: number;
    termFee: number;
    kitActivityFee: number;
    transportFee: number;
    headAmounts?: Record<string, number>;
  },
  THead extends LedgerFeeHeadInput,
>(
  student: {
    id: string;
    branchId: string;
    academicYear?: string;
    feeOverride?: boolean;
    feeHeadAmounts?: Record<string, number>;
    feeHeadDiscounts?: Record<string, {type: 'percent' | 'fixed'; value: number}>;
    paidAmount: number;
    dueDate: string;
  },
  mappedStructure: TFs | null,
  activeFeeHeads: THead[],
  discountTotal: number,
  allTransactions: LedgerTransactionInput[],
  termSchedule?: AcademicTermSchedule,
): {
  rows: StudentHeadLedgerRow[];
  hasHeadDiscounts: boolean;
  termSchedule: AcademicTermSchedule;
} {
  const schedule = termSchedule || getAcademicSessionTermSchedule(undefined, []);
  const customHeads =
    student.feeOverride &&
    student.feeHeadAmounts &&
    Object.keys(student.feeHeadAmounts).length > 0
      ? student.feeHeadAmounts
      : null;

  const hasHeadDiscounts = Boolean(
    student.feeHeadDiscounts &&
      Object.values(student.feeHeadDiscounts).some((d) => Number(d?.value) > 0),
  );

  const realHeadEntries = activeFeeHeads.map((h, idx) => {
    const gross = customHeads
      ? Math.max(0, Math.round(Number(customHeads[h.id]) || 0))
      : mappedStructure
        ? getStructureHeadAmount(mappedStructure, h.id)
        : 0;
    const rule = student.feeHeadDiscounts?.[h.id];
    const discountRupees = hasHeadDiscounts ? computeFeeHeadDiscountRupees(gross, rule) : 0;
    const net = Math.max(0, gross - discountRupees);
    return {head: h, idx, gross, rule, discountRupees, net};
  });

  // Deduct unattributed flat discount starting from highest-value head so head dues match netFee.
  const effectiveNetByRealHead: Record<string, number> = Object.fromEntries(
    realHeadEntries.map((r) => [r.head.id, r.net]),
  );
  if (!hasHeadDiscounts && discountTotal > 0) {
    let flatLeft = Math.max(0, Math.round(discountTotal));
    const descOrder = [...realHeadEntries].sort((a, b) => b.net - a.net || a.idx - b.idx);
    for (const r of descOrder) {
      if (flatLeft <= 0) break;
      const cur = effectiveNetByRealHead[r.head.id] ?? 0;
      const cut = Math.min(cur, flatLeft);
      effectiveNetByRealHead[r.head.id] = cur - cut;
      flatLeft -= cut;
    }
  }

  interface ExpandedEntry {
    head: LedgerFeeHeadInput;
    baseHeadId: string;
    baseHeadName: string;
    termPhase: 'term1' | 'term2' | null;
    periodLabel: string;
    dueDate: string;
    gross: number;
    rule?: {type: 'percent' | 'fixed'; value: number};
    discountRupees: number;
    net: number;
    orderIdx: number;
    siblingTerm1Id?: string;
  }

  const baseRows: ExpandedEntry[] = [];
  for (const r of realHeadEntries) {
    const effectiveNet = effectiveNetByRealHead[r.head.id] ?? 0;
    if (r.head.frequency === 'Term') {
      const {term1: grossT1, term2: grossT2} = splitTermAmount(r.gross);
      const {term1: netT1, term2: netT2} = splitTermAmount(effectiveNet);
      const term1Id = `${r.head.id}::term1`;
      const term2Id = `${r.head.id}::term2`;
      baseRows.push({
        head: {
          ...r.head,
          id: term1Id,
          name: `${r.head.name} (1st Term)`,
        },
        baseHeadId: r.head.id,
        baseHeadName: r.head.name,
        termPhase: 'term1',
        periodLabel: `1st Term · Till ${formatShortDate(schedule.term1EndDate)}`,
        dueDate: schedule.term1EndDate,
        gross: grossT1,
        rule: r.rule,
        discountRupees: Math.max(0, grossT1 - netT1),
        net: netT1,
        orderIdx: baseRows.length,
      });
      baseRows.push({
        head: {
          ...r.head,
          id: term2Id,
          name: `${r.head.name} (2nd Term)`,
        },
        baseHeadId: r.head.id,
        baseHeadName: r.head.name,
        termPhase: 'term2',
        periodLabel: `2nd Term · Nov Onwards`,
        dueDate: schedule.term2EndDate,
        gross: grossT2,
        rule: r.rule,
        discountRupees: Math.max(0, grossT2 - netT2),
        net: netT2,
        orderIdx: baseRows.length,
        siblingTerm1Id: term1Id,
      });
    } else {
      baseRows.push({
        head: r.head,
        baseHeadId: r.head.id,
        baseHeadName: r.head.name,
        termPhase: null,
        periodLabel: r.head.frequency,
        dueDate: r.head.frequency === 'Annual' ? schedule.sessionEndDate : student.dueDate,
        gross: r.gross,
        rule: r.rule,
        discountRupees: r.discountRupees,
        net: effectiveNet,
        orderIdx: baseRows.length,
      });
    }
  }

  const remainingByHead: Record<string, number> = Object.fromEntries(
    baseRows.map((r) => [r.head.id, r.net]),
  );
  const alreadyPaidByHead: Record<string, number> = Object.fromEntries(
    baseRows.map((r) => [r.head.id, 0]),
  );

  const stuSession = student.academicYear?.trim().toLowerCase() || '';
  const activeTxs = allTransactions
    .filter(
      (t) =>
        t.studentId === student.id &&
        t.status !== 'Cancelled' &&
        (!stuSession || !t.academicYear || t.academicYear.trim().toLowerCase() === stuSession),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  const allCandidates = baseRows.map((r) => ({id: r.head.id, orderIdx: r.orderIdx}));
  let txSum = 0;

  for (const tx of activeTxs) {
    const amt = Math.max(0, Math.round(Number(tx.amount) || 0));
    txSum += amt;
    if (amt <= 0) continue;

    const tokens = String(tx.feeHead || '')
      .split('+')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const matchedMap = new Map<string, {id: string; orderIdx: number; priority?: number}>();
    for (const r of baseRows) {
      const lowerRowName = r.head.name.trim().toLowerCase();
      const lowerBaseName = r.baseHeadName.trim().toLowerCase();
      if (tokens.includes(lowerRowName)) {
        matchedMap.set(r.head.id, {
          id: r.head.id,
          orderIdx: r.orderIdx,
          priority: r.termPhase === 'term1' ? 0 : 1,
        });
        // A receipt issued for 2nd Term while Term 1 still has unpaid balance settles carried-forward Term 1 first.
        if (r.termPhase === 'term2' && r.siblingTerm1Id && (remainingByHead[r.siblingTerm1Id] ?? 0) > 0) {
          const t1 = baseRows.find((x) => x.head.id === r.siblingTerm1Id);
          if (t1 && !matchedMap.has(t1.head.id)) {
            matchedMap.set(t1.head.id, {id: t1.head.id, orderIdx: t1.orderIdx, priority: 0});
          }
        }
      } else if (r.termPhase && tokens.includes(lowerBaseName)) {
        matchedMap.set(r.head.id, {
          id: r.head.id,
          orderIdx: r.orderIdx,
          priority: r.termPhase === 'term1' ? 0 : 1,
        });
      }
    }

    const matchedCandidates = Array.from(matchedMap.values());
    const leftover =
      matchedCandidates.length > 0
        ? allocateLedgerCandidates(matchedCandidates, remainingByHead, amt, alreadyPaidByHead)
        : amt;
    if (leftover > 0) {
      allocateLedgerCandidates(allCandidates, remainingByHead, leftover, alreadyPaidByHead);
    }
  }

  const extraLegacyPaid = Math.max(0, Math.round(Number(student.paidAmount) || 0) - txSum);
  if (extraLegacyPaid > 0) {
    allocateLedgerCandidates(allCandidates, remainingByHead, extraLegacyPaid, alreadyPaidByHead);
  }

  const rows: StudentHeadLedgerRow[] = baseRows.map((r) => {
    const remaining = remainingByHead[r.head.id] ?? 0;
    const siblingTerm1Remaining =
      r.termPhase === 'term2' && r.siblingTerm1Id ? remainingByHead[r.siblingTerm1Id] ?? 0 : 0;
    const carryForwardAmount =
      r.termPhase === 'term2' && schedule.isTerm2Period && siblingTerm1Remaining > 0
        ? siblingTerm1Remaining
        : 0;
    const term2SiblingRow =
      r.termPhase === 'term1' ? baseRows.find((x) => x.siblingTerm1Id === r.head.id) : undefined;
    const carriedForwardToTerm2 =
      r.termPhase === 'term1' &&
      Boolean(term2SiblingRow) &&
      schedule.isTerm2Period &&
      remaining > 0;

    return {
      head: r.head,
      baseHeadId: r.baseHeadId,
      baseHeadName: r.baseHeadName,
      termPhase: r.termPhase,
      periodLabel: r.periodLabel,
      dueDate: r.dueDate,
      gross: r.gross,
      rule: r.rule,
      discountRupees: r.discountRupees,
      net: r.net,
      alreadyPaid: alreadyPaidByHead[r.head.id] ?? 0,
      remaining,
      carryForwardFromId: carryForwardAmount > 0 ? r.siblingTerm1Id : undefined,
      carryForwardAmount,
      carriedForwardToTerm2,
      effectiveRemaining: remaining + carryForwardAmount,
    };
  });

  return {rows, hasHeadDiscounts, termSchedule: schedule};
}

export function allocateCurrentPaymentLowestFirst(
  ledgerRows: StudentHeadLedgerRow[],
  selectedNames: string[],
  enteredAmount: number,
): {
  allocatedByHead: Record<string, number>;
  displayAllocatedByHead: Record<string, number>;
  effectiveDueByHead: Record<string, number>;
  allocatedRows: Array<StudentHeadLedgerRow & {allocated: number}>;
  totalAllocated: number;
  unallocatedAmount: number;
} {
  const remainingCopy: Record<string, number> = Object.fromEntries(
    ledgerRows.map((r) => [r.head.id, r.remaining]),
  );
  const selectedSet = new Set(selectedNames);
  const directSelectedIds = new Set(
    ledgerRows.filter((r) => selectedSet.has(r.head.name)).map((r) => r.head.id),
  );

  // Effective due per row without double-counting Term 1 when both 1st Term and 2nd Term are selected.
  const effectiveDueByHead: Record<string, number> = {};
  for (const r of ledgerRows) {
    const includeCarry =
      r.carryForwardFromId &&
      r.carryForwardAmount > 0 &&
      !directSelectedIds.has(r.carryForwardFromId);
    effectiveDueByHead[r.head.id] = r.remaining + (includeCarry ? r.carryForwardAmount : 0);
  }

  // Selected items sorted lowest effective due first (orderIdx breaks ties).
  const selectedItems = ledgerRows
    .map((row, orderIdx) => ({row, orderIdx, due: effectiveDueByHead[row.head.id] ?? 0}))
    .filter(({row, due}) => selectedSet.has(row.head.name) && due > 0)
    .sort((a, b) => {
      const diff = a.due - b.due;
      return diff !== 0 ? diff : a.orderIdx - b.orderIdx;
    });

  const allocatedByHead: Record<string, number> = {};
  const displayAllocatedByHead: Record<string, number> = {};
  let rem = Math.max(0, Math.round(Number(enteredAmount) || 0));

  for (const {row} of selectedItems) {
    if (rem <= 0) break;
    let itemTotal = 0;

    // If 2nd Term carries unpaid 1st Term and 1st Term isn't separately selected, settle 1st Term first.
    if (
      row.carryForwardFromId &&
      row.carryForwardAmount > 0 &&
      !directSelectedIds.has(row.carryForwardFromId)
    ) {
      const t1Due = remainingCopy[row.carryForwardFromId] ?? 0;
      if (t1Due > 0 && rem > 0) {
        const takeT1 = Math.min(t1Due, rem);
        remainingCopy[row.carryForwardFromId] = t1Due - takeT1;
        allocatedByHead[row.carryForwardFromId] =
          (allocatedByHead[row.carryForwardFromId] ?? 0) + takeT1;
        itemTotal += takeT1;
        rem -= takeT1;
      }
    }

    const ownDue = remainingCopy[row.head.id] ?? 0;
    if (ownDue > 0 && rem > 0) {
      const takeOwn = Math.min(ownDue, rem);
      remainingCopy[row.head.id] = ownDue - takeOwn;
      allocatedByHead[row.head.id] = (allocatedByHead[row.head.id] ?? 0) + takeOwn;
      itemTotal += takeOwn;
      rem -= takeOwn;
    }

    if (itemTotal > 0) {
      displayAllocatedByHead[row.head.id] = itemTotal;
    }
  }

  const allocatedRows = ledgerRows
    .map((row, orderIdx) => ({
      ...row,
      orderIdx,
      allocated: allocatedByHead[row.head.id] ?? 0,
    }))
    .filter((row) => row.allocated > 0)
    .sort((a, b) => {
      const diff = a.remaining - b.remaining;
      return diff !== 0 ? diff : a.orderIdx - b.orderIdx;
    })
    .map(({orderIdx: _orderIdx, ...rest}) => rest);

  const totalAllocated = allocatedRows.reduce((sum, r) => sum + r.allocated, 0);

  return {
    allocatedByHead,
    displayAllocatedByHead,
    effectiveDueByHead,
    allocatedRows,
    totalAllocated,
    unallocatedAmount: rem,
  };
}

export function resolveStudentFeeSnapshot<
  TFs extends {
    id: string;
    branchId: string;
    className: string;
    admissionFee: number;
    tuitionFee: number;
    termFee: number;
    kitActivityFee: number;
    transportFee: number;
    headAmounts?: Record<string, number>;
  },
>(
  stu: {
    id?: string;
    branchId: string;
    className: string;
    academicYear?: string;
    feeStructureId?: string | null;
    feeOverride?: boolean;
    feeHeadAmounts?: Record<string, number>;
    feeHeadDiscounts?: Record<string, {type: 'percent' | 'fixed'; value: number}>;
    annualFee: number;
    discountAmount: number;
    paidAmount: number;
    dueDate: string;
  },
  feeStructures: TFs[],
  activeHeads: Array<{id: string; frequency?: string}>,
  academicSessions: Array<{name: string; startDate?: string; endDate: string; isActive?: boolean}> = [],
  branches: Array<{id: string; academicYear?: string}> = [],
  allTransactions?: LedgerTransactionInput[],
) {
  const mappedStructure =
    (stu.feeStructureId
      ? feeStructures.find((f) => f.id === stu.feeStructureId)
      : undefined) ||
    feeStructures.find(
      (f) =>
        f.branchId === stu.branchId &&
        f.className.trim().toLowerCase() === stu.className.trim().toLowerCase(),
    ) ||
    null;

  const useCustomHeads =
    Boolean(stu.feeOverride) &&
    Boolean(stu.feeHeadAmounts && Object.keys(stu.feeHeadAmounts).length > 0);

  const grossAnnualFee =
    !stu.feeOverride && mappedStructure
      ? getStructureTotal(mappedStructure, activeHeads)
      : useCustomHeads && activeHeads.length > 0
        ? activeHeads.reduce(
            (sum, h) => sum + Math.max(0, Math.round(Number(stu.feeHeadAmounts?.[h.id]) || 0)),
            0,
          )
        : Math.max(0, Math.round(Number(stu.annualFee) || 0));

  const hasHeadDiscounts = Boolean(
    stu.feeHeadDiscounts &&
      Object.values(stu.feeHeadDiscounts).some((d) => Number(d?.value) > 0),
  );

  const discountAmount = hasHeadDiscounts
    ? activeHeads.reduce((sum, h) => {
        const headAmt = useCustomHeads
          ? Math.max(0, Math.round(Number(stu.feeHeadAmounts?.[h.id]) || 0))
          : mappedStructure
            ? getStructureHeadAmount(mappedStructure, h.id)
            : 0;
        return sum + computeFeeHeadDiscountRupees(headAmt, stu.feeHeadDiscounts?.[h.id]);
      }, 0)
    : Math.max(0, Math.round(Number(stu.discountAmount) || 0));

  const netFee = Math.max(0, grossAnnualFee - discountAmount);
  const paidAmount = Math.max(0, Math.round(Number(stu.paidAmount) || 0));
  const balance = Math.max(0, netFee - paidAmount);

  const hasAnnualFrequency = activeHeads.some((h) => {
    if (h.frequency !== 'Annual' && h.frequency !== 'Term') return false;
    if (mappedStructure && !stu.feeOverride) {
      return getStructureHeadAmount(mappedStructure, h.id) > 0;
    }
    if (useCustomHeads) {
      return (Number(stu.feeHeadAmounts?.[h.id]) || 0) > 0;
    }
    return true;
  });

  let term1Total = 0;
  let term2Total = 0;
  for (const h of activeHeads) {
    if (h.frequency !== 'Term') continue;
    const headGross = useCustomHeads
      ? Math.max(0, Math.round(Number(stu.feeHeadAmounts?.[h.id]) || 0))
      : mappedStructure
        ? getStructureHeadAmount(mappedStructure, h.id)
        : 0;
    const headDisc = hasHeadDiscounts
      ? computeFeeHeadDiscountRupees(headGross, stu.feeHeadDiscounts?.[h.id])
      : 0;
    const headNet = Math.max(0, headGross - headDisc);
    const {term1, term2} = splitTermAmount(headNet);
    term1Total += term1;
    term2Total += term2;
  }

  const branchObj = branches.find((b) => b.id === stu.branchId);
  const effectiveAcademicYear = stu.academicYear?.trim() || branchObj?.academicYear;
  const termSchedule = getAcademicSessionTermSchedule(effectiveAcademicYear, academicSessions);
  const sessionEndDate = termSchedule.sessionEndDate;

  let term1Unpaid = term1Total > 0 && paidAmount < term1Total;
  if (
    term1Total > 0 &&
    allTransactions &&
    stu.id &&
    activeHeads.every((h) => 'name' in h)
  ) {
    const ledger = buildStudentHeadLedger(
      {
        id: stu.id,
        branchId: stu.branchId,
        academicYear: effectiveAcademicYear,
        feeOverride: stu.feeOverride,
        feeHeadAmounts: stu.feeHeadAmounts,
        feeHeadDiscounts: stu.feeHeadDiscounts,
        paidAmount,
        dueDate: stu.dueDate,
      },
      mappedStructure,
      activeHeads as unknown as LedgerFeeHeadInput[],
      discountAmount,
      allTransactions,
      termSchedule,
    );
    term1Unpaid = ledger.rows.some((r) => r.termPhase === 'term1' && r.remaining > 0);
  }

  const effectiveDueDate =
    term1Unpaid && termSchedule.isTerm1PastDue
      ? termSchedule.term1EndDate
      : hasAnnualFrequency
        ? stu.dueDate && stu.dueDate > sessionEndDate
          ? stu.dueDate
          : sessionEndDate
        : stu.dueDate;

  const feeState = getFeeStatus(grossAnnualFee, discountAmount, paidAmount, effectiveDueDate);

  return {
    mappedStructure,
    grossAnnualFee,
    discountAmount,
    netFee,
    paidAmount,
    balance,
    feeState,
    effectiveDueDate,
    isAnnualDueWholeYear: hasAnnualFrequency,
    termSchedule,
    term1Total,
    term2Total,
    hasTermFrequency: term1Total > 0 || term2Total > 0,
  };
}

export interface DaycareHourlyChargeSnapshot {
  completedHours: number;
  completedFee: number;
  liveSessionInTime: string | null;
  liveSessionDate: string | null;
  liveHours: number;
  liveRunningFee: number;
  chargedTillNow: number;
  totalHoursTillNow: number;
  balanceTillNow: number;
}

function parseHHMMToMinutes(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(timeStr.trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (Number.isNaN(hh) || Number.isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

export function computeDaycareHourlyChargeSnapshot(
  child: {
    id: string;
    billingType: 'hourly' | 'monthly';
    hourlyRate: number;
    monthlyFee: number;
    billingMonth: string;
    totalBilled: number;
    paidAmount: number;
  },
  attendanceLogs: Array<{
    childId: string;
    date: string;
    status: 'Present' | 'Absent';
    inTime?: string | null;
    outTime?: string | null;
    durationHours: number;
    hourlyFee: number;
  }>,
  now = new Date(),
): DaycareHourlyChargeSnapshot {
  const todayLocalIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const monthPresentLogs = attendanceLogs.filter(
    (a) =>
      a.childId === child.id &&
      a.status === 'Present' &&
      (!child.billingMonth || a.date.startsWith(child.billingMonth)),
  );

  const completedLogs = monthPresentLogs.filter((a) => Boolean(a.outTime) && a.durationHours > 0);
  const completedHours =
    Math.round(completedLogs.reduce((sum, a) => sum + (a.durationHours || 0), 0) * 100) / 100;
  const completedFee = completedLogs.reduce(
    (sum, a) =>
      sum +
      (a.hourlyFee > 0 ? a.hourlyFee : Math.round((a.durationHours || 0) * (child.hourlyRate || 0))),
    0,
  );

  const openLogs = monthPresentLogs.filter((a) => Boolean(a.inTime) && !a.outTime);
  const activeOpenLog =
    openLogs.find((a) => a.date === todayLocalIso) ||
    openLogs.find((a) => a.date === TODAY_ISO) ||
    openLogs[0] ||
    null;

  let liveHours = 0;
  let liveRunningFee = 0;
  const liveSessionInTime = activeOpenLog?.inTime || null;
  const liveSessionDate = activeOpenLog?.date || null;

  if (activeOpenLog?.inTime) {
    const inMins = parseHHMMToMinutes(activeOpenLog.inTime);
    if (inMins !== null) {
      const elapsedMins = Math.max(0, nowMinutes - inMins);
      liveHours = Math.round((elapsedMins / 60) * 100) / 100;
      liveRunningFee =
        child.billingType === 'hourly' ? Math.round(liveHours * (child.hourlyRate || 0)) : 0;
    }
  }

  const baseChargedFee =
    completedLogs.length > 0 ? Math.max(child.totalBilled, completedFee) : child.totalBilled;
  const chargedTillNow =
    child.billingType === 'hourly'
      ? baseChargedFee + liveRunningFee
      : child.monthlyFee || child.totalBilled;
  const totalHoursTillNow = Math.round((completedHours + liveHours) * 100) / 100;
  const balanceTillNow = Math.max(0, chargedTillNow - child.paidAmount);

  return {
    completedHours,
    completedFee,
    liveSessionInTime,
    liveSessionDate,
    liveHours,
    liveRunningFee,
    chargedTillNow,
    totalHoursTillNow,
    balanceTillNow,
  };
}
