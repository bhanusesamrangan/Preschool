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
