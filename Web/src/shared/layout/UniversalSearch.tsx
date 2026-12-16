import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Baby,
  Building2,
  CalendarDays,
  CornerDownLeft,
  GraduationCap,
  Layers,
  MessageSquareText,
  ReceiptIndianRupee,
  Search,
  UserCog,
  UsersRound,
  X,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import { NavSection } from '../types/erp';
import { formatTime12 } from '../utils/formatters';

export interface SearchQuickNavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface SearchHit {
  uid: string;
  category: string;
  title: string;
  subtitle: string;
  section: NavSection;
  detailId?: string | null;
  icon: React.ComponentType<{ className?: string }>;
  badgeClass: string;
}

export const UniversalSearch: React.FC<{
  allowedNav: SearchQuickNavItem[];
  onNavigate: (section: NavSection, detailId?: string | null) => void;
}> = ({ allowedNav, onNavigate }) => {
  const {
    role,
    students,
    enquiries,
    staff,
    branches,
    daycareChildren,
    transactions,
    academicSessions,
    feeHeads,
    getBranchName,
  } = useERP();

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const desktopInputRef = useRef<HTMLInputElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  const allowedIds = useMemo(
    () => new Set(allowedNav.map((n) => n.id)),
    [allowedNav],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
        if (window.innerWidth < 768) {
          setMobileExpanded(true);
          setTimeout(() => mobileInputRef.current?.focus(), 30);
        } else {
          desktopInputRef.current?.focus();
        }
      } else if (e.key === 'Escape') {
        setOpen(false);
        setMobileExpanded(false);
        desktopInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const results: SearchHit[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allowedNav.slice(0, 6).map((nav) => ({
        uid: `nav-${nav.id}`,
        category: 'Page',
        title: nav.label,
        subtitle: `Go to ${nav.label}`,
        section: nav.id,
        detailId: null,
        icon: nav.icon,
        badgeClass: 'bg-[#F5F3FF] text-[#6D28D9]',
      }));
    }

    const hits: SearchHit[] = [];

    // 1. Matching Pages
    for (const nav of allowedNav) {
      if (nav.label.toLowerCase().includes(q) || nav.id.toLowerCase().includes(q)) {
        hits.push({
          uid: `nav-${nav.id}`,
          category: 'Page',
          title: nav.label,
          subtitle: `Jump to ${nav.label}`,
          section: nav.id,
          detailId: null,
          icon: nav.icon,
          badgeClass: 'bg-[#F5F3FF] text-[#6D28D9]',
        });
      }
    }

    // 2. Students
    if (allowedIds.has('students')) {
      for (const stu of students) {
        if (
          stu.name.toLowerCase().includes(q) ||
          stu.admissionNo.toLowerCase().includes(q) ||
          stu.parentName.toLowerCase().includes(q) ||
          stu.parentPhone.toLowerCase().includes(q) ||
          stu.className.toLowerCase().includes(q)
        ) {
          hits.push({
            uid: `stu-${stu.id}`,
            category: 'Student',
            title: stu.name,
            subtitle: `${stu.admissionNo} · ${stu.className} · ${getBranchName(stu.branchId)}`,
            section: 'students',
            detailId: stu.id,
            icon: UsersRound,
            badgeClass: 'bg-[#EDE9FE] text-[#6D28D9]',
          });
        }
      }
    }

    // 3. Enquiries
    if (allowedIds.has('admissions')) {
      for (const enq of enquiries) {
        if (
          enq.childName.toLowerCase().includes(q) ||
          enq.parentName.toLowerCase().includes(q) ||
          enq.parentPhone.toLowerCase().includes(q) ||
          enq.targetClass.toLowerCase().includes(q) ||
          enq.status.toLowerCase().includes(q)
        ) {
          hits.push({
            uid: `enq-${enq.id}`,
            category: 'Enquiry',
            title: enq.childName,
            subtitle: `${enq.status} · ${enq.targetClass} · ${enq.parentName}`,
            section: 'admissions',
            detailId: enq.id,
            icon: MessageSquareText,
            badgeClass: 'bg-[#DBEAFE] text-[#1D4ED8]',
          });
        }
      }
    }

    // 4. Staff
    if (allowedIds.has('staff')) {
      for (const stf of staff) {
        if (
          stf.name.toLowerCase().includes(q) ||
          stf.employeeCode.toLowerCase().includes(q) ||
          stf.phone.toLowerCase().includes(q) ||
          (stf.email || '').toLowerCase().includes(q) ||
          stf.designation.toLowerCase().includes(q)
        ) {
          hits.push({
            uid: `stf-${stf.id}`,
            category: 'Staff',
            title: stf.name,
            subtitle: `${stf.employeeCode} · ${stf.designation} · ${getBranchName(stf.branchId)}`,
            section: 'staff',
            detailId: stf.id,
            icon: UserCog,
            badgeClass: 'bg-[#D1FAE5] text-[#047857]',
          });
        }
      }
    }

    // 5. Branches
    if (allowedIds.has('branches')) {
      for (const br of branches) {
        if (
          br.name.toLowerCase().includes(q) ||
          br.code.toLowerCase().includes(q) ||
          br.receiptPrefix.toLowerCase().includes(q) ||
          br.address.toLowerCase().includes(q)
        ) {
          hits.push({
            uid: `br-${br.id}`,
            category: 'Branch',
            title: br.name,
            subtitle: `${br.code} · ${br.academicYear} · ${br.daycareAvailable ? 'Daycare Enabled' : 'Preschool Only'}`,
            section: 'branches',
            detailId: br.id,
            icon: Building2,
            badgeClass: 'bg-[#FFE8D9] text-[#C2410C]',
          });
        }
      }
    }

    // 6. Daycare Children
    if (allowedIds.has('daycare')) {
      for (const dc of daycareChildren) {
        if (
          dc.childName.toLowerCase().includes(q) ||
          dc.parentName.toLowerCase().includes(q) ||
          dc.parentPhone.toLowerCase().includes(q)
        ) {
          hits.push({
            uid: `dc-${dc.id}`,
            category: 'Daycare',
            title: dc.childName,
            subtitle: `${formatTime12(dc.scheduledInTime)} – ${formatTime12(dc.scheduledOutTime)} · ${getBranchName(dc.branchId)}`,
            section: 'daycare',
            detailId: dc.id,
            icon: Baby,
            badgeClass: 'bg-[#FFF5EE] text-[#C2410C]',
          });
        }
      }
    }

    // 7. Fee Receipts
    if (allowedIds.has('fees') && role !== 'teacher') {
      const studentNameById = new Map(students.map((s) => [s.id, s.name]));
      for (const txn of transactions) {
        const studentName = studentNameById.get(txn.studentId) || 'Student';
        if (
          txn.receiptNo.toLowerCase().includes(q) ||
          studentName.toLowerCase().includes(q) ||
          txn.paymentMode.toLowerCase().includes(q) ||
          txn.feeHead.toLowerCase().includes(q)
        ) {
          hits.push({
            uid: `fee-${txn.id}`,
            category: 'Receipt',
            title: `${txn.receiptNo} · ${studentName}`,
            subtitle: `₹${txn.amount.toLocaleString('en-IN')} · ${txn.paymentMode} · ${txn.date}`,
            section: 'fees',
            detailId: null,
            icon: ReceiptIndianRupee,
            badgeClass: 'bg-[#ECFDF5] text-[#047857]',
          });
        }
      }
    }

    // 8. Academic Sessions & Fee Heads
    if (allowedIds.has('sessions')) {
      for (const ses of academicSessions) {
        if (ses.name.toLowerCase().includes(q)) {
          hits.push({
            uid: `ses-${ses.id}`,
            category: 'Session',
            title: ses.name,
            subtitle: `${ses.startDate} to ${ses.endDate}${ses.isActive ? ' · Active' : ''}`,
            section: 'sessions',
            detailId: null,
            icon: CalendarDays,
            badgeClass: 'bg-[#EDE9FE] text-[#5B21B6]',
          });
        }
      }
    }

    if (allowedIds.has('fee-setup')) {
      for (const fh of feeHeads) {
        if (fh.name.toLowerCase().includes(q)) {
          hits.push({
            uid: `fh-${fh.id}`,
            category: 'Fee Head',
            title: fh.name,
            subtitle: `${fh.frequency} · ${fh.isActive ? 'Active' : 'Inactive'}`,
            section: 'fee-setup',
            detailId: null,
            icon: Layers,
            badgeClass: 'bg-[#FEF0C7] text-[#B45309]',
          });
        }
      }
    }

    return hits.slice(0, 10);
  }, [
    query,
    allowedNav,
    allowedIds,
    role,
    students,
    enquiries,
    staff,
    branches,
    daycareChildren,
    transactions,
    academicSessions,
    feeHeads,
    getBranchName,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleSelectHit = (hit: SearchHit) => {
    onNavigate(hit.section, hit.detailId ?? null);
    setOpen(false);
    setMobileExpanded(false);
    setQuery('');
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0,
      );
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      handleSelectHit(results[activeIndex]);
    }
  };

  const resultsDropdown = open && (
    <div className="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl border border-[#EAE6F0] bg-white shadow-[0_14px_38px_rgba(15,23,42,0.12)] overflow-hidden">
      <div className="px-3.5 py-2 border-b border-[#F2EEF7] bg-[#FAF9FC] flex items-center justify-between text-[11px] font-semibold text-slate-500">
        <span>{query.trim() ? `Matches for "${query.trim()}"` : 'Quick Navigation'}</span>
        <span>{results.length} shown</span>
      </div>

      {results.length === 0 ? (
        <div className="px-4 py-6 text-center space-y-1">
          <GraduationCap className="w-5 h-5 text-slate-300 mx-auto" />
          <p className="text-xs font-semibold text-slate-700">No matching records found</p>
          <p className="text-[11px] text-slate-400">
            Try a student name, enquiry, staff code, branch, or receipt number.
          </p>
        </div>
      ) : (
        <div className="max-h-80 overflow-y-auto divide-y divide-[#F6F3FA]">
          {results.map((hit, idx) => {
            const Icon = hit.icon;
            const isSelected = idx === activeIndex;
            return (
              <button
                key={hit.uid}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => handleSelectHit(hit)}
                className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${
                  isSelected ? 'bg-[#FAF8FF]' : 'hover:bg-[#FAF8FF]/60'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${hit.badgeClass}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{hit.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">{hit.subtitle}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F4F2F8] text-slate-600">
                    {hit.category}
                  </span>
                  {isSelected && <CornerDownLeft className="w-3.5 h-3.5 text-[#6D28D9]" />}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div ref={containerRef} className="relative flex items-center">
      {/* Desktop / Tablet Inline Search Bar */}
      <div className="hidden md:block relative w-52 lg:w-64 xl:w-80">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={desktopInputRef}
          type="text"
          data-no-autocase="true"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
          placeholder="Search anything... (Ctrl+K)"
          aria-label="Universal search"
          className="w-full h-9 rounded-lg border border-[#E5E0EE] bg-white/90 pl-9 pr-14 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#C4B5FD] focus:ring-3 focus:ring-[#EDE9FE]/70 transition-all"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              desktopInputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center"
          >
            <X className="w-3 h-3" />
          </button>
        ) : (
          <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded-md border border-[#E5E0EE] bg-[#FAF9FC] text-[10px] font-semibold text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
            Ctrl K
          </kbd>
        )}
        {resultsDropdown}
      </div>

      {/* Mobile Compact Search Trigger + Expandable Bar */}
      <div className="md:hidden">
        <button
          type="button"
          onClick={() => {
            setMobileExpanded(true);
            setOpen(true);
            setTimeout(() => mobileInputRef.current?.focus(), 30);
          }}
          aria-label="Open universal search"
          className="h-9 w-9 flex items-center justify-center rounded-xl border border-[#EAE6F0] bg-white/90 text-slate-600 hover:bg-[#FAF8FF]"
        >
          <Search className="w-4 h-4" />
        </button>

        {mobileExpanded && (
          <div className="fixed inset-x-0 top-0 z-50 bg-white border-b border-[#EAE6F0] px-3 py-2.5 shadow-lg">
            <div className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={mobileInputRef}
                  type="text"
                  data-no-autocase="true"
                  value={query}
                  onFocus={() => setOpen(true)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setOpen(true);
                  }}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Search students, enquiries, staff, branches..."
                  aria-label="Universal search"
                  className="w-full h-9 rounded-lg border border-[#E5E0EE] bg-[#FCFBFE] pl-9 pr-8 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#C4B5FD]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileExpanded(false);
                  setOpen(false);
                }}
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              {resultsDropdown}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
