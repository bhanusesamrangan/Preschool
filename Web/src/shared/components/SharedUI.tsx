import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Phone,
  Sparkles,
  X,
} from 'lucide-react';

export type BadgeTone =
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'slate'
  | 'sky'
  | 'brand'
  | 'lavender'
  | 'peach';

const TONE_MAP: Record<BadgeTone, string> = {
  emerald: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  amber: 'bg-[#FEF9E7] text-[#B45309] border-[#FDE68A]',
  rose: 'bg-[#FFF1F3] text-[#BE123C] border-[#FECDD6]',
  slate: 'bg-[#F4F3F8] text-slate-700 border-[#E5E2EE]',
  sky: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  brand: 'bg-[#FFF1F3] text-[#BE123C] border-[#FECDD6]',
  lavender: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
  peach: 'bg-[#FFF5EE] text-[#C2410C] border-[#FED3B8]',
};

export const StatusLabel: React.FC<{ label: string; tone?: BadgeTone }> = ({
  label,
  tone = 'slate',
}) => (
  <span
    className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold tracking-wide rounded-full border whitespace-nowrap ${TONE_MAP[tone]}`}
  >
    {label}
  </span>
);

export function toTelHref(phone?: string | null): string | null {
  const cleaned = (phone || '').trim().replace(/[^\d+]/g, '');
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (digitsOnly.length < 3) return null;
  return `tel:${cleaned}`;
}

export const PhoneLink: React.FC<{
  phone?: string | null;
  fallback?: string;
  className?: string;
  children?: React.ReactNode;
}> = ({ phone, fallback = '—', className = '', children }) => {
  const text = (phone || '').trim();
  const href = toTelHref(text);
  if (!href) {
    return <span className={className}>{children ?? fallback}</span>;
  }
  return (
    <a
      href={href}
      onClick={(e) => e.stopPropagation()}
      title={`Call ${text}`}
      className={`hover:underline underline-offset-2 decoration-current/50 transition-colors cursor-pointer ${className}`}
    >
      {children ?? text}
    </a>
  );
};

export const CallIconButton: React.FC<{
  phone?: string | null;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}> = ({ phone, label, size = 'md', className = '' }) => {
  const href = toTelHref(phone);
  if (!href) return null;
  const sizeCls =
    size === 'sm' ? 'h-7 w-7 rounded-lg' : 'min-h-[36px] w-9 rounded-2xl';
  const iconCls = size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5';
  return (
    <a
      href={href}
      onClick={(e) => e.stopPropagation()}
      title={label ? `Call ${label} (${phone})` : `Call ${phone}`}
      aria-label={label ? `Call ${label}` : `Call ${phone}`}
      className={`${sizeCls} inline-flex items-center justify-center border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5] active:scale-95 transition-all shrink-0 no-print ${className}`}
    >
      <Phone className={iconCls} />
    </a>
  );
};

export function getToneForStatus(status: string): BadgeTone {
  switch (status) {
    case 'Paid':
    case 'Present':
    case 'Active':
    case 'Approved':
    case 'Completed':
    case 'Converted':
      return 'emerald';
    case 'Pending':
    case 'Half-Day':
    case 'Follow-Up':
    case 'Pending Super Admin Approval':
    case 'Pending Cancellation':
    case 'On Leave':
      return 'amber';
    case 'Tour Scheduled':
      return 'lavender';
    case 'Overdue':
    case 'Absent':
    case 'Rejected':
    case 'Cancelled':
    case 'Lost':
    case 'Inactive':
    case 'Withdrawn':
      return 'rose';
    case 'New':
      return 'sky';
    case 'Important':
      return 'peach';
    default:
      return 'slate';
  }
}

const AVATAR_PASTELS = [
  'bg-[#FFE4E8] text-[#BE123C] border-[#FECDD6]',
  'bg-[#EDE9FE] text-[#6D28D9] border-[#DDD6FE]',
  'bg-[#D1FAE5] text-[#047857] border-[#A7F3D0]',
  'bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]',
  'bg-[#FFE8D9] text-[#C2410C] border-[#FED3B8]',
  'bg-[#FEF0C7] text-[#B45309] border-[#FDE68A]',
];

const DIVISION_PALETTE: BadgeTone[] = [
  'sky',
  'peach',
  'emerald',
  'lavender',
  'amber',
  'rose',
];

export function getDivisionTone(divisionName?: string | null): BadgeTone {
  const norm = (divisionName || '').trim().toLowerCase();
  if (!norm || norm === 'no division') return 'slate';
  if (norm === 'division a' || norm === 'a') return 'sky';
  if (norm === 'division b' || norm === 'b') return 'peach';
  if (norm === 'division c' || norm === 'c') return 'emerald';
  if (norm === 'division d' || norm === 'd') return 'lavender';
  const sum = norm.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return DIVISION_PALETTE[sum % DIVISION_PALETTE.length];
}

export function getPastelAvatarClass(seed: string | number): string {
  const idx =
    typeof seed === 'number'
      ? Math.abs(seed)
      : seed.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return AVATAR_PASTELS[idx % AVATAR_PASTELS.length];
}

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, eyebrow, actions }) => (
  <div className="-mx-4 sm:-mx-6 lg:-mx-8 -mt-5 sm:-mt-6 mb-5 border-b border-[#EAE6F0] bg-gradient-to-r from-[#FFF5F7] via-[#F7F4FF] to-[#EFFBF6] px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
        <h1 className="text-lg font-bold tracking-tight text-slate-900 leading-snug">{title}</h1>
        {eyebrow && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#BE123C]">
            <span className="w-5 h-[3px] rounded-full pastel-ribbon inline-block" />
            {eyebrow}
          </span>
        )}
      </div>
      {subtitle && (
        <p className="mt-0.5 text-xs text-slate-600 leading-snug line-clamp-2 sm:truncate max-w-3xl">
          {subtitle}
        </p>
      )}
    </div>
    {actions && (
      <div className="w-full sm:w-auto flex flex-wrap items-center gap-2 shrink-0">
        {actions}
      </div>
    )}
  </div>
);

export type TabHighlightTone = 'rose' | 'lavender' | 'sky' | 'emerald' | 'peach' | 'amber';

const TAB_HIGHLIGHT_STYLES: Record<TabHighlightTone, string> = {
  rose: 'bg-[#BE123C] border-[#9F1239] shadow-[0_2px_8px_rgba(190,18,60,0.18)]',
  lavender: 'bg-[#6D28D9] border-[#5B21B6] shadow-[0_2px_8px_rgba(109,40,217,0.18)]',
  sky: 'bg-[#1D4ED8] border-[#1E40AF] shadow-[0_2px_8px_rgba(29,78,216,0.18)]',
  emerald: 'bg-[#047857] border-[#065F46] shadow-[0_2px_8px_rgba(4,120,87,0.18)]',
  peach: 'bg-[#C2410C] border-[#9A3412] shadow-[0_2px_8px_rgba(194,65,12,0.18)]',
  amber: 'bg-[#B45309] border-[#92400E] shadow-[0_2px_8px_rgba(180,83,9,0.18)]',
};

export interface TabMenuItem<T extends string> {
  key: T;
  label: string;
  count?: number;
  icon?: React.ComponentType<{ className?: string }>;
  activeTone?: TabHighlightTone;
}

type TabKeyRef<T> = [T][T extends unknown ? 0 : never];

export function TabMenuBar<T extends string>({
  tabs,
  activeKey,
  onChange,
  className = 'mb-5',
}: {
  tabs: readonly TabMenuItem<TabKeyRef<T>>[];
  activeKey: T;
  onChange: (key: TabKeyRef<T>) => void;
  className?: string;
}) {
  const barId = useId();
  return (
    <nav
      aria-label="Section menu"
      className={`w-full rounded-2xl bg-white border border-[#EAE6F0] p-1.5 sm:p-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar snap-x snap-mandatory ${className}`}
    >
      {tabs.map((item) => {
        const active = item.key === activeKey;
        const Icon = item.icon;
        const activeBg = TAB_HIGHLIGHT_STYLES[item.activeTone || 'rose'];
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onChange(item.key)}
            className={`group relative min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl text-[13px] inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer shrink-0 snap-start active:scale-[0.98] ${active
              ? 'font-semibold text-white'
              : 'font-medium text-slate-700 hover:text-slate-900 hover:bg-[#F5F3F9]'
              }`}
          >
            {active && (
              <motion.span
                layoutId={`tab-active-bg-${barId}`}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                className={`absolute inset-0 rounded-xl border ${activeBg}`}
              />
            )}
            {Icon && (
              <Icon
                className={`relative z-10 w-4 h-4 shrink-0 transition-colors ${active ? 'text-white' : 'text-slate-600 group-hover:text-slate-900'
                  }`}
              />
            )}
            <span className="relative z-10">{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={`relative z-10 text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-full transition-colors ${active ? 'bg-white/20 text-white' : 'bg-[#F1EFF7] text-slate-700'
                  }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, headerRight, maxWidth = 'max-w-xl', children }) => {
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, y: 28, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={`relative z-10 w-full ${maxWidth} max-h-[90dvh] flex flex-col bg-white rounded-t-[28px] sm:rounded-3xl border border-[#EAE6F0] shadow-2xl overflow-hidden`}
          >
            <div className="h-[4px] w-full pastel-ribbon shrink-0" />
            <div
              aria-hidden="true"
              className="sm:hidden w-10 h-1 rounded-full bg-slate-200 mx-auto mt-2 -mb-1 shrink-0"
            />
            <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#EFEBF5] bg-gradient-to-r from-[#FFF7F8] via-[#FAF8FF] to-[#F4FBF7] shrink-0">
              <div className="min-w-0 flex-1">
                <h2 className="text-[15px] sm:text-base font-bold text-slate-900 leading-snug">
                  {title}
                </h2>
                {subtitle && <p className="mt-0.5 text-xs text-slate-500 leading-snug">{subtitle}</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {headerRight}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close modal"
                  className="h-10 w-10 sm:h-9 sm:w-9 -mr-1.5 -mt-0.5 flex items-center justify-center rounded-2xl text-slate-500 hover:bg-white/80 hover:text-slate-900 active:scale-95 transition-all"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto overscroll-contain px-4 sm:px-6 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:py-5 bg-white">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
}> = ({ title, description, icon: Icon = Sparkles, action }) => (
  <div className="luxury-card rounded-3xl p-7 sm:p-9 text-center">
    <div className="mx-auto w-11 h-11 rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] text-[#6D28D9] flex items-center justify-center mb-3.5">
      <Icon className="w-5 h-5" />
    </div>
    <h3 className="text-sm font-bold text-slate-900">{title}</h3>
    <p className="mt-1.5 text-xs text-slate-500 max-w-md mx-auto">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const FieldLabel: React.FC<{ label: string; required?: boolean }> = ({
  label,
  required,
}) => (
  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
    {label}
    {required && <span className="text-[#E11D48] ml-0.5">*</span>}
  </label>
);

export const inputClassName =
  'w-full h-10 rounded-lg border border-[#E5E0EE] bg-[#FCFBFE] px-3.5 py-2 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#FB7185] focus:ring-4 focus:ring-[#FFE4E8]/70 transition-all';

export interface SelectOption {
  value: string;
  label: string;
}

export type SelectTone = 'default' | 'lavender' | 'peach' | 'emerald' | 'sky' | 'rose' | 'dark';

const SELECT_TRIGGER_TONES: Record<SelectTone, string> = {
  default:
    'border-[#E5E0EE] bg-[#FCFBFE] text-slate-800 hover:border-[#DDD6FE] focus:bg-white focus:border-[#FB7185] focus:ring-4 focus:ring-[#FFE4E8]/70',
  lavender:
    'border-[#DDD6FE] bg-[#F5F3FF] text-[#5B21B6] hover:bg-[#EDE9FE]/80 focus:border-[#A78BFA] focus:ring-4 focus:ring-[#EDE9FE]/70',
  peach:
    'border-[#FED3B8] bg-[#FFF5EE] text-[#C2410C] hover:bg-[#FFE8D9]/80 focus:border-[#FDBA74] focus:ring-4 focus:ring-[#FFE8D9]/70',
  emerald:
    'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]/80 focus:border-[#6EE7B7] focus:ring-4 focus:ring-[#D1FAE5]/70',
  sky:
    'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]/80 focus:border-[#93C5FD] focus:ring-4 focus:ring-[#DBEAFE]/70',
  rose:
    'border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]/80 focus:border-[#FB7185] focus:ring-4 focus:ring-[#FFE4E8]/70',
  dark:
    'border-slate-800 bg-slate-800 text-white hover:bg-slate-900 hover:border-slate-900 focus:border-slate-900 focus:ring-4 focus:ring-slate-200',
};

const SELECT_HIGHLIGHT_TONES: Record<SelectTone, string> = {
  default:
    'border-2 border-[#6D28D9] bg-gradient-to-r from-[#F5F3FF] to-[#EEF2FF] text-[#4C1D95] font-semibold shadow-sm shadow-violet-200/60 ring-2 ring-[#7C3AED]/15 hover:from-[#EDE9FE] hover:to-[#E0E7FF] focus:border-[#5B21B6]',
  lavender:
    'border-2 border-[#7C3AED] bg-gradient-to-r from-[#EDE9FE] via-[#F5F3FF] to-[#EEF2FF] text-[#4C1D95] font-semibold shadow-sm shadow-violet-200/70 ring-2 ring-[#7C3AED]/15 hover:from-[#DDD6FE] hover:to-[#EDE9FE] focus:border-[#5B21B6]',
  peach:
    'border-2 border-[#EA580C] bg-gradient-to-r from-[#FFEDD5] via-[#FFF5EE] to-[#FEF3C7] text-[#9A3412] font-semibold shadow-sm shadow-orange-200/70 ring-2 ring-[#EA580C]/15 hover:from-[#FED7AA] hover:to-[#FFEDD5] focus:border-[#C2410C]',
  emerald:
    'border-2 border-[#059669] bg-gradient-to-r from-[#D1FAE5] via-[#ECFDF5] to-[#DCFCE7] text-[#065F46] font-semibold shadow-sm shadow-emerald-200/70 ring-2 ring-[#059669]/15 hover:from-[#A7F3D0] hover:to-[#D1FAE5] focus:border-[#047857]',
  sky:
    'border-2 border-[#2563EB] bg-gradient-to-r from-[#DBEAFE] via-[#EFF6FF] to-[#E0F2FE] text-[#1E3A8A] font-semibold shadow-sm shadow-sky-200/70 ring-2 ring-[#2563EB]/15 hover:from-[#BFDBFE] hover:to-[#DBEAFE] focus:border-[#1D4ED8]',
  rose:
    'border-2 border-[#E11D48] bg-gradient-to-r from-[#FFE4E6] via-[#FFF1F2] to-[#FCE7F3] text-[#9F1239] font-semibold shadow-sm shadow-rose-200/70 ring-2 ring-[#E11D48]/15 hover:from-[#FECDD3] hover:to-[#FFE4E6] focus:border-[#BE123C]',
  dark:
    'border-2 border-slate-900 bg-slate-900 text-white font-semibold shadow-sm ring-2 ring-slate-300/80 hover:bg-slate-950 focus:border-slate-950',
};

const SELECT_ACTIVE_OPTION_TONES: Record<SelectTone, string> = {
  default: 'bg-[#FFF1F3] text-[#BE123C] font-semibold',
  lavender: 'bg-[#F5F3FF] text-[#5B21B6] font-semibold',
  peach: 'bg-[#FFF5EE] text-[#C2410C] font-semibold',
  emerald: 'bg-[#ECFDF5] text-[#047857] font-semibold',
  sky: 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold',
  rose: 'bg-[#FFF1F3] text-[#BE123C] font-semibold',
  dark: 'bg-slate-100 text-slate-900 font-semibold',
};

export const PastelSelect: React.FC<{
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  tone?: SelectTone;
  highlighted?: boolean;
  icon?: React.ComponentType<{ className?: string }>;
  size?: 'xs' | 'sm' | 'md';
  align?: 'left' | 'right';
  compactMenu?: boolean;
  className?: string;
}> = ({
  value,
  onChange,
  options,
  ariaLabel,
  placeholder = 'Select...',
  disabled = false,
  tone = 'default',
  highlighted = false,
  icon: LeftIcon,
  size = 'md',
  align = 'left',
  compactMenu = false,
  className = '',
}) => {
    const [open, setOpen] = useState(false);
    const [coords, setCoords] = useState<{
      top?: number;
      bottom?: number;
      left: number;
      minWidth: number;
      openUp: boolean;
    }>({ left: 0, minWidth: 160, openUp: false });
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    const selected = options.find((opt) => opt.value === value);

    const updatePosition = useCallback(() => {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const floorWidth = compactMenu ? 88 : 176;
      const minWidth = Math.min(Math.max(rect.width, floorWidth), window.innerWidth - 16);
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < 220 && rect.top > 220;
      const leftRaw = align === 'right' ? rect.right - minWidth : rect.left;
      const left = Math.max(8, Math.min(window.innerWidth - minWidth - 8, leftRaw));
      setCoords({
        top: openUp ? undefined : rect.bottom + 6,
        bottom: openUp ? window.innerHeight - rect.top + 6 : undefined,
        left,
        minWidth,
        openUp,
      });
    }, [align]);

    useEffect(() => {
      if (!open) return;
      updatePosition();

      const handleClickOutside = (e: MouseEvent) => {
        const target = e.target as Node;
        if (
          triggerRef.current?.contains(target) ||
          menuRef.current?.contains(target)
        ) {
          return;
        }
        setOpen(false);
      };

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setOpen(false);
          triggerRef.current?.focus();
        }
      };

      const handleScrollOrResize = (e: Event) => {
        if (e.type === 'scroll' && menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
          return;
        }
        setOpen(false);
      };

      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
      window.addEventListener('scroll', handleScrollOrResize, true);
      window.addEventListener('resize', handleScrollOrResize);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('scroll', handleScrollOrResize, true);
        window.removeEventListener('resize', handleScrollOrResize);
      };
    }, [open, updatePosition, compactMenu]);

    const heightCls =
      size === 'xs'
        ? 'h-8 px-2.5 text-[11.5px] font-semibold'
        : size === 'sm'
          ? 'h-9 px-3.5 text-xs font-semibold'
          : 'h-10 px-3.5 text-[13px]';

    return (
      <>
        <button
          ref={triggerRef}
          type="button"
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => !disabled && setOpen((prev) => !prev)}
          className={`w-full rounded-xl inline-flex items-center justify-between gap-2 text-left transition-all focus:outline-none ${
            highlighted ? '' : 'border'
          } ${heightCls} ${disabled
            ? 'border border-[#E5E0EE] bg-[#FAF9FC] text-slate-500 cursor-not-allowed opacity-80'
            : highlighted
              ? SELECT_HIGHLIGHT_TONES[tone]
              : SELECT_TRIGGER_TONES[tone]
            } ${className}`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            {LeftIcon && (
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                  tone === 'dark'
                    ? 'bg-white/15 text-white'
                    : highlighted
                      ? 'bg-white/90 shadow-2xs'
                      : 'bg-white/75'
                }`}
              >
                <LeftIcon className="w-3.5 h-3.5" />
              </span>
            )}
            <span className="truncate">{selected ? selected.label : placeholder}</span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
              highlighted ? 'opacity-95' : 'opacity-75'
            } ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {typeof document !== 'undefined' &&
          createPortal(
            <AnimatePresence>
              {open && (
                <motion.div
                  ref={menuRef}
                  role="listbox"
                  aria-label={ariaLabel}
                  initial={{ opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  style={{
                    position: 'fixed',
                    top: coords.top,
                    bottom: coords.bottom,
                    left: coords.left,
                    minWidth: coords.minWidth,
                    maxWidth: 'calc(100vw - 16px)',
                  }}
                  className="z-[80] max-h-64 overflow-y-auto overscroll-contain rounded-2xl bg-white border border-[#EAE6F0] shadow-xl p-1.5 space-y-0.5"
                >
                  {options.map((opt) => {
                    const isActive = opt.value === value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onClick={() => {
                          onChange(opt.value);
                          setOpen(false);
                        }}
                        className={`w-full min-h-[40px] sm:min-h-0 flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left text-xs transition-colors ${isActive
                          ? SELECT_ACTIVE_OPTION_TONES[tone]
                          : 'text-slate-700 font-medium hover:bg-[#FAF8FF] hover:text-slate-900'
                          }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>,
            document.body,
          )}
      </>
    );
  };

export const primaryButtonClassName =
  'min-h-[42px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E11D48] to-[#F43F5E] px-4 py-2 text-[13px] font-semibold text-white shadow-sm shadow-rose-200/70 hover:from-[#BE123C] hover:to-[#E11D48] active:scale-[0.98] transition-all whitespace-nowrap';

const HOURS_12 = ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];
const BASE_MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

function parse24To12Parts(value: string): { hour12: string; minute: string; period: 'AM' | 'PM' } {
  const m = /^(\d{1,2}):(\d{2})/.exec((value || '').trim());
  if (!m) return { hour12: '9', minute: '00', period: 'AM' };
  const hh = Math.min(23, Math.max(0, Number(m[1]) || 0));
  const mm = String(Math.min(59, Math.max(0, Number(m[2]) || 0))).padStart(2, '0');
  const period: 'AM' | 'PM' = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return { hour12: String(h12), minute: mm, period };
}

function format12PartsTo24(hour12: string, minute: string, period: 'AM' | 'PM'): string {
  let hh = Number(hour12) || 12;
  if (period === 'AM' && hh === 12) hh = 0;
  else if (period === 'PM' && hh < 12) hh += 12;
  return `${String(hh).padStart(2, '0')}:${minute}`;
}

export const TimePicker12: React.FC<{
  value: string;
  onChange: (next24: string) => void;
  ariaLabel?: string;
  disabled?: boolean;
}> = ({ value, onChange, ariaLabel = 'Time', disabled = false }) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    openUp: boolean;
  }>({ left: 0, openUp: false });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const { hour12, minute, period } = parse24To12Parts(value);
  const minuteList = BASE_MINUTES.includes(minute)
    ? BASE_MINUTES
    : [...BASE_MINUTES, minute].sort();
  const display12 = `${hour12}:${minute} ${period}`;

  const update = (nextHour: string, nextMin: string, nextPeriod: 'AM' | 'PM') => {
    onChange(format12PartsTo24(nextHour, nextMin, nextPeriod));
  };

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = Math.min(264, window.innerWidth - 16);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 290 && rect.top > 290;
    const left = Math.max(8, Math.min(window.innerWidth - popW - 8, rect.left));
    setCoords({
      top: openUp ? undefined : rect.bottom + 6,
      bottom: openUp ? window.innerHeight - rect.top + 6 : undefined,
      left,
      openUp,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleScrollOrResize = (e: Event) => {
      if (
        e.type === 'scroll' &&
        popoverRef.current &&
        e.target instanceof Node &&
        popoverRef.current.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open, updatePosition]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full h-10 rounded-lg border px-3 text-[13px] font-semibold inline-flex items-center justify-between gap-2 transition-all focus:outline-none ${
          disabled
            ? 'border-[#E5E0EE] bg-[#FAF9FC] text-slate-500 cursor-not-allowed opacity-80'
            : open
              ? 'border-[#7C3AED] bg-white text-slate-900 ring-4 ring-[#EDE9FE]/80'
              : 'border-[#E5E0EE] bg-[#FCFBFE] text-slate-800 hover:border-[#DDD6FE] hover:bg-white'
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-[#6D28D9] shrink-0" />
          <span className="tabular-nums truncate">{display12}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#6D28D9]' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={popoverRef}
                role="dialog"
                aria-label={`${ariaLabel} picker`}
                initial={{ opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: 'fixed',
                  top: coords.top,
                  bottom: coords.bottom,
                  left: coords.left,
                  width: 264,
                  maxWidth: 'calc(100vw - 16px)',
                }}
                className="z-[80] rounded-2xl bg-white border border-[#EAE6F0] shadow-xl overflow-hidden"
              >
                <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#FAF8FF] to-[#FFF5F7] border-b border-[#EFEBF5] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-[#6D28D9]" />
                    {display12}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="px-2.5 py-1 rounded-lg bg-[#6D28D9] text-white text-[11px] font-semibold hover:bg-[#5B21B6] transition-colors"
                  >
                    Done
                  </button>
                </div>

                <div className="p-2 grid grid-cols-[1fr_1fr_72px] gap-1.5">
                  <div>
                    <p className="text-[10px] font-bold tracking-wide text-slate-400 text-center pb-1">
                      Hour
                    </p>
                    <div className="max-h-48 overflow-y-auto space-y-0.5 pr-0.5">
                      {HOURS_12.map((h) => {
                        const active = h === hour12;
                        return (
                          <button
                            key={h}
                            type="button"
                            onClick={() => update(h, minute, period)}
                            className={`w-full py-1.5 rounded-lg text-xs tabular-nums transition-colors ${
                              active
                                ? 'bg-[#6D28D9] text-white font-bold'
                                : 'text-slate-700 font-medium hover:bg-[#F5F3FF]'
                            }`}
                          >
                            {h.padStart(2, '0')}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-[10px] font-bold tracking-wide text-slate-400 text-center pb-1">
                      Min
                    </p>
                    <div className="max-h-48 overflow-y-auto space-y-0.5 pr-0.5">
                      {minuteList.map((m) => {
                        const active = m === minute;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => update(hour12, m, period)}
                            className={`w-full py-1.5 rounded-lg text-xs tabular-nums transition-colors ${
                              active
                                ? 'bg-[#6D28D9] text-white font-bold'
                                : 'text-slate-700 font-medium hover:bg-[#F5F3FF]'
                            }`}
                          >
                            {m}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-[10px] font-bold tracking-wide text-slate-400 text-center pb-1">
                      AM/PM
                    </p>
                    <div className="space-y-1.5 pt-0.5">
                      {(['AM', 'PM'] as const).map((p) => {
                        const active = period === p;
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => update(hour12, minute, p)}
                            className={`w-full py-2.5 rounded-lg text-xs font-bold transition-colors border ${
                              active
                                ? 'bg-[#BE123C] border-[#BE123C] text-white shadow-2xs'
                                : 'bg-[#FAF9FC] border-[#EAE6F0] text-slate-700 hover:bg-[#FFF1F3]'
                            }`}
                          >
                            {p}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
};

const MONTH_SHORT_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function formatMonthPickerLabel(ym: string): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return 'Select Month';
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  if (Number.isNaN(d.getTime())) return ym;
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export const MonthPicker: React.FC<{
  value: string; // 'YYYY-MM'
  onChange: (nextYm: string) => void;
  ariaLabel?: string;
  disabled?: boolean;
}> = ({ value, onChange, ariaLabel = 'Month Picker', disabled = false }) => {
  const now = new Date();
  const parsedYear = /^\d{4}-\d{2}$/.test(value) ? Number(value.slice(0, 4)) : now.getFullYear();
  const parsedMonth = /^\d{4}-\d{2}$/.test(value) ? Number(value.slice(5, 7)) : now.getMonth() + 1;

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(parsedYear);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    openUp: boolean;
  }>({ left: 0, openUp: false });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) setViewYear(parsedYear);
  }, [open, parsedYear]);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = Math.min(268, window.innerWidth - 16);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 260 && rect.top > 260;
    const left = Math.max(8, Math.min(window.innerWidth - popW - 8, rect.left));
    setCoords({
      top: openUp ? undefined : rect.bottom + 6,
      bottom: openUp ? window.innerHeight - rect.top + 6 : undefined,
      left,
      openUp,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleScrollOrResize = (e: Event) => {
      if (
        e.type === 'scroll' &&
        popoverRef.current &&
        e.target instanceof Node &&
        popoverRef.current.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open, updatePosition]);

  const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full h-10 rounded-lg border px-3 text-[13px] font-semibold inline-flex items-center justify-between gap-2 transition-all focus:outline-none ${
          disabled
            ? 'border-[#E5E0EE] bg-[#FAF9FC] text-slate-500 cursor-not-allowed opacity-80'
            : open
              ? 'border-[#047857] bg-white text-slate-900 ring-4 ring-[#D1FAE5]/80'
              : 'border-[#E5E0EE] bg-[#FCFBFE] text-slate-800 hover:border-[#A7F3D0] hover:bg-white'
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <CalendarDays className="w-4 h-4 text-[#047857] shrink-0" />
          <span className="truncate">{formatMonthPickerLabel(value)}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#047857]' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={popoverRef}
                role="dialog"
                aria-label={ariaLabel}
                initial={{ opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: 'fixed',
                  top: coords.top,
                  bottom: coords.bottom,
                  left: coords.left,
                  width: 268,
                  maxWidth: 'calc(100vw - 16px)',
                }}
                className="z-[80] rounded-2xl bg-white border border-[#EAE6F0] shadow-xl overflow-hidden"
              >
                <div className="px-3 py-2.5 bg-gradient-to-r from-[#ECFDF5] to-[#EFF6FF] border-b border-[#EFEBF5] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-label="Previous year"
                    onClick={() => setViewYear((y) => y - 1)}
                    className="h-7 w-7 rounded-lg bg-white border border-[#EAE6F0] text-slate-600 hover:text-slate-900 inline-flex items-center justify-center"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-bold text-slate-900 tabular-nums">{viewYear}</span>
                  <button
                    type="button"
                    aria-label="Next year"
                    onClick={() => setViewYear((y) => y + 1)}
                    className="h-7 w-7 rounded-lg bg-white border border-[#EAE6F0] text-slate-600 hover:text-slate-900 inline-flex items-center justify-center"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-2.5 grid grid-cols-3 gap-1.5">
                  {MONTH_SHORT_LABELS.map((label, idx) => {
                    const mNum = idx + 1;
                    const active = viewYear === parsedYear && mNum === parsedMonth;
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          onChange(`${viewYear}-${String(mNum).padStart(2, '0')}`);
                          setOpen(false);
                        }}
                        className={`py-2 rounded-xl text-xs font-semibold transition-all ${
                          active
                            ? 'bg-[#047857] text-white font-bold shadow-2xs'
                            : 'text-slate-700 hover:bg-[#ECFDF5] hover:text-[#047857]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="px-3 py-2 bg-[#FAF9FC] border-t border-[#EFEBF5] flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      onChange(currentYm);
                      setOpen(false);
                    }}
                    className="text-[11px] font-semibold text-[#047857] hover:underline"
                  >
                    This Month
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                  >
                    Close
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
};

export const secondaryButtonClassName =
  'min-h-[42px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E5E0EE] bg-white px-4 py-2 text-[13px] font-semibold text-slate-700 hover:bg-[#FAF8FF] hover:border-[#DDD6FE] active:scale-[0.98] transition-all whitespace-nowrap';

export type KpiTone = 'rose' | 'emerald' | 'amber' | 'lavender' | 'sky' | 'peach';

const KPI_CARD_THEMES: Record<
  KpiTone,
  {
    surface: string;
    topBar: string;
    iconBg: string;
  }
> = {
  rose: {
    surface: 'border-[#FECDD6] bg-white shadow-[0_8px_24px_-14px_rgba(225,29,72,0.2)]',
    topBar: 'from-[#FB7185] to-[#E11D48]',
    iconBg:
      'bg-gradient-to-br from-[#FB7185] to-[#E11D48] text-white shadow-[0_6px_14px_-4px_rgba(225,29,72,0.45)]',
  },
  emerald: {
    surface: 'border-[#A7F3D0] bg-white shadow-[0_8px_24px_-14px_rgba(5,150,105,0.2)]',
    topBar: 'from-[#34D399] to-[#059669]',
    iconBg:
      'bg-gradient-to-br from-[#34D399] to-[#059669] text-white shadow-[0_6px_14px_-4px_rgba(5,150,105,0.45)]',
  },
  amber: {
    surface: 'border-[#FDE68A] bg-white shadow-[0_8px_24px_-14px_rgba(217,119,6,0.2)]',
    topBar: 'from-[#FBBF24] to-[#D97706]',
    iconBg:
      'bg-gradient-to-br from-[#FBBF24] to-[#D97706] text-white shadow-[0_6px_14px_-4px_rgba(217,119,6,0.45)]',
  },
  lavender: {
    surface: 'border-[#DDD6FE] bg-white shadow-[0_8px_24px_-14px_rgba(124,58,237,0.2)]',
    topBar: 'from-[#A78BFA] to-[#7C3AED]',
    iconBg:
      'bg-gradient-to-br from-[#A78BFA] to-[#7C3AED] text-white shadow-[0_6px_14px_-4px_rgba(124,58,237,0.45)]',
  },
  sky: {
    surface: 'border-[#BFDBFE] bg-white shadow-[0_8px_24px_-14px_rgba(37,99,235,0.2)]',
    topBar: 'from-[#60A5FA] to-[#2563EB]',
    iconBg:
      'bg-gradient-to-br from-[#60A5FA] to-[#2563EB] text-white shadow-[0_6px_14px_-4px_rgba(37,99,235,0.45)]',
  },
  peach: {
    surface: 'border-[#FED7AA] bg-white shadow-[0_8px_24px_-14px_rgba(234,88,12,0.2)]',
    topBar: 'from-[#FB923C] to-[#EA580C]',
    iconBg:
      'bg-gradient-to-br from-[#FB923C] to-[#EA580C] text-white shadow-[0_6px_14px_-4px_rgba(234,88,12,0.45)]',
  },
};

const KPI_CARD_HIGHLIGHT_STYLES: Record<KpiTone, string> = {
  rose: 'border-[#FB7185] ring-2 ring-[#FECDD6]/80 shadow-[0_10px_24px_-12px_rgba(225,29,72,0.32)]',
  emerald: 'border-[#34D399] ring-2 ring-[#A7F3D0]/80 shadow-[0_10px_24px_-12px_rgba(5,150,105,0.3)]',
  amber: 'border-[#FBBF24] ring-2 ring-[#FDE68A]/80 shadow-[0_10px_24px_-12px_rgba(217,119,6,0.3)]',
  lavender: 'border-[#A78BFA] ring-2 ring-[#DDD6FE]/80 shadow-[0_10px_24px_-12px_rgba(124,58,237,0.3)]',
  sky: 'border-[#60A5FA] ring-2 ring-[#BFDBFE]/80 shadow-[0_10px_24px_-12px_rgba(37,99,235,0.32)]',
  peach: 'border-[#FB923C] ring-2 ring-[#FED7AA]/80 shadow-[0_10px_24px_-12px_rgba(234,88,12,0.3)]',
};

export const KpiCard: React.FC<{
  label: string;
  value: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: KpiTone;
  badge?: React.ReactNode;
  onClick?: () => void;
  compact?: boolean;
  size?: 'default' | 'compact' | 'xs' | 'xxs';
  highlighted?: boolean;
  className?: string;
}> = ({
  label,
  value,
  subtitle,
  icon: Icon,
  tone = 'lavender',
  badge,
  onClick,
  compact = false,
  size,
  highlighted = false,
  className = '',
}) => {
    const resolvedSize: 'default' | 'compact' | 'xs' | 'xxs' =
      size ?? (compact ? 'compact' : 'default');
    const theme = KPI_CARD_THEMES[tone];
    const interactiveCls = onClick
      ? 'w-full text-left cursor-pointer hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]'
      : 'hover:-translate-y-0.5';

    const topBarHeight = highlighted
      ? resolvedSize === 'xxs'
        ? 'h-[3px]'
        : 'h-[5px]'
      : resolvedSize === 'xxs' || resolvedSize === 'xs'
        ? 'h-[3px]'
        : 'h-[4px]';
    const paddingCls =
      resolvedSize === 'xxs'
        ? 'p-2'
        : resolvedSize === 'xs'
          ? 'p-2.5 sm:p-3'
          : resolvedSize === 'compact'
            ? 'p-3 sm:p-4'
            : 'p-3.5 sm:p-5';
    const labelCls =
      resolvedSize === 'xxs'
        ? 'text-[10px] font-semibold leading-tight'
        : resolvedSize === 'xs'
          ? 'text-[10.5px] font-semibold leading-tight'
          : 'text-[10.5px] sm:text-[11px] font-semibold leading-snug';
    const iconBoxCls =
      resolvedSize === 'xxs'
        ? 'w-5 h-5 rounded-md'
        : resolvedSize === 'xs'
          ? 'w-6 h-6 sm:w-7 sm:h-7 rounded-lg'
          : resolvedSize === 'compact'
            ? 'w-7 h-7 sm:w-8 sm:h-8 rounded-xl'
            : 'w-8 h-8 sm:w-10 sm:h-10 rounded-xl';
    const iconCls =
      resolvedSize === 'xxs'
        ? 'w-2.5 h-2.5'
        : resolvedSize === 'xs'
          ? 'w-3 h-3 sm:w-3.5 sm:h-3.5'
          : resolvedSize === 'compact'
            ? 'w-3.5 h-3.5 sm:w-4 sm:h-4'
            : 'w-4 h-4 sm:w-[18px] sm:h-[18px]';
    const valueCls =
      resolvedSize === 'xxs'
        ? 'text-[13px] sm:text-[15px]'
        : resolvedSize === 'xs'
          ? 'text-[15px] sm:text-lg'
          : resolvedSize === 'compact'
            ? 'text-lg sm:text-2xl'
            : 'text-lg sm:text-[26px]';
    const subtitleCls =
      resolvedSize === 'xxs'
        ? 'mt-0.5 text-[9.5px]'
        : resolvedSize === 'xs'
          ? 'mt-1 text-[10.5px]'
          : 'mt-1 sm:mt-1.5 text-[11px] sm:text-xs';

    const content = (
      <>
        <div className={`${topBarHeight} w-full bg-gradient-to-r ${theme.topBar}`} />
        <div className={`relative z-10 ${paddingCls}`}>
          <div className="flex items-start justify-between gap-2">
            <span className={`${labelCls} ${highlighted ? 'text-slate-900' : 'text-slate-700'}`}>
              {label}
            </span>
            {Icon && (
              <span
                className={`${iconBoxCls} flex items-center justify-center shrink-0 ${theme.iconBg}`}
              >
                <Icon className={iconCls} />
              </span>
            )}
          </div>
          <div
            className={`${
              resolvedSize === 'xxs'
                ? 'mt-1'
                : resolvedSize === 'xs'
                  ? 'mt-1.5'
                  : 'mt-2 sm:mt-2.5'
            } flex items-baseline justify-between gap-1.5 flex-wrap`}
          >
            <div className={`${valueCls} font-bold tabular-nums tracking-tight text-slate-900 truncate`}>
              {value}
            </div>
            {badge}
          </div>
          {subtitle && (
            <div className={`${subtitleCls} text-slate-700 font-medium truncate`}>
              {subtitle}
            </div>
          )}
        </div>
      </>
    );

    const surfaceCls = highlighted
      ? `bg-white ${KPI_CARD_HIGHLIGHT_STYLES[tone]}`
      : theme.surface;
    const baseCls = `relative min-w-0 rounded-2xl border overflow-hidden transition-all duration-200 ${surfaceCls} ${interactiveCls} ${className}`;

    if (onClick) {
      return (
        <button type="button" onClick={onClick} className={baseCls}>
          {content}
        </button>
      );
    }
    return <div className={baseCls}>{content}</div>;
  };

export const LoadingSkeleton: React.FC = () => (
  <div className="space-y-5 animate-pulse">
    <div className="h-28 rounded-3xl bg-gradient-to-r from-[#FFF1F3] via-[#F5F3FF] to-[#ECFDF5] border border-[#EAE6F0]" />
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {['bg-[#FFF5F7]', 'bg-[#ECFDF5]', 'bg-[#FEF9E7]', 'bg-[#F5F3FF]'].map((bg, i) => (
        <div key={i} className={`h-28 rounded-3xl ${bg} border border-[#EAE6F0]`} />
      ))}
    </div>
    <div className="h-72 rounded-3xl bg-white border border-[#EAE6F0]" />
  </div>
);
