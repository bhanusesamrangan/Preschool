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

export function getAcademicYearEndDate(
  branchAcademicYear?: string | null,
  academicSessions: Array<{name: string; endDate: string; isActive?: boolean}> = [],
): string {
  if (branchAcademicYear) {
    const matched = academicSessions.find(
      (s) => s.name.trim().toLowerCase() === branchAcademicYear.trim().toLowerCase(),
    );
    if (matched?.endDate) return matched.endDate;
  }
  const active = academicSessions.find((s) => s.isActive);
  return active?.endDate || academicSessions[0]?.endDate || DEFAULT_ANNUAL_DUE_DATE;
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
    branchId: string;
    className: string;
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
  academicSessions: Array<{name: string; endDate: string; isActive?: boolean}> = [],
  branches: Array<{id: string; academicYear?: string}> = [],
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
    if (h.frequency !== 'Annual') return false;
    if (mappedStructure && !stu.feeOverride) {
      return getStructureHeadAmount(mappedStructure, h.id) > 0;
    }
    if (useCustomHeads) {
      return (Number(stu.feeHeadAmounts?.[h.id]) || 0) > 0;
    }
    return true;
  });

  const branchObj = branches.find((b) => b.id === stu.branchId);
  const sessionEndDate = getAcademicYearEndDate(branchObj?.academicYear, academicSessions);
  const effectiveDueDate = hasAnnualFrequency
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
  };
}
