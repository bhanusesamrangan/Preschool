import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Sparkles, X } from 'lucide-react';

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
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#BE123C]">
            <span className="w-5 h-[3px] rounded-full pastel-ribbon inline-block" />
            {eyebrow}
          </span>
        )}
      </div>
      {subtitle && (
        <p className="mt-0.5 text-xs text-slate-600 leading-snug truncate max-w-3xl">{subtitle}</p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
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
      className={`w-full rounded-2xl bg-white border border-[#EAE6F0] p-2 flex items-center gap-1.5 overflow-x-auto ${className}`}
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
            className={`group relative px-4 py-2 rounded-xl text-[13px] inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer shrink-0 ${active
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
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidth = 'max-w-xl', children }) => {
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
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={`relative z-10 w-full ${maxWidth} max-h-[92vh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl border border-[#EAE6F0] shadow-2xl overflow-hidden`}
          >
            <div className="h-[4px] w-full pastel-ribbon shrink-0" />
            <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[#EFEBF5] bg-gradient-to-r from-[#FFF7F8] via-[#FAF8FF] to-[#F4FBF7] shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900">{title}</h2>
                {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="h-9 w-9 -mr-1.5 -mt-0.5 flex items-center justify-center rounded-2xl text-slate-500 hover:bg-white/80 hover:text-slate-900 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto px-5 sm:px-6 py-5 bg-white">{children}</div>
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
  size?: 'xs' | 'sm' | 'md';
  align?: 'left' | 'right';
  className?: string;
}> = ({
  value,
  onChange,
  options,
  ariaLabel,
  placeholder = 'Select...',
  disabled = false,
  tone = 'default',
  size = 'md',
  align = 'left',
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
      const minWidth = Math.min(Math.max(rect.width, 176), window.innerWidth - 16);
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
    }, [open, updatePosition]);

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
          className={`w-full rounded-lg border inline-flex items-center justify-between gap-2 text-left transition-all focus:outline-none ${heightCls} ${disabled
            ? 'border-[#E5E0EE] bg-[#FAF9FC] text-slate-500 cursor-not-allowed opacity-80'
            : SELECT_TRIGGER_TONES[tone]
            } ${className}`}
        >
          <span className="truncate">{selected ? selected.label : placeholder}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 opacity-75 transition-transform duration-150 ${open ? 'rotate-180' : ''
              }`}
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
                  className="z-[80] max-h-64 overflow-y-auto rounded-2xl bg-white border border-[#EAE6F0] shadow-xl p-1.5 space-y-0.5"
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
                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left text-xs transition-colors ${isActive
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
  'min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E11D48] to-[#F43F5E] px-4 py-2 text-[13px] font-semibold text-white shadow-sm shadow-rose-200/70 hover:from-[#BE123C] hover:to-[#E11D48] active:scale-[0.99] transition-all whitespace-nowrap';

export const secondaryButtonClassName =
  'min-h-[38px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E5E0EE] bg-white px-4 py-2 text-[13px] font-semibold text-slate-700 hover:bg-[#FAF8FF] hover:border-[#DDD6FE] transition-all whitespace-nowrap';

export type KpiTone = 'rose' | 'emerald' | 'amber' | 'lavender' | 'sky' | 'peach';

const KPI_CARD_THEMES: Record<
  KpiTone,
  {
    surface: string;
    topBar: string;
    iconBg: string;
    label: string;
    glow: string;
    ring: string;
  }
> = {
  rose: {
    surface:
      'border-[#FECDD6] bg-gradient-to-br from-white via-[#FFF5F7] to-[#FFE4E8]/90 shadow-[0_8px_22px_-10px_rgba(225,29,72,0.28)]',
    topBar: 'from-[#FDA4AF] to-[#E11D48]',
    iconBg:
      'bg-gradient-to-br from-[#FB7185] to-[#E11D48] text-white shadow-[0_6px_14px_-4px_rgba(225,29,72,0.45)]',
    label: 'text-[#BE123C]',
    glow: 'bg-[#FDA4AF]/30',
    ring: 'border-[#FECDD6]/70',
  },
  emerald: {
    surface:
      'border-[#A7F3D0] bg-gradient-to-br from-white via-[#F0FDF7] to-[#D1FAE5]/90 shadow-[0_8px_22px_-10px_rgba(5,150,105,0.28)]',
    topBar: 'from-[#6EE7B7] to-[#059669]',
    iconBg:
      'bg-gradient-to-br from-[#34D399] to-[#059669] text-white shadow-[0_6px_14px_-4px_rgba(5,150,105,0.45)]',
    label: 'text-[#047857]',
    glow: 'bg-[#6EE7B7]/30',
    ring: 'border-[#A7F3D0]/70',
  },
  amber: {
    surface:
      'border-[#FDE68A] bg-gradient-to-br from-white via-[#FFFBEB] to-[#FEF3C7]/90 shadow-[0_8px_22px_-10px_rgba(217,119,6,0.28)]',
    topBar: 'from-[#FCD34D] to-[#D97706]',
    iconBg:
      'bg-gradient-to-br from-[#FBBF24] to-[#D97706] text-white shadow-[0_6px_14px_-4px_rgba(217,119,6,0.45)]',
    label: 'text-[#B45309]',
    glow: 'bg-[#FCD34D]/30',
    ring: 'border-[#FDE68A]/70',
  },
  lavender: {
    surface:
      'border-[#DDD6FE] bg-gradient-to-br from-white via-[#F8F5FF] to-[#EDE9FE]/90 shadow-[0_8px_22px_-10px_rgba(124,58,237,0.28)]',
    topBar: 'from-[#C4B5FD] to-[#7C3AED]',
    iconBg:
      'bg-gradient-to-br from-[#A78BFA] to-[#7C3AED] text-white shadow-[0_6px_14px_-4px_rgba(124,58,237,0.45)]',
    label: 'text-[#6D28D9]',
    glow: 'bg-[#C4B5FD]/30',
    ring: 'border-[#DDD6FE]/70',
  },
  sky: {
    surface:
      'border-[#BFDBFE] bg-gradient-to-br from-white via-[#F3F8FF] to-[#DBEAFE]/90 shadow-[0_8px_22px_-10px_rgba(37,99,235,0.28)]',
    topBar: 'from-[#93C5FD] to-[#2563EB]',
    iconBg:
      'bg-gradient-to-br from-[#60A5FA] to-[#2563EB] text-white shadow-[0_6px_14px_-4px_rgba(37,99,235,0.45)]',
    label: 'text-[#1D4ED8]',
    glow: 'bg-[#93C5FD]/30',
    ring: 'border-[#BFDBFE]/70',
  },
  peach: {
    surface:
      'border-[#FED7AA] bg-gradient-to-br from-white via-[#FFF7ED] to-[#FFEDD5]/90 shadow-[0_8px_22px_-10px_rgba(234,88,12,0.28)]',
    topBar: 'from-[#FDBA74] to-[#EA580C]',
    iconBg:
      'bg-gradient-to-br from-[#FB923C] to-[#EA580C] text-white shadow-[0_6px_14px_-4px_rgba(234,88,12,0.45)]',
    label: 'text-[#C2410C]',
    glow: 'bg-[#FDBA74]/30',
    ring: 'border-[#FED7AA]/70',
  },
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
  className = '',
}) => {
    const theme = KPI_CARD_THEMES[tone];
    const interactiveCls = onClick
      ? 'w-full text-left cursor-pointer hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]'
      : 'hover:-translate-y-0.5';

    const content = (
      <>
        <div className={`h-[3.5px] w-full bg-gradient-to-r ${theme.topBar}`} />
        <div
          className={`pointer-events-none absolute -right-5 -top-5 w-24 h-24 rounded-full blur-xl ${theme.glow}`}
        />
        <div
          className={`pointer-events-none absolute -right-4 -bottom-5 w-16 h-16 rounded-full border-2 ${theme.ring} opacity-50`}
        />
        <div className={`relative z-10 ${compact ? 'p-3.5 sm:p-4' : 'p-4 sm:p-5'}`}>
          <div className="flex items-start justify-between gap-2.5">
            <span
              className={`text-[11px] font-extrabold uppercase tracking-wider leading-snug ${theme.label}`}
            >
              {label}
            </span>
            {Icon && (
              <span
                className={`${compact ? 'w-8 h-8 rounded-xl' : 'w-10 h-10 rounded-xl'
                  } flex items-center justify-center shrink-0 ${theme.iconBg}`}
              >
                <Icon className={compact ? 'w-4 h-4' : 'w-[18px] h-[18px]'} />
              </span>
            )}
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2 flex-wrap">
            <div
              className={`${
                compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-[26px]'
              } font-extrabold tabular-nums tracking-tight text-slate-900 truncate`}
            >
              {value}
            </div>
            {badge}
          </div>
          {subtitle && (
            <div className="mt-1.5 text-xs text-slate-600 font-medium truncate">{subtitle}</div>
          )}
        </div>
      </>
    );

    const baseCls = `relative rounded-2xl border overflow-hidden transition-all duration-200 ${theme.surface} ${interactiveCls} ${className}`;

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
