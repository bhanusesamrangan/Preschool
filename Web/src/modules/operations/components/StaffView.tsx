import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  KeyRound,
  Landmark,
  LayoutGrid,
  Mail,
  MailCheck,
  Pencil,
  Phone,
  Plus,
  Save,
  Search,
  ShieldCheck,
  ShieldOff,
  Table2,
  Trash2,
  Upload,
  UserCog,
} from 'lucide-react';
import { apiDownloadBlob } from '../../../shared/api/client';
import { ProfilePhotoPicker } from '../../../shared/components/ProfilePhotoPicker';
import { StaffLeaveAllotmentCard } from './StaffLeaveAllotmentCard';
import { useERP } from '../../../shared/context/ERPContext';
import {
  BankDetails,
  CLASS_NAMES,
  ClassName,
  DIVISION_NAMES,
  DivisionName,
  STAFF_ROLE_LABELS,
  StaffAttendanceStatus,
  StaffEmailDispatch,
  StaffMember,
  StaffRoleAssignment,
  StaffType,
} from '../../../shared/types/erp';
import {
  formatINR,
  formatTimestamp12,
  getDistinctClasses,
  getInitials,
} from '../../../shared/utils/formatters';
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
  PhoneLink,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

const STAFF_STATUSES: StaffAttendanceStatus[] = ['Present', 'Half-Day', 'Absent', 'On Leave'];
const MULTI_ALLOWED_ROLES: StaffRoleAssignment[] = [
  'principal',
  'vice_principal',
  'branch_head',
  'class_teacher',
];
const DESIGNATION_SUGGESTIONS = [
  'Principal',
  'Vice Principal',
  'Branch Head',
  'Branch Head & Class Teacher',
  'Senior Class Teacher',
  'Class Teacher',
  'Assistant Teacher',
  'Daycare Coordinator',
  'Activity Teacher',
  'Caregiver',
  'Center Administrator',
  'Ayah / Helper',
  'Peon',
  'Driver',
  'Security Guard',
  'Cleaner / Housekeeping',
  'Cook / Kitchen Staff',
  'Accountant',
  'Receptionist',
];

const EMPTY_BANK_DETAILS: BankDetails = {
  accountHolderName: '',
  bankName: '',
  accountNumber: '',
  ifscCode: '',
  bankBranchName: '',
  upiId: '',
};

const BankDetailsFields: React.FC<{
  value: BankDetails;
  onChange: (next: BankDetails) => void;
  subtitle?: string;
}> = ({ value, onChange, subtitle }) => (
  <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/45 p-4 space-y-3">
    <div className="flex items-center gap-2">
      <span className="w-7 h-7 rounded-xl bg-[#D1FAE5] text-[#047857] flex items-center justify-center shrink-0">
        <Landmark className="w-3.5 h-3.5" />
      </span>
      <div>
        <p className="text-xs font-semibold text-[#065F46]">Bank Details (Optional — For Salary)</p>
        {subtitle && <p className="text-[11px] text-[#047857]">{subtitle}</p>}
      </div>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      <div>
        <FieldLabel label="Account Holder Name" />
        <input
          value={value.accountHolderName}
          onChange={(e) => onChange({ ...value, accountHolderName: e.target.value })}
          placeholder="As per bank passbook"
          className={inputClassName}
        />
      </div>
      <div>
        <FieldLabel label="Bank Name" />
        <input
          value={value.bankName}
          onChange={(e) => onChange({ ...value, bankName: e.target.value })}
          placeholder="e.g. HDFC Bank / SBI"
          className={inputClassName}
        />
      </div>
      <div>
        <FieldLabel label="Account Number" />
        <input
          data-no-autocase="true"
          value={value.accountNumber}
          onChange={(e) => onChange({ ...value, accountNumber: e.target.value })}
          placeholder="Enter account number"
          className={inputClassName}
        />
      </div>
      <div>
        <FieldLabel label="IFSC Code" />
        <input
          data-no-autocase="true"
          value={value.ifscCode}
          onChange={(e) => onChange({ ...value, ifscCode: e.target.value.toUpperCase() })}
          placeholder="e.g. HDFC0001234"
          className={inputClassName}
        />
      </div>
      <div>
        <FieldLabel label="Bank Branch Name" />
        <input
          value={value.bankBranchName}
          onChange={(e) => onChange({ ...value, bankBranchName: e.target.value })}
          placeholder="e.g. Kothrud, Pune"
          className={inputClassName}
        />
      </div>
      <div>
        <FieldLabel label="UPI ID (Optional)" />
        <input
          data-no-autocase="true"
          value={value.upiId || ''}
          onChange={(e) => onChange({ ...value, upiId: e.target.value })}
          placeholder="name@upi"
          className={inputClassName}
        />
      </div>
    </div>
  </div>
);

function inferRolesFromDesignation(designation: string): StaffRoleAssignment[] | null {
  const normalized = designation.trim().toLowerCase();
  if (!normalized) return null;
  if (normalized.includes('assistant teacher')) {
    return ['assistant_teacher'];
  }
  if (normalized.includes('vice principal')) {
    return ['vice_principal'];
  }
  if (normalized.includes('principal')) {
    return ['principal'];
  }
  const hasBranchHead = normalized.includes('branch head');
  const hasClassTeacher = normalized.includes('class teacher');
  if (hasBranchHead && hasClassTeacher) {
    return ['branch_head', 'class_teacher'];
  }
  if (hasBranchHead) {
    return ['branch_head'];
  }
  if (hasClassTeacher) {
    return ['class_teacher'];
  }
  return null;
}

const CARD_TOP_ACCENTS = [
  'border-t-[#A7F3D0]',
  'border-t-[#DDD6FE]',
  'border-t-[#BFDBFE]',
  'border-t-[#FED3B8]',
];

const ROLE_TONE: Record<StaffRoleAssignment, BadgeTone> = {
  principal: 'rose',
  vice_principal: 'amber',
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
        Principal &amp; Vice Principal have Admin-level access. You can combine Branch Head + Class
        Teacher for multi-role, while Assistant Teacher is independent and does not require a class.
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
    subjects,
    staff,
    getBranchName,
    addStaffMember,
    updateStaffProfile,
    updateStaffAccess,
    updateStaffRoles,
    resendStaffCredentials,
    deleteStaffMember,
    bulkUploadStaff,
    updateStaffAttendance,
    updateStaffLeave,
  } = useERP();

  const isOwner = role === 'owner';
  const canManageStaff = !isOwner && (hasRole('super_admin') || hasRole('admin'));
  const canEditAppAccess = role === 'super_admin' || role === 'admin';
  const canDecideLeaves =
    !isOwner && (hasRole('super_admin') || hasRole('admin') || hasRole('branch_head'));

  const [branchFilter, setBranchFilter] = useState<string>(
    role === 'branch_head' ? branchHeadBranchId : selectedBranchId || 'ALL',
  );
  const [typeFilter, setTypeFilter] = useState<'ALL' | StaffType>('ALL');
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
  const [addError, setAddError] = useState<string | null>(null);
  const [fStaffType, setFStaffType] = useState<StaffType>('teaching');
  const [fHasAppAccess, setFHasAppAccess] = useState<boolean>(true);
  const [fBankDetails, setFBankDetails] = useState<BankDetails>(EMPTY_BANK_DETAILS);
  const [fName, setFName] = useState('');
  const [fEmail, setFEmail] = useState('');
  const [fPhone, setFPhone] = useState('');
  const [fDesignation, setFDesignation] = useState('');
  const [fBranchId, setFBranchId] = useState(branches[0]?.id || 'br-main');
  const [fRoles, setFRoles] = useState<StaffRoleAssignment[]>(['class_teacher']);
  const [fClass, setFClass] = useState<ClassName>('Nursery');
  const [fDivision, setFDivision] = useState<string>('Division A');
  const [fSubjects, setFSubjects] = useState<string[]>([]);
  const [fPhotoUrl, setFPhotoUrl] = useState<string | null>(null);
  const [fPhotoError, setFPhotoError] = useState<string | null>(null);

  // Edit Staff Profile Modal state
  const [editProfileModalOpen, setEditProfileModalOpen] = useState(false);
  const [editTargetStaff, setEditTargetStaff] = useState<StaffMember | null>(null);
  const [epName, setEpName] = useState('');
  const [epEmail, setEpEmail] = useState('');
  const [epPhone, setEpPhone] = useState('');
  const [epDesignation, setEpDesignation] = useState('');
  const [epStaffType, setEpStaffType] = useState<StaffType>('teaching');
  const [epBankDetails, setEpBankDetails] = useState<BankDetails>(EMPTY_BANK_DETAILS);
  const [epPhotoUrl, setEpPhotoUrl] = useState<string | null>(null);
  const [epPhotoError, setEpPhotoError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // App Access Edit Modal (Admin & Super Admin only)
  const [accessModalTarget, setAccessModalTarget] = useState<StaffMember | null>(null);
  const [accessEnabled, setAccessEnabled] = useState(false);
  const [accessCanScanStoreQr, setAccessCanScanStoreQr] = useState(false);
  const [accessEmail, setAccessEmail] = useState('');
  const [accessError, setAccessError] = useState<string | null>(null);
  const [savingAccess, setSavingAccess] = useState(false);

  // Detail page Role Edit state
  const [eBranchId, setEBranchId] = useState('');
  const [eRoles, setERoles] = useState<StaffRoleAssignment[]>(['class_teacher']);
  const [eClass, setEClass] = useState<ClassName>('Nursery');
  const [eDivision, setEDivision] = useState<string>('Division A');
  const [eSubjects, setESubjects] = useState<string[]>([]);
  const [savingRoles, setSavingRoles] = useState(false);
  const [detailPhotoError, setDetailPhotoError] = useState<string | null>(null);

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
    assignedSubjects: string[];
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
    setDetailPhotoError(null);
    if (!activeStaff) return;
    setEBranchId(activeStaff.branchId);
    const nextRoles: StaffRoleAssignment[] = activeStaff.roles?.length
      ? activeStaff.roles
      : ['class_teacher'];
    setERoles(nextRoles);
    setEClass(
      activeStaff.assignedClass || (nextRoles.includes('class_teacher') ? 'Nursery' : ''),
    );
    setEDivision(
      activeStaff.assignedClass
        ? activeStaff.assignedDivision || (nextRoles.includes('class_teacher') ? 'Division A' : '')
        : '',
    );
    setESubjects(Array.isArray(activeStaff.assignedSubjects) ? activeStaff.assignedSubjects : []);
  }, [activeStaff]);

  const scopedStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((s) => {
      if (effectiveBranch !== 'ALL' && s.branchId !== effectiveBranch) return false;
      const stType: StaffType = s.staffType === 'non_teaching' ? 'non_teaching' : 'teaching';
      if (typeFilter !== 'ALL' && stType !== typeFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.employeeCode.toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        s.phone.includes(q) ||
        s.designation.toLowerCase().includes(q) ||
        (s.assignedSubjects || []).some((sub) => sub.toLowerCase().includes(q))
      );
    });
  }, [staff, effectiveBranch, typeFilter, search]);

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

  const showsClassPlacement = (rolesList: StaffRoleAssignment[]) =>
    rolesList.includes('class_teacher') || rolesList.includes('assistant_teacher');

  const isClassRequired = (rolesList: StaffRoleAssignment[]) =>
    rolesList.includes('class_teacher');

  const syncClassFieldsForRoles = (
    nextRoles: StaffRoleAssignment[],
    currentClass: string,
    setClassFn: (v: string) => void,
    setDivFn: (v: string) => void,
  ) => {
    if (nextRoles.includes('assistant_teacher')) {
      // Independent role: leave class unassigned by default
      setClassFn('');
      setDivFn('');
    } else if (nextRoles.includes('class_teacher') && !currentClass) {
      setClassFn('Nursery');
      setDivFn('Division A');
    }
  };

  const renderClassPlacementFields = (opts: {
    rolesList: StaffRoleAssignment[];
    branchId: string;
    classValue: string;
    divisionValue: string;
    onChangeClass: (v: string) => void;
    onChangeDivision: (v: string) => void;
    className?: string;
  }) => {
    if (!showsClassPlacement(opts.rolesList)) return null;
    const requiredClass = isClassRequired(opts.rolesList);
    const branchClasses = getDistinctClasses(divisions, opts.branchId, CLASS_NAMES).map((c) => ({
      value: c,
      label: c,
    }));
    const classOptions = requiredClass
      ? branchClasses
      : [{ value: '', label: 'Independent (No Class Assigned)' }, ...branchClasses];

    return (
      <div
        className={
          opts.className ||
          'grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-[#FAF8FF] border border-[#EAE6F0] rounded-2xl p-3.5'
        }
      >
        <div>
          <FieldLabel
            label={requiredClass ? 'Assigned Class' : 'Assigned Class (Optional)'}
            required={requiredClass}
          />
          <PastelSelect
            ariaLabel="Assigned Class"
            value={opts.classValue}
            onChange={(v) => {
              opts.onChangeClass(v);
              if (!v) opts.onChangeDivision('');
            }}
            options={classOptions}
          />
        </div>
        {(requiredClass || Boolean(opts.classValue)) && (
          <div>
            <FieldLabel label="Assigned Division (Optional)" />
            <PastelSelect
              ariaLabel="Assigned Division"
              value={opts.divisionValue}
              onChange={opts.onChangeDivision}
              options={[
                { value: '', label: 'No Division' },
                ...Array.from(
                  new Set([
                    ...DIVISION_NAMES,
                    ...divisions
                      .filter((d) => d.branchId === opts.branchId && d.divisionName)
                      .map((d) => d.divisionName),
                  ]),
                ).map((d) => ({ value: d, label: d })),
              ]}
            />
          </div>
        )}
      </div>
    );
  };

  const renderSubjectAssignmentFields = (opts: {
    branchId: string;
    selectedSubjects: string[];
    onChangeSubjects: (next: string[]) => void;
    tone?: 'emerald' | 'lavender';
  }) => {
    const branchSubjects = subjects.filter((s) => {
      const taggedBranches =
        Array.isArray(s.assignedBranches) && s.assignedBranches.length > 0
          ? s.assignedBranches
          : s.branchId
            ? [s.branchId]
            : [];
      return taggedBranches.length === 0 || taggedBranches.includes(opts.branchId);
    });

    const hasSelection = (name: string) =>
      opts.selectedSubjects.some((item) => item.trim().toLowerCase() === name.trim().toLowerCase());

    const toggleSubject = (name: string) => {
      if (hasSelection(name)) {
        opts.onChangeSubjects(
          opts.selectedSubjects.filter((item) => item.trim().toLowerCase() !== name.trim().toLowerCase()),
        );
      } else {
        opts.onChangeSubjects([...opts.selectedSubjects, name]);
      }
    };

    const activePillCls =
      opts.tone === 'emerald'
        ? 'border-[#6EE7B7] bg-[#ECFDF5] text-[#065F46]'
        : 'border-[#C4B5FD] bg-[#F5F3FF] text-[#5B21B6]';

    const unconfiguredSelected = opts.selectedSubjects.filter(
      (sel) => !branchSubjects.some((bs) => bs.name.trim().toLowerCase() === sel.trim().toLowerCase()),
    );

    return (
      <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF8FF]/70 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-[#6D28D9]" />
            <FieldLabel label="Assign Subjects (Optional)" />
          </div>
          {opts.selectedSubjects.length > 0 && (
            <span className="text-[11px] font-semibold text-[#6D28D9] bg-[#EDE9FE] px-2 py-0.5 rounded-full">
              {opts.selectedSubjects.length} selected
            </span>
          )}
        </div>

        {branchSubjects.length === 0 ? (
          <p className="text-[11px] text-slate-500">
            No subjects created for this branch yet. Add subjects in{' '}
            <strong className="text-slate-700">School Setup → Subjects</strong>.
          </p>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {branchSubjects.map((sub) => {
                const active = hasSelection(sub.name);
                const classesText = (sub.assignedClasses || []).join(', ');
                return (
                  <button
                    key={sub.id}
                    type="button"
                    title={classesText ? `Assigned classes: ${classesText}` : 'No classes assigned yet'}
                    onClick={() => toggleSubject(sub.name)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                      active
                        ? activePillCls
                        : 'border-[#E5E0EE] bg-white text-slate-600 hover:border-[#DDD6FE]'
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                    <span>{sub.name}</span>
                    {sub.code && (
                      <span className="text-[10px] opacity-75">({sub.code})</span>
                    )}
                    {classesText && (
                      <span className="text-[10px] opacity-70">· {classesText}</span>
                    )}
                  </button>
                );
              })}
            </div>

            {unconfiguredSelected.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#EFEBF5]">
                <span className="text-[10px] text-slate-400">Assigned:</span>
                {unconfiguredSelected.map((subName) => (
                  <button
                    key={subName}
                    type="button"
                    onClick={() => toggleSubject(subName)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${activePillCls}`}
                  >
                    <Check className="w-3 h-3" />
                    <span>{subName}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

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
    const isNonTeaching = fStaffType === 'non_teaching';
    if (!fName.trim() || !fPhone.trim() || !fDesignation.trim() || submitting) {
      return;
    }
    if (fHasAppAccess && !fEmail.trim()) {
      setAddError('Email ID is required when app access is enabled.');
      return;
    }
    if (!isNonTeaching && fRoles.length === 0) {
      setAddError('Select at least one role for teaching staff.');
      return;
    }
    setAddError(null);
    setSubmitting(true);
    try {
      const allowsClass = !isNonTeaching && showsClassPlacement(fRoles);
      const cleanClass = allowsClass && fClass.trim() ? fClass.trim() : null;
      const cleanDiv = cleanClass && fDivision.trim() ? fDivision.trim() : null;
      const dispatch = await addStaffMember({
        name: fName.trim(),
        staffType: fStaffType,
        hasAppAccess: fHasAppAccess,
        email: fEmail.trim(),
        phone: fPhone.trim(),
        designation: fDesignation.trim() || undefined,
        branchId: fBranchId || branches[0]?.id || 'br-main',
        roles: isNonTeaching ? [] : fRoles,
        assignedClass: cleanClass,
        assignedDivision: cleanDiv,
        assignedSubjects: isNonTeaching ? [] : fSubjects,
        photoUrl: fPhotoUrl,
        bankDetails: fBankDetails,
      });
      setFStaffType('teaching');
      setFHasAppAccess(true);
      setFBankDetails(EMPTY_BANK_DETAILS);
      setFName('');
      setFEmail('');
      setFPhone('');
      setFDesignation('');
      setFRoles(['class_teacher']);
      setFClass('Nursery');
      setFDivision('Division A');
      setFSubjects([]);
      setFPhotoUrl(null);
      setFPhotoError(null);
      setAddModalOpen(false);
      if (dispatch) {
        setEmailDispatch(dispatch);
        setCopied(false);
      }
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Unable to add staff member.');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditStaffProfile = (stf: StaffMember) => {
    setEditTargetStaff(stf);
    setEpName(stf.name);
    setEpEmail(stf.email || '');
    setEpPhone(stf.phone);
    setEpDesignation(stf.designation || '');
    setEpStaffType(stf.staffType === 'non_teaching' ? 'non_teaching' : 'teaching');
    setEpBankDetails(stf.bankDetails || EMPTY_BANK_DETAILS);
    setEpPhotoUrl(stf.photoUrl || null);
    setEpPhotoError(null);
    setProfileError(null);
    setEditProfileModalOpen(true);
  };

  const handleSaveStaffProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTargetStaff || savingProfile) return;
    setProfileError(null);
    const requiresEmail = editTargetStaff.hasAppAccess !== false;
    if (!epName.trim() || !epPhone.trim() || (requiresEmail && !epEmail.trim())) {
      setProfileError(
        requiresEmail
          ? 'Name, email ID, and mobile number are required.'
          : 'Name and mobile number are required.',
      );
      return;
    }
    setSavingProfile(true);
    try {
      await updateStaffProfile(editTargetStaff.id, {
        name: epName.trim(),
        email: epEmail.trim(),
        phone: epPhone.trim(),
        designation: epDesignation.trim() || undefined,
        staffType: epStaffType,
        photoUrl: epPhotoUrl,
        bankDetails: epBankDetails,
      });
      setEditProfileModalOpen(false);
      setEditTargetStaff(null);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to update staff profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const openAccessModal = (stf: StaffMember) => {
    setAccessModalTarget(stf);
    setAccessEnabled(stf.hasAppAccess !== false);
    setAccessCanScanStoreQr(Boolean(stf.canScanStoreQr));
    setAccessEmail(stf.email || '');
    setAccessError(null);
  };

  const handleSaveAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessModalTarget || savingAccess) return;
    setAccessError(null);
    if (accessEnabled && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(accessEmail.trim())) {
      setAccessError('Enter a valid email address to enable app access.');
      return;
    }
    setSavingAccess(true);
    try {
      const res = await updateStaffAccess(accessModalTarget.id, {
        hasAppAccess: accessEnabled,
        canScanStoreQr: accessEnabled ? accessCanScanStoreQr : false,
        email: accessEmail.trim(),
      });
      setAccessModalTarget(null);
      if (res.emailDispatch) {
        setEmailDispatch(res.emailDispatch);
        setCopied(false);
      }
    } catch (err) {
      setAccessError(err instanceof Error ? err.message : 'Unable to update app access.');
    } finally {
      setSavingAccess(false);
    }
  };

  const renderStaffAvatar = (stf: Pick<StaffMember, 'id' | 'name' | 'photoUrl'>, sizeCls = 'w-10 h-10', textCls = 'text-xs') =>
    stf.photoUrl ? (
      <img
        src={stf.photoUrl}
        alt={stf.name}
        className={`${sizeCls} rounded-full object-cover object-top border border-[#EAE6F0] shrink-0 bg-white`}
      />
    ) : (
      <div
        className={`${sizeCls} rounded-full border font-bold ${textCls} flex items-center justify-center shrink-0 ${getPastelAvatarClass(stf.id)}`}
      >
        {getInitials(stf.name)}
      </div>
    );

  const handleSaveRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStaff || eRoles.length === 0 || savingRoles) return;
    setSavingRoles(true);
    try {
      const allowsClass = showsClassPlacement(eRoles);
      const cleanClass = allowsClass && eClass.trim() ? eClass.trim() : null;
      const cleanDiv = cleanClass && eDivision.trim() ? eDivision.trim() : null;
      await updateStaffRoles(activeStaff.id, {
        branchId: eBranchId,
        roles: eRoles,
        assignedClass: cleanClass,
        assignedDivision: cleanDiv,
        assignedSubjects: eSubjects,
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
    const subjectLine =
      d.assignedSubjects && d.assignedSubjects.length > 0
        ? `Assigned Subjects: ${d.assignedSubjects.join(', ')}\n`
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
      subjectLine +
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
      } else if ((token.includes('vice') && token.includes('principal')) || token === 'vice_principal') {
        matched.add('vice_principal');
      } else if (token.includes('principal')) {
        matched.add('principal');
      } else if ((token.includes('branch') && token.includes('head')) || token === 'branch_head') {
        matched.add('branch_head');
      } else if ((token.includes('class') && token.includes('teacher')) || token === 'class_teacher') {
        matched.add('class_teacher');
      }
    }

    const list = Array.from(matched);
    if (list.length === 0) {
      return {
        roles: [],
        error: 'Role must be Principal, Vice Principal, Branch Head, Class Teacher, or Assistant Teacher',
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
          const subjectsRaw = readCol(row, ['assignedsubjects', 'subjects', 'subject']);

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

          const assignedSubjects = subjectsRaw
            ? subjectsRaw
                .split(/[,;/|]/)
                .map((s) => s.trim())
                .filter(Boolean)
            : [];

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
            assignedSubjects,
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
          assignedSubjects: [],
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
          assignedSubjects: r.assignedSubjects,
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

  const designationDatalist = (
    <datalist id="staff-designation-suggestions">
      {DESIGNATION_SUGGESTIONS.map((item) => (
        <option key={item} value={item} />
      ))}
    </datalist>
  );

  const editProfileModal = (
    <Modal
      open={editProfileModalOpen && Boolean(editTargetStaff)}
      onClose={() => {
        if (!savingProfile) {
          setEditProfileModalOpen(false);
          setEditTargetStaff(null);
          setProfileError(null);
        }
      }}
      title="Edit Staff Profile"
      subtitle={
        editTargetStaff
          ? `${editTargetStaff.employeeCode} · ${getBranchName(editTargetStaff.branchId)}`
          : undefined
      }
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSaveStaffProfile} className="space-y-4">
        {profileError && (
          <div className="rounded-xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-semibold text-[#BE123C] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{profileError}</span>
          </div>
        )}

        <div className="rounded-2xl border border-[#EAE6F0] bg-gradient-to-br from-[#FCFBFD] via-white to-[#F8F5FF] p-4 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-[152px_1fr] gap-5 items-center">
            <div className="flex justify-center sm:justify-start">
              <ProfilePhotoPicker
                idPrefix="edit-staff-photo"
                avatarKey={editTargetStaff?.id || 'staff'}
                displayName={epName || 'S'}
                photoUrl={epPhotoUrl}
                error={epPhotoError}
                folder="staff"
                variant="portrait-slot"
                uploadImmediately
                onChangePhoto={setEpPhotoUrl}
                onError={setEpPhotoError}
              />
            </div>

            <div className="space-y-3 min-w-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel label="Staff Full Name" required />
                  <input
                    required
                    value={epName}
                    onChange={(e) => setEpName(e.target.value)}
                    placeholder="Staff full name"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Designation" />
                  <input
                    list="staff-designation-suggestions"
                    value={epDesignation}
                    onChange={(e) => setEpDesignation(e.target.value)}
                    placeholder="e.g. Senior Class Teacher"
                    className={inputClassName}
                  />
                </div>
              </div>

              <div>
                <FieldLabel
                  label={editTargetStaff?.hasAppAccess !== false ? 'Email ID (App Login)' : 'Email ID (Optional)'}
                  required={editTargetStaff?.hasAppAccess !== false}
                />
                <input
                  type="email"
                  data-no-autocase="true"
                  required={editTargetStaff?.hasAppAccess !== false}
                  value={epEmail}
                  onChange={(e) => setEpEmail(e.target.value)}
                  placeholder="name@sanskarpreschool.in"
                  className={inputClassName}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel label="Mobile Number" required />
                  <input
                    required
                    value={epPhone}
                    onChange={(e) => setEpPhone(e.target.value)}
                    placeholder="+91 98220 41288"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Staff Category" />
                  <PastelSelect
                    ariaLabel="Staff Category"
                    value={epStaffType}
                    onChange={(v) => setEpStaffType(v as StaffType)}
                    options={[
                      { value: 'teaching', label: 'Teaching / Admin Staff' },
                      { value: 'non_teaching', label: 'Non-Teaching / Support Staff' },
                    ]}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <BankDetailsFields
          value={epBankDetails}
          onChange={setEpBankDetails}
          subtitle="Saved for monthly bank bulk salary transfers"
        />

        <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EFEBF5]">
          <button
            type="button"
            disabled={savingProfile}
            onClick={() => {
              setEditProfileModalOpen(false);
              setEditTargetStaff(null);
            }}
            className={secondaryButtonClassName}
          >
            <span>Cancel</span>
          </button>
          <button type="submit" disabled={savingProfile} className={primaryButtonClassName}>
            <Save className="w-4 h-4" />
            <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );

  const appAccessModal = (
    <Modal
      open={Boolean(accessModalTarget)}
      onClose={() => setAccessModalTarget(null)}
      title="Edit App Access"
      subtitle={
        accessModalTarget
          ? `${accessModalTarget.name} (${accessModalTarget.employeeCode}) · ${accessModalTarget.staffType === 'non_teaching' ? 'Non-Teaching' : 'Teaching'}`
          : undefined
      }
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSaveAccess} className="space-y-4">
        {accessError && (
          <div className="rounded-xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-semibold text-[#BE123C]">
            {accessError}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setAccessEnabled(true)}
            className={`min-h-[44px] px-3 py-2 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
              accessEnabled
                ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#047857]'
                : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>App Access ON</span>
          </button>
          <button
            type="button"
            onClick={() => setAccessEnabled(false)}
            className={`min-h-[44px] px-3 py-2 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
              !accessEnabled
                ? 'bg-[#FFF1F3] border-[#FDA4AF] text-[#BE123C]'
                : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600'
            }`}
          >
            <ShieldOff className="w-4 h-4" />
            <span>No App Access</span>
          </button>
        </div>

        {accessEnabled && (
          <>
            <div>
              <FieldLabel label="Login Email ID" required />
              <input
                type="email"
                data-no-autocase="true"
                required
                value={accessEmail}
                onChange={(e) => setAccessEmail(e.target.value)}
                placeholder="staff@sanskarpreschool.in"
                className={inputClassName}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Login credentials will be created/kept ready for this email address.
              </p>
            </div>

            <label className="flex items-start gap-2.5 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={accessCanScanStoreQr}
                onChange={(e) => setAccessCanScanStoreQr(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#6D28D9] focus:ring-[#6D28D9]"
              />
              <span className="leading-snug">
                <strong className="text-slate-900 block">Allow Store Coupon QR Scanner</strong>
                <span className="text-[11px] text-slate-600">
                  Grants this staff member access to scan parent store coupons and deliver items from store stock.
                </span>
              </span>
            </label>
          </>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setAccessModalTarget(null)}
            className={secondaryButtonClassName}
          >
            Cancel
          </button>
          <button type="submit" disabled={savingAccess} className={primaryButtonClassName}>
            <span>{savingAccess ? 'Saving...' : 'Save Access'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );

  // ==========================================================
  // DETAILED PAGE VIEW FOR ONE STAFF MEMBER
  // ==========================================================
  if (activeStaff) {
    const roleList = activeStaff.roles?.length ? activeStaff.roles : [];
    const canEditActiveStaff =
      canManageStaff || (hasRole('branch_head') && activeStaff.branchId === branchHeadBranchId);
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
              {canEditActiveStaff && (
                <button
                  type="button"
                  onClick={() => openEditStaffProfile(activeStaff)}
                  className={secondaryButtonClassName}
                >
                  <Pencil className="w-4 h-4 text-[#6D28D9]" />
                  <span>Edit Profile</span>
                </button>
              )}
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

        {/* Top Row: Staff Profile Showcase + Today's Attendance & Leave */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          {/* Profile Showcase */}
          <div className="xl:col-span-8 luxury-card rounded-3xl overflow-hidden border border-[#EAE6F0] border-t-[3px] border-t-[#DDD6FE] bg-gradient-to-br from-[#FCFBFD] via-white to-[#F8F5FF] p-5 flex items-center">
            <div className="w-full grid grid-cols-1 sm:grid-cols-[152px_1fr] gap-5 items-center">
              <div className="flex justify-center sm:justify-start">
                <ProfilePhotoPicker
                  idPrefix={`detail-staff-photo-${activeStaff.id}`}
                  avatarKey={activeStaff.id}
                  displayName={activeStaff.name}
                  photoUrl={activeStaff.photoUrl || null}
                  error={detailPhotoError}
                  folder="staff"
                  variant="portrait-slot"
                  uploadImmediately
                  readOnly={!canEditActiveStaff}
                  onChangePhoto={async (nextUrl) => {
                    setDetailPhotoError(null);
                    try {
                      await updateStaffProfile(activeStaff.id, {
                        name: activeStaff.name,
                        email: activeStaff.email,
                        phone: activeStaff.phone,
                        photoUrl: nextUrl,
                      });
                    } catch (err) {
                      setDetailPhotoError(
                        err instanceof Error ? err.message : 'Unable to update staff photo.',
                      );
                    }
                  }}
                  onError={setDetailPhotoError}
                />
              </div>

              <div className="space-y-4 min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFEBF5] pb-3.5">
                  <div className="min-w-0 space-y-1.5">
                    <h3 className="text-lg font-semibold text-slate-900 truncate">
                      {activeStaff.name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {activeStaff.employeeCode} · {activeStaff.designation}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {roleList.length > 0 ? (
                        roleList.map((r) => (
                          <StatusLabel key={r} label={STAFF_ROLE_LABELS[r]} tone={ROLE_TONE[r]} />
                        ))
                      ) : (
                        <StatusLabel label={activeStaff.designation} tone="slate" />
                      )}
                      {roleList.length > 1 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] px-2.5 py-0.5 rounded-full">
                          <BadgeCheck className="w-3 h-3" />
                          <span>Multi-Role</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <StatusLabel
                    label={activeStaff.todayStatus}
                    tone={getToneForStatus(activeStaff.todayStatus)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-2xl bg-white/95 border border-[#EFEBF5] p-3">
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Email ID
                    </span>
                    <span className="mt-1 font-medium text-slate-800 inline-flex items-center gap-1.5 break-all">
                      <Mail className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                      <span>{activeStaff.email || 'Not set'}</span>
                    </span>
                  </div>
                  <div className="rounded-2xl bg-white/95 border border-[#EFEBF5] p-3">
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Mobile Number
                    </span>
                    <span className="mt-1 font-medium text-slate-800 inline-flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <PhoneLink phone={activeStaff.phone} fallback="Not set" />
                    </span>
                  </div>
                  <div className="rounded-2xl bg-white/95 border border-[#EFEBF5] p-3">
                    <span className="text-[11px] font-medium text-slate-400 block">Branch</span>
                    <span className="mt-1 font-medium text-slate-800 inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#C2410C] shrink-0" />
                      <span>{getBranchName(activeStaff.branchId)}</span>
                    </span>
                  </div>
                  <div className="rounded-2xl bg-white/95 border border-[#EFEBF5] p-3">
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Assigned Class
                    </span>
                    <span className="mt-1 font-medium text-slate-800 inline-flex items-center gap-1.5 flex-wrap">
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
                        <span>Not assigned</span>
                      )}
                    </span>
                  </div>
                </div>
                {(activeStaff.assignedSubjects || []).length > 0 && (
                  <div className="rounded-2xl bg-white/95 border border-[#EFEBF5] p-3 text-xs">
                    <span className="text-[11px] font-medium text-slate-400 block mb-1.5">
                      Assigned Subjects
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(activeStaff.assignedSubjects || []).map((sub) => (
                        <span
                          key={sub}
                          className="inline-flex items-center gap-1 rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#5B21B6]"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>{sub}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Today Attendance & Leave */}
          <div className="xl:col-span-4 luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#A7F3D0] flex flex-col justify-between gap-4">
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-2 border-b border-[#EFEBF5] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Today&apos;s Attendance</h3>
                  <p className="text-xs text-slate-500">Presence status and leave review</p>
                </div>
                <StatusLabel
                  label={activeStaff.todayStatus}
                  tone={getToneForStatus(activeStaff.todayStatus)}
                />
              </div>

              <div>
                <FieldLabel label={isOwner ? "Today's Status" : "Mark Today's Status"} />
                <div className="grid grid-cols-2 gap-2">
                  {STAFF_STATUSES.map((st) => {
                    const active = activeStaff.todayStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={isOwner}
                        onClick={() => {
                          if (!isOwner) updateStaffAttendance(activeStaff.id, st);
                        }}
                        className={`min-h-[38px] px-3 py-1.5 rounded-2xl border text-xs font-medium transition-all ${
                          isOwner ? 'cursor-default' : 'cursor-pointer'
                        } ${
                          active
                            ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#047857] shadow-2xs'
                            : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {activeStaff.leaveStatus !== 'None' ? (
              <div className="rounded-2xl bg-[#FEF9E7] border border-[#FDE68A] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#92400E]">Leave Request</span>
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
                      className="min-h-[34px] px-3.5 py-1.5 rounded-2xl bg-[#D1FAE5] border border-[#86EFAC] text-[#065F46] text-xs font-medium hover:bg-[#A7F3D0]"
                    >
                      Approve Leave
                    </button>
                    <button
                      type="button"
                      onClick={() => updateStaffLeave(activeStaff.id, 'Rejected')}
                      className="min-h-[34px] px-3.5 py-1.5 rounded-2xl bg-[#FFE4E8] border border-[#FECDD6] text-[#9F1239] text-xs font-medium hover:bg-[#FECDD6]"
                    >
                      Reject Leave
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] px-3.5 py-3 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500">Leave Status</span>
                <span className="font-medium text-slate-700">No pending requests</span>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Row: Assigned Roles & Branch + App Login & Credentials */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          {/* Assigned Roles & Branch */}
          <div className="xl:col-span-8 luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#BFDBFE] flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#EFEBF5] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Assigned Roles &amp; Branch</h3>
                  <p className="text-xs text-slate-500">
                    Campus placement and role responsibilities
                  </p>
                </div>
                {roleList.length > 1 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#BE123C] bg-[#FFF1F3] border border-[#FECDD6] px-2.5 py-0.5 rounded-full">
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
                      onToggleRole={(r) => {
                        const next = toggleRoleInList(eRoles, r);
                        setERoles(next);
                        syncClassFieldsForRoles(next, eClass, setEClass, setEDivision);
                      }}
                      tone="lavender"
                    />
                  </div>

                  {renderClassPlacementFields({
                    rolesList: eRoles,
                    branchId: eBranchId,
                    classValue: eClass,
                    divisionValue: eDivision,
                    onChangeClass: setEClass,
                    onChangeDivision: setEDivision,
                  })}

                  {renderSubjectAssignmentFields({
                    branchId: eBranchId,
                    selectedSubjects: eSubjects,
                    onChangeSubjects: setESubjects,
                    tone: 'lavender',
                  })}

                  <div className="flex justify-end gap-2 pt-1">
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
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3.5">
                      <span className="text-[11px] font-medium text-slate-400 block">Campus</span>
                      <span className="mt-1 font-medium text-slate-800 inline-flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-[#C2410C]" />
                        <span>{getBranchName(activeStaff.branchId)}</span>
                      </span>
                    </div>
                    <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3.5">
                      <span className="text-[11px] font-medium text-slate-400 block">
                        Class &amp; Division
                      </span>
                      <span className="mt-1 font-medium text-slate-800 inline-flex items-center gap-1.5 flex-wrap">
                        <GraduationCap className="w-3.5 h-3.5 text-[#047857]" />
                        <span>
                          {activeStaff.assignedClass
                            ? `${activeStaff.assignedClass}${
                                activeStaff.assignedDivision ? ` · ${activeStaff.assignedDivision}` : ''
                              }`
                            : 'No class assigned'}
                        </span>
                      </span>
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block mb-2">
                      Active Roles
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {roleList.length > 0 ? (
                        roleList.map((r) => (
                          <StatusLabel key={r} label={STAFF_ROLE_LABELS[r]} tone={ROLE_TONE[r]} />
                        ))
                      ) : (
                        <StatusLabel label={activeStaff.designation} tone="slate" />
                      )}
                    </div>
                  </div>
                  {(activeStaff.assignedSubjects || []).length > 0 && (
                    <div>
                      <span className="text-[11px] font-medium text-slate-400 block mb-2">
                        Assigned Subjects
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(activeStaff.assignedSubjects || []).map((sub) => (
                          <StatusLabel key={sub} label={sub} tone="lavender" />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* App Login & Credentials */}
          <div className="xl:col-span-4 luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#FED3B8] flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#EFEBF5] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">App Login &amp; Access</h3>
                  <p className="text-xs text-slate-500">Account credentials and invite status</p>
                </div>
                <span className="w-8 h-8 rounded-xl bg-[#F5F3FF] text-[#6D28D9] flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-400">App Access Status</span>
                    <StatusLabel
                      label={activeStaff.hasAppAccess !== false ? 'Enabled' : 'Disabled'}
                      tone={activeStaff.hasAppAccess !== false ? 'emerald' : 'rose'}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-400">Store QR Scanner</span>
                    <StatusLabel
                      label={
                        activeStaff.hasAppAccess !== false && activeStaff.canScanStoreQr
                          ? 'Allowed'
                          : 'Not Allowed'
                      }
                      tone={
                        activeStaff.hasAppAccess !== false && activeStaff.canScanStoreQr
                          ? 'sky'
                          : 'slate'
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-400">Staff Category</span>
                    <StatusLabel
                      label={activeStaff.staffType === 'non_teaching' ? 'Non-Teaching' : 'Teaching'}
                      tone={activeStaff.staffType === 'non_teaching' ? 'peach' : 'lavender'}
                    />
                  </div>
                  <div className="pt-1 border-t border-[#EFEBF5]">
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Login Email / Username
                    </span>
                    <p className="font-medium text-slate-800 break-all pt-0.5">
                      {activeStaff.loginUsername || activeStaff.email || 'Not set'}
                    </p>
                  </div>
                </div>

                {isOwner && (
                  <div className="rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] p-3.5">
                    <span className="text-[11px] font-medium text-[#6D28D9] block">
                      Monthly Salary (Managed by Owner)
                    </span>
                    <p className="text-base font-bold text-[#5B21B6] tabular-nums mt-0.5">
                      {formatINR(activeStaff.monthlySalary || 0)}
                    </p>
                  </div>
                )}

                <div className="rounded-2xl bg-[#ECFDF5]/60 border border-[#A7F3D0] p-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#065F46] inline-flex items-center gap-1">
                      <Landmark className="w-3.5 h-3.5" />
                      <span>Bank Details</span>
                    </span>
                    <StatusLabel
                      label={
                        activeStaff.bankDetails?.accountNumber && activeStaff.bankDetails?.ifscCode
                          ? 'Saved'
                          : 'Missing'
                      }
                      tone={
                        activeStaff.bankDetails?.accountNumber && activeStaff.bankDetails?.ifscCode
                          ? 'emerald'
                          : 'rose'
                      }
                    />
                  </div>
                  {activeStaff.bankDetails?.accountNumber ? (
                    <>
                      <p className="font-semibold text-slate-800">
                        {activeStaff.bankDetails.bankName}
                      </p>
                      <p className="text-slate-600 tabular-nums">
                        A/C: {activeStaff.bankDetails.accountNumber} · {activeStaff.bankDetails.ifscCode}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {activeStaff.bankDetails.accountHolderName}
                      </p>
                    </>
                  ) : (
                    <p className="text-[11px] text-slate-500">No bank details added yet.</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3.5">
                    <span className="text-[11px] font-medium text-slate-400 block">Last Invite</span>
                    <span className="font-medium text-slate-800 mt-1 block">
                      {activeStaff.credentialsSentAt
                        ? formatTimestamp12(activeStaff.credentialsSentAt)
                        : activeStaff.hasAppAccess !== false
                          ? 'Pending dispatch'
                          : 'No app access'}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3.5">
                    <span className="text-[11px] font-medium text-slate-400 block">Designation</span>
                    <span className="font-medium text-slate-800 mt-1 block">
                      {activeStaff.designation}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {canEditAppAccess && (
                <button
                  type="button"
                  onClick={() => openAccessModal(activeStaff)}
                  className={`${secondaryButtonClassName} w-full`}
                >
                  {activeStaff.hasAppAccess !== false ? (
                    <ShieldCheck className="w-4 h-4 text-[#047857]" />
                  ) : (
                    <ShieldOff className="w-4 h-4 text-[#BE123C]" />
                  )}
                  <span>Edit App Access</span>
                </button>
              )}
              {canManageStaff && activeStaff.hasAppAccess !== false && activeStaff.email && (
                <button
                  type="button"
                  disabled={resendingId === activeStaff.id}
                  onClick={() => handleResendCredentials(activeStaff.id)}
                  className={`${secondaryButtonClassName} w-full`}
                >
                  <MailCheck className="w-4 h-4 text-[#6D28D9]" />
                  <span>
                    {resendingId === activeStaff.id ? 'Preparing...' : 'View / Resend Login Invite'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Leave Allotment (read-only for non-owner; managed by Owner) */}
        <StaffLeaveAllotmentCard staff={activeStaff} canManage={isOwner} />

        {emailModal}
        {editProfileModal}
        {appAccessModal}
        {designationDatalist}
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
        subtitle="Teaching and support staff profiles, roles, attendance, and leave"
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
                  setAddError(null);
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
        <div className="w-full md:w-44 shrink-0">
          <PastelSelect
            ariaLabel="Filter by staff type"
            value={typeFilter}
            onChange={(v) => setTypeFilter(v as 'ALL' | StaffType)}
            tone="sky"
            options={[
              { value: 'ALL', label: 'All Staff' },
              { value: 'teaching', label: 'Teaching' },
              { value: 'non_teaching', label: 'Non-Teaching' },
            ]}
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
                onClick={() => {
                  setAddError(null);
                  setAddModalOpen(true);
                }}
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
                          {renderStaffAvatar(stf, 'w-9 h-9', 'text-xs')}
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
                        {(stf.assignedSubjects || []).length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {(stf.assignedSubjects || []).map((sub) => (
                              <span
                                key={sub}
                                className="inline-flex items-center rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-semibold text-[#5B21B6]"
                              >
                                {sub}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="py-4 px-5">
                        <p className="text-slate-800 font-medium">
                          <PhoneLink phone={stf.phone} />
                        </p>
                        <p className="text-xs text-slate-500 truncate max-w-[220px]">
                          {stf.email || '—'}
                        </p>
                      </td>

                      <td className="py-4 px-5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <StatusLabel
                            label={stf.staffType === 'non_teaching' ? 'Non-Teaching' : 'Teaching'}
                            tone={stf.staffType === 'non_teaching' ? 'peach' : 'lavender'}
                          />
                          <StatusLabel
                            label={stf.hasAppAccess !== false ? 'App ON' : 'No App'}
                            tone={stf.hasAppAccess !== false ? 'emerald' : 'rose'}
                          />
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
                          {canEditAppAccess && (
                            <button
                              type="button"
                              onClick={() => openAccessModal(stf)}
                              title="Edit App Access"
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#065F46] hover:bg-[#D1FAE5] transition-colors"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>Access</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openStaffDetail(stf.id)}
                            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-1.5 text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] transition-colors"
                          >
                            <span>View</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          {(canManageStaff || (hasRole('branch_head') && stf.branchId === branchHeadBranchId)) && (
                            <button
                              type="button"
                              onClick={() => openEditStaffProfile(stf)}
                              aria-label={`Edit ${stf.name}`}
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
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
                      {renderStaffAvatar(stf, 'w-10 h-10', 'text-xs')}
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
                      <PhoneLink phone={stf.phone} />
                      {stf.email ? ` · ${stf.email}` : ''}
                    </p>
                    {(stf.assignedSubjects || []).length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {(stf.assignedSubjects || []).map((sub) => (
                          <span
                            key={sub}
                            className="inline-flex items-center rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-semibold text-[#5B21B6]"
                          >
                            {sub}
                          </span>
                        ))}
                      </div>
                    )}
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
                      {renderStaffAvatar(stf, 'w-10 h-10', 'text-xs')}
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 truncate">{stf.name}</h3>
                        <p className="text-xs text-slate-500 font-medium truncate">
                          {stf.employeeCode} · {stf.designation}
                        </p>
                      </div>
                    </div>
                    <StatusLabel label={stf.todayStatus} tone={getToneForStatus(stf.todayStatus)} />
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusLabel
                        label={stf.staffType === 'non_teaching' ? 'Non-Teaching' : 'Teaching'}
                        tone={stf.staffType === 'non_teaching' ? 'peach' : 'lavender'}
                      />
                      <StatusLabel
                        label={stf.hasAppAccess !== false ? 'App ON' : 'No App'}
                        tone={stf.hasAppAccess !== false ? 'emerald' : 'rose'}
                      />
                      {stf.bankDetails?.accountNumber && (
                        <StatusLabel label="Bank Saved" tone="sky" />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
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
                      {stf.email ? stf.email : <PhoneLink phone={stf.phone} />}
                    </p>
                    {(stf.assignedSubjects || []).length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {(stf.assignedSubjects || []).slice(0, 4).map((sub) => (
                          <span
                            key={sub}
                            className="inline-flex items-center rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-semibold text-[#5B21B6]"
                          >
                            {sub}
                          </span>
                        ))}
                        {(stf.assignedSubjects || []).length > 4 && (
                          <span className="text-[10px] font-semibold text-slate-500">
                            +{(stf.assignedSubjects || []).length - 4}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="w-full pt-3 border-t border-[#F2EEF7] flex items-center justify-between gap-2 text-xs">
                  {stf.leaveStatus === 'Pending' ? (
                    <StatusLabel label="Leave Pending" tone="amber" />
                  ) : (
                    <PhoneLink phone={stf.phone} className="text-slate-400" />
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
        title="Add Staff Member"
        subtitle="Enter staff details, campus placement, and role assignments"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleCreateStaff} className="space-y-4">
          {addError && (
            <div className="rounded-xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{addError}</span>
            </div>
          )}

          {/* Staff Type & App Access Switch */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFStaffType('teaching');
                  setFHasAppAccess(true);
                  if (fRoles.length === 0) setFRoles(['class_teacher']);
                }}
                className={`flex-1 min-h-[38px] rounded-xl text-xs font-semibold transition-all ${
                  fStaffType === 'teaching'
                    ? 'bg-white border border-[#C4B5FD] text-[#5B21B6] shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Teaching / Admin Staff
              </button>
              <button
                type="button"
                onClick={() => {
                  setFStaffType('non_teaching');
                  setFHasAppAccess(false);
                }}
                className={`flex-1 min-h-[38px] rounded-xl text-xs font-semibold transition-all ${
                  fStaffType === 'non_teaching'
                    ? 'bg-white border border-[#FED3B8] text-[#9A3412] shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Non-Teaching Staff
              </button>
            </div>

            <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800">App Login Access</p>
                <p className="text-[11px] text-slate-500 truncate">
                  {fHasAppAccess ? 'Gets app login credentials' : 'No app access (offline staff)'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFHasAppAccess((prev) => !prev)}
                className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold transition-all ${
                  fHasAppAccess
                    ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#047857]'
                    : 'bg-[#FFF1F3] border-[#FDA4AF] text-[#BE123C]'
                }`}
              >
                {fHasAppAccess ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Top Identity & Contact Card */}
          <div className="rounded-2xl border border-[#EAE6F0] bg-gradient-to-br from-[#FCFBFD] via-white to-[#F8F5FF] p-4 sm:p-5">
            <div className="grid grid-cols-1 md:grid-cols-[152px_1fr] gap-5 items-center">
              <div className="flex justify-center md:justify-start">
                <ProfilePhotoPicker
                  idPrefix="add-staff-photo"
                  avatarKey={fEmail || fName || 'new-staff'}
                  displayName={fName || 'S'}
                  photoUrl={fPhotoUrl}
                  error={fPhotoError}
                  folder="staff"
                  variant="portrait-slot"
                  uploadImmediately
                  onChangePhoto={setFPhotoUrl}
                  onError={setFPhotoError}
                />
              </div>

              <div className="space-y-3 min-w-0">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel label="Designation" required />
                    <input
                      required
                      list="staff-designation-suggestions"
                      value={fDesignation}
                      onChange={(e) => {
                        const next = e.target.value;
                        setFDesignation(next);
                        const inferred = inferRolesFromDesignation(next);
                        if (inferred) {
                          setFRoles(inferred);
                          syncClassFieldsForRoles(inferred, fClass, setFClass, setFDivision);
                        }
                      }}
                      placeholder="e.g. Senior Class Teacher"
                      className={inputClassName}
                    />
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
                </div>

                <div>
                  <FieldLabel
                    label={fHasAppAccess ? 'Email ID (Login & App Link)' : 'Email ID (Optional)'}
                    required={fHasAppAccess}
                  />
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-[#1D4ED8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      data-no-autocase="true"
                      required={fHasAppAccess}
                      value={fEmail}
                      onChange={(e) => setFEmail(e.target.value)}
                      placeholder="name@sanskarpreschool.in"
                      className={`${inputClassName} pl-9`}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {fHasAppAccess
                      ? 'App access invite and login credentials will be prepared for this email address.'
                      : 'Optional for non-teaching staff without app access. Admin or Super Admin can enable app access anytime.'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {designationDatalist}

          {/* Roles & Class Assignment Section (Teaching / Admin Staff) */}
          {fStaffType === 'teaching' && (
            <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-4 sm:p-5 space-y-3.5">
              <div>
                <FieldLabel label="Assign Role(s)" required />
                <RoleAssignmentPicker
                  selectedRoles={fRoles}
                  onToggleRole={(r) => {
                    const next = toggleRoleInList(fRoles, r);
                    setFRoles(next);
                    syncClassFieldsForRoles(next, fClass, setFClass, setFDivision);
                  }}
                  tone="emerald"
                />
              </div>

              {renderClassPlacementFields({
                rolesList: fRoles,
                branchId: fBranchId,
                classValue: fClass,
                divisionValue: fDivision,
                onChangeClass: setFClass,
                onChangeDivision: setFDivision,
                className: 'grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-3 border-t border-[#EFEBF5]',
              })}

              {renderSubjectAssignmentFields({
                branchId: fBranchId,
                selectedSubjects: fSubjects,
                onChangeSubjects: setFSubjects,
                tone: 'emerald',
              })}
            </div>
          )}

          {/* Bank Details (For Salary — especially important for Non-Teaching staff) */}
          <BankDetailsFields
            value={fBankDetails}
            onChange={setFBankDetails}
            subtitle={
              fStaffType === 'non_teaching'
                ? 'Add bank details here since non-teaching staff do not have app access'
                : 'Optional — teaching staff can also add or edit this in their Profile section'
            }
          />

          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EFEBF5]">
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
              <span>
                {submitting
                  ? 'Saving...'
                  : fHasAppAccess
                    ? 'Save Staff & Prepare Invite'
                    : 'Save Staff Member'}
              </span>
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
      {editProfileModal}
      {appAccessModal}
    </div>
  );
};
