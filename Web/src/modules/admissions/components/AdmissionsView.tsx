import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  Baby,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  GraduationCap,
  MessageSquareText,
  Pencil,
  Phone,
  PhoneCall,
  PhoneOff,
  Plus,
  QrCode,
  ReceiptIndianRupee,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {useERP} from '../../../shared/context/ERPContext';
import {
  CLASS_NAMES,
  ClassName,
  DivisionName,
  Enquiry,
  EnquiryFollowUp,
  EnquiryParentDecision,
  EnquirySource,
  EnquiryStatus,
  FeeHeadDiscount,
  Student,
} from '../../../shared/types/erp';
import {
  computeFeeHeadDiscountRupees,
  DEFAULT_ANNUAL_DUE_DATE,
  formatINR,
  formatShortDate,
  getAcademicYearEndDate,
  getDistinctClasses,
  getInitials,
  getStructureHeadAmount,
  getStructureTotal,
  inferParentRelation,
  joinFullName,
  resolveStudentFeeSnapshot,
  splitFullName,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import {
  EmptyState,
  FieldLabel,
  getDivisionTone,
  getPastelAvatarClass,
  getToneForStatus,
  inputClassName,
  KpiCard,
  Modal,
  PageHeader,
  PastelSelect,
  PhoneLink,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
  TabMenuBar,
} from '../../../shared/components/SharedUI';
import {StudentFeeModifyModal} from '../../../shared/components/StudentFeeModifyModal';
import {EnquiryQrPageView} from './EnquiryQrPageView';

const ENQUIRY_ONLY_STATUSES: EnquiryStatus[] = [
  'New',
  'Tour Scheduled',
  'Follow-Up',
  'Lost',
];

const PIPELINE_STATUSES: EnquiryStatus[] = [
  'New',
  'Tour Scheduled',
  'Follow-Up',
  'Converted',
  'Lost',
];

const TRACK_STEPS: EnquiryStatus[] = ['New', 'Tour Scheduled', 'Follow-Up', 'Converted'];

const SOURCES: EnquirySource[] = [
  'QR Scan',
  'Walk-in',
  'Website',
  'Referral',
  'Instagram',
  'Google Maps',
];

const PARENT_DECISIONS: EnquiryParentDecision[] = [
  'Interested',
  'Tour Scheduled',
  'Needs Time',
  'Fee / Budget Concern',
  'Joined Elsewhere',
  'Not Interested',
  'Admission Confirmed',
];

const COMMON_REASONS: string[] = [
  'Campus visit / tour booked',
  'Parent wants to discuss with spouse / family',
  'Comparing fees with nearby schools',
  'Requested discount / installment plan',
  'Looking for transport / bus route confirmation',
  'Need daycare timing flexibility',
  'Child too young right now (will join next term)',
  'Parent unreachable / call not answered',
  'Joined another preschool',
  'Ready to pay admission fee',
];

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(baseIso);
  if (Number.isNaN(d.getTime())) return baseIso;
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function getSuggestedStageForDecision(decision: EnquiryParentDecision): EnquiryStatus {
  switch (decision) {
    case 'Tour Scheduled':
      return 'Tour Scheduled';
    case 'Admission Confirmed':
      return 'Converted';
    case 'Joined Elsewhere':
    case 'Not Interested':
      return 'Lost';
    default:
      return 'Follow-Up';
  }
}

export const AdmissionsView: React.FC<{
  selectedEnquiryId?: string | null;
  onSelectEnquiry?: (enquiryId: string) => void;
  onCloseEnquiry?: () => void;
  onReturnToList?: () => void;
}> = ({selectedEnquiryId, onSelectEnquiry, onCloseEnquiry, onReturnToList}) => {
  const {
    role,
    selectedBranchId,
    branchHeadBranchId,
    academicSessions,
    branches,
    divisions,
    enquiries,
    students,
    feeHeads,
    feeStructures,
    getBranchName,
    refreshEnquiries,
    addEnquiry,
    deleteEnquiry,
    addEnquiryFollowUp,
    deleteEnquiryFollowUp,
    addStudent,
    updateStudent,
    deleteStudent,
  } = useERP();

  const effectiveBranch = role === 'branch_head' ? branchHeadBranchId : selectedBranchId;

  const [activeTab, setActiveTab] = useState<'enquiries' | 'admissions'>('enquiries');
  const [statusFilter, setStatusFilter] = useState<'ALL' | EnquiryStatus>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | EnquirySource>('ALL');
  const [search, setSearch] = useState('');
  const [admSearch, setAdmSearch] = useState('');
  const [admClassFilter, setAdmClassFilter] = useState<string>('ALL');
  const [admFeeFilter, setAdmFeeFilter] = useState<string>('ALL');
  const [selectedAdmission, setSelectedAdmission] = useState<Student | null>(null);
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);
  const activeEnquiryId =
    selectedEnquiryId !== undefined ? selectedEnquiryId : localSelectedId;
  const isAdmFormRoute = Boolean(activeEnquiryId && activeEnquiryId.startsWith('adm-form:'));
  const isEnqFormRoute = activeEnquiryId === 'enq-form:new';
  const isEnqQrRoute = activeEnquiryId === 'enq-qr';

  const selectedEnquiry = useMemo(
    () =>
      !isAdmFormRoute && !isEnqFormRoute && !isEnqQrRoute && activeEnquiryId
        ? enquiries.find((e) => e.id === activeEnquiryId) || null
        : null,
    [enquiries, activeEnquiryId, isAdmFormRoute, isEnqFormRoute, isEnqQrRoute],
  );

  // Keep the Enquiries list up to date with new parent QR submissions
  useEffect(() => {
    if (activeTab !== 'enquiries' || activeEnquiryId) return;
    void refreshEnquiries();

    const handleFocusOrVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshEnquiries();
      }
    };
    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshEnquiries();
      }
    }, 10000);
    return () => {
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
      window.clearInterval(intervalId);
    };
  }, [activeTab, activeEnquiryId, refreshEnquiries]);

  const openEnquiryDetail = (id: string) => {
    if (onSelectEnquiry) {
      onSelectEnquiry(id);
    } else {
      setLocalSelectedId(id);
    }
  };

  const closeEnquiryDetail = () => {
    if (onCloseEnquiry) {
      onCloseEnquiry();
    } else {
      setLocalSelectedId(null);
    }
  };

  const returnToAdmissionsList = () => {
    setActiveTab('admissions');
    if (onReturnToList) {
      onReturnToList();
    } else if (onCloseEnquiry) {
      onCloseEnquiry();
    } else {
      setLocalSelectedId(null);
    }
  };

  // New Enquiry form state
  const [childFirstName, setChildFirstName] = useState('');
  const [childMiddleName, setChildMiddleName] = useState('');
  const [childSurname, setChildSurname] = useState('');
  const [dob, setDob] = useState('2022-06-15');
  const [targetClass, setTargetClass] = useState<ClassName>('Playgroup');
  const [showSecondEnqChild, setShowSecondEnqChild] = useState(false);
  const [enqSecondFirstName, setEnqSecondFirstName] = useState('');
  const [enqSecondMiddleName, setEnqSecondMiddleName] = useState('');
  const [enqSecondSurname, setEnqSecondSurname] = useState('');
  const [enqSecondDob, setEnqSecondDob] = useState('2022-06-15');
  const [enqSecondTargetClass, setEnqSecondTargetClass] = useState<ClassName>('Playgroup');
  const [branchId, setBranchId] = useState(
    effectiveBranch === 'ALL' ? branches[0]?.id || 'br-main' : effectiveBranch,
  );
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentOccupation, setParentOccupation] = useState('');
  const [source, setSource] = useState<EnquirySource>('Walk-in');
  const [followUpDate, setFollowUpDate] = useState(addDaysIso(TODAY_ISO, 1));
  const [notes, setNotes] = useState('');

  // Follow-up Log Form state on Detail Page
  const [fuDate, setFuDate] = useState(TODAY_ISO);
  const [fuNextDate, setFuNextDate] = useState(addDaysIso(TODAY_ISO, 2));
  const [fuCallDone, setFuCallDone] = useState(true);
  const [fuDecision, setFuDecision] = useState<EnquiryParentDecision>('Interested');
  const [fuStage, setFuStage] = useState<EnquiryStatus>('Follow-Up');
  const [fuReason, setFuReason] = useState('');
  const [fuReasonSelect, setFuReasonSelect] = useState('');
  const [fuNotes, setFuNotes] = useState('');
  const [savingFollowUp, setSavingFollowUp] = useState(false);
  const [deletingFollowUpId, setDeletingFollowUpId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedEnquiry) return;
    setFuDate(TODAY_ISO);
    setFuNextDate(addDaysIso(TODAY_ISO, 2));
    setFuCallDone(true);
    const defaultDecision: EnquiryParentDecision =
      selectedEnquiry.status === 'Tour Scheduled'
        ? 'Tour Scheduled'
        : selectedEnquiry.status === 'Converted'
          ? 'Admission Confirmed'
          : selectedEnquiry.status === 'Lost'
            ? 'Not Interested'
            : 'Interested';
    setFuDecision(defaultDecision);
    setFuStage(
      selectedEnquiry.status === 'New' ? 'Follow-Up' : selectedEnquiry.status,
    );
    setFuReason('');
    setFuReasonSelect('');
    setFuNotes('');
  }, [selectedEnquiry?.id, selectedEnquiry?.status]);

  // Admission Form Page state (New Direct / Convert Enquiry / Edit Admission)
  const hydratedFormKeyRef = useRef<string>('');
  const [admFormError, setAdmFormError] = useState<string | null>(null);
  const [convertingEnquiry, setConvertingEnquiry] = useState<Enquiry | null>(null);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [admFirstName, setAdmFirstName] = useState('');
  const [admMiddleName, setAdmMiddleName] = useState('');
  const [admSurname, setAdmSurname] = useState('');
  const [admDob, setAdmDob] = useState('2022-06-15');
  const [admBranchId, setAdmBranchId] = useState(
    effectiveBranch === 'ALL' ? branches[0]?.id || 'br-main' : effectiveBranch,
  );
  const [admClassName, setAdmClassName] = useState<ClassName>('Playgroup');
  const [admParentName, setAdmParentName] = useState('');
  const [admParentRelation, setAdmParentRelation] = useState<'Father' | 'Mother' | 'Guardian'>('Father');
  const [admParentPhone, setAdmParentPhone] = useState('');
  const [admParentOccupation, setAdmParentOccupation] = useState('');
  const [showSecondParent, setShowSecondParent] = useState(false);
  const [admSecondParentName, setAdmSecondParentName] = useState('');
  const [admSecondParentRelation, setAdmSecondParentRelation] = useState<'Father' | 'Mother' | 'Guardian'>('Mother');
  const [admSecondParentPhone, setAdmSecondParentPhone] = useState('');
  const [admSecondParentEmail, setAdmSecondParentEmail] = useState('');
  const [admSecondParentOccupation, setAdmSecondParentOccupation] = useState('');
  const [admDivision, setAdmDivision] = useState<DivisionName>('Division A');
  const [admGender, setAdmGender] = useState<'Female' | 'Male' | 'Other'>('Female');
  const [admEmail, setAdmEmail] = useState('');
  const [admAddress, setAdmAddress] = useState('');
  const [admBlood, setAdmBlood] = useState('O+');
  const [admMedical, setAdmMedical] = useState('No known allergies.');
  const [admFee, setAdmFee] = useState('54000');
  const [admFeeMode, setAdmFeeMode] = useState<'structure' | 'manual'>('structure');
  const [admDiscount, setAdmDiscount] = useState('0');
  const [admHeadDiscounts, setAdmHeadDiscounts] = useState<Record<string, FeeHeadDiscount>>({});
  const [admDueDate, setAdmDueDate] = useState(DEFAULT_ANNUAL_DUE_DATE);
  const [admStatus, setAdmStatus] = useState<'Active' | 'Withdrawn'>('Active');
  // Optional 2nd Child (Sibling / Twin) state
  const [showSecondChild, setShowSecondChild] = useState(false);
  const [admSecondFirstName, setAdmSecondFirstName] = useState('');
  const [admSecondMiddleName, setAdmSecondMiddleName] = useState('');
  const [admSecondSurname, setAdmSecondSurname] = useState('');
  const [admSecondChildDob, setAdmSecondChildDob] = useState('2022-06-15');
  const [admSecondChildGender, setAdmSecondChildGender] = useState<'Female' | 'Male' | 'Other'>('Female');
  const [admSecondChildBlood, setAdmSecondChildBlood] = useState('O+');
  const [admSecondChildMedical, setAdmSecondChildMedical] = useState('No known allergies.');
  const [admSecondChildClassName, setAdmSecondChildClassName] = useState<ClassName>('Playgroup');
  const [admSecondChildDivision, setAdmSecondChildDivision] = useState<DivisionName>('Division A');
  const [admSecondFee, setAdmSecondFee] = useState('54000');
  const [admSecondFeeMode, setAdmSecondFeeMode] = useState<'structure' | 'manual'>('structure');
  const [admSecondHeadDiscounts, setAdmSecondHeadDiscounts] = useState<
    Record<string, FeeHeadDiscount>
  >({});
  const [modifyFeeTargetChild, setModifyFeeTargetChild] = useState<'child1' | 'child2' | null>(
    null,
  );

  const branchScopedEnquiries = useMemo(
    () =>
      enquiries.filter((e) => effectiveBranch === 'ALL' || e.branchId === effectiveBranch),
    [enquiries, effectiveBranch],
  );

  // Separate: Enquiries tab shows open/lost enquiries (Converted leads belong under Admissions)
  const enquiryPipeline = useMemo(
    () => branchScopedEnquiries.filter((e) => e.status !== 'Converted'),
    [branchScopedEnquiries],
  );

  const scopedEnquiries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enquiryPipeline.filter((e) => {
      if (statusFilter !== 'ALL' && e.status !== statusFilter) return false;
      if (sourceFilter !== 'ALL' && e.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        e.childName.toLowerCase().includes(q) ||
        e.parentName.toLowerCase().includes(q) ||
        e.parentPhone.toLowerCase().includes(q) ||
        e.targetClass.toLowerCase().includes(q) ||
        getBranchName(e.branchId).toLowerCase().includes(q)
      );
    });
  }, [enquiryPipeline, statusFilter, sourceFilter, search, getBranchName]);

  const countsByStatus = useMemo(
    () =>
      ENQUIRY_ONLY_STATUSES.map((st) => ({
        status: st,
        count: enquiryPipeline.filter((e) => e.status === st).length,
      })),
    [enquiryPipeline],
  );

  const convertedEnquiries = useMemo(
    () => branchScopedEnquiries.filter((e) => e.status === 'Converted'),
    [branchScopedEnquiries],
  );

  const branchScopedAdmissions = useMemo(
    () =>
      students.filter((s) => effectiveBranch === 'ALL' || s.branchId === effectiveBranch),
    [students, effectiveBranch],
  );

  const scopedAdmissions = useMemo(() => {
    const q = admSearch.trim().toLowerCase();
    return branchScopedAdmissions.filter((s) => {
      if (admClassFilter !== 'ALL' && s.className !== admClassFilter) return false;
      const activeHeads = feeHeads.filter((h) => h.isActive);
      const {feeState: feeStatus} = resolveStudentFeeSnapshot(
        s,
        feeStructures,
        activeHeads,
        academicSessions,
        branches,
      );
      if (admFeeFilter !== 'ALL' && feeStatus !== admFeeFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.admissionNo.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q) ||
        s.parentPhone.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        getBranchName(s.branchId).toLowerCase().includes(q)
      );
    });
  }, [branchScopedAdmissions, admClassFilter, admFeeFilter, admSearch, getBranchName]);

  const findLinkedEnquiry = (stu: Student) =>
    convertedEnquiries.find(
      (e) =>
        e.branchId === stu.branchId &&
        e.childName.trim().toLowerCase() === stu.name.trim().toLowerCase(),
    ) || null;

  const summaryStats = useMemo(() => {
    const open = enquiryPipeline.filter((e) => e.status !== 'Lost');
    const tours = enquiryPipeline.filter((e) => e.status === 'Tour Scheduled').length;
    const dueFollowUps = open.filter((e) => e.followUpDate && e.followUpDate <= TODAY_ISO).length;
    const pendingAdmCount = branchScopedAdmissions.filter(
      (s) => Math.max(0, s.annualFee - s.discountAmount - s.paidAmount) > 0,
    ).length;
    const convertedMatches = branchScopedAdmissions.filter((s) =>
      convertedEnquiries.some(
        (e) =>
          e.branchId === s.branchId &&
          e.childName.trim().toLowerCase() === s.name.trim().toLowerCase(),
      ),
    ).length;
    return {
      openCount: open.length,
      tourCount: tours,
      convertedCount: convertedEnquiries.length,
      dueFollowUpCount: dueFollowUps,
      totalAdmissions: branchScopedAdmissions.length,
      activeAdmissions: branchScopedAdmissions.filter((s) => s.status === 'Active').length,
      fromEnquiriesCount: convertedMatches,
      pendingAdmCount,
    };
  }, [enquiryPipeline, convertedEnquiries, branchScopedAdmissions]);

  const activeAdmBranch = role === 'branch_head' ? branchHeadBranchId : admBranchId;
  const activeAdmClass = admClassName;

  const activeHeadsList = useMemo(
    () => feeHeads.filter((h) => h.isActive),
    [feeHeads],
  );

  const findAssignedStructure = (bId: string, cls: ClassName) =>
    bId && cls
      ? feeStructures.find((f) => f.branchId === bId && f.className === cls) || null
      : null;

  const getDivisionsForClass = (bId: string, cls: ClassName): string[] => {
    if (!bId || !cls) return [];
    const matched = divisions
      .filter(
        (d) =>
          d.branchId === bId &&
          d.className === cls &&
          Boolean((d.divisionName || '').trim()) &&
          (d.divisionName || '').trim().toLowerCase() !== 'no division',
      )
      .map((d) => d.divisionName.trim());
    return Array.from(new Set(matched));
  };

  const availableAdmDivisions = useMemo(
    () => getDivisionsForClass(activeAdmBranch, activeAdmClass),
    [divisions, activeAdmBranch, activeAdmClass],
  );

  const availableSecondChildDivisions = useMemo(
    () => getDivisionsForClass(activeAdmBranch, admSecondChildClassName),
    [divisions, activeAdmBranch, admSecondChildClassName],
  );

  const child1Structure = useMemo(
    () => findAssignedStructure(activeAdmBranch, activeAdmClass),
    [feeStructures, activeAdmBranch, activeAdmClass],
  );
  const child1StructureTotal = useMemo(
    () => (child1Structure ? getStructureTotal(child1Structure, activeHeadsList) : 0),
    [child1Structure, activeHeadsList],
  );

  const child2Structure = useMemo(
    () => findAssignedStructure(activeAdmBranch, admSecondChildClassName),
    [feeStructures, activeAdmBranch, admSecondChildClassName],
  );
  const child2StructureTotal = useMemo(
    () => (child2Structure ? getStructureTotal(child2Structure, activeHeadsList) : 0),
    [child2Structure, activeHeadsList],
  );

  const initConvertForm = (enq: Enquiry) => {
    const branchDivs = getDivisionsForClass(enq.branchId, enq.targetClass);
    const fs = findAssignedStructure(enq.branchId, enq.targetClass);
    const structureTotal = fs ? getStructureTotal(fs, activeHeadsList) : 0;
    setAdmFormError(null);
    setEditingStudent(null);
    setConvertingEnquiry(enq);
    const parentRel = inferParentRelation({parentName: enq.parentName}) || 'Father';
    const childParts = splitFullName(enq.childName);
    setAdmFirstName(childParts.first);
    setAdmMiddleName(childParts.middle);
    setAdmSurname(childParts.surname);
    setAdmDob(enq.dob);
    setAdmBranchId(enq.branchId);
    setAdmClassName(enq.targetClass);
    setAdmParentName(enq.parentName);
    setAdmParentRelation(parentRel);
    setAdmParentPhone(enq.parentPhone);
    setAdmParentOccupation(enq.parentOccupation || '');
    setShowSecondParent(false);
    setAdmSecondParentName('');
    setAdmSecondParentRelation(parentRel === 'Mother' ? 'Father' : 'Mother');
    setAdmSecondParentPhone('');
    setAdmSecondParentEmail('');
    setAdmSecondParentOccupation('');
    setAdmDivision(branchDivs[0] || '');
    setAdmGender('Female');
    setAdmFeeMode(fs ? 'structure' : 'manual');
    setAdmFee(fs ? String(structureTotal) : '');
    setAdmDiscount('0');
    setAdmHeadDiscounts({});
    const enqBranch = branches.find((b) => b.id === enq.branchId);
    setAdmDueDate(getAcademicYearEndDate(enqBranch?.academicYear, academicSessions));
    setAdmStatus('Active');
    setAdmEmail('');
    setAdmAddress('');
    setAdmBlood('O+');
    setAdmMedical('No known allergies.');
    setShowSecondChild(false);
    setAdmSecondFirstName('');
    setAdmSecondMiddleName('');
    setAdmSecondSurname('');
    setAdmSecondChildDob(enq.dob);
    setAdmSecondChildGender('Female');
    setAdmSecondChildBlood('O+');
    setAdmSecondChildMedical('No known allergies.');
    setAdmSecondChildClassName(enq.targetClass);
    setAdmSecondChildDivision(branchDivs[0] || '');
    setAdmSecondFeeMode(fs ? 'structure' : 'manual');
    setAdmSecondFee(fs ? String(structureTotal) : '');
    setAdmSecondHeadDiscounts({});
    setModifyFeeTargetChild(null);
  };

  const applyDefaultBranchPlacement = (branchVal: string) => {
    const defaultClasses = branchVal
      ? getDistinctClasses(divisions, branchVal, CLASS_NAMES)
      : [];
    const defaultClass = (defaultClasses[0] || '') as ClassName;
    const branchDivs =
      branchVal && defaultClass ? getDivisionsForClass(branchVal, defaultClass) : [];
    const fs =
      branchVal && defaultClass ? findAssignedStructure(branchVal, defaultClass) : null;
    const structureTotal = fs ? getStructureTotal(fs, activeHeadsList) : 0;

    setAdmBranchId(branchVal);
    setAdmClassName(defaultClass);
    setAdmDivision(branchDivs[0] || '');
    setAdmFeeMode(fs ? 'structure' : 'manual');
    setAdmFee(fs ? String(structureTotal) : '');
    setAdmDiscount('0');
    const brObj = branches.find((b) => b.id === branchVal);
    setAdmDueDate(getAcademicYearEndDate(brObj?.academicYear, academicSessions));
    setAdmHeadDiscounts({});
    setAdmSecondChildClassName(defaultClass);
    setAdmSecondChildDivision(branchDivs[0] || '');
    setAdmSecondFeeMode(fs ? 'structure' : 'manual');
    setAdmSecondFee(fs ? String(structureTotal) : '');
    setAdmSecondHeadDiscounts({});
  };

  const initDirectAdmissionForm = () => {
    const defaultBranch = effectiveBranch !== 'ALL' ? effectiveBranch : '';
    setAdmFormError(null);
    setEditingStudent(null);
    setConvertingEnquiry(null);
    setAdmFirstName('');
    setAdmMiddleName('');
    setAdmSurname('');
    setAdmDob('2022-06-15');
    setAdmParentName('');
    setAdmParentRelation('Father');
    setAdmParentPhone('');
    setAdmParentOccupation('');
    setShowSecondParent(false);
    setAdmSecondParentName('');
    setAdmSecondParentRelation('Mother');
    setAdmSecondParentPhone('');
    setAdmSecondParentEmail('');
    setAdmSecondParentOccupation('');
    setAdmGender('Female');
    setAdmDiscount('0');
    setAdmDueDate(DEFAULT_ANNUAL_DUE_DATE);
    setAdmStatus('Active');
    setAdmEmail('');
    setAdmAddress('');
    setAdmBlood('O+');
    setAdmMedical('No known allergies.');
    setShowSecondChild(false);
    setAdmSecondFirstName('');
    setAdmSecondMiddleName('');
    setAdmSecondSurname('');
    setAdmSecondChildDob('2022-06-15');
    setAdmSecondChildGender('Female');
    setAdmSecondChildBlood('O+');
    setAdmSecondChildMedical('No known allergies.');
    applyDefaultBranchPlacement(defaultBranch);
  };

  const initEditAdmissionForm = (stu: Student) => {
    setAdmFormError(null);
    const parentRel =
      (stu.parentRelation as 'Father' | 'Mother' | 'Guardian') ||
      inferParentRelation(stu) ||
      'Father';
    const hasSecond = Boolean(stu.secondaryParentName?.trim());
    const fs = findAssignedStructure(stu.branchId, stu.className);
    const structureTotal = fs ? getStructureTotal(fs, activeHeadsList) : 0;
    const matchesStructure =
      Boolean(fs) && !stu.feeOverride && Number(stu.annualFee ?? 0) === structureTotal;
    const savedHeadDiscounts = stu.feeHeadDiscounts || {};
    const hasSavedHeadDiscounts = Object.values(savedHeadDiscounts).some(
      (d) => Number(d?.value) > 0,
    );
    let initialHeadDiscounts: Record<string, FeeHeadDiscount> = {};
    if (hasSavedHeadDiscounts) {
      initialHeadDiscounts = Object.fromEntries(
        Object.entries(savedHeadDiscounts).map(([k, v]) => [
          k,
          {type: v.type === 'percent' ? 'percent' : 'fixed', value: Number(v.value) || 0},
        ]),
      );
    } else if ((stu.discountAmount ?? 0) > 0 && activeHeadsList.length > 0) {
      const preferredHead =
        activeHeadsList.find((h) => h.id === 'fh-academic') || activeHeadsList[0];
      if (preferredHead) {
        initialHeadDiscounts = {
          [preferredHead.id]: {type: 'fixed', value: Math.round(stu.discountAmount)},
        };
      }
    }
    setConvertingEnquiry(null);
    setEditingStudent(stu);
    setShowSecondChild(false);
    setModifyFeeTargetChild(null);
    const childParts = splitFullName(stu.name);
    setAdmFirstName(childParts.first);
    setAdmMiddleName(childParts.middle);
    setAdmSurname(childParts.surname);
    setAdmDob(stu.dob);
    setAdmBranchId(stu.branchId);
    setAdmClassName(stu.className);
    setAdmParentName(stu.parentName);
    setAdmParentRelation(parentRel);
    setAdmParentPhone(stu.parentPhone);
    setAdmParentOccupation(stu.parentOccupation || '');
    setShowSecondParent(hasSecond);
    setAdmSecondParentName(stu.secondaryParentName || '');
    setAdmSecondParentRelation(
      ((stu.secondaryParentRelation || (parentRel === 'Mother' ? 'Father' : 'Mother')) as
        | 'Father'
        | 'Mother'
        | 'Guardian'),
    );
    setAdmSecondParentPhone(stu.secondaryParentPhone || '');
    setAdmSecondParentEmail(stu.secondaryParentEmail || '');
    setAdmSecondParentOccupation(stu.secondaryParentOccupation || '');
    setAdmDivision(stu.divisionName || '');
    setAdmGender(stu.gender);
    setAdmFeeMode(matchesStructure ? 'structure' : 'manual');
    setAdmFee(String(stu.annualFee ?? 0));
    setAdmDiscount(String(stu.discountAmount ?? 0));
    setAdmHeadDiscounts(initialHeadDiscounts);
    setAdmSecondHeadDiscounts({});
    const stuBranch = branches.find((b) => b.id === stu.branchId);
    setAdmDueDate(stu.dueDate || getAcademicYearEndDate(stuBranch?.academicYear, academicSessions));
    setAdmStatus(stu.status || 'Active');
    setAdmEmail(stu.parentEmail || '');
    setAdmAddress(stu.address || '');
    setAdmBlood(stu.bloodGroup || 'O+');
    setAdmMedical(stu.medicalNotes || 'No known allergies.');
  };

  useEffect(() => {
    if (!isAdmFormRoute || !activeEnquiryId) {
      hydratedFormKeyRef.current = '';
      return;
    }
    if (hydratedFormKeyRef.current === activeEnquiryId) {
      return;
    }
    if (activeEnquiryId === 'adm-form:new') {
      hydratedFormKeyRef.current = activeEnquiryId;
      initDirectAdmissionForm();
      return;
    }
    if (activeEnquiryId.startsWith('adm-form:convert:')) {
      const enqId = activeEnquiryId.slice('adm-form:convert:'.length);
      const enq = enquiries.find((e) => e.id === enqId);
      if (enq) {
        hydratedFormKeyRef.current = activeEnquiryId;
        initConvertForm(enq);
      }
      return;
    }
    if (activeEnquiryId.startsWith('adm-form:edit:')) {
      const stuId = activeEnquiryId.slice('adm-form:edit:'.length);
      const stu = students.find((s) => s.id === stuId);
      if (stu) {
        hydratedFormKeyRef.current = activeEnquiryId;
        initEditAdmissionForm(stu);
      }
    }
  }, [isAdmFormRoute, activeEnquiryId, enquiries, students]);

  useEffect(() => {
    if (!isAdmFormRoute || activeEnquiryId !== 'adm-form:new') return;
    if (effectiveBranch !== 'ALL') {
      applyDefaultBranchPlacement(effectiveBranch);
    }
  }, [isAdmFormRoute, activeEnquiryId, effectiveBranch]);

  useEffect(() => {
    if (!isAdmFormRoute || editingStudent) return;
    if (child1Structure) {
      setAdmFeeMode('structure');
      setAdmFee(String(child1StructureTotal));
    }
  }, [isAdmFormRoute, editingStudent, child1Structure, child1StructureTotal]);

  useEffect(() => {
    if (!isAdmFormRoute || editingStudent || !showSecondChild) return;
    if (child2Structure) {
      setAdmSecondFeeMode('structure');
      setAdmSecondFee(String(child2StructureTotal));
    }
  }, [isAdmFormRoute, editingStudent, showSecondChild, child2Structure, child2StructureTotal]);

  const openConvertModal = (enq: Enquiry) => {
    const key = `adm-form:convert:${enq.id}`;
    hydratedFormKeyRef.current = key;
    initConvertForm(enq);
    openEnquiryDetail(key);
  };

  const openDirectAdmissionModal = () => {
    const key = 'adm-form:new';
    hydratedFormKeyRef.current = key;
    initDirectAdmissionForm();
    openEnquiryDetail(key);
  };

  const openNewEnquiryPage = () => {
    setChildFirstName('');
    setChildMiddleName('');
    setChildSurname('');
    setDob('2022-06-15');
    setTargetClass('Playgroup');
    setShowSecondEnqChild(false);
    setEnqSecondFirstName('');
    setEnqSecondMiddleName('');
    setEnqSecondSurname('');
    setEnqSecondDob('2022-06-15');
    setEnqSecondTargetClass('Playgroup');
    setBranchId(effectiveBranch === 'ALL' ? branches[0]?.id || 'br-main' : effectiveBranch);
    setParentName('');
    setParentPhone('');
    setParentOccupation('');
    setSource('Walk-in');
    setFollowUpDate(addDaysIso(TODAY_ISO, 1));
    setNotes('');
    openEnquiryDetail('enq-form:new');
  };

  const openEditAdmissionModal = (stu: Student) => {
    const key = `adm-form:edit:${stu.id}`;
    hydratedFormKeyRef.current = key;
    setSelectedAdmission(null);
    initEditAdmissionForm(stu);
    openEnquiryDetail(key);
  };

  const handleSaveEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullChildName = joinFullName(childFirstName, childMiddleName, childSurname);
    if (!childFirstName.trim() || !childSurname.trim() || !fullChildName || !parentPhone.trim()) {
      return;
    }
    const fullSecondChildName = showSecondEnqChild
      ? joinFullName(enqSecondFirstName, enqSecondMiddleName, enqSecondSurname)
      : '';
    if (
      showSecondEnqChild &&
      (!enqSecondFirstName.trim() || !enqSecondSurname.trim() || !fullSecondChildName)
    ) {
      return;
    }
    const targetBranch = role === 'branch_head' ? branchHeadBranchId : branchId;
    const baseNotes = notes.trim();
    const child1Notes = fullSecondChildName
      ? `${baseNotes ? `${baseNotes} ` : ''}(Sibling enquiry with ${fullSecondChildName})`.slice(
          0,
          400,
        )
      : notes;
    await addEnquiry({
      childName: fullChildName,
      dob,
      targetClass,
      branchId: targetBranch,
      parentName: parentName || 'Parent',
      parentPhone,
      parentOccupation: parentOccupation.trim(),
      source,
      status: 'New',
      followUpDate,
      notes: child1Notes,
    });
    if (fullSecondChildName) {
      const child2Notes = `${baseNotes ? `${baseNotes} ` : ''}(Sibling enquiry with ${fullChildName})`.slice(
        0,
        400,
      );
      await addEnquiry({
        childName: fullSecondChildName,
        dob: enqSecondDob || dob,
        targetClass: enqSecondTargetClass,
        branchId: targetBranch,
        parentName: parentName || 'Parent',
        parentPhone,
        parentOccupation: parentOccupation.trim(),
        source,
        status: 'New',
        followUpDate,
        notes: child2Notes,
      });
    }
    setChildFirstName('');
    setChildMiddleName('');
    setChildSurname('');
    setShowSecondEnqChild(false);
    setEnqSecondFirstName('');
    setEnqSecondMiddleName('');
    setEnqSecondSurname('');
    setEnqSecondDob('2022-06-15');
    setEnqSecondTargetClass('Playgroup');
    setParentName('');
    setParentPhone('');
    setParentOccupation('');
    setNotes('');
    setActiveTab('enquiries');
    closeEnquiryDetail();
  };

  const handleDecisionChange = (nextDecision: EnquiryParentDecision) => {
    setFuDecision(nextDecision);
    setFuStage(getSuggestedStageForDecision(nextDecision));
    if (nextDecision === 'Tour Scheduled' && !fuReason) {
      setFuReason('Campus visit / tour booked');
      setFuReasonSelect('Campus visit / tour booked');
    } else if (nextDecision === 'Admission Confirmed' && !fuReason) {
      setFuReason('Ready to pay admission fee');
      setFuReasonSelect('Ready to pay admission fee');
    } else if (nextDecision === 'Joined Elsewhere' && !fuReason) {
      setFuReason('Joined another preschool');
      setFuReasonSelect('Joined another preschool');
    }
  };

  const handleLogFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiry || savingFollowUp) return;
    const reasonText =
      fuReason.trim() ||
      (fuCallDone ? `Follow-up completed (${fuDecision})` : 'Parent unreachable / call not answered');

    setSavingFollowUp(true);
    try {
      await addEnquiryFollowUp(selectedEnquiry.id, {
        date: fuDate,
        nextFollowUpDate:
          fuStage === 'Converted' || fuStage === 'Lost' ? null : fuNextDate || null,
        callDone: fuCallDone,
        parentDecision: fuDecision,
        statusAfter: fuStage,
        reason: reasonText,
        notes: fuNotes.trim(),
      });
      setFuReason('');
      setFuReasonSelect('');
      setFuNotes('');
    } finally {
      setSavingFollowUp(false);
    }
  };

  const handleConfirmAdmission = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdmFormError(null);
    const child = joinFullName(admFirstName, admMiddleName, admSurname);
    const child2 = showSecondChild
      ? joinFullName(admSecondFirstName, admSecondMiddleName, admSecondSurname)
      : '';
    const pName = admParentName.trim();
    const pPhone = admParentPhone.trim();
    const pEmail = admEmail.trim();
    const pOccupation = admParentOccupation.trim();
    const p2Name = showSecondParent ? admSecondParentName.trim() : '';
    const p2Phone = showSecondParent ? admSecondParentPhone.trim() : '';
    const p2Email = showSecondParent ? admSecondParentEmail.trim() : '';
    const p2Occupation = showSecondParent ? admSecondParentOccupation.trim() : '';
    if (!activeAdmBranch) {
      setAdmFormError('Please select a Branch before submitting.');
      return;
    }
    if (!activeAdmClass) {
      setAdmFormError('Please select a Class before submitting.');
      return;
    }
    if (!child || !pName || !pPhone || !pEmail) {
      setAdmFormError('Please fill all mandatory child and parent contact fields.');
      return;
    }

    const child1FinalFee =
      admFeeMode === 'structure' && child1Structure ? child1StructureTotal : Number(admFee) || 0;
    const child1HeadDiscountTotal =
      activeHeadsList.length > 0 && child1Structure
        ? activeHeadsList.reduce(
            (sum, h) =>
              sum +
              computeFeeHeadDiscountRupees(
                getStructureHeadAmount(child1Structure, h.id),
                admHeadDiscounts[h.id],
              ),
            0,
          )
        : Number(admDiscount) || 0;

    const basePayload = {
      name: child,
      dob: admDob,
      gender: admGender,
      branchId: activeAdmBranch,
      className: activeAdmClass,
      divisionName: availableAdmDivisions.length > 0 ? admDivision : '',
      parentName: pName,
      parentRelation: admParentRelation,
      parentPhone: pPhone,
      parentEmail: pEmail,
      parentOccupation: pOccupation,
      secondaryParentName: p2Name,
      secondaryParentRelation: p2Name ? admSecondParentRelation : ('' as const),
      secondaryParentPhone: p2Name ? p2Phone : '',
      secondaryParentEmail: p2Name ? p2Email : '',
      secondaryParentOccupation: p2Name ? p2Occupation : '',
      address: admAddress || 'Pune',
      bloodGroup: admBlood,
      medicalNotes: admMedical,
      feeStructureId: child1Structure?.id ?? null,
      feeOverride: !child1Structure || admFeeMode === 'manual',
      feeHeadDiscounts: activeHeadsList.length > 0 ? admHeadDiscounts : undefined,
      annualFee: child1FinalFee,
      discountAmount: child1HeadDiscountTotal,
      dueDate: admDueDate || DEFAULT_ANNUAL_DUE_DATE,
      status: admStatus,
    };

    if (editingStudent) {
      const updated = await updateStudent(editingStudent.id, basePayload);
      if (selectedAdmission?.id === updated.id) {
        setSelectedAdmission(updated);
      }
      setEditingStudent(null);
      returnToAdmissionsList();
      return;
    }

    await addStudent(
      {
        ...basePayload,
        paidAmount: 0,
      },
      convertingEnquiry?.id,
    );

    if (showSecondChild && child2) {
      const child2FinalFee =
        admSecondFeeMode === 'structure' && child2Structure
          ? child2StructureTotal
          : Number(admSecondFee) || 0;
      const child2HeadDiscountTotal =
        activeHeadsList.length > 0 && child2Structure
          ? activeHeadsList.reduce(
              (sum, h) =>
                sum +
                computeFeeHeadDiscountRupees(
                  getStructureHeadAmount(child2Structure, h.id),
                  admSecondHeadDiscounts[h.id],
                ),
              0,
            )
          : 0;
      await addStudent({
        ...basePayload,
        name: child2,
        dob: admSecondChildDob || admDob,
        gender: admSecondChildGender,
        className: admSecondChildClassName,
        divisionName:
          availableSecondChildDivisions.length > 0 ? admSecondChildDivision : '',
        bloodGroup: admSecondChildBlood || admBlood,
        medicalNotes: admSecondChildMedical || admMedical,
        feeStructureId: child2Structure?.id ?? null,
        feeOverride: !child2Structure || admSecondFeeMode === 'manual',
        feeHeadDiscounts: activeHeadsList.length > 0 ? admSecondHeadDiscounts : undefined,
        annualFee: child2FinalFee,
        discountAmount: child2HeadDiscountTotal,
        paidAmount: 0,
      });
    }

    setConvertingEnquiry(null);
    setShowSecondChild(false);
    returnToAdmissionsList();
  };

  const handleDeleteFollowUp = async (followUpId: string) => {
    if (!selectedEnquiry || deletingFollowUpId) return;
    if (!window.confirm('Delete this follow-up update from the timeline?')) return;
    setDeletingFollowUpId(followUpId);
    try {
      await deleteEnquiryFollowUp(selectedEnquiry.id, followUpId);
    } finally {
      setDeletingFollowUpId(null);
    }
  };

  const timelineEntries: EnquiryFollowUp[] = useMemo(() => {
    if (!selectedEnquiry) return [];
    if (Array.isArray(selectedEnquiry.followUps)) {
      return [...selectedEnquiry.followUps].sort((a, b) => {
        const cmp = (b.date || '').localeCompare(a.date || '');
        if (cmp !== 0) return cmp;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
    }
    return [
      {
        id: `fu-fallback-${selectedEnquiry.id}`,
        date: selectedEnquiry.followUpDate || TODAY_ISO,
        nextFollowUpDate: selectedEnquiry.followUpDate,
        callDone: selectedEnquiry.source === 'Walk-in',
        parentDecision:
          selectedEnquiry.status === 'Converted'
            ? 'Admission Confirmed'
            : selectedEnquiry.status === 'Lost'
              ? 'Not Interested'
              : 'Interested',
        statusAfter: selectedEnquiry.status,
        reason: `${selectedEnquiry.source} enquiry recorded`,
        notes: selectedEnquiry.notes || 'Initial parent enquiry details logged.',
        loggedBy: 'Admissions Desk',
        createdAt: '',
      },
    ];
  }, [selectedEnquiry]);

  const renderChildFeeBlock = (opts: {
    heading?: string;
    classNameLabel: ClassName;
    structure: ReturnType<typeof findAssignedStructure>;
    structureTotal: number;
    feeMode: 'structure' | 'manual';
    onChangeFeeMode: (mode: 'structure' | 'manual') => void;
    feeValue: string;
    onChangeFeeValue: (val: string) => void;
    headDiscounts: Record<string, FeeHeadDiscount>;
    flatDiscount: number;
    onOpenModifyFee: () => void;
  }) => {
    const hasStructure = Boolean(opts.structure);
    const activeRows = opts.structure
      ? activeHeadsList
          .map((head) => {
            const amount = getStructureHeadAmount(opts.structure!, head.id);
            const discRule = opts.headDiscounts[head.id];
            const discRs = computeFeeHeadDiscountRupees(amount, discRule);
            return {
              head,
              amount,
              discRs,
              discRule,
              netAmount: Math.max(0, amount - discRs),
            };
          })
          .filter((r) => r.amount > 0 || r.discRs > 0)
      : [];
    const annualFeeAmount =
      opts.feeMode === 'structure' && hasStructure
        ? opts.structureTotal
        : Number(opts.feeValue) || 0;
    const discountTotal = hasStructure
      ? activeHeadsList.reduce((sum, head) => {
          const amt = getStructureHeadAmount(opts.structure!, head.id);
          return sum + computeFeeHeadDiscountRupees(amt, opts.headDiscounts[head.id]);
        }, 0)
      : opts.flatDiscount;
    const decidedFeeAmount = Math.max(0, annualFeeAmount - discountTotal);

    return (
      <div className={opts.heading ? 'rounded-xl border border-[#E5E0EE] bg-white p-4 space-y-3.5' : 'space-y-3.5'}>
        {opts.heading && (
          <div className="flex items-center justify-between gap-2 border-b border-[#EFEBF5] pb-2">
            <p className="text-xs font-bold text-[#047857]">
              {opts.heading}
            </p>
            <span className="text-xs font-bold tabular-nums text-slate-700">
              Decided Fee: {formatINR(decidedFeeAmount)}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Official Fee Schedule Table */}
          <div className="lg:col-span-7 rounded-xl border border-[#E5E0EE] bg-white overflow-hidden">
            <div className="px-3.5 py-2 bg-[#FAF9FC] border-b border-[#EFEBF5] flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-600">
                Fee Structure{opts.classNameLabel ? ` · ${opts.classNameLabel}` : ''}
              </span>
              <span className="text-[11px] font-semibold text-[#047857]">
                {hasStructure ? 'Auto-Applied' : 'Not Assigned'}
              </span>
            </div>
            {!activeAdmBranch || !opts.classNameLabel ? (
              <p className="px-3.5 py-3 text-xs text-slate-500">
                Select a branch and class under Branch &amp; Class Enrollment to load the fee structure.
              </p>
            ) : opts.structure && activeRows.length > 0 ? (
              <table className="w-full text-xs">
                <tbody className="divide-y divide-[#F2EEF7]">
                  {activeRows.map(({head, amount, discRs, netAmount}) => (
                    <tr key={head.id} className="hover:bg-[#FAF9FC]">
                      <td className="px-3.5 py-2 text-slate-700 font-medium">{head.name}</td>
                      <td className="px-3.5 py-2 text-right tabular-nums">
                        {discRs > 0 ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="text-[11px] text-slate-400 line-through">
                              {formatINR(amount)}
                            </span>
                            <span className="text-[11px] font-semibold text-[#047857]">
                              -{formatINR(discRs)}
                            </span>
                            <span className="font-semibold text-slate-900">
                              {formatINR(netAmount)}
                            </span>
                          </div>
                        ) : (
                          <span className="font-semibold text-slate-900">
                            {formatINR(amount)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#ECFDF5]/70">
                    <td className="px-3.5 py-2 font-bold text-[#047857]">Decided Fee</td>
                    <td className="px-3.5 py-2 text-right font-bold tabular-nums text-[#047857]">
                      {formatINR(decidedFeeAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>
            ) : (
              <p className="px-3.5 py-3 text-xs text-slate-500">
                No fee structure assigned for {opts.classNameLabel} in this branch yet. Enter decided fee on the right.
              </p>
            )}
          </div>

          {/* Right: Auto-Applied Fee Summary & Modify Fee Action */}
          <div className="lg:col-span-5 space-y-3">
            <div className="rounded-xl border border-[#E5E0EE] bg-white p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 block">
                    Decided Annual Fee
                  </span>
                  <span className="text-xl font-bold tabular-nums text-slate-900">
                    {formatINR(decidedFeeAmount)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!activeAdmBranch || !opts.classNameLabel}
                  onClick={opts.onOpenModifyFee}
                  className={`${primaryButtonClassName} shrink-0 disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Modify Fee</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-[#EFEBF5] text-xs">
                <div>
                  <span className="text-slate-500 block">Annual Fee</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatINR(annualFeeAmount)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Discount</span>
                  <span className="font-bold text-[#047857] tabular-nums">
                    -{formatINR(discountTotal)}
                  </span>
                </div>
              </div>

              {!hasStructure && (
                <div className="pt-2 border-t border-[#EFEBF5]">
                  <FieldLabel label="Manual Annual Fee (₹)" required />
                  <input
                    type="number"
                    min={0}
                    required
                    value={opts.feeValue}
                    onChange={(e) => {
                      opts.onChangeFeeMode('manual');
                      opts.onChangeFeeValue(e.target.value);
                    }}
                    placeholder="Enter annual fee (₹)"
                    className={inputClassName}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ==========================================================
  // INDEPENDENT PAGE: ADMISSION FORM (DIRECT / CONVERT / EDIT)
  // ==========================================================
  if (isAdmFormRoute) {
    const isEditMode = Boolean(activeEnquiryId?.startsWith('adm-form:edit:'));
    const isConvertMode = Boolean(activeEnquiryId?.startsWith('adm-form:convert:'));
    const requestedEditMissing =
      isEditMode &&
      !editingStudent &&
      students.length > 0 &&
      !students.some(
        (s) => s.id === activeEnquiryId?.slice('adm-form:edit:'.length),
      );
    const requestedConvertMissing =
      isConvertMode &&
      !convertingEnquiry &&
      enquiries.length > 0 &&
      !enquiries.some(
        (e) => e.id === activeEnquiryId?.slice('adm-form:convert:'.length),
      );

    if (requestedEditMissing || requestedConvertMissing) {
      return (
        <div className="space-y-5">
          <PageHeader
            eyebrow="Admission Form"
            title="Record Not Found"
            actions={
              <button
                type="button"
                onClick={closeEnquiryDetail}
                className={secondaryButtonClassName}
              >
                <ArrowLeft className="w-4 h-4 text-slate-600" />
                <span>Back to Admissions</span>
              </button>
            }
          />
          <EmptyState
            title="Unable to load admission form"
            description="This enquiry or student record could not be found."
          />
        </div>
      );
    }

    const currentSession =
      academicSessions.find((s) => s.isActive) || academicSessions[0];
    const mastheadBranchName = activeAdmBranch ? getBranchName(activeAdmBranch) : '';
    const showChild1Division = availableAdmDivisions.length > 0;
    const showChild2Division = availableSecondChildDivisions.length > 0;

    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Admission Form"
          title={
            editingStudent
              ? `Edit Admission · ${editingStudent.admissionNo}`
              : convertingEnquiry
                ? 'Confirm Student Admission'
                : 'New Student Admission'
          }
          subtitle={
            editingStudent
              ? `Student placement, contact, and fee record for ${editingStudent.name}`
              : convertingEnquiry
                ? `Admission details for ${convertingEnquiry.childName} · ${convertingEnquiry.targetClass} · ${getBranchName(convertingEnquiry.branchId)}`
                : 'Student enrollment, class placement, and family details'
          }
          actions={
            <button
              type="button"
              onClick={closeEnquiryDetail}
              className={secondaryButtonClassName}
            >
              <ArrowLeft className="w-4 h-4 text-slate-600" />
              <span>Back</span>
            </button>
          }
        />

        <form
          onSubmit={handleConfirmAdmission}
          className="w-full rounded-3xl border border-[#C4B5FD] admission-form-surface shadow-[0_18px_46px_rgba(30,27,75,0.12)] overflow-hidden"
        >
          <div className="h-[5px] w-full pastel-ribbon" />

          {/* Official Admission Form Masthead */}
          <div className="px-5 sm:px-8 py-5 border-b border-[#E5E0EE] bg-gradient-to-r from-[#FFF0F3] via-[#FAF7FF] to-[#EEF4FF] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold tracking-wide text-[#BE123C]">
                <FileText className="w-3.5 h-3.5" />
                <span>Sanskar Preschool · Admission Application</span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                {editingStudent
                  ? `Student Admission Record (${editingStudent.admissionNo})`
                  : 'Student Enrollment & Admission Form'}
              </h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span>
                  Academic Session:{' '}
                  <strong className="text-slate-900">{currentSession?.name || '2026-27'}</strong>
                </span>
                {mastheadBranchName && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span>
                      Branch: <strong className="text-slate-900">{mastheadBranchName}</strong>
                    </span>
                  </>
                )}
                <span className="text-slate-300">•</span>
                <span>
                  Form Date: <strong className="text-slate-900">{formatShortDate(TODAY_ISO)}</strong>
                </span>
                <span className="text-slate-300">•</span>
                <span className="inline-flex items-center rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9]">
                  {editingStudent
                    ? 'Updating Record'
                    : convertingEnquiry
                      ? 'Converted from Enquiry'
                      : 'Direct Admission'}
                </span>
              </div>
            </div>

            {/* Preschool Official Logo Badge */}
            <div className="rounded-2xl border border-[#EAE6F0] bg-white px-4 py-2.5 flex items-center justify-center shrink-0 shadow-2xs">
              <img
                src="/logo.jpg"
                alt="Sanskar Pre-school and Daycare"
                className="h-12 sm:h-14 w-auto object-contain"
              />
            </div>
          </div>

          <div className="p-5 sm:p-8 space-y-5">
            {/* Section 01: Child Details */}
            <section className="rounded-2xl border border-[#FECDD6] overflow-hidden shadow-2xs">
              <div className="bg-[#FFF1F3] border-b border-[#FECDD6] px-4 sm:px-5 py-3 flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-white text-[#BE123C] shadow-2xs flex items-center justify-center shrink-0">
                  <Baby className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Child Details</h3>
                  <p className="text-xs text-slate-600">
                    Child name, birth date, blood group, and health notes
                  </p>
                </div>
              </div>

              <div className="bg-[#FCFBFE] p-4 sm:p-5 space-y-4">
                <div className={showSecondChild ? 'rounded-xl border border-[#EFEBF5] bg-white p-3.5 space-y-3' : 'space-y-3.5'}>
                  {showSecondChild && (
                    <p className="text-[11px] font-bold text-slate-500">
                      Child 1 (Primary Applicant)
                    </p>
                  )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <FieldLabel label="Name" required />
                <input
                  value={admFirstName}
                  onChange={(e) => setAdmFirstName(e.target.value)}
                  placeholder="First name"
                  required
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel label="Middle Name" />
                <input
                  value={admMiddleName}
                  onChange={(e) => setAdmMiddleName(e.target.value)}
                  placeholder="Middle name"
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel label="Surname" required />
                <input
                  value={admSurname}
                  onChange={(e) => setAdmSurname(e.target.value)}
                  placeholder="Surname"
                  required
                  className={inputClassName}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div>
                <FieldLabel label="Date of Birth" required />
                <input
                  type="date"
                  value={admDob}
                  onChange={(e) => setAdmDob(e.target.value)}
                  required
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel label="Gender" />
                <PastelSelect
                  ariaLabel="Gender"
                  value={admGender}
                  onChange={(v) => setAdmGender(v as 'Female' | 'Male' | 'Other')}
                  options={[
                    {value: 'Female', label: 'Female'},
                    {value: 'Male', label: 'Male'},
                    {value: 'Other', label: 'Other'},
                  ]}
                />
              </div>
              <div>
                <FieldLabel label="Blood Group" />
                <input
                  value={admBlood}
                  data-no-autocase="true"
                  onChange={(e) => setAdmBlood(e.target.value)}
                  placeholder="e.g. O+"
                  className={inputClassName}
                />
              </div>
              <div className="sm:col-span-1 lg:col-span-3">
                <FieldLabel label="Health / Allergy Notes" />
                <input
                  value={admMedical}
                  onChange={(e) => setAdmMedical(e.target.value)}
                  placeholder="Allergies or medical notes"
                  className={inputClassName}
                />
              </div>
            </div>
          </div>

          {!editingStudent && !showSecondChild && (
            <button
              type="button"
              onClick={() => {
                const fs2 = findAssignedStructure(activeAdmBranch, admClassName);
                const fs2Total = fs2 ? getStructureTotal(fs2, activeHeadsList) : 0;
                setAdmSecondFirstName('');
                setAdmSecondMiddleName('');
                setAdmSecondSurname(admSurname);
                setAdmSecondChildDob(admDob);
                setAdmSecondChildClassName(admClassName);
                setAdmSecondChildDivision(admDivision);
                setAdmSecondFeeMode(fs2 ? 'structure' : 'manual');
                setAdmSecondFee(fs2 ? String(fs2Total) : admFee);
                setAdmSecondHeadDiscounts({});
                setShowSecondChild(true);
              }}
              className="w-full h-9 rounded-xl border border-dashed border-[#FDA4AF] bg-white/75 hover:bg-white text-xs font-semibold text-[#BE123C] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add 2nd Child Details (Optional)</span>
            </button>
          )}

          {!editingStudent && showSecondChild && (
            <div className="rounded-xl border border-[#FECDD6] bg-white/90 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-[#BE123C]">
                  Child 2 (Optional Sibling / Twin)
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowSecondChild(false);
                    setAdmSecondFirstName('');
                    setAdmSecondMiddleName('');
                    setAdmSecondSurname('');
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-[#BE123C]"
                >
                  Remove
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <FieldLabel label="Name" required />
                  <input
                    value={admSecondFirstName}
                    onChange={(e) => setAdmSecondFirstName(e.target.value)}
                    placeholder="First name"
                    required
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Middle Name" />
                  <input
                    value={admSecondMiddleName}
                    onChange={(e) => setAdmSecondMiddleName(e.target.value)}
                    placeholder="Middle name"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Surname" required />
                  <input
                    value={admSecondSurname}
                    onChange={(e) => setAdmSecondSurname(e.target.value)}
                    placeholder="Surname"
                    required
                    className={inputClassName}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div>
                  <FieldLabel label="Date of Birth" required />
                  <input
                    type="date"
                    value={admSecondChildDob}
                    onChange={(e) => setAdmSecondChildDob(e.target.value)}
                    required
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Gender" />
                  <PastelSelect
                    ariaLabel="2nd Child Gender"
                    value={admSecondChildGender}
                    onChange={(v) => setAdmSecondChildGender(v as 'Female' | 'Male' | 'Other')}
                    options={[
                      {value: 'Female', label: 'Female'},
                      {value: 'Male', label: 'Male'},
                      {value: 'Other', label: 'Other'},
                    ]}
                  />
                </div>
                <div>
                  <FieldLabel label="Blood Group" />
                  <input
                    value={admSecondChildBlood}
                    data-no-autocase="true"
                    onChange={(e) => setAdmSecondChildBlood(e.target.value)}
                    placeholder="e.g. O+"
                    className={inputClassName}
                  />
                </div>
                <div className="sm:col-span-1 lg:col-span-3">
                  <FieldLabel label="Health / Allergy Notes" />
                  <input
                    value={admSecondChildMedical}
                    onChange={(e) => setAdmSecondChildMedical(e.target.value)}
                    placeholder="Allergies or medical notes"
                    className={inputClassName}
                  />
                </div>
              </div>

              <div
                className={`grid grid-cols-1 ${showChild2Division ? 'sm:grid-cols-2' : 'sm:grid-cols-1'} gap-3`}
              >
                <div>
                  <FieldLabel label="Class (2nd Child)" required />
                  <PastelSelect
                    ariaLabel="2nd Child Class"
                    disabled={!activeAdmBranch}
                    placeholder={activeAdmBranch ? 'Select Class' : 'Select branch first'}
                    value={admSecondChildClassName}
                    onChange={(nextCls) => {
                      const cls = nextCls as ClassName;
                      const divs2 = getDivisionsForClass(activeAdmBranch, cls);
                      const fs2 = findAssignedStructure(activeAdmBranch, cls);
                      const fs2Total = fs2 ? getStructureTotal(fs2, activeHeadsList) : 0;
                      setAdmSecondChildClassName(cls);
                      setAdmSecondChildDivision(divs2[0] || '');
                      setAdmSecondHeadDiscounts({});
                      if (fs2) {
                        setAdmSecondFeeMode('structure');
                        setAdmSecondFee(String(fs2Total));
                      } else {
                        setAdmSecondFeeMode('manual');
                      }
                    }}
                    options={
                      activeAdmBranch
                        ? getDistinctClasses(divisions, activeAdmBranch, CLASS_NAMES).map((cls) => ({
                            value: cls,
                            label: cls,
                          }))
                        : []
                    }
                  />
                </div>
                {showChild2Division && (
                  <div>
                    <FieldLabel label="Division (2nd Child)" required />
                    <PastelSelect
                      ariaLabel="2nd Child Division"
                      value={admSecondChildDivision}
                      onChange={(v) => setAdmSecondChildDivision(v as DivisionName)}
                      options={availableSecondChildDivisions.map((d) => ({value: d, label: d}))}
                    />
                  </div>
                )}
              </div>
              </div>
              )}
              </div>
            </section>

            {/* Section 02: Branch & Class Details */}
            <section className="rounded-2xl border border-[#BFDBFE] overflow-hidden shadow-2xs">
              <div className="bg-[#EFF6FF] border-b border-[#BFDBFE] px-4 sm:px-5 py-3 flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-white text-[#1D4ED8] shadow-2xs flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Branch &amp; Class Enrollment
                  </h3>
                  <p className="text-xs text-slate-600">
                    Branch campus, class, and division placement
                  </p>
                </div>
              </div>

              <div className="bg-[#F8FAFC] p-4 sm:p-5 space-y-4">

          <div
            className={`grid grid-cols-1 ${showChild1Division ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}
          >
            <div>
              <FieldLabel label="Branch" required />
              <PastelSelect
                ariaLabel="Branch"
                disabled={role === 'branch_head'}
                placeholder="Select Branch"
                value={activeAdmBranch}
                onChange={(nextBr) => {
                  setAdmFormError(null);
                  setAdmBranchId(nextBr);
                  const classes = getDistinctClasses(divisions, nextBr, CLASS_NAMES);
                  const nextCls = (classes.includes(admClassName)
                    ? admClassName
                    : classes[0] || 'Playgroup') as ClassName;
                  const nextDivs = getDivisionsForClass(nextBr, nextCls);
                  const fs = findAssignedStructure(nextBr, nextCls);
                  const fsTotal = fs ? getStructureTotal(fs, activeHeadsList) : 0;
                  setAdmClassName(nextCls);
                  setAdmDivision(nextDivs[0] || '');
                  setAdmDiscount('0');
                  setAdmHeadDiscounts({});
                  if (fs) {
                    setAdmFeeMode('structure');
                    setAdmFee(String(fsTotal));
                  } else {
                    setAdmFeeMode('manual');
                  }
                  if (showSecondChild) {
                    const nextCls2 = (classes.includes(admSecondChildClassName)
                      ? admSecondChildClassName
                      : classes[0] || 'Playgroup') as ClassName;
                    const nextDivs2 = getDivisionsForClass(nextBr, nextCls2);
                    const fs2 = findAssignedStructure(nextBr, nextCls2);
                    const fs2Total = fs2 ? getStructureTotal(fs2, activeHeadsList) : 0;
                    setAdmSecondChildClassName(nextCls2);
                    setAdmSecondChildDivision(nextDivs2[0] || '');
                    setAdmSecondHeadDiscounts({});
                    if (fs2) {
                      setAdmSecondFeeMode('structure');
                      setAdmSecondFee(String(fs2Total));
                    } else {
                      setAdmSecondFeeMode('manual');
                    }
                  }
                }}
                options={branches.map((br) => ({value: br.id, label: br.name}))}
              />
            </div>
            <div>
              <FieldLabel label={showSecondChild ? 'Class (Child 1)' : 'Class'} required />
              <PastelSelect
                ariaLabel="Class"
                disabled={!activeAdmBranch}
                placeholder={activeAdmBranch ? 'Select Class' : 'Select branch first'}
                value={admClassName}
                onChange={(nextCls) => {
                  setAdmFormError(null);
                  const cls = nextCls as ClassName;
                  const nextDivs = getDivisionsForClass(activeAdmBranch, cls);
                  const fs = findAssignedStructure(activeAdmBranch, cls);
                  const fsTotal = fs ? getStructureTotal(fs, activeHeadsList) : 0;
                  setAdmClassName(cls);
                  setAdmDivision(nextDivs[0] || '');
                  setAdmDiscount('0');
                  setAdmHeadDiscounts({});
                  if (fs) {
                    setAdmFeeMode('structure');
                    setAdmFee(String(fsTotal));
                  } else {
                    setAdmFeeMode('manual');
                  }
                }}
                options={
                  activeAdmBranch
                    ? getDistinctClasses(divisions, activeAdmBranch, CLASS_NAMES).map((cls) => ({
                        value: cls,
                        label: cls,
                      }))
                    : []
                }
              />
            </div>
            {showChild1Division && (
              <div>
                <FieldLabel label={showSecondChild ? 'Division (Child 1)' : 'Division'} required />
                <PastelSelect
                  ariaLabel="Division"
                  value={admDivision}
                  onChange={(v) => {
                    setAdmFormError(null);
                    setAdmDivision(v as DivisionName);
                  }}
                  options={availableAdmDivisions.map((d) => ({value: d, label: d}))}
                />
              </div>
            )}
          </div>

          {editingStudent && (
            <div className="max-w-xs">
              <FieldLabel label="Admission Status" />
              <PastelSelect
                ariaLabel="Admission Status"
                value={admStatus}
                onChange={(v) => setAdmStatus(v as 'Active' | 'Withdrawn')}
                options={[
                  {value: 'Active', label: 'Active'},
                  {value: 'Withdrawn', label: 'Withdrawn'},
                ]}
              />
            </div>
          )}
              </div>
            </section>

            {/* Section 03: Parent & Contact Details */}
            <section className="rounded-2xl border border-[#DDD6FE] overflow-hidden shadow-2xs">
              <div className="bg-[#F5F3FF] border-b border-[#DDD6FE] px-4 sm:px-5 py-3 flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-white text-[#6D28D9] shadow-2xs flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Parent &amp; Family Contact Details
                  </h3>
                  <p className="text-xs text-slate-600">
                    Primary parent contact, optional second parent details, and home address
                  </p>
                </div>
              </div>

              <div className="bg-[#FAF9FC] p-4 sm:p-5 space-y-4">

          <div className={showSecondParent ? 'rounded-xl border border-[#EFEBF5] bg-white p-3.5 space-y-3' : 'space-y-3'}>
            {showSecondParent && (
              <p className="text-[11px] font-bold text-slate-500">
                Parent 1 (Primary Contact)
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <FieldLabel label="Parent Name" required />
                <input
                  value={admParentName}
                  onChange={(e) => setAdmParentName(e.target.value)}
                  placeholder="Parent / Guardian name"
                  required
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel label="Relation (Father / Mother)" />
                <PastelSelect
                  ariaLabel="Parent 1 Relation"
                  value={admParentRelation}
                  onChange={(v) => setAdmParentRelation(v as 'Father' | 'Mother' | 'Guardian')}
                  options={[
                    {value: 'Father', label: 'Father'},
                    {value: 'Mother', label: 'Mother'},
                    {value: 'Guardian', label: 'Guardian'},
                  ]}
                />
              </div>
              <div>
                <FieldLabel label="Mobile Number" required />
                <input
                  value={admParentPhone}
                  onChange={(e) => setAdmParentPhone(e.target.value)}
                  placeholder="+91 98XXX XXXXX"
                  required
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel label="Parent Email" required />
                <input
                  type="email"
                  data-no-autocase="true"
                  required
                  value={admEmail}
                  onChange={(e) => setAdmEmail(e.target.value)}
                  placeholder="parent@example.com"
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel label="Occupation" />
                <input
                  value={admParentOccupation}
                  onChange={(e) => setAdmParentOccupation(e.target.value)}
                  placeholder="e.g. Engineer, Business, Doctor"
                  className={inputClassName}
                />
              </div>
            </div>
          </div>

          {!showSecondParent && (
            <button
              type="button"
              onClick={() => {
                setAdmSecondParentRelation(admParentRelation === 'Mother' ? 'Father' : 'Mother');
                setShowSecondParent(true);
              }}
              className="w-full h-9 rounded-xl border border-dashed border-[#C4B5FD] bg-white/70 hover:bg-white text-xs font-semibold text-[#6D28D9] hover:text-[#5B21B6] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add 2nd Parent Details (Optional)</span>
            </button>
          )}

          {showSecondParent && (
            <div className="rounded-xl border border-[#DDD6FE] bg-white/90 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-[#6D28D9]">
                  Parent 2 (Optional)
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowSecondParent(false);
                    setAdmSecondParentName('');
                    setAdmSecondParentPhone('');
                    setAdmSecondParentEmail('');
                    setAdmSecondParentOccupation('');
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-[#BE123C]"
                >
                  Remove
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <FieldLabel label="2nd Parent Name" />
                  <input
                    value={admSecondParentName}
                    onChange={(e) => setAdmSecondParentName(e.target.value)}
                    placeholder="Father / Mother / Guardian name"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Relation" />
                  <PastelSelect
                    ariaLabel="Parent 2 Relation"
                    value={admSecondParentRelation}
                    onChange={(v) => setAdmSecondParentRelation(v as 'Father' | 'Mother' | 'Guardian')}
                    options={[
                      {value: 'Mother', label: 'Mother'},
                      {value: 'Father', label: 'Father'},
                      {value: 'Guardian', label: 'Guardian'},
                    ]}
                  />
                </div>
                <div>
                  <FieldLabel label="Mobile Number" />
                  <input
                    value={admSecondParentPhone}
                    onChange={(e) => setAdmSecondParentPhone(e.target.value)}
                    placeholder="+91 98XXX XXXXX"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Email Address" />
                  <input
                    type="email"
                    data-no-autocase="true"
                    value={admSecondParentEmail}
                    onChange={(e) => setAdmSecondParentEmail(e.target.value)}
                    placeholder="second.parent@example.com"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Occupation" />
                  <input
                    value={admSecondParentOccupation}
                    onChange={(e) => setAdmSecondParentOccupation(e.target.value)}
                    placeholder="e.g. Teacher, Architect"
                    className={inputClassName}
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <FieldLabel label="Home Address" />
            <input
              value={admAddress}
              onChange={(e) => setAdmAddress(e.target.value)}
              placeholder="House / Flat, Area, City"
              className={inputClassName}
            />
          </div>
              </div>
            </section>

            {/* Section 04: Fee Details */}
            <section className="rounded-2xl border border-[#A7F3D0] overflow-hidden shadow-2xs">
              <div className="bg-[#ECFDF5] border-b border-[#A7F3D0] px-4 sm:px-5 py-3 flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-white text-[#047857] shadow-2xs flex items-center justify-center shrink-0">
                  <ReceiptIndianRupee className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Fee Structure &amp; Ledger Details
                  </h3>
                  <p className="text-xs text-slate-600">
                    Annual fee structure, discounts, and billing schedule
                  </p>
                </div>
              </div>

              <div className="bg-[#F8FCFA] p-4 sm:p-5 space-y-4">

          {renderChildFeeBlock({
            heading:
              !editingStudent && showSecondChild
                ? `Child 1 Fee (${admFirstName.trim() || 'Child 1'})`
                : undefined,
            classNameLabel: admClassName,
            structure: child1Structure,
            structureTotal: child1StructureTotal,
            feeMode: admFeeMode,
            onChangeFeeMode: setAdmFeeMode,
            feeValue: admFee,
            onChangeFeeValue: setAdmFee,
            headDiscounts: admHeadDiscounts,
            flatDiscount: Number(admDiscount) || 0,
            onOpenModifyFee: () => setModifyFeeTargetChild('child1'),
          })}

          {!editingStudent &&
            showSecondChild &&
            renderChildFeeBlock({
              heading: `Child 2 Fee (${admSecondFirstName.trim() || 'Child 2'})`,
              classNameLabel: admSecondChildClassName,
              structure: child2Structure,
              structureTotal: child2StructureTotal,
              feeMode: admSecondFeeMode,
              onChangeFeeMode: setAdmSecondFeeMode,
              feeValue: admSecondFee,
              onChangeFeeValue: setAdmSecondFee,
              headDiscounts: admSecondHeadDiscounts,
              flatDiscount: 0,
              onOpenModifyFee: () => setModifyFeeTargetChild('child2'),
            })}

          {editingStudent && (
            <div className="max-w-xs">
              <FieldLabel label="Fee Due Date" />
              <input
                type="date"
                value={admDueDate}
                onChange={(e) => setAdmDueDate(e.target.value)}
                className={inputClassName}
              />
            </div>
          )}
              </div>
            </section>
          </div>

          {admFormError && (
            <div className="mx-5 sm:mx-8 mb-4 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-2.5 text-xs font-medium text-[#BE123C]">
              {admFormError}
            </div>
          )}

          {/* Official Form Footer Bar */}
          <div className="bg-[#FAF9FC] border-t border-[#EFEBF5] px-5 sm:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Fields marked <span className="text-[#BE123C] font-bold">*</span> are mandatory ·{' '}
              <strong className="text-slate-700">
                {!editingStudent && showSecondChild ? '2 Students (Sibling Enrollment)' : '1 Student Enrollment'}
              </strong>
            </p>
            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setConvertingEnquiry(null);
                  setEditingStudent(null);
                  closeEnquiryDetail();
                }}
                className={secondaryButtonClassName}
              >
                Cancel
              </button>
              <button type="submit" className={primaryButtonClassName}>
                {editingStudent ? 'Save Admission Changes' : 'Confirm & Submit Admission'}
              </button>
            </div>
          </div>
        </form>

        {modifyFeeTargetChild && (
          <StudentFeeModifyModal
            open={Boolean(modifyFeeTargetChild)}
            onClose={() => setModifyFeeTargetChild(null)}
            subtitle={`${
              (modifyFeeTargetChild === 'child2'
                ? joinFullName(admSecondFirstName, admSecondMiddleName, admSecondSurname)
                : joinFullName(admFirstName, admMiddleName, admSurname)) || 'New Admission'
            } · ${getBranchName(activeAdmBranch)} · ${
              modifyFeeTargetChild === 'child2' ? admSecondChildClassName : activeAdmClass
            }`}
            branchId={activeAdmBranch}
            branchName={getBranchName(activeAdmBranch)}
            className={
              modifyFeeTargetChild === 'child2' ? admSecondChildClassName : activeAdmClass
            }
            feeStructureId={
              modifyFeeTargetChild === 'child2' ? child2Structure?.id : child1Structure?.id
            }
            paidAmount={
              modifyFeeTargetChild === 'child1' && editingStudent ? editingStudent.paidAmount : 0
            }
            fallbackAnnualFee={
              Number(modifyFeeTargetChild === 'child2' ? admSecondFee : admFee) || 0
            }
            initialHeadDiscounts={
              modifyFeeTargetChild === 'child2' ? admSecondHeadDiscounts : admHeadDiscounts
            }
            initialFlatDiscount={
              modifyFeeTargetChild === 'child2' ? 0 : Number(admDiscount) || 0
            }
            feeHeads={feeHeads}
            feeStructures={feeStructures}
            submitLabel="Apply Fee Changes"
            onSave={(result) => {
              if (modifyFeeTargetChild === 'child2') {
                setAdmSecondFeeMode(result.feeMode === 'structure' ? 'structure' : 'manual');
                setAdmSecondFee(String(result.annualFee));
                setAdmSecondHeadDiscounts(result.feeHeadDiscounts || {});
              } else {
                setAdmFeeMode(result.feeMode === 'structure' ? 'structure' : 'manual');
                setAdmFee(String(result.annualFee));
                setAdmDiscount(String(result.discountAmount));
                setAdmHeadDiscounts(result.feeHeadDiscounts || {});
              }
              setModifyFeeTargetChild(null);
            }}
          />
        )}
      </div>
    );
  }

  // ==========================================================
  // FULL-PAGE ENQUIRY QR GENERATOR (#/admissions/enquiry/qr)
  // ==========================================================
  if (isEnqQrRoute) {
    return <EnquiryQrPageView onBack={closeEnquiryDetail} />;
  }

  // ==========================================================
  // FULL-PAGE NEW ENQUIRY FORM (#/admissions/enquiry/new)
  // ==========================================================
  if (isEnqFormRoute) {
    const activeEnqBranch = role === 'branch_head' ? branchHeadBranchId : branchId;
    const enqMastheadBranchName = activeEnqBranch ? getBranchName(activeEnqBranch) : '';

    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Enquiry Form"
          title="New Student Enquiry"
          subtitle="Record child, parent, and follow-up details for an admission enquiry"
          actions={
            <button
              type="button"
              onClick={closeEnquiryDetail}
              className={secondaryButtonClassName}
            >
              <ArrowLeft className="w-4 h-4 text-slate-600" />
              <span>Back to Enquiries</span>
            </button>
          }
        />

        <form
          onSubmit={handleSaveEnquiry}
          className="w-full rounded-3xl border border-[#C4B5FD] admission-form-surface shadow-[0_18px_46px_rgba(30,27,75,0.12)] overflow-hidden"
        >
          <div className="h-[5px] w-full pastel-ribbon" />

          {/* Enquiry Form Masthead */}
          <div className="px-5 sm:px-8 py-5 border-b border-[#E5E0EE] bg-gradient-to-r from-[#FFF0F3] via-[#FAF7FF] to-[#EEF4FF] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold tracking-wide text-[#BE123C]">
                <MessageSquareText className="w-3.5 h-3.5" />
                <span>Sanskar Preschool · Admission Enquiry</span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                Admission Enquiry Form
              </h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                {enqMastheadBranchName && (
                  <>
                    <span>
                      Branch: <strong className="text-slate-900">{enqMastheadBranchName}</strong>
                    </span>
                    <span className="text-slate-300">•</span>
                  </>
                )}
                <span>
                  Enquiry Date: <strong className="text-slate-900">{formatShortDate(TODAY_ISO)}</strong>
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#EAE6F0] bg-white px-4 py-2.5 flex items-center justify-center shrink-0 shadow-2xs">
              <img
                src="/logo.jpg"
                alt="Sanskar Pre-school and Daycare"
                className="h-12 sm:h-14 w-auto object-contain"
              />
            </div>
          </div>

          <div className="p-5 sm:p-8 space-y-5">
            {/* Child Details */}
            <section className="rounded-2xl border border-[#FECDD6] overflow-hidden shadow-2xs">
              <div className="bg-[#FFF1F3] border-b border-[#FECDD6] px-4 sm:px-5 py-3 flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-white text-[#BE123C] shadow-2xs flex items-center justify-center shrink-0">
                  <Baby className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Child &amp; Class Details</h3>
                  <p className="text-xs text-slate-600">
                    Child name, date of birth, target class, and branch campus
                  </p>
                </div>
              </div>

              <div className="bg-[#FCFBFE] p-4 sm:p-5 space-y-4">
                <div
                  className={
                    showSecondEnqChild
                      ? 'rounded-xl border border-[#EFEBF5] bg-white p-3.5 space-y-3'
                      : 'space-y-4'
                  }
                >
                  {showSecondEnqChild && (
                    <p className="text-[11px] font-bold text-slate-500">
                      Child 1 (Primary Applicant)
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <FieldLabel label="Name" required />
                      <input
                        value={childFirstName}
                        onChange={(e) => setChildFirstName(e.target.value)}
                        placeholder="First name"
                        required
                        className={inputClassName}
                      />
                    </div>
                    <div>
                      <FieldLabel label="Middle Name" />
                      <input
                        value={childMiddleName}
                        onChange={(e) => setChildMiddleName(e.target.value)}
                        placeholder="Middle name"
                        className={inputClassName}
                      />
                    </div>
                    <div>
                      <FieldLabel label="Surname" required />
                      <input
                        value={childSurname}
                        onChange={(e) => setChildSurname(e.target.value)}
                        placeholder="Surname"
                        required
                        className={inputClassName}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <FieldLabel label="Date of Birth" required />
                      <input
                        type="date"
                        value={dob}
                        onChange={(e) => setDob(e.target.value)}
                        required
                        className={inputClassName}
                      />
                    </div>
                    <div>
                      <FieldLabel
                        label={showSecondEnqChild ? 'Class (Child 1)' : 'Class Looking For'}
                        required
                      />
                      <PastelSelect
                        ariaLabel="Class Looking For"
                        value={targetClass}
                        onChange={(v) => setTargetClass(v as ClassName)}
                        options={getDistinctClasses(
                          divisions,
                          activeEnqBranch,
                          CLASS_NAMES,
                        ).map((cls) => ({value: cls, label: cls}))}
                      />
                    </div>
                    <div>
                      <FieldLabel label="Branch" required />
                      <PastelSelect
                        ariaLabel="Branch"
                        disabled={role === 'branch_head'}
                        value={activeEnqBranch}
                        onChange={setBranchId}
                        options={branches.map((br) => ({value: br.id, label: br.name}))}
                      />
                    </div>
                  </div>
                </div>

                {!showSecondEnqChild && (
                  <button
                    type="button"
                    onClick={() => {
                      setEnqSecondFirstName('');
                      setEnqSecondMiddleName('');
                      setEnqSecondSurname(childSurname);
                      setEnqSecondDob(dob);
                      setEnqSecondTargetClass(targetClass);
                      setShowSecondEnqChild(true);
                    }}
                    className="w-full h-9 rounded-xl border border-dashed border-[#FDA4AF] bg-white/75 hover:bg-white text-xs font-semibold text-[#BE123C] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add 2nd Child Details (Optional)</span>
                  </button>
                )}

                {showSecondEnqChild && (
                  <div className="rounded-xl border border-[#FECDD6] bg-white/90 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold text-[#BE123C]">
                        Child 2 (Optional Sibling / Twin)
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowSecondEnqChild(false);
                          setEnqSecondFirstName('');
                          setEnqSecondMiddleName('');
                          setEnqSecondSurname('');
                        }}
                        className="text-xs font-semibold text-slate-500 hover:text-[#BE123C] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <FieldLabel label="Name" required />
                        <input
                          value={enqSecondFirstName}
                          onChange={(e) => setEnqSecondFirstName(e.target.value)}
                          placeholder="First name"
                          required
                          className={inputClassName}
                        />
                      </div>
                      <div>
                        <FieldLabel label="Middle Name" />
                        <input
                          value={enqSecondMiddleName}
                          onChange={(e) => setEnqSecondMiddleName(e.target.value)}
                          placeholder="Middle name"
                          className={inputClassName}
                        />
                      </div>
                      <div>
                        <FieldLabel label="Surname" required />
                        <input
                          value={enqSecondSurname}
                          onChange={(e) => setEnqSecondSurname(e.target.value)}
                          placeholder="Surname"
                          required
                          className={inputClassName}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <FieldLabel label="Date of Birth" required />
                        <input
                          type="date"
                          value={enqSecondDob}
                          onChange={(e) => setEnqSecondDob(e.target.value)}
                          required
                          className={inputClassName}
                        />
                      </div>
                      <div>
                        <FieldLabel label="Class (2nd Child)" required />
                        <PastelSelect
                          ariaLabel="2nd Child Class"
                          value={enqSecondTargetClass}
                          onChange={(v) => setEnqSecondTargetClass(v as ClassName)}
                          options={getDistinctClasses(
                            divisions,
                            activeEnqBranch,
                            CLASS_NAMES,
                          ).map((cls) => ({value: cls, label: cls}))}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Parent Details */}
            <section className="rounded-2xl border border-[#DDD6FE] overflow-hidden shadow-2xs">
              <div className="bg-[#F5F3FF] border-b border-[#DDD6FE] px-4 sm:px-5 py-3 flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-white text-[#6D28D9] shadow-2xs flex items-center justify-center shrink-0">
                  <Phone className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Parent Details</h3>
                  <p className="text-xs text-slate-600">
                    Parent contact information and occupation
                  </p>
                </div>
              </div>

              <div className="bg-[#FAF9FC] p-4 sm:p-5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <FieldLabel label="Parent Name" required />
                    <input
                      value={parentName}
                      onChange={(e) => setParentName(e.target.value)}
                      placeholder="Parent / Guardian name"
                      required
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Parent Phone" required />
                    <input
                      value={parentPhone}
                      onChange={(e) => setParentPhone(e.target.value)}
                      placeholder="+91 98XXX XXXXX"
                      required
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Occupation" />
                    <input
                      value={parentOccupation}
                      onChange={(e) => setParentOccupation(e.target.value)}
                      placeholder="e.g. Engineer, Business"
                      className={inputClassName}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Follow-up & Source Details */}
            <section className="rounded-2xl border border-[#BFDBFE] overflow-hidden shadow-2xs">
              <div className="bg-[#EFF6FF] border-b border-[#BFDBFE] px-4 sm:px-5 py-3 flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-white text-[#1D4ED8] shadow-2xs flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Source &amp; Follow-Up</h3>
                  <p className="text-xs text-slate-600">
                    Lead source, next follow-up date, and enquiry notes
                  </p>
                </div>
              </div>

              <div className="bg-[#F8FAFC] p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel label="How Did They Hear About Us?" />
                    <PastelSelect
                      ariaLabel="How Did They Hear About Us?"
                      value={source}
                      onChange={(v) => setSource(v as EnquirySource)}
                      options={SOURCES.map((s) => ({value: s, label: s}))}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Next Follow-Up Date" />
                    <input
                      type="date"
                      value={followUpDate}
                      onChange={(e) => setFollowUpDate(e.target.value)}
                      className={inputClassName}
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel label="Notes" />
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Preferred timing, daycare needs, bus transport request..."
                    className="w-full rounded-lg border border-[#E5E0EE] bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-[#FB7185] focus:ring-4 focus:ring-[#FFE4E8]/70"
                  />
                </div>
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[#EFEBF5]">
              <button
                type="button"
                onClick={closeEnquiryDetail}
                className={secondaryButtonClassName}
              >
                Cancel
              </button>
              <button type="submit" className={primaryButtonClassName}>
                <CheckCircle2 className="w-4 h-4" />
                <span>Save Enquiry</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  // ==========================================================
  // DETAIL PAGE: ENQUIRY TRACKING, FOLLOW-UP & TIMELINE
  // ==========================================================
  if (activeEnquiryId) {
    if (!selectedEnquiry) {
      return (
        <div className="space-y-5">
          <PageHeader
            eyebrow="Enquiry Details"
            title="Enquiry Not Found"
            actions={
              <button
                type="button"
                onClick={closeEnquiryDetail}
                className={secondaryButtonClassName}
              >
                <ArrowLeft className="w-4 h-4 text-slate-600" />
                <span>Back to Enquiries</span>
              </button>
            }
          />
          <EmptyState
            title="This enquiry could not be found"
            description="It may have been removed or belongs to another branch."
          />
        </div>
      );
    }

    const activeStepIdx = TRACK_STEPS.indexOf(selectedEnquiry.status);
    const isLost = selectedEnquiry.status === 'Lost';
    const isConverted = selectedEnquiry.status === 'Converted';

    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Enquiry Tracking & Follow-Ups"
          title={selectedEnquiry.childName}
          subtitle={`Applying for ${selectedEnquiry.targetClass} · ${getBranchName(selectedEnquiry.branchId)} · Source: ${selectedEnquiry.source}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={closeEnquiryDetail}
                className={secondaryButtonClassName}
              >
                <ArrowLeft className="w-4 h-4 text-slate-600" />
                <span>Back to Enquiries</span>
              </button>
              {!isConverted ? (
                <button
                  type="button"
                  onClick={() => openConvertModal(selectedEnquiry)}
                  className={primaryButtonClassName}
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Convert to Admission</span>
                </button>
              ) : (
                <span className="min-h-[38px] inline-flex items-center gap-1.5 text-xs font-bold text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl px-4 py-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Admission Converted</span>
                </span>
              )}
              <button
                type="button"
                onClick={async () => {
                  if (window.confirm(`Delete enquiry for "${selectedEnquiry.childName}"?`)) {
                    await deleteEnquiry(selectedEnquiry.id);
                    closeEnquiryDetail();
                  }
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
            </div>
          }
        />

        {/* Profile & Conversion Progress Track Card */}
        <div className="luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#C4B5FD] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EFEBF5] pb-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-12 h-12 rounded-2xl border flex items-center justify-center text-sm font-bold shrink-0 ${getPastelAvatarClass(
                  selectedEnquiry.childName,
                )}`}
              >
                {getInitials(selectedEnquiry.childName)}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    {selectedEnquiry.parentName}
                  </h2>
                  <StatusLabel
                    label={selectedEnquiry.status}
                    tone={getToneForStatus(selectedEnquiry.status)}
                  />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                  <a
                    href={`tel:${selectedEnquiry.parentPhone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{selectedEnquiry.parentPhone}</span>
                  </a>
                  {selectedEnquiry.parentOccupation && (
                    <>
                      <span>·</span>
                      <span>Occupation: {selectedEnquiry.parentOccupation}</span>
                    </>
                  )}
                  <span>·</span>
                  <span>DOB: {formatShortDate(selectedEnquiry.dob)}</span>
                  <span>·</span>
                  <span>
                    Next Follow-Up:{' '}
                    <strong className="text-slate-800">
                      {isConverted || isLost
                        ? 'Closed'
                        : formatShortDate(selectedEnquiry.followUpDate)}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-500 bg-[#FAF8FF] border border-[#EFEBF5] rounded-2xl px-3.5 py-2 shrink-0">
              <span className="font-bold text-slate-800">{timelineEntries.length}</span>{' '}
              timeline update{timelineEntries.length === 1 ? '' : 's'} logged
            </div>
          </div>

          {/* Stage Track till Conversion */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-[11px] font-bold text-slate-400">
                Admission Conversion Track
              </p>
              {!isLost && (
                <span className="text-[11px] font-medium text-slate-500">
                  Step {Math.max(activeStepIdx + 1, 1)} of {TRACK_STEPS.length}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {TRACK_STEPS.map((step, idx) => {
                const completed = !isLost && activeStepIdx >= idx;
                const isCurrent = !isLost && activeStepIdx === idx;
                return (
                  <div
                    key={step}
                    className={`rounded-2xl border px-3.5 py-2.5 flex items-center gap-2.5 transition-all ${
                      isCurrent
                        ? 'bg-[#FAF8FF] border-[#C4B5FD] text-slate-900'
                        : completed
                          ? 'bg-white border-[#D1FAE5] text-slate-700'
                          : 'bg-[#FAF9FC]/70 border-[#EFEBF5] text-slate-400'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                        isCurrent
                          ? 'bg-[#6D28D9] text-white'
                          : completed
                            ? 'bg-[#D1FAE5] text-[#047857]'
                            : 'bg-white text-slate-400 border border-[#E5E0EE]'
                      }`}
                    >
                      {completed && !isCurrent ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{step}</p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {isCurrent ? 'Current Stage' : completed ? 'Completed' : 'Upcoming'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
            {isLost && (
              <div className="mt-3 rounded-2xl bg-[#FFF8F9] border border-[#FECDD6] px-4 py-2.5 flex items-center gap-2 text-xs font-medium text-[#9F1239]">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>
                  Marked as <strong>Lost / Not Joined</strong>. You can log a new follow-up below anytime to reopen this enquiry.
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Update Follow-Up & Parent Decision Form */}
          <form
            onSubmit={handleLogFollowUp}
            className="lg:col-span-5 luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#FDA4AF] space-y-4"
          >
            <div className="flex items-center gap-2.5 border-b border-[#EFEBF5] pb-3">
              <span className="w-8 h-8 rounded-xl bg-[#FFE4E8] text-[#BE123C] flex items-center justify-center">
                <PhoneCall className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Log Follow-Up Update</h3>
                <p className="text-xs text-slate-500">
                  Record call status, parent decision, reason &amp; date
                </p>
              </div>
            </div>

            {isConverted ? (
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 space-y-2 text-xs text-[#065F46]">
                <p className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Enquiry Converted to Student Admission
                </p>
                <p>
                  This enquiry has completed its track and been converted into an active student record. View the full history in the timeline.
                </p>
              </div>
            ) : (
              <>
                {/* Call Done Toggle */}
                <div>
                  <FieldLabel label="Call / Contact Status" required />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFuCallDone(true)}
                      className={`min-h-[40px] px-3 py-2 rounded-2xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                        fuCallDone
                          ? 'bg-[#D1FAE5] border-[#6EE7B7] text-[#047857] shadow-2xs'
                          : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600 hover:bg-white'
                      }`}
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Call Done</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFuCallDone(false);
                        if (!fuReason) {
                          setFuReason('Parent unreachable / call not answered');
                          setFuReasonSelect('Parent unreachable / call not answered');
                        }
                      }}
                      className={`min-h-[40px] px-3 py-2 rounded-2xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                        !fuCallDone
                          ? 'bg-[#FEF0C7] border-[#FDE047] text-[#92400E] shadow-2xs'
                          : 'bg-[#FAF9FC] border-[#E5E0EE] text-slate-600 hover:bg-white'
                      }`}
                    >
                      <PhoneOff className="w-3.5 h-3.5" />
                      <span>Not Answered</span>
                    </button>
                  </div>
                </div>

                {/* Dates */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel label="Follow-Up Date" required />
                    <input
                      type="date"
                      required
                      value={fuDate}
                      onChange={(e) => setFuDate(e.target.value)}
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Next Follow-Up Date" />
                    <input
                      type="date"
                      disabled={fuStage === 'Converted' || fuStage === 'Lost'}
                      value={fuStage === 'Converted' || fuStage === 'Lost' ? '' : fuNextDate}
                      onChange={(e) => setFuNextDate(e.target.value)}
                      className={inputClassName}
                    />
                  </div>
                </div>

                {/* Parent Decision & Stage */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel label="Parent Decision" required />
                    <PastelSelect
                      ariaLabel="Parent Decision"
                      value={fuDecision}
                      onChange={(v) => handleDecisionChange(v as EnquiryParentDecision)}
                      options={PARENT_DECISIONS.map((d) => ({value: d, label: d}))}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Updated Stage" required />
                    <PastelSelect
                      ariaLabel="Updated Stage"
                      value={fuStage}
                      onChange={(v) => setFuStage(v as EnquiryStatus)}
                      options={PIPELINE_STATUSES.map((s) => ({value: s, label: s}))}
                    />
                  </div>
                </div>

                {/* Pre-generated Common Reasons Dropdown + Manual Input */}
                <div className="space-y-2.5">
                  <div>
                    <FieldLabel label="Common Reason" required />
                    <PastelSelect
                      ariaLabel="Common Reason"
                      value={fuReasonSelect}
                      onChange={(val) => {
                        setFuReasonSelect(val);
                        if (val === '__custom__') {
                          if (COMMON_REASONS.includes(fuReason)) {
                            setFuReason('');
                          }
                        } else {
                          setFuReason(val);
                        }
                      }}
                      options={[
                        {value: '', label: 'Select a common reason...'},
                        ...COMMON_REASONS.map((reason) => ({value: reason, label: reason})),
                        {value: '__custom__', label: 'Other (Type manually)'},
                      ]}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Manual Reason / Details" />
                    <input
                      value={fuReason}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFuReason(val);
                        setFuReasonSelect(
                          COMMON_REASONS.includes(val) ? val : val ? '__custom__' : '',
                        );
                      }}
                      placeholder="Or type a custom reason manually..."
                      className={inputClassName}
                    />
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <FieldLabel label="Conversation / Parent Notes" />
                  <textarea
                    rows={3}
                    value={fuNotes}
                    onChange={(e) => setFuNotes(e.target.value)}
                    placeholder="Write parent feedback, requested shift, fee discussion, or next steps..."
                    className="w-full rounded-lg border border-[#E5E0EE] bg-[#FCFBFE] px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FB7185] focus:ring-4 focus:ring-[#FFE4E8]/70"
                  />
                </div>

                {fuStage === 'Converted' && (
                  <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3 text-xs text-[#065F46] flex flex-col gap-2">
                    <p className="font-medium">
                      To enroll <strong>{selectedEnquiry.childName}</strong> as a student and generate an Admission No, click <strong>Convert to Admission</strong>:
                    </p>
                    <button
                      type="button"
                      onClick={() => openConvertModal(selectedEnquiry)}
                      className={primaryButtonClassName}
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>Open Admission Form</span>
                    </button>
                  </div>
                )}

                <div className="pt-1 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingFollowUp}
                    className={`${primaryButtonClassName} w-full sm:w-auto`}
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{savingFollowUp ? 'Saving Update...' : 'Save Follow-Up Update'}</span>
                  </button>
                </div>
              </>
            )}
          </form>

          {/* Right Column: Follow-Up Timeline */}
          <div className="lg:col-span-7 luxury-card rounded-3xl p-5 border-t-[3px] border-t-[#86EFAC] space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#EFEBF5] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[#D1FAE5] text-[#047857] flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Follow-Up Timeline</h3>
                  <p className="text-xs text-slate-500">
                    Dated history of every call, parent decision, and stage change
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-slate-500">
                Latest first
              </span>
            </div>

            {timelineEntries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E5E0EE] bg-[#FAF9FC] p-6 text-center text-xs text-slate-500">
                No follow-up updates logged yet. Use the form on the left to record a call or visit.
              </div>
            ) : (
            <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[#EFEBF5]">
              {timelineEntries.map((item, idx) => {
                const isLatest = idx === 0;
                const canDeleteEntry = !item.id.startsWith('fu-fallback-');
                return (
                  <div key={item.id} className="relative">
                    {/* Timeline Node Dot */}
                    <span
                      className={`absolute -left-6 top-3 w-6 h-6 rounded-full border-2 border-white flex items-center justify-center shadow-2xs ${
                        item.statusAfter === 'Converted'
                          ? 'bg-[#D1FAE5] text-[#047857]'
                          : item.statusAfter === 'Lost'
                            ? 'bg-[#FFE4E8] text-[#BE123C]'
                            : item.callDone
                              ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                              : 'bg-[#FEF0C7] text-[#B45309]'
                      }`}
                    >
                      {item.statusAfter === 'Converted' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : item.callDone ? (
                        <PhoneCall className="w-3 h-3" />
                      ) : (
                        <PhoneOff className="w-3 h-3" />
                      )}
                    </span>

                    <div
                      className={`rounded-2xl border p-4 space-y-2.5 ${
                        isLatest
                          ? 'bg-[#FAF8FF]/70 border-[#DDD6FE]'
                          : 'bg-white border-[#EFEBF5]'
                      }`}
                    >
                      {/* Date + Call Status + Stage Badge + Delete */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                            <Calendar className="w-3.5 h-3.5 text-[#6D28D9]" />
                            {formatShortDate(item.date)}
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                item.callDone ? 'bg-emerald-500' : 'bg-amber-400'
                              }`}
                            />
                            {item.callDone ? 'Call Done' : 'Not Answered'} ·{' '}
                            <strong className="text-slate-900">{item.parentDecision}</strong>
                          </span>
                        </div>
                        <div className="inline-flex items-center gap-2">
                          <StatusLabel
                            label={item.statusAfter}
                            tone={getToneForStatus(item.statusAfter)}
                          />
                          {canDeleteEntry && (
                            <button
                              type="button"
                              disabled={deletingFollowUpId === item.id}
                              onClick={() => handleDeleteFollowUp(item.id)}
                              aria-label="Delete follow-up update"
                              className="h-7 w-7 rounded-xl border border-[#EFEBF5] bg-white text-slate-400 hover:border-[#FECDD6] hover:bg-[#FFF1F3] hover:text-[#BE123C] inline-flex items-center justify-center transition-colors disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Selected / Manual Reason */}
                      <div className="text-xs font-semibold text-slate-800">
                        Reason: <span className="font-medium text-slate-700">{item.reason}</span>
                      </div>

                      {/* Conversation Notes */}
                      {item.notes && (
                        <p className="text-xs text-slate-600 bg-white/90 border border-[#EFEBF5] rounded-xl px-3 py-2 leading-relaxed flex items-start gap-2">
                          <MessageSquareText className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span>{item.notes}</span>
                        </p>
                      )}

                      {/* Footer Meta */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                        <span>Updated by: <strong className="text-slate-700">{item.loggedBy || 'Admissions Desk'}</strong></span>
                        {item.nextFollowUpDate && (
                          <span>
                            Next follow-up planned:{' '}
                            <strong className="text-[#C2410C]">
                              {formatShortDate(item.nextFollowUpDate)}
                            </strong>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================
  // LIST VIEW: SEPARATE ENQUIRIES & ADMISSIONS SECTIONS
  // ==========================================================
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={activeTab === 'enquiries' ? 'Lead Tracking' : 'Enrolled Records'}
        title="Enquiries & Admissions"
        subtitle={
          activeTab === 'enquiries'
            ? 'Parent enquiries, follow-ups, and campus visit records'
            : 'Admitted students, class placements, and fee overview'
        }
        actions={
          activeTab === 'enquiries' ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openEnquiryDetail('enq-qr')}
                className={secondaryButtonClassName}
              >
                <QrCode className="w-4 h-4 text-[#6D28D9]" />
                <span>Enquiry QR</span>
              </button>
              <button
                type="button"
                onClick={openNewEnquiryPage}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                <span>Add Enquiry</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={openDirectAdmissionModal}
              className={primaryButtonClassName}
            >
              <Plus className="w-4 h-4" />
              <span>New Admission</span>
            </button>
          )
        }
      />

      {/* Separate Menu Bar: Enquiries vs Admissions */}
      <TabMenuBar
        className="mb-5"
        activeKey={activeTab}
        onChange={setActiveTab}
        tabs={[
          {
            key: 'enquiries',
            label: 'Enquiries',
            count: enquiryPipeline.length,
            icon: MessageSquareText,
            activeTone: 'sky',
          },
          {
            key: 'admissions',
            label: 'Admissions',
            count: branchScopedAdmissions.length,
            icon: GraduationCap,
            activeTone: 'emerald',
          },
        ]}
      />

      {activeTab === 'enquiries' ? (
        <>
          {/* Enquiries Summary KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiCard
              tone="rose"
              icon={MessageSquareText}
              label="Open Enquiries"
              value={summaryStats.openCount}
              subtitle={`${enquiryPipeline.length} active or lost`}
              compact
            />
            <KpiCard
              tone="sky"
              icon={Calendar}
              label="Campus Visits"
              value={summaryStats.tourCount}
              subtitle="Scheduled school tours"
              compact
            />
            <KpiCard
              tone="amber"
              icon={Clock}
              label="Follow-Ups Due"
              value={summaryStats.dueFollowUpCount}
              subtitle="Due today or earlier"
              compact
            />
            <KpiCard
              tone="emerald"
              icon={CheckCircle2}
              label="Converted"
              value={summaryStats.convertedCount}
              subtitle="Moved to Admissions tab"
              compact
            />
          </div>

          {/* Enquiries Search & Filter Bar */}
          <div className="luxury-card rounded-3xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="relative md:col-span-6">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search child, parent, phone, class..."
                className={`${inputClassName} pl-10`}
              />
            </div>

            <div className="md:col-span-3">
              <PastelSelect
                value={statusFilter}
                onChange={(val) => setStatusFilter(val as 'ALL' | EnquiryStatus)}
                ariaLabel="Filter by stage"
                options={[
                  {value: 'ALL', label: `All Stages (${enquiryPipeline.length})`},
                  ...countsByStatus.map(({status, count}) => ({
                    value: status,
                    label: `${status} (${count})`,
                  })),
                ]}
              />
            </div>

            <div className="md:col-span-3">
              <PastelSelect
                value={sourceFilter}
                onChange={(val) => setSourceFilter(val as 'ALL' | EnquirySource)}
                ariaLabel="Filter by source"
                options={[
                  {value: 'ALL', label: 'All Sources'},
                  ...SOURCES.map((src) => ({value: src, label: src})),
                ]}
              />
            </div>
          </div>

          {/* Enquiries Table / Mobile List */}
          {scopedEnquiries.length === 0 ? (
            <EmptyState
              title="No enquiries found"
              description="Add a new parent enquiry or adjust your search or filter selections above."
            />
          ) : (
            <>
              <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                      <th className="py-3.5 px-6">Child</th>
                      <th className="py-3.5 px-5">Parent</th>
                      <th className="py-3.5 px-5">Follow-Up</th>
                      <th className="py-3.5 px-5">Stage</th>
                      <th className="py-3.5 px-6 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2EEF7] text-sm">
                    {scopedEnquiries.map((enq) => {
                      const history = enq.followUps || [];
                      const latest = history[history.length - 1];
                      const isClosed = enq.status === 'Lost';
                      const isDue = !isClosed && Boolean(enq.followUpDate) && enq.followUpDate <= TODAY_ISO;
                      return (
                        <tr
                          key={enq.id}
                          onClick={() => openEnquiryDetail(enq.id)}
                          className="cursor-pointer hover:bg-[#FAF8FF]/70 transition-colors"
                        >
                          <td className="py-4 px-6">
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div
                                className={`w-9 h-9 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${getPastelAvatarClass(
                                  enq.childName,
                                )}`}
                              >
                                {getInitials(enq.childName)}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 truncate">{enq.childName}</p>
                                <p className="text-xs text-slate-500 truncate">
                                  {enq.targetClass} · {getBranchName(enq.branchId)}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-4 px-5">
                            <p className="font-medium text-slate-800">{enq.parentName}</p>
                            <p className="text-xs text-slate-500">
                              <PhoneLink phone={enq.parentPhone} />
                            </p>
                          </td>

                          <td className="py-4 px-5">
                            <p
                              className={`text-sm font-medium ${
                                isDue ? 'text-[#B45309]' : 'text-slate-800'
                              }`}
                            >
                              {isClosed ? 'Closed' : formatShortDate(enq.followUpDate)}
                            </p>
                            <p className="text-xs text-slate-500 truncate max-w-[190px]">
                              {latest ? latest.parentDecision : `${enq.source} enquiry`}
                            </p>
                          </td>

                          <td className="py-4 px-5">
                            <StatusLabel label={enq.status} tone={getToneForStatus(enq.status)} />
                          </td>

                          <td
                            className="py-4 px-6 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openEnquiryDetail(enq.id)}
                                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-1.5 text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] transition-colors"
                              >
                                <span>View Track</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm(`Delete enquiry for "${enq.childName}"?`)) {
                                    deleteEnquiry(enq.id);
                                  }
                                }}
                                aria-label={`Delete ${enq.childName}`}
                                className="min-h-[36px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#EFEBF5] bg-white text-slate-400 hover:border-[#FECDD6] hover:bg-[#FFF1F3] hover:text-[#BE123C] transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </div>

              {/* Mobile Enquiries Cards */}
              <div className="md:hidden space-y-3">
                {scopedEnquiries.map((enq) => {
                  const history = enq.followUps || [];
                  const latest = history[history.length - 1];
                  const isClosed = enq.status === 'Lost';
                  return (
                    <div
                      key={enq.id}
                      onClick={() => openEnquiryDetail(enq.id)}
                      className="luxury-card luxury-card-hover rounded-3xl p-4 space-y-2.5 cursor-pointer border-t-[3px] border-t-[#DDD6FE]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${getPastelAvatarClass(
                              enq.childName,
                            )}`}
                          >
                            {getInitials(enq.childName)}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">{enq.childName}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {enq.targetClass} · {getBranchName(enq.branchId)}
                            </p>
                          </div>
                        </div>
                        <StatusLabel label={enq.status} tone={getToneForStatus(enq.status)} />
                      </div>

                      <div className="text-xs text-slate-600 space-y-1">
                        <p>
                          <strong className="text-slate-800">{enq.parentName}</strong> ·{' '}
                          <PhoneLink phone={enq.parentPhone} />
                        </p>
                        <p>
                          {isClosed
                            ? 'Enquiry Closed'
                            : `Next Follow-Up: ${formatShortDate(enq.followUpDate)}`}
                          {latest ? ` · ${latest.parentDecision}` : ` · ${enq.source}`}
                        </p>
                      </div>

                      <div
                        className="flex items-center gap-2 pt-2 border-t border-[#F4F0F9]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openEnquiryDetail(enq.id)}
                          className={`${secondaryButtonClassName} flex-1`}
                        >
                          <Eye className="w-4 h-4 text-[#6D28D9]" />
                          <span>View Track &amp; Admit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete enquiry for "${enq.childName}"?`)) {
                              deleteEnquiry(enq.id);
                            }
                          }}
                          aria-label={`Delete ${enq.childName}`}
                          className="min-h-[38px] px-3 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      ) : (
        <>
          {/* Admissions Summary KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiCard
              tone="lavender"
              icon={GraduationCap}
              label="Total Admissions"
              value={summaryStats.totalAdmissions}
              subtitle="Enrolled records"
              compact
            />
            <KpiCard
              tone="emerald"
              icon={UserCheck}
              label="Active Students"
              value={summaryStats.activeAdmissions}
              subtitle="Currently attending"
              compact
            />
            <KpiCard
              tone="sky"
              icon={Sparkles}
              label="From Enquiries"
              value={summaryStats.fromEnquiriesCount}
              subtitle="Converted from leads"
              compact
            />
            <KpiCard
              tone="amber"
              icon={ReceiptIndianRupee}
              label="Pending Fees"
              value={summaryStats.pendingAdmCount}
              subtitle="Students with fee balance"
              compact
            />
          </div>

          {/* Admissions Search & Filter Bar */}
          <div className="luxury-card rounded-3xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="relative md:col-span-6">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={admSearch}
                onChange={(e) => setAdmSearch(e.target.value)}
                placeholder="Search student, admission no., parent, phone..."
                className={`${inputClassName} pl-10`}
              />
            </div>

            <div className="md:col-span-3">
              <PastelSelect
                value={admClassFilter}
                onChange={setAdmClassFilter}
                ariaLabel="Filter by class"
                options={[
                  {value: 'ALL', label: 'All Classes'},
                  ...getDistinctClasses(
                    divisions,
                    effectiveBranch === 'ALL' ? undefined : effectiveBranch,
                    CLASS_NAMES,
                  ).map((cls) => ({value: cls, label: cls})),
                ]}
              />
            </div>

            <div className="md:col-span-3">
              <PastelSelect
                value={admFeeFilter}
                onChange={setAdmFeeFilter}
                ariaLabel="Filter by fee status"
                options={[
                  {value: 'ALL', label: 'All Fee Statuses'},
                  {value: 'Paid', label: 'Paid'},
                  {value: 'Partial', label: 'Partial'},
                  {value: 'Due', label: 'Due'},
                  {value: 'Overdue', label: 'Overdue'},
                ]}
              />
            </div>
          </div>

          {/* Admissions Table / Mobile List */}
          {scopedAdmissions.length === 0 ? (
            <EmptyState
              title="No admissions found"
              description="Convert an enquiry to admission or add a new admission directly above."
            />
          ) : (
            <>
              <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                      <th className="py-3.5 px-6">Student</th>
                      <th className="py-3.5 px-5">Class &amp; Division</th>
                      <th className="py-3.5 px-5">Parent</th>
                      <th className="py-3.5 px-5">Fee Status</th>
                      <th className="py-3.5 px-6 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2EEF7] text-sm">
                    {scopedAdmissions.map((stu) => {
                      const {balance, feeState} = resolveStudentFeeSnapshot(
                        stu,
                        feeStructures,
                        activeHeadsList,
                        academicSessions,
                        branches,
                      );
                      return (
                        <tr
                          key={stu.id}
                          onClick={() => setSelectedAdmission(stu)}
                          className="cursor-pointer hover:bg-[#FAF8FF]/70 transition-colors"
                        >
                          <td className="py-4 px-6">
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div
                                className={`w-9 h-9 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${getPastelAvatarClass(
                                  stu.id,
                                )}`}
                              >
                                {getInitials(stu.name)}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 truncate">{stu.name}</p>
                                <p className="text-xs text-slate-500 truncate">
                                  {stu.admissionNo} · {getBranchName(stu.branchId)}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-4 px-5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-medium text-slate-800">{stu.className}</span>
                              {stu.divisionName && (
                                <StatusLabel
                                  label={stu.divisionName}
                                  tone={getDivisionTone(stu.divisionName)}
                                />
                              )}
                            </div>
                          </td>

                          <td className="py-4 px-5">
                            <p className="font-medium text-slate-800">{stu.parentName}</p>
                            <p className="text-xs text-slate-500">
                              <PhoneLink phone={stu.parentPhone} />
                            </p>
                          </td>

                          <td className="py-4 px-5">
                            <div className="flex items-center gap-2">
                              <StatusLabel label={feeState} tone={getToneForStatus(feeState)} />
                              <span className="text-xs text-slate-500 tabular-nums">
                                {balance > 0 ? `${formatINR(balance)} due` : 'Cleared'}
                              </span>
                            </div>
                          </td>

                          <td
                            className="py-4 px-6 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openEditAdmissionModal(stu)}
                                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-1.5 text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `Remove admission record for "${stu.name}" (${stu.admissionNo})?`,
                                    )
                                  ) {
                                    deleteStudent(stu.id);
                                  }
                                }}
                                aria-label={`Delete ${stu.name}`}
                                className="min-h-[36px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#EFEBF5] bg-white text-slate-400 hover:border-[#FECDD6] hover:bg-[#FFF1F3] hover:text-[#BE123C] transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </div>

              {/* Mobile Admissions Cards */}
              <div className="md:hidden space-y-3">
                {scopedAdmissions.map((stu) => {
                  const {balance, feeState} = resolveStudentFeeSnapshot(
                    stu,
                    feeStructures,
                    activeHeadsList,
                    academicSessions,
                    branches,
                  );
                  return (
                    <div
                      key={stu.id}
                      onClick={() => setSelectedAdmission(stu)}
                      className="luxury-card luxury-card-hover rounded-3xl p-4 space-y-2.5 cursor-pointer border-t-[3px] border-t-[#A7F3D0]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${getPastelAvatarClass(
                              stu.id,
                            )}`}
                          >
                            {getInitials(stu.name)}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">{stu.name}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {stu.admissionNo} · {stu.className}{' '}
                              {stu.divisionName ? `(${stu.divisionName})` : ''}
                            </p>
                          </div>
                        </div>
                        <StatusLabel label={feeState} tone={getToneForStatus(feeState)} />
                      </div>

                      <div className="text-xs text-slate-600 space-y-1">
                        <p>
                          <strong className="text-slate-800">{stu.parentName}</strong> ·{' '}
                          <PhoneLink phone={stu.parentPhone} />
                        </p>
                        <p>
                          {getBranchName(stu.branchId)} ·{' '}
                          {balance > 0 ? `${formatINR(balance)} fee balance` : 'All fees cleared'}
                        </p>
                      </div>

                      <div
                        className="flex items-center gap-2 pt-2 border-t border-[#F4F0F9]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openEditAdmissionModal(stu)}
                          className={`${secondaryButtonClassName} flex-1`}
                        >
                          <Pencil className="w-4 h-4 text-[#6D28D9]" />
                          <span>Edit Admission</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Remove admission record for "${stu.name}" (${stu.admissionNo})?`,
                              )
                            ) {
                              deleteStudent(stu.id);
                            }
                          }}
                          aria-label={`Delete ${stu.name}`}
                          className="min-h-[38px] px-3 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* Admission Details Modal */}
      <Modal
        open={!!selectedAdmission}
        onClose={() => setSelectedAdmission(null)}
        title={selectedAdmission?.name || ''}
        subtitle={
          selectedAdmission
            ? `${selectedAdmission.admissionNo} · ${selectedAdmission.className} ${
                selectedAdmission.divisionName ? `(${selectedAdmission.divisionName})` : ''
              } · ${getBranchName(selectedAdmission.branchId)}`
            : ''
        }
        maxWidth="max-w-2xl"
      >
        {selectedAdmission && (() => {
          const linkedEnq = findLinkedEnquiry(selectedAdmission);
          const balance = Math.max(
            0,
            selectedAdmission.annualFee -
              selectedAdmission.discountAmount -
              selectedAdmission.paidAmount,
          );
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="rounded-2xl border border-[#EFEBF5] bg-[#FAF8FF]/60 p-3.5 space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-400">
                    Parent / Guardian Details
                  </p>
                  <div>
                    <p className="font-semibold text-slate-900">
                      {selectedAdmission.parentName}
                      {selectedAdmission.parentRelation ? (
                        <span className="font-normal text-xs text-slate-500">
                          {' '}
                          · {selectedAdmission.parentRelation}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-slate-600">
                      <PhoneLink phone={selectedAdmission.parentPhone} /> · {selectedAdmission.parentEmail}
                      {selectedAdmission.parentOccupation
                        ? ` · ${selectedAdmission.parentOccupation}`
                        : ''}
                    </p>
                  </div>
                  {selectedAdmission.secondaryParentName && (
                    <div className="pt-1.5 border-t border-[#EFEBF5]">
                      <p className="font-semibold text-slate-800 text-xs">
                        {selectedAdmission.secondaryParentName}
                        {selectedAdmission.secondaryParentRelation ? (
                          <span className="font-normal text-slate-500">
                            {' '}
                            · {selectedAdmission.secondaryParentRelation}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-slate-500">
                        <PhoneLink phone={selectedAdmission.secondaryParentPhone} />
                        {selectedAdmission.secondaryParentEmail
                          ? ` · ${selectedAdmission.secondaryParentEmail}`
                          : ''}
                        {selectedAdmission.secondaryParentOccupation
                          ? ` · ${selectedAdmission.secondaryParentOccupation}`
                          : ''}
                      </p>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-[#EFEBF5] bg-[#FAF8FF]/60 p-3.5">
                  <p className="text-[11px] font-bold text-slate-400">
                    Fee Summary
                  </p>
                  <p className="font-semibold text-slate-900 mt-1">
                    Annual: {formatINR(selectedAdmission.annualFee)}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Paid: {formatINR(selectedAdmission.paidAmount)} · Balance:{' '}
                    <strong className={balance > 0 ? 'text-[#B45309]' : 'text-[#047857]'}>
                      {formatINR(balance)}
                    </strong>
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#EFEBF5] p-3.5 text-xs text-slate-600 space-y-1">
                <p>
                  <strong className="text-slate-800">Date of Birth:</strong>{' '}
                  {formatShortDate(selectedAdmission.dob)} ·{' '}
                  <strong className="text-slate-800">Blood Group:</strong>{' '}
                  {selectedAdmission.bloodGroup}
                </p>
                <p>
                  <strong className="text-slate-800">Address:</strong> {selectedAdmission.address}
                </p>
                <p>
                  <strong className="text-slate-800">Medical Notes:</strong>{' '}
                  {selectedAdmission.medicalNotes}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {linkedEnq ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAdmission(null);
                      openEnquiryDetail(linkedEnq.id);
                    }}
                    className={secondaryButtonClassName}
                  >
                    <Eye className="w-4 h-4 text-[#6D28D9]" />
                    <span>View Original Enquiry Track</span>
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">Direct Admission Record</span>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditAdmissionModal(selectedAdmission)}
                    className={secondaryButtonClassName}
                  >
                    <Pencil className="w-4 h-4 text-[#6D28D9]" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedAdmission(null)}
                    className={primaryButtonClassName}
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

    </div>
  );
};
