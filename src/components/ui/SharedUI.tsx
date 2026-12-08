import React from 'react';
import {X} from 'lucide-react';

type BadgeTone = 'emerald' | 'amber' | 'rose' | 'slate' | 'sky' | 'teal';

const TONE_MAP: Record<BadgeTone, string> = {
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  amber: 'bg-amber-50 text-amber-800 border-amber-200/80',
  rose: 'bg-rose-50 text-rose-800 border-rose-200/80',
  slate: 'bg-slate-100 text-slate-700 border-slate-200/80',
  sky: 'bg-sky-50 text-sky-800 border-sky-200/80',
  teal: 'bg-teal-50 text-teal-800 border-teal-200/80',
};

export const StatusLabel: React.FC<{label: string; tone?: BadgeTone}> = ({
  label,
  tone = 'slate',
}) => (
  <span
    className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap ${TONE_MAP[tone]}`}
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
    case 'Tour Scheduled':
    case 'Pending Super Admin Approval':
    case 'Pending Cancellation':
    case 'On Leave':
      return 'amber';
    case 'Overdue':
    case 'Absent':
    case 'Rejected':
    case 'Cancelled':
    case 'Lost':
    case 'Inactive':
    case 'Withdrawn':
      return 'rose';
    case 'New':
    case 'Important':
      return 'sky';
    default:
      return 'slate';
  }
}

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({title, subtitle, actions}) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6">
    <div className="min-w-0">
      <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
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
}> = ({open, onClose, title, subtitle, maxWidth = 'max-w-xl', children}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4">
      <div
        className={`w-full ${maxWidth} max-h-[92vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-100 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs sm:text-sm text-slate-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({title, description, action}) => (
  <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
    <p className="text-sm font-semibold text-slate-900">{title}</p>
    <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">{description}</p>
    {action && <div className="mt-4 flex justify-center">{action}</div>}
  </div>
);

export const FieldLabel: React.FC<{
  htmlFor?: string;
  label: string;
  required?: boolean;
}> = ({htmlFor, label, required}) => (
  <label htmlFor={htmlFor} className="block text-xs font-medium text-slate-700 mb-1.5">
    {label}
    {required && <span className="text-rose-600 ml-0.5">*</span>}
  </label>
);

export const inputClassName =
  'w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 transition-colors';

export const selectClassName =
  'w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 transition-colors';
