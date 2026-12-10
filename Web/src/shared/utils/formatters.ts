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
    case 'fh-admission':
      return fs.admissionFee || 0;
    case 'fh-tuition':
      return fs.tuitionFee || 0;
    case 'fh-term':
      return fs.termFee || 0;
    case 'fh-kit':
      return fs.kitActivityFee || 0;
    case 'fh-transport':
      return fs.transportFee || 0;
    default:
      return 0;
  }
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
