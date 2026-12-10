import React, {useCallback, useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {AnimatePresence, motion} from 'motion/react';
import {Check, ChevronDown, Sparkles, X} from 'lucide-react';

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

export const StatusLabel: React.FC<{label: string; tone?: BadgeTone}> = ({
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
}> = ({title, subtitle, eyebrow, actions}) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-6">
    <div className="min-w-0">
      {eyebrow && (
        <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#BE123C] mb-1.5">
          <span className="w-5 h-[3px] rounded-full pastel-ribbon inline-block" />
          {eyebrow}
        </span>
      )}
      <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">{title}</h1>
      {subtitle && <p className="mt-0.5 text-[13px] text-slate-600 leading-relaxed">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({open, onClose, title, subtitle, maxWidth = 'max-w-xl', children}) => (
  <AnimatePresence>
    {open && (
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <motion.div
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/35 backdrop-blur-sm"
        />
        <motion.div
          initial={{opacity: 0, y: 20, scale: 0.98}}
          animate={{opacity: 1, y: 0, scale: 1}}
          exit={{opacity: 0, y: 16, scale: 0.98}}
          transition={{duration: 0.22, ease: [0.22, 1, 0.36, 1]}}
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
  </AnimatePresence>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  icon?: React.ComponentType<{className?: string}>;
  action?: React.ReactNode;
}> = ({title, description, icon: Icon = Sparkles, action}) => (
  <div className="luxury-card rounded-3xl p-7 sm:p-9 text-center">
    <div className="mx-auto w-11 h-11 rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] text-[#6D28D9] flex items-center justify-center mb-3.5">
      <Icon className="w-5 h-5" />
    </div>
    <h3 className="text-sm font-bold text-slate-900">{title}</h3>
    <p className="mt-1.5 text-xs text-slate-500 max-w-md mx-auto">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const FieldLabel: React.FC<{label: string; required?: boolean}> = ({
  label,
  required,
}) => (
  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
    {label}
    {required && <span className="text-[#E11D48] ml-0.5">*</span>}
  </label>
);

export const inputClassName =
  'w-full h-10 rounded-2xl border border-[#E5E0EE] bg-[#FCFBFE] px-3.5 py-2 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#FB7185] focus:ring-4 focus:ring-[#FFE4E8]/70 transition-all';

export interface SelectOption {
  value: string;
  label: string;
}

export type SelectTone = 'default' | 'lavender' | 'peach' | 'emerald' | 'sky' | 'rose';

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
};

const SELECT_ACTIVE_OPTION_TONES: Record<SelectTone, string> = {
  default: 'bg-[#FFF1F3] text-[#BE123C] font-semibold',
  lavender: 'bg-[#F5F3FF] text-[#5B21B6] font-semibold',
  peach: 'bg-[#FFF5EE] text-[#C2410C] font-semibold',
  emerald: 'bg-[#ECFDF5] text-[#047857] font-semibold',
  sky: 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold',
  rose: 'bg-[#FFF1F3] text-[#BE123C] font-semibold',
};

export const PastelSelect: React.FC<{
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  tone?: SelectTone;
  size?: 'sm' | 'md';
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
  }>({left: 0, minWidth: 160, openUp: false});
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

  const heightCls = size === 'sm' ? 'h-9 px-3.5 text-xs font-semibold' : 'h-10 px-3.5 text-[13px]';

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
        className={`w-full rounded-2xl border inline-flex items-center justify-between gap-2.5 text-left transition-all focus:outline-none ${heightCls} ${
          disabled
            ? 'border-[#E5E0EE] bg-[#FAF9FC] text-slate-500 cursor-not-allowed opacity-80'
            : SELECT_TRIGGER_TONES[tone]
        } ${className}`}
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 opacity-75 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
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
                initial={{opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98}}
                animate={{opacity: 1, y: 0, scale: 1}}
                exit={{opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98}}
                transition={{duration: 0.14, ease: [0.22, 1, 0.36, 1]}}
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
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left text-xs transition-colors ${
                        isActive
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
