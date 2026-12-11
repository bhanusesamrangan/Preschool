import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  LayoutGrid,
  Mail,
  MailCheck,
  Phone,
  Plus,
  Save,
  Search,
  Table2,
  Trash2,
  Upload,
  UserCog,
} from 'lucide-react';
import { apiDownloadBlob } from '../../../shared/api/client';
import { useERP } from '../../../shared/context/ERPContext';
import {
  CLASS_NAMES,
  ClassName,
  DIVISION_NAMES,
  DivisionName,
  STAFF_ROLE_LABELS,
  StaffAttendanceStatus,
  StaffEmailDispatch,
  StaffMember,
  StaffRoleAssignment,
} from '../../../shared/types/erp';
import { getDistinctClasses, getInitials } from '../../../shared/utils/formatters';
import {
  BadgeTone,
  EmptyState,
  FieldLabel,
  getDivisionTone,
  getPastelAvatarClass,
  getToneForStatus,
  inputClassName,
  Modal,
  PageHeader,
  PastelSelect,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

const STAFF_STATUSES: StaffAttendanceStatus[] = ['Present', 'Half-Day', 'Absent', 'On Leave'];
const MULTI_ALLOWED_ROLES: StaffRoleAssignment[] = ['branch_head', 'class_teacher'];

const CARD_TOP_ACCENTS = [
  'border-t-[#A7F3D0]',
  'border-t-[#DDD6FE]',
  'border-t-[#BFDBFE]',
  'border-t-[#FED3B8]',
];

const ROLE_TONE: Record<StaffRoleAssignment, BadgeTone> = {
  branch_head: 'peach',
  class_teacher: 'lavender',
  assistant_teacher: 'sky',
};

const RoleAssignmentPicker: React.FC<{
  selectedRoles: StaffRoleAssignment[];
  onToggleRole: (role: StaffRoleAssignment) => void;
  tone?: 'emerald' | 'lavender';
}> = ({ selectedRoles, onToggleRole, tone = 'emerald' }) => {
  const activeStyle =
    tone === 'emerald'
      ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#047857] shadow-2xs'
      : 'bg-[#F5F3FF] border-[#C4B5FD] text-[#5B21B6] shadow-2xs';
  const activeCheck =
    tone === 'emerald'
      ? 'bg-[#047857] border-[#047857] text-white'
      : 'bg-[#6D28D9] border-[#6D28D9] text-white';

  const assistantSelected = selectedRoles.includes('assistant_teacher');

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {MULTI_ALLOWED_ROLES.map((r) => {
          const checked = selectedRoles.includes(r);
          return (
            <button
              key={r}
              type="button"
              onClick={() => onToggleRole(r)}
              className={`min-h-[42px] px-3 py-2 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 transition-all ${
                checked
                  ? activeStyle
                  : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600 hover:bg-white'
              }`}
            >
              <span>{STAFF_ROLE_LABELS[r]}</span>
              <span
                className={`w-4 h-4 rounded-md flex items-center justify-center border ${
                  checked ? activeCheck : 'bg-white border-slate-300'
                }`}
              >
                {checked && <Check className="w-3 h-3" />}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => onToggleRole('assistant_teacher')}
        className={`w-full min-h-[42px] px-3 py-2 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 transition-all ${
          assistantSelected
            ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8] shadow-2xs'
            : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600 hover:bg-white'
        }`}
      >
        <span className="flex items-center gap-2">
          <span>Assistant Teacher</span>
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/80 border border-slate-200 text-slate-500">
            Independent Role
          </span>
        </span>
        <span
          className={`w-4 h-4 rounded-full flex items-center justify-center border ${
            assistantSelected
              ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
              : 'bg-white border-slate-300'
          }`}
        >
          {assistantSelected && <Check className="w-3 h-3" />}
        </span>
      </button>

      <p className="text-[11px] text-slate-500">
        You can combine <strong>Branch Head + Class Teacher</strong> for multi-role.{' '}
        <strong>Assistant Teacher</strong> works as a standalone role only.
      </p>
    </div>
  );
};

export const StaffView: React.FC<{
  selectedStaffId?: string | null;
  onSelectStaff?: (staffId: string) => void;
  onCloseStaff?: () => void;
}> = ({ selectedStaffId, onSelectStaff, onCloseStaff }) => {
  const {
    role,
    hasRole,
    selectedBranchId,
    branchHeadBranchId,
    branches,
    divisions,
    staff,
    getBranchName,
    addStaffMember,
    updateStaffRoles,
    resendStaffCredentials,
    deleteStaffMember,
    bulkUploadStaff,
    updateStaffAttendance,
    updateStaffLeave,
  } = useERP();

  const canManageStaff = hasRole('super_admin') || hasRole('admin');
  const canDecideLeaves =
    hasRole('super_admin') || hasRole('admin') || hasRole('branch_head');

  const [branchFilter, setBranchFilter] = useState<string>(
    role === 'branch_head' ? branchHeadBranchId : selectedBranchId || 'ALL',
  );
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const effectiveBranch = role === 'branch_head' ? branchHeadBranchId : branchFilter;

  // Detail page navigation (syncs with App router if provided)
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);
  const activeStaffId = selectedStaffId !== undefined ? selectedStaffId : localSelectedId;
  const activeStaff: StaffMember | null = useMemo(
    () => staff.find((s) => s.id === activeStaffId) || null,
    [staff, activeStaffId],
  );

  // Add Staff Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fName, setFName] = useState('');
  const [fEmail, setFEmail] = useState('');
  const [fPhone, setFPhone] = useState('');
  const [fBranchId, setFBranchId] = useState(branches[0]?.id || 'br-main');
  const [fRoles, setFRoles] = useState<StaffRoleAssignment[]>(['class_teacher']);
  const [fClass, setFClass] = useState<ClassName>('Nursery');
  const [fDivision, setFDivision] = useState<string>('Division A');

  // Detail page Role Edit state
  const [eBranchId, setEBranchId] = useState('');
  const [eRoles, setERoles] = useState<StaffRoleAssignment[]>(['class_teacher']);
  const [eClass, setEClass] = useState<ClassName>('Nursery');
  const [eDivision, setEDivision] = useState<string>('Division A');
  const [savingRoles, setSavingRoles] = useState(false);

  // Email Invite Preview Modal
  const [emailDispatch, setEmailDispatch] = useState<StaffEmailDispatch | null>(null);
  const [copied, setCopied] = useState(false);
  const [resendingId, setResendingId] = useState<string | null>(null);

  // Bulk Excel Modal State
  type ParsedExcelRow = {
    rowNum: number;
    name: string;
    email: string;
    phone: string;
    branchId: string;
    branchLabel: string;
    roles: StaffRoleAssignment[];
    assignedClass: ClassName | null;
    assignedDivision: DivisionName | null;
    actionType: 'New' | 'Update';
    error?: string;
  };
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkFileName, setBulkFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedExcelRow[]>([]);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [bulkResult, setBulkResult] = useState<{
    createdCount: number;
    updatedCount: number;
    emailDispatches: StaffEmailDispatch[];
  } | null>(null);
  const [bulkCopied, setBulkCopied] = useState(false);

  useEffect(() => {
    if (!activeStaff) return;
    setEBranchId(activeStaff.branchId);
    setERoles(activeStaff.roles?.length ? activeStaff.roles : ['class_teacher']);
    setEClass(activeStaff.assignedClass || 'Nursery');
    setEDivision(activeStaff.assignedDivision || 'Division A');
  }, [activeStaff]);

  const scopedStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((s) => {
      if (effectiveBranch !== 'ALL' && s.branchId !== effectiveBranch) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.employeeCode.toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        s.phone.includes(q) ||
        s.designation.toLowerCase().includes(q)
      );
    });
  }, [staff, effectiveBranch, search]);

  const toggleRoleInList = (
    current: StaffRoleAssignment[],
    targetRole: StaffRoleAssignment,
  ): StaffRoleAssignment[] => {
    if (targetRole === 'assistant_teacher') {
      return ['assistant_teacher'];
    }
    const withoutAssistant = current.filter((r) => r !== 'assistant_teacher');
    if (withoutAssistant.includes(targetRole)) {
      if (withoutAssistant.length === 1) return withoutAssistant;
      return withoutAssistant.filter((r) => r !== targetRole);
    }
    return [...withoutAssistant, targetRole];
  };

  const needsClassSelection = (rolesList: StaffRoleAssignment[]) =>
    rolesList.includes('class_teacher') || rolesList.includes('assistant_teacher');

  const openStaffDetail = (staffId: string) => {
    if (onSelectStaff) {
      onSelectStaff(staffId);
    } else {
      setLocalSelectedId(staffId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const closeStaffDetail = () => {
    if (onCloseStaff) {
      onCloseStaff();
    } else {
      setLocalSelectedId(null);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fName.trim() || !fEmail.trim() || !fPhone.trim() || fRoles.length === 0 || submitting) {
      return;
    }
    setSubmitting(true);
    try {
      const assignClass = needsClassSelection(fRoles);
      const dispatch = await addStaffMember({
        name: fName.trim(),
        email: fEmail.trim(),
        phone: fPhone.trim(),
        branchId: fBranchId || branches[0]?.id || 'br-main',
        roles: fRoles,
        assignedClass: assignClass ? fClass : null,
        assignedDivision: assignClass ? fDivision : null,
      });
      setFName('');
      setFEmail('');
      setFPhone('');
      setFRoles(['class_teacher']);
      setAddModalOpen(false);
      setEmailDispatch(dispatch);
      setCopied(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStaff || eRoles.length === 0 || savingRoles) return;
    setSavingRoles(true);
    try {
      const assignClass = needsClassSelection(eRoles);
      await updateStaffRoles(activeStaff.id, {
        branchId: eBranchId,
        roles: eRoles,
        assignedClass: assignClass ? eClass : null,
        assignedDivision: assignClass ? eDivision : null,
      });
    } finally {
      setSavingRoles(false);
    }
  };

  const handleResendCredentials = async (staffId: string) => {
    setResendingId(staffId);
    try {
      const dispatch = await resendStaffCredentials(staffId);
      setEmailDispatch(dispatch);
      setCopied(false);
    } finally {
      setResendingId(null);
    }
  };

  const buildEmailBody = (d: StaffEmailDispatch) => {
    const roleNames = d.roles.map((r) => STAFF_ROLE_LABELS[r]).join(' + ');
    const classLine = d.assignedClass
      ? `Assigned Class: ${d.assignedClass}${d.assignedDivision ? ` (${d.assignedDivision})` : ''}\n`
      : '';
    const appLink =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : d.appUrl;

    return (
      `Hello ${d.staffName},\n\n` +
      `Welcome to Sanskar Pre-school and Daycare! Your staff account has been created.\n\n` +
      `App Link: ${appLink}\n` +
      `Login Email: ${d.to}\n` +
      `Temporary Password: ${d.tempPassword}\n` +
      `Branch: ${d.branchName}\n` +
      `Assigned Role(s): ${roleNames}\n` +
      classLine +
      `\nPlease sign in and change your password after your first login.`
    );
  };

  const handleCopyInvite = async () => {
    if (!emailDispatch) return;
    try {
      await navigator.clipboard.writeText(buildEmailBody(emailDispatch));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadExcelFormat = async () => {
    if (downloadingTemplate) return;
    setDownloadingTemplate(true);
    try {
      await apiDownloadBlob('/operations/staff/bulk-template', 'Sanskar_Staff_Bulk_Template.xlsx');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const parseRolesCell = (raw: string): { roles: StaffRoleAssignment[]; error?: string } => {
    const tokens = raw
      .split(/[+,/&|]/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const matched = new Set<StaffRoleAssignment>();

    for (const token of tokens) {
      if (token.includes('assistant') || token === 'assistant_teacher') {
        matched.add('assistant_teacher');
      } else if (token.includes('branch') && token.includes('head') || token === 'branch_head') {
        matched.add('branch_head');
      } else if (token.includes('class') && token.includes('teacher') || token === 'class_teacher') {
        matched.add('class_teacher');
      }
    }

    const list = Array.from(matched);
    if (list.length === 0) {
      return {
        roles: [],
        error: 'Role must be Branch Head, Class Teacher, Branch Head + Class Teacher, or Assistant Teacher',
      };
    }
    if (list.includes('assistant_teacher') && list.length > 1) {
      return {
        roles: list,
        error: 'Assistant Teacher is an independent role and cannot be combined',
      };
    }
    return { roles: list };
  };

  const handleExcelFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkFileName(file.name);
    setBulkResult(null);

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

      const readCol = (row: Record<string, unknown>, keys: string[]): string => {
        for (const [k, v] of Object.entries(row)) {
          const norm = k.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
          if (keys.includes(norm)) return String(v ?? '').trim();
        }
        return '';
      };

      const nextParsed: ParsedExcelRow[] = rawRows
        .map((row, idx) => {
          const name = readCol(row, ['fullname', 'name', 'staffname']);
          const email = readCol(row, ['emailid', 'email', 'mail']).toLowerCase();
          const phone = readCol(row, ['mobilenumber', 'phone', 'mobile', 'phonenumber']);
          const branchRaw = readCol(row, ['branchnameorcode', 'branch', 'branchname', 'branchcode']);
          const rolesRaw = readCol(row, ['roles', 'role', 'assignedrole', 'assignedroles']);
          const classRaw = readCol(row, ['assignedclass', 'class', 'classname']);
          const divRaw = readCol(row, ['assigneddivision', 'division', 'divisionname']);

          const errors: string[] = [];
          if (!name || name.length < 2) errors.push('Name required');
          if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Valid Email ID required');
          if (!phone || phone.length < 5) errors.push('Mobile number required');

          const matchedBranch = branches.find(
            (b) =>
              b.id.toLowerCase() === branchRaw.toLowerCase() ||
              b.code.toLowerCase() === branchRaw.toLowerCase() ||
              b.name.toLowerCase() === branchRaw.toLowerCase(),
          );
          if (!matchedBranch) errors.push(`Unknown branch "${branchRaw || 'blank'}"`);

          const parsedRole = parseRolesCell(rolesRaw);
          if (parsedRole.error) errors.push(parsedRole.error);

          let assignedClass: ClassName | null = null;
          if (classRaw) {
            const knownClasses = getDistinctClasses(divisions, matchedBranch?.id || 'ALL', CLASS_NAMES);
            const clsMatch = knownClasses.find((c) => c.toLowerCase() === classRaw.toLowerCase());
            assignedClass = clsMatch || classRaw.slice(0, 32);
          }

          let assignedDivision: DivisionName | null = null;
          if (divRaw && divRaw.toLowerCase() !== 'no division') {
            assignedDivision = divRaw.slice(0, 32);
          }

          const existingMatch = staff.find(
            (s) => Boolean(email) && (s.email || '').toLowerCase() === email,
          );

          return {
            rowNum: idx + 2,
            name,
            email,
            phone,
            branchId: matchedBranch?.id || '',
            branchLabel: matchedBranch?.name || branchRaw || '—',
            roles: parsedRole.roles,
            assignedClass,
            assignedDivision,
            actionType: existingMatch ? ('Update' as const) : ('New' as const),
            error: errors.length > 0 ? errors.join('; ') : undefined,
          };
        })
        .filter((r) => r.name || r.email || r.phone);

      setParsedRows(nextParsed);
    } catch {
      setParsedRows([
        {
          rowNum: 1,
          name: '',
          email: '',
          phone: '',
          branchId: '',
          branchLabel: '',
          roles: [],
          assignedClass: null,
          assignedDivision: null,
          actionType: 'New',
          error: 'Could not read Excel file. Please use the downloaded .xlsx format.',
        },
      ]);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const validBulkRows = useMemo(
    () => parsedRows.filter((r) => !r.error && r.branchId && r.roles.length > 0),
    [parsedRows],
  );

  const handleSubmitBulkUpload = async () => {
    if (validBulkRows.length === 0 || bulkUploading) return;
    setBulkUploading(true);
    try {
      const res = await bulkUploadStaff(
        validBulkRows.map((r) => ({
          name: r.name,
          email: r.email,
          phone: r.phone,
          branchId: r.branchId,
          roles: r.roles,
          assignedClass: r.assignedClass,
          assignedDivision: r.assignedDivision,
        })),
      );
      setBulkResult(res);
      setParsedRows([]);
    } finally {
      setBulkUploading(false);
    }
  };

  const emailModal = (
    <Modal
      open={!!emailDispatch}
      onClose={() => setEmailDispatch(null)}
      title="Staff App Link & Login Credentials"
      subtitle={
        emailDispatch
          ? `Invite ready for ${emailDispatch.staffName} (${emailDispatch.to})`
          : undefined
      }
    >
      {emailDispatch && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 text-xs text-[#065F46] font-medium">
            {emailDispatch.dispatchedVia === 'smtp'
              ? 'Login email sent to the staff member automatically.'
              : emailDispatch.note ||
                'Credentials are saved in the database. Use Copy Invite or Open Email App below to send this directly to the staff member.'}
          </div>

          <div className="rounded-2xl bg-[#FAF9FC] border border-[#EAE6F0] p-4 space-y-2.5 text-xs">
            <div className="flex justify-between gap-3">
              <span className="text-slate-500">Email ID (Login):</span>
              <strong className="text-slate-900 text-right">{emailDispatch.to}</strong>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500">Temporary Password:</span>
              <strong className="text-[#BE123C] font-bold tracking-wide text-right">
                {emailDispatch.tempPassword}
              </strong>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500">School App Link:</span>
              <strong className="text-[#1D4ED8] text-right break-all">
                {typeof window !== 'undefined' && window.location?.origin
                  ? window.location.origin
                  : emailDispatch.appUrl}
              </strong>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500">Branch:</span>
              <strong className="text-slate-900 text-right">{emailDispatch.branchName}</strong>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500">Assigned Roles:</span>
              <strong className="text-slate-900 text-right">
                {emailDispatch.roles.map((r) => STAFF_ROLE_LABELS[r]).join(' + ')}
              </strong>
            </div>
            {emailDispatch.assignedClass && (
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Assigned Class:</span>
                <strong className="text-slate-900 text-right">
                  {emailDispatch.assignedClass}
                  {emailDispatch.assignedDivision ? ` (${emailDispatch.assignedDivision})` : ''}
                </strong>
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopyInvite}
              className={secondaryButtonClassName}
            >
              {copied ? (
                <Check className="w-4 h-4 text-[#047857]" />
              ) : (
                <Copy className="w-4 h-4 text-[#6D28D9]" />
              )}
              <span>{copied ? 'Copied!' : 'Copy Invite'}</span>
            </button>
            <a
              href={`mailto:${encodeURIComponent(emailDispatch.to)}?subject=${encodeURIComponent(
                'Your Sanskar Pre-school Staff App Link & Login Credentials',
              )}&body=${encodeURIComponent(buildEmailBody(emailDispatch))}`}
              className={primaryButtonClassName}
            >
              <ExternalLink className="w-4 h-4" />
              <span>Open in Email App</span>
            </a>
          </div>
        </div>
      )}
    </Modal>
  );

  // ==========================================================
  // DETAILED PAGE VIEW FOR ONE STAFF MEMBER
  // ==========================================================
  if (activeStaff) {
    const roleList = activeStaff.roles?.length ? activeStaff.roles : [];
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Staff Details & Actions"
          title={activeStaff.name}
          subtitle={`${activeStaff.employeeCode} · ${getBranchName(activeStaff.branchId)} · ${activeStaff.designation}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={closeStaffDetail}
                className={secondaryButtonClassName}
              >
                <ArrowLeft className="w-4 h-4 text-slate-600" />
                <span>Back to Staff List</span>
              </button>
              {canManageStaff && (
                <>
                  <button
                    type="button"
                    disabled={resendingId === activeStaff.id}
                    onClick={() => handleResendCredentials(activeStaff.id)}
                    className={primaryButtonClassName}
                  >
                    <MailCheck className="w-4 h-4" />
                    <span>
                      {resendingId === activeStaff.id ? 'Preparing...' : 'Login Email Invite'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (window.confirm(`Remove staff member "${activeStaff.name}"?`)) {
                        await deleteStaffMember(activeStaff.id);
                        closeStaffDetail();
                      }
                    }}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete</span>
                  </button>
                </>
              )}
            </div>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Left Column: Profile + Daily Attendance & Leave */}
          <div className="space-y-5">
            <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#BFDBFE] space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-[#EFEBF5] pb-3.5">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-11 h-11 rounded-full border font-bold text-sm flex items-center justify-center shrink-0 ${getPastelAvatarClass(activeStaff.id)}`}
                  >
                    {getInitials(activeStaff.name)}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{activeStaff.name}</h3>
                    <p className="text-xs text-slate-500">{activeStaff.employeeCode}</p>
                  </div>
                </div>
                <StatusLabel
                  label={activeStaff.todayStatus}
                  tone={getToneForStatus(activeStaff.todayStatus)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3">
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    Email ID (App Login)
                  </span>
                  <span className="mt-1 font-semibold text-slate-800 inline-flex items-center gap-1.5 break-all">
                    <Mail className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                    {activeStaff.email || 'Not set'}
                  </span>
                </div>
                <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3">
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    Mobile Number
                  </span>
                  <span className="mt-1 font-semibold text-slate-800 inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {activeStaff.phone}
                  </span>
                </div>
                <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3">
                  <span className="text-[11px] font-semibold text-slate-400 block">Branch</span>
                  <span className="mt-1 font-semibold text-slate-800 inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#C2410C] shrink-0" />
                    {getBranchName(activeStaff.branchId)}
                  </span>
                </div>
                <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3">
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    Assigned Class
                  </span>
                  <span className="mt-1 font-semibold text-slate-800 inline-flex items-center gap-1.5 flex-wrap">
                    <GraduationCap className="w-3.5 h-3.5 text-[#047857] shrink-0" />
                    {activeStaff.assignedClass ? (
                      <>
                        <span>{activeStaff.assignedClass}</span>
                        {activeStaff.assignedDivision && (
                          <StatusLabel
                            label={activeStaff.assignedDivision}
                            tone={getDivisionTone(activeStaff.assignedDivision)}
                          />
                        )}
                      </>
                    ) : (
                      'No class assigned'
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Today Attendance & Leave */}
            <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#A7F3D0] space-y-4">
              <div className="border-b border-[#EFEBF5] pb-3">
                <h3 className="text-sm font-bold text-slate-900">Today&apos;s Attendance &amp; Leave</h3>
                <p className="text-xs text-slate-500">
                  Update daily presence or approve pending leave requests
                </p>
              </div>

              <div>
                <FieldLabel label="Mark Today's Status" />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {STAFF_STATUSES.map((st) => {
                    const active = activeStaff.todayStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => updateStaffAttendance(activeStaff.id, st)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-2xl border text-xs font-semibold transition-all ${
                          active
                            ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#047857] shadow-2xs'
                            : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600 hover:bg-white'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeStaff.leaveStatus !== 'None' && (
                <div className="rounded-2xl bg-[#FEF9E7] border border-[#FDE68A] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#92400E]">Leave Request</span>
                    <StatusLabel
                      label={activeStaff.leaveStatus}
                      tone={getToneForStatus(activeStaff.leaveStatus)}
                    />
                  </div>
                  {activeStaff.leaveReason && (
                    <p className="text-xs text-slate-700">{activeStaff.leaveReason}</p>
                  )}
                  {activeStaff.leaveStatus === 'Pending' && canDecideLeaves && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => updateStaffLeave(activeStaff.id, 'Approved')}
                        className="min-h-[34px] px-3.5 py-1.5 rounded-2xl bg-[#D1FAE5] border border-[#86EFAC] text-[#065F46] text-xs font-semibold hover:bg-[#A7F3D0]"
                      >
                        Approve Leave
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStaffLeave(activeStaff.id, 'Rejected')}
                        className="min-h-[34px] px-3.5 py-1.5 rounded-2xl bg-[#FFE4E8] border border-[#FECDD6] text-[#9F1239] text-xs font-semibold hover:bg-[#FECDD6]"
                      >
                        Reject Leave
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Roles & Branch Assignment */}
          <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#DDD6FE] space-y-4 h-fit">
            <div className="flex items-center justify-between gap-2 border-b border-[#EFEBF5] pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Assigned Roles &amp; Branch</h3>
                <p className="text-xs text-slate-500">
                  {canManageStaff
                    ? 'Branch Head + Class Teacher can be combined; Assistant Teacher is standalone'
                    : 'Only Super Admin and Admin can modify staff roles'}
                </p>
              </div>
              {roleList.length > 1 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] px-2.5 py-0.5 rounded-full">
                  <BadgeCheck className="w-3 h-3" />
                  <span>Multi-Role</span>
                </span>
              )}
            </div>

            {canManageStaff ? (
              <form onSubmit={handleSaveRoles} className="space-y-4">
                <div>
                  <FieldLabel label="Branch" required />
                  <PastelSelect
                    ariaLabel="Branch"
                    value={eBranchId}
                    onChange={setEBranchId}
                    options={branches.map((b) => ({ value: b.id, label: b.name }))}
                  />
                </div>

                <div>
                  <FieldLabel label="Assigned Role(s)" required />
                  <RoleAssignmentPicker
                    selectedRoles={eRoles}
                    onToggleRole={(r) => setERoles((prev) => toggleRoleInList(prev, r))}
                    tone="lavender"
                  />
                </div>

                {needsClassSelection(eRoles) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#FAF8FF] border border-[#EAE6F0] rounded-2xl p-3.5">
                    <div>
                      <FieldLabel label="Assigned Class" required />
                      <PastelSelect
                        ariaLabel="Assigned Class"
                        value={eClass}
                        onChange={(v) => setEClass(v as ClassName)}
                        options={getDistinctClasses(divisions, eBranchId, CLASS_NAMES).map((c) => ({
                          value: c,
                          label: c,
                        }))}
                      />
                    </div>
                    <div>
                      <FieldLabel label="Assigned Division (Optional)" />
                      <PastelSelect
                        ariaLabel="Assigned Division"
                        value={eDivision}
                        onChange={(v) => setEDivision(v)}
                        options={[
                          { value: '', label: 'No Division' },
                          ...Array.from(
                            new Set([
                              ...DIVISION_NAMES,
                              ...divisions
                                .filter((d) => d.branchId === eBranchId && d.divisionName)
                                .map((d) => d.divisionName),
                            ]),
                          ).map((d) => ({ value: d, label: d })),
                        ]}
                      />
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={savingRoles}
                    className={primaryButtonClassName}
                  >
                    <Save className="w-4 h-4" />
                    <span>{savingRoles ? 'Saving...' : 'Save Role Changes'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap gap-2">
                {roleList.length > 0 ? (
                  roleList.map((r) => (
                    <StatusLabel key={r} label={STAFF_ROLE_LABELS[r]} tone={ROLE_TONE[r]} />
                  ))
                ) : (
                  <StatusLabel label={activeStaff.designation} tone="slate" />
                )}
              </div>
            )}
          </div>
        </div>

        {emailModal}
      </div>
    );
  }

  // ==========================================================
  // CLEAN STAFF CARDS GRID (CLICK CARD FOR DETAILS & ACTIONS)
  // ==========================================================
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="School Setup"
        title="Staff & Roles"
        subtitle="Tap any staff card to open their full profile, manage roles, mark attendance, approve leave, or send their login invite"
        actions={
          canManageStaff ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setParsedRows([]);
                  setBulkFileName('');
                  setBulkResult(null);
                  setBulkCopied(false);
                  setBulkModalOpen(true);
                }}
                className={secondaryButtonClassName}
              >
                <FileSpreadsheet className="w-4 h-4 text-[#047857]" />
                <span>Excel Bulk Upload</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFBranchId(
                    effectiveBranch !== 'ALL' ? effectiveBranch : branches[0]?.id || 'br-main',
                  );
                  setAddModalOpen(true);
                }}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Add Staff &amp; Send Invite</span>
              </button>
            </div>
          ) : undefined
        }
      />

      {/* Search, Branch Filter & View Switcher */}
      <div className="luxury-card rounded-3xl p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6D28D9] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search staff by name, employee code, email, or role..."
            className={`${inputClassName} pl-10`}
          />
        </div>
        {role !== 'branch_head' && (
          <div className="w-full md:w-56 shrink-0">
            <PastelSelect
              ariaLabel="Filter by branch"
              value={branchFilter}
              onChange={setBranchFilter}
              tone="lavender"
              options={[
                { value: 'ALL', label: 'All Branches' },
                ...branches.map((b) => ({ value: b.id, label: b.name })),
              ]}
            />
          </div>
        )}
        <div
          className="inline-flex items-center rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-1 shrink-0 self-start md:self-auto"
          role="group"
          aria-label="Staff view mode"
        >
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
              viewMode === 'cards'
                ? 'bg-white text-[#6D28D9] shadow-2xs border border-[#DDD6FE]'
                : 'text-slate-600 hover:text-slate-900 border border-transparent'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Cards</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
              viewMode === 'table'
                ? 'bg-white text-[#6D28D9] shadow-2xs border border-[#DDD6FE]'
                : 'text-slate-600 hover:text-slate-900 border border-transparent'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>Table</span>
          </button>
        </div>
      </div>

      {scopedStaff.length === 0 ? (
        <EmptyState
          title="No staff members found"
          description="Try clearing your search or add your Branch Head, Class Teachers, and Assistant Teachers using their email ID."
          action={
            canManageStaff ? (
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Add Staff Member</span>
              </button>
            ) : undefined
          }
        />
      ) : viewMode === 'table' ? (
        <>
          <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                  <th className="py-3.5 px-6">Staff Member</th>
                  <th className="py-3.5 px-5">Role &amp; Assignment</th>
                  <th className="py-3.5 px-5">Contact</th>
                  <th className="py-3.5 px-5">Status</th>
                  <th className="py-3.5 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEF7] text-sm">
                {scopedStaff.map((stf) => {
                  const roleList = stf.roles?.length ? stf.roles : [];
                  const roleSummary =
                    roleList.length > 0
                      ? roleList.map((r) => STAFF_ROLE_LABELS[r]).join(' + ')
                      : stf.designation;
                  return (
                    <tr
                      key={stf.id}
                      onClick={() => openStaffDetail(stf.id)}
                      className="cursor-pointer hover:bg-[#FAF8FF]/70 transition-colors"
                    >
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(stf.id)}`}
                          >
                            {getInitials(stf.name)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{stf.name}</p>
                            <p className="text-xs text-slate-500">{stf.employeeCode}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-medium text-slate-800">{roleSummary}</span>
                          {roleList.length > 1 && <StatusLabel label="Multi-Role" tone="rose" />}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                          <span>
                            {getBranchName(stf.branchId)}
                            {stf.assignedClass ? ` · ${stf.assignedClass}` : ''}
                          </span>
                          {stf.assignedDivision && (
                            <StatusLabel
                              label={stf.assignedDivision}
                              tone={getDivisionTone(stf.assignedDivision)}
                            />
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-5">
                        <p className="text-slate-800 font-medium">{stf.phone}</p>
                        <p className="text-xs text-slate-500 truncate max-w-[220px]">
                          {stf.email || '—'}
                        </p>
                      </td>

                      <td className="py-4 px-5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <StatusLabel
                            label={stf.todayStatus}
                            tone={getToneForStatus(stf.todayStatus)}
                          />
                          {stf.leaveStatus === 'Pending' && (
                            <StatusLabel label="Leave Pending" tone="amber" />
                          )}
                        </div>
                      </td>

                      <td
                        className="py-4 px-6 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openStaffDetail(stf.id)}
                            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-1.5 text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] transition-colors"
                          >
                            <span>View</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          {canManageStaff && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Remove staff member "${stf.name}"?`)) {
                                  deleteStaffMember(stf.id);
                                }
                              }}
                              aria-label={`Delete ${stf.name}`}
                              className="min-h-[36px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#EFEBF5] bg-white text-slate-400 hover:border-[#FECDD6] hover:bg-[#FFF1F3] hover:text-[#BE123C] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Staff Cards */}
          <div className="md:hidden space-y-3">
            {scopedStaff.map((stf) => {
              const roleList = stf.roles?.length ? stf.roles : [];
              const roleSummary =
                roleList.length > 0
                  ? roleList.map((r) => STAFF_ROLE_LABELS[r]).join(' + ')
                  : stf.designation;
              return (
                <div
                  key={stf.id}
                  onClick={() => openStaffDetail(stf.id)}
                  className="luxury-card luxury-card-hover rounded-3xl p-4 space-y-2.5 cursor-pointer border-t-[3px] border-t-[#DDD6FE]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(stf.id)}`}
                      >
                        {getInitials(stf.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{stf.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {stf.employeeCode} · {roleSummary}
                        </p>
                      </div>
                    </div>
                    <StatusLabel label={stf.todayStatus} tone={getToneForStatus(stf.todayStatus)} />
                  </div>
                  <div className="text-xs text-slate-600 space-y-0.5 pt-2 border-t border-[#F4F0F9]">
                    <p>
                      {getBranchName(stf.branchId)}
                      {stf.assignedClass ? ` · ${stf.assignedClass}` : ''}
                      {stf.assignedDivision ? ` (${stf.assignedDivision})` : ''}
                    </p>
                    <p>
                      {stf.phone}
                      {stf.email ? ` · ${stf.email}` : ''}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {scopedStaff.map((stf, idx) => {
            const roleList = stf.roles?.length ? stf.roles : [];
            const roleSummary =
              roleList.length > 0
                ? roleList.map((r) => STAFF_ROLE_LABELS[r]).join(' + ')
                : stf.designation;

            return (
              <button
                key={stf.id}
                type="button"
                onClick={() => openStaffDetail(stf.id)}
                className={`text-left luxury-card luxury-card-hover rounded-3xl p-5 border-t-[3px] ${CARD_TOP_ACCENTS[idx % CARD_TOP_ACCENTS.length]} flex flex-col justify-between gap-4 transition-all`}
              >
                <div className="space-y-3 w-full">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(stf.id)}`}
                      >
                        {getInitials(stf.name)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 truncate">{stf.name}</h3>
                        <p className="text-xs text-slate-500 font-medium">{stf.employeeCode}</p>
                      </div>
                    </div>
                    <StatusLabel label={stf.todayStatus} tone={getToneForStatus(stf.todayStatus)} />
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-800">{roleSummary}</span>
                      {roleList.length > 1 && (
                        <StatusLabel label="Multi-Role" tone="rose" />
                      )}
                    </div>
                    <p className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                      <span>
                        {getBranchName(stf.branchId)}
                        {stf.assignedClass ? ` · ${stf.assignedClass}` : ''}
                      </span>
                      {stf.assignedDivision && (
                        <StatusLabel
                          label={stf.assignedDivision}
                          tone={getDivisionTone(stf.assignedDivision)}
                        />
                      )}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {stf.email || stf.phone}
                    </p>
                  </div>
                </div>

                <div className="w-full pt-3 border-t border-[#F2EEF7] flex items-center justify-between gap-2 text-xs">
                  {stf.leaveStatus === 'Pending' ? (
                    <StatusLabel label="Leave Pending" tone="amber" />
                  ) : (
                    <span className="text-slate-400">{stf.phone}</span>
                  )}
                  <span className="inline-flex items-center gap-2">
                    {canManageStaff && (
                      <span
                        role="button"
                        tabIndex={0}
                        aria-label={`Delete ${stf.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window.confirm(`Remove staff member "${stf.name}"?`)) {
                            deleteStaffMember(stf.id);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            if (window.confirm(`Remove staff member "${stf.name}"?`)) {
                              deleteStaffMember(stf.id);
                            }
                          }
                        }}
                        className="h-7 w-7 rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 font-semibold text-[#6D28D9]">
                      <span>View &amp; Actions</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Add Staff Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Staff & Assign Roles"
        subtitle="Combine Branch Head + Class Teacher for multi-role, or choose Assistant Teacher as an independent role"
      >
        <form onSubmit={handleCreateStaff} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Staff Full Name" required />
              <input
                required
                value={fName}
                onChange={(e) => setFName(e.target.value)}
                placeholder="e.g. Sneha Deshmukh"
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel label="Mobile Number" required />
              <input
                required
                value={fPhone}
                onChange={(e) => setFPhone(e.target.value)}
                placeholder="+91 98220 41288"
                className={inputClassName}
              />
            </div>
          </div>

          <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] p-3.5 space-y-2">
            <FieldLabel label="Email ID (Very Important — Login & App Link)" required />
            <input
              type="email"
              required
              value={fEmail}
              onChange={(e) => setFEmail(e.target.value)}
              placeholder="name@sanskarpreschool.in"
              className={inputClassName}
            />
            <p className="text-[11px] text-[#1E40AF] font-medium">
              The staff member receives the school app link and login password for this email address.
            </p>
          </div>

          <div>
            <FieldLabel label="Branch" required />
            <PastelSelect
              ariaLabel="Branch"
              value={fBranchId}
              onChange={setFBranchId}
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
            />
          </div>

          <div>
            <FieldLabel label="Assign Role(s)" required />
            <RoleAssignmentPicker
              selectedRoles={fRoles}
              onToggleRole={(r) => setFRoles((prev) => toggleRoleInList(prev, r))}
              tone="emerald"
            />
          </div>

          {needsClassSelection(fRoles) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#FAF8FF] border border-[#EAE6F0] rounded-2xl p-3.5">
              <div>
                <FieldLabel label="Assigned Class" required />
                <PastelSelect
                  ariaLabel="Assigned Class"
                  value={fClass}
                  onChange={(v) => setFClass(v as ClassName)}
                  options={getDistinctClasses(divisions, fBranchId, CLASS_NAMES).map((c) => ({
                    value: c,
                    label: c,
                  }))}
                />
              </div>
              <div>
                <FieldLabel label="Assigned Division (Optional)" />
                <PastelSelect
                  ariaLabel="Assigned Division"
                  value={fDivision}
                  onChange={(v) => setFDivision(v)}
                  options={[
                    { value: '', label: 'No Division' },
                    ...Array.from(
                      new Set([
                        ...DIVISION_NAMES,
                        ...divisions
                          .filter((d) => d.branchId === fBranchId && d.divisionName)
                          .map((d) => d.divisionName),
                      ]),
                    ).map((d) => ({ value: d, label: d })),
                  ]}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={primaryButtonClassName}
            >
              <UserCog className="w-4 h-4" />
              <span>{submitting ? 'Saving...' : 'Save Staff & Prepare Invite'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {emailModal}

      {/* Bulk Excel Download & Upload Modal */}
      <Modal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title="Bulk Staff Excel Download & Upload"
        subtitle="Download the Excel sheet format, fill in staff details, and upload to add or update staff together"
      >
        <div className="space-y-4">
          {/* Step 1: Download Format */}
          <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#065F46]">
                1. Download Excel Format (.xlsx)
              </p>
              <p className="text-[11px] text-[#047857] mt-0.5">
                Includes built-in Excel dropdown menus for Branch Name, Role(s), Class, and Division.
              </p>
            </div>
            <button
              type="button"
              disabled={downloadingTemplate}
              onClick={handleDownloadExcelFormat}
              className={secondaryButtonClassName}
            >
              <Download className="w-4 h-4 text-[#047857]" />
              <span>{downloadingTemplate ? 'Downloading...' : 'Download Format'}</span>
            </button>
          </div>

          {/* Step 2: Upload Filled Excel */}
          <div className="rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#5B21B6]">
                  2. Upload Filled Excel Sheet
                </p>
                <p className="text-[11px] text-[#6D28D9] mt-0.5">
                  Employee Codes are auto-generated for new staff. Matching Email IDs update existing staff automatically.
                </p>
              </div>
              <label className={`${primaryButtonClassName} cursor-pointer`}>
                <Upload className="w-4 h-4" />
                <span>{bulkFileName ? 'Choose Another File' : 'Select Excel File'}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleExcelFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            {bulkFileName && (
              <p className="text-xs font-medium text-slate-700">
                Selected file: <strong>{bulkFileName}</strong> ({parsedRows.length} rows found)
              </p>
            )}
          </div>

          {/* Parsed Preview Table */}
          {parsedRows.length > 0 && (
            <div className="rounded-2xl border border-[#EAE6F0] overflow-hidden">
              <div className="hidden md:block max-h-60 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF8FF] border-b border-[#EFEBF5] text-slate-600 font-bold">
                      <th className="py-2.5 px-3">Row</th>
                      <th className="py-2.5 px-3">Staff Name</th>
                      <th className="py-2.5 px-3">Branch</th>
                      <th className="py-2.5 px-3">Roles</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2EEF7]">
                    {parsedRows.map((r) => (
                      <tr key={r.rowNum} className={r.error ? 'bg-[#FFF1F3]/60' : ''}>
                        <td className="py-2 px-3 text-slate-500">#{r.rowNum}</td>
                        <td className="py-2 px-3">
                          <p className="font-semibold text-slate-900">{r.name || '—'}</p>
                          <p className="text-[11px] text-slate-500">{r.email}</p>
                        </td>
                        <td className="py-2 px-3 text-slate-700">{r.branchLabel}</td>
                        <td className="py-2 px-3 text-slate-700">
                          {r.roles.map((x) => STAFF_ROLE_LABELS[x]).join(' + ') || '—'}
                        </td>
                        <td className="py-2 px-3">
                          {r.error ? (
                            <span className="inline-flex items-center gap-1 text-[#BE123C] font-semibold">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              {r.error}
                            </span>
                          ) : (
                            <StatusLabel
                              label={`Ready (${r.actionType})`}
                              tone={r.actionType === 'New' ? 'emerald' : 'sky'}
                            />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="md:hidden max-h-64 overflow-y-auto p-3 space-y-2.5 bg-[#FAF8FF]/60">
                {parsedRows.map((r) => (
                  <div
                    key={r.rowNum}
                    className={`rounded-2xl border p-3 space-y-1.5 text-xs ${
                      r.error
                        ? 'bg-[#FFF1F3]/80 border-[#FECDD6]'
                        : 'bg-white border-[#EAE6F0]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">
                          #{r.rowNum} · {r.name || '—'}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{r.email}</p>
                      </div>
                      {!r.error && (
                        <StatusLabel
                          label={`Ready (${r.actionType})`}
                          tone={r.actionType === 'New' ? 'emerald' : 'sky'}
                        />
                      )}
                    </div>
                    <p className="text-slate-700">
                      {r.branchLabel} ·{' '}
                      {r.roles.map((x) => STAFF_ROLE_LABELS[x]).join(' + ') || '—'}
                    </p>
                    {r.error && (
                      <p className="inline-flex items-center gap-1 text-[#BE123C] font-semibold">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {r.error}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              <div className="px-4 py-3 bg-[#FAF9FC] border-t border-[#EFEBF5] flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-600">
                  <strong>{validBulkRows.length}</strong> valid ·{' '}
                  <strong>{parsedRows.length - validBulkRows.length}</strong> with errors
                </span>
                <button
                  type="button"
                  disabled={validBulkRows.length === 0 || bulkUploading}
                  onClick={handleSubmitBulkUpload}
                  className={primaryButtonClassName}
                >
                  <Upload className="w-4 h-4" />
                  <span>
                    {bulkUploading
                      ? 'Uploading...'
                      : `Upload & Save ${validBulkRows.length} Staff`}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Post-Upload Credentials Summary */}
          {bulkResult && (
            <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#065F46]">
                  Upload Complete: {bulkResult.createdCount} Added, {bulkResult.updatedCount} Updated
                </p>
                {bulkResult.emailDispatches.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      const text = bulkResult.emailDispatches
                        .map((d) => buildEmailBody(d))
                        .join('\n\n------------------------\n\n');
                      try {
                        await navigator.clipboard.writeText(text);
                        setBulkCopied(true);
                      } catch {
                        setBulkCopied(false);
                      }
                    }}
                    className={secondaryButtonClassName}
                  >
                    {bulkCopied ? (
                      <Check className="w-3.5 h-3.5 text-[#047857]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#6D28D9]" />
                    )}
                    <span>{bulkCopied ? 'Copied All!' : 'Copy All Login Invites'}</span>
                  </button>
                )}
              </div>
              {bulkResult.emailDispatches.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  {bulkResult.emailDispatches.map((d) => (
                    <div
                      key={d.to}
                      className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl px-3 py-2 border border-[#D1FAE5]"
                    >
                      <span className="font-medium text-slate-800">
                        {d.staffName} ({d.to})
                      </span>
                      <span className="font-bold text-[#BE123C]">Pass: {d.tempPassword}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
