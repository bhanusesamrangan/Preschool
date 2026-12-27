import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  Baby,
  BadgeCheck,
  Briefcase,
  Building2,
  CalendarDays,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  HeartPulse,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  QrCode,
  ReceiptIndianRupee,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { apiDownloadBlob, resolveStorageUrl } from '../../../shared/api/client';
import { readCompressedImageDataUrl } from '../../../shared/utils/media';
import {
  BulkStudentDryRunResponse,
  BulkStudentDryRunRowInput,
  useERP,
} from '../../../shared/context/ERPContext';
import {
  CLASS_NAMES,
  DIVISION_NAMES,
  FeeHeadDiscount,
  FeeStructure,
  isSuperOrAdminRole,
  Student,
  StudentProfileTab,
} from '../../../shared/types/erp';
import {
  computeFeeHeadDiscountRupees,
  DEFAULT_ANNUAL_DUE_DATE,
  formatINR,
  formatShortDate,
  getDistinctClasses,
  getInitials,
  getStructureHeadAmount,
  getStructureTotal,
  inferParentRelation,
  joinFullName,
  resolveStudentFeeSnapshot,
  splitFullName,
  splitTermAmount,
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
  CallIconButton,
  PhoneLink,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
  TabMenuBar,
} from '../../../shared/components/SharedUI';
import { StudentFeeModifyModal } from '../../../shared/components/StudentFeeModifyModal';
import { StudentDocumentsPanel } from './StudentDocumentsPanel';
import { StoreCouponsPanel } from './StoreCouponsPanel';
import {
  hasSecondaryParentDetails,
  ParentProfileEditorModal,
} from './ParentProfileEditorModal';

function normalizeExcelDate(val: unknown, fallback = ''): string {
  if (typeof val === 'number' && Number.isFinite(val) && val > 20000 && val < 90000) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  const raw = String(val ?? '').trim();
  if (!raw) return fallback;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(raw);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return raw;
}

const KIDS_DOODLE_BG_STYLE: React.CSSProperties = {
  backgroundColor: '#FFFFFF',
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'%3E%3Cg fill='none' stroke-width='1.35' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='30' cy='28' r='8' stroke='%23F59E0B' stroke-opacity='0.12'/%3E%3Cpath d='M30 14v3M30 39v3M16 28h3M41 28h3M20 18l2 2M38 36l2 2M40 18l-2 2M22 36l-2 2' stroke='%23F59E0B' stroke-opacity='0.11'/%3E%3Cpath d='M116 32c0-7 6-13 13-13s13 6 13 13' stroke='%23E11D48' stroke-opacity='0.11'/%3E%3Cpath d='M120 32c0-5 4-9 9-9s9 4 9 9' stroke='%23F59E0B' stroke-opacity='0.11'/%3E%3Cpath d='M124 32c0-2.8 2.2-5 5-5s5 2.2 5 5' stroke='%2310B981' stroke-opacity='0.11'/%3E%3Cpath d='M62 76h18c3 0 5-2 5-4.5s-2-4.5-4.5-4.5c-.5-3-3-5-6-5-2.5 0-4.7 1.5-5.6 3.7-.7-.4-1.5-.7-2.4-.7-2.8 0-5 2.2-5 5 0 3.3 2.5 6 5.5 6z' stroke='%233B82F6' stroke-opacity='0.11'/%3E%3Cpath d='M145 72l2.3 4.8 5.2.8-3.8 3.7.9 5.2-4.6-2.4-4.6 2.4.9-5.2-3.8-3.7 5.2-.8z' stroke='%23F59E0B' stroke-opacity='0.13'/%3E%3Cpath d='M22 128l18-7-7 18-3.2-7.8z' stroke='%232563EB' stroke-opacity='0.11'/%3E%3Cpath d='M29.8 128.2l10.2-7.2' stroke='%232563EB' stroke-opacity='0.09'/%3E%3Cpath d='M82 140v-14l9-3v14' stroke='%237C3AED' stroke-opacity='0.11'/%3E%3Ccircle cx='79' cy='140' r='3' stroke='%237C3AED' stroke-opacity='0.11'/%3E%3Ccircle cx='88' cy='137' r='3' stroke='%237C3AED' stroke-opacity='0.11'/%3E%3Crect x='132' y='124' width='16' height='16' rx='3.5' transform='rotate(-10 140 132)' stroke='%2310B981' stroke-opacity='0.12'/%3E%3Cpath d='M137 135l3-7 3 7M138 133h4' stroke='%2310B981' stroke-opacity='0.12'/%3E%3Cpath d='M54 156c4-3.5 9-3.5 13 0s9 3.5 13 0' stroke='%23FB7185' stroke-opacity='0.11'/%3E%3Ccircle cx='92' cy='24' r='2' fill='%237C3AED' fill-opacity='0.10' stroke='none'/%3E%3Ccircle cx='164' cy='158' r='2' fill='%23E11D48' fill-opacity='0.10' stroke='none'/%3E%3Ccircle cx='18' cy='82' r='2' fill='%2310B981' fill-opacity='0.11' stroke='none'/%3E%3C/g%3E%3C/svg%3E\")",
  backgroundSize: '180px 180px',
};

export const StudentsView: React.FC<{
  selectedDetailId?: string | null;
  selectedProfileTab?: StudentProfileTab;
  onSelectStudent?: (studentId: string, tab?: StudentProfileTab) => void;
  onSelectProfileTab?: (tab: StudentProfileTab) => void;
  onOpenBulkDryRun?: () => void;
  onAddStudent?: () => void;
  onCloseSubView?: () => void;
  onShiftToDaycare?: (studentId: string) => void;
  onViewDaycareChild?: (daycareChildId: string) => void;
}> = ({
  selectedDetailId,
  selectedProfileTab,
  onSelectStudent,
  onSelectProfileTab,
  onOpenBulkDryRun,
  onAddStudent,
  onCloseSubView,
  onShiftToDaycare,
  onViewDaycareChild,
}) => {
  const {
    role,
    hasRole,
    selectedBranchId,
    branchHeadBranchId,
    teacherScope,
    academicSessions,
    viewingSession,
    globalActiveSession,
    branches,
    divisions,
    students,
    daycareChildren,
    attendance,
    feeHeads,
    feeStructures,
    transactions,
    getBranchName,
    dryRunBulkStudents,
    bulkUploadStudents,
    updateStudent,
    updateStudentFee,
    fetchStudentFeeDetails,
    updateStudentPhoto,
    promoteStudent,
    shiftStudentsBranch,
    fetchPromotableStudents,
    deleteStudent,
  } = useERP();

  const activeFeeHeads = useMemo(
    () => feeHeads.filter((h) => h.isActive),
    [feeHeads],
  );

  const hasPreviousSession = useMemo(() => {
    const activeName = (viewingSession || globalActiveSession || '').trim().toLowerCase();
    const curObj = academicSessions.find(
      (s) => s.name.trim().toLowerCase() === activeName,
    );
    if (!curObj) return false;
    return academicSessions.some((s) => s.startDate < curObj.startDate);
  }, [academicSessions, viewingSession, globalActiveSession]);

  const findMappedStructure = (branchId: string, className: string, preferredId?: string | null) => {
    if (preferredId) {
      const byId = feeStructures.find((f) => f.id === preferredId);
      if (byId) return byId;
    }
    return (
      feeStructures.find(
        (f) =>
          f.branchId === branchId &&
          f.className.trim().toLowerCase() === className.trim().toLowerCase(),
      ) || null
    );
  };
  const isParentView = role === 'parent';
  const canEditStudent = isSuperOrAdminRole(role) || role === 'branch_head';
  const canDeleteStudent = isSuperOrAdminRole(role) || role === 'branch_head';
  const canBulkUpload = isSuperOrAdminRole(role) || role === 'branch_head';
  const canShiftBranch = isSuperOrAdminRole(role) && branches.length > 1;
  const canUploadStudentPhoto = isParentView || canEditStudent;
  const canEditParentProfile = isParentView || canEditStudent;
  const canUploadStudentDocs = isParentView || canEditStudent;
  const canDeleteStudentDocs = isParentView || canEditStudent;
  const photoFileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [parentProfileModalOpen, setParentProfileModalOpen] = useState(false);
  const [expandAddParentOnOpen, setExpandAddParentOnOpen] = useState(false);
  const canManageDaycare =
    (isSuperOrAdminRole(role) && branches.some((b) => b.daycareAvailable)) ||
    (role === 'branch_head' &&
      Boolean(branches.find((b) => b.id === branchHeadBranchId)?.daycareAvailable));
  const [search, setSearch] = useState('');
  // Multi-select & Shift Branch state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [shiftTargets, setShiftTargets] = useState<Student[]>([]);
  const [sTargetBranchId, setSTargetBranchId] = useState('');
  const [sClassName, setSClassName] = useState('');
  const [sDivisionName, setSDivisionName] = useState('');
  const [sSyncFee, setSSyncFee] = useState(true);
  const [sRemarks, setSRemarks] = useState('');
  const [sError, setSError] = useState<string | null>(null);
  const [shiftingBranch, setShiftingBranch] = useState(false);
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [divFilter, setDivFilter] = useState<string>('ALL');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [myClassOnly, setMyClassOnly] = useState(false);
  const [localStudentId, setLocalStudentId] = useState<string | null>(null);
  const [localProfileTab, setLocalProfileTab] = useState<StudentProfileTab>('profile');
  const [idCardOrientation, setIdCardOrientation] = useState<'portrait' | 'horizontal'>('portrait');
  const idCardStageContainerRef = useRef<HTMLDivElement | null>(null);
  const [idCardStageWidth, setIdCardStageWidth] = useState(0);
  const activeStudentId =
    selectedDetailId !== undefined
      ? selectedDetailId && selectedDetailId !== 'bulk-dry-run'
        ? selectedDetailId
        : null
      : localStudentId;
  const profileTab: StudentProfileTab =
    selectedDetailId !== undefined && selectedProfileTab
      ? selectedProfileTab
      : localProfileTab;
  const selectedStudent = useMemo(
    () => (activeStudentId ? students.find((s) => s.id === activeStudentId) || null : null),
    [students, activeStudentId],
  );
  const [idCardQrUrl, setIdCardQrUrl] = useState<string>('');
  const idCardPublicProfileUrl = useMemo(() => {
    if (!selectedStudent) return '';
    const encodedId = encodeURIComponent(selectedStudent.id);
    if (typeof window === 'undefined') {
      return `#/p/${encodedId}`;
    }
    const basePath = window.location.pathname === '/' ? '' : window.location.pathname;
    return `${window.location.origin}${basePath}#/p/${encodedId}`;
  }, [selectedStudent]);

  useEffect(() => {
    let cancelled = false;
    if (!idCardPublicProfileUrl) {
      setIdCardQrUrl('');
      return;
    }
    QRCode.toDataURL(idCardPublicProfileUrl, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'L',
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setIdCardQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setIdCardQrUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [idCardPublicProfileUrl]);

  useEffect(() => {
    if (!onSelectProfileTab) {
      setLocalProfileTab('profile');
    }
    setIdCardOrientation('portrait');
    setEditModalOpen(false);
    setEditingTargetStudent(null);
    setEditError(null);
    setModifyFeeModalOpen(false);
    setFeeEditError(null);
    setPromoteModalOpen(false);
    setPromoteError(null);
  }, [activeStudentId, onSelectProfileTab]);

  const [feeRefreshing, setFeeRefreshing] = useState(false);

  useEffect(() => {
    if (!activeStudentId) return;
    let cancelled = false;
    if (profileTab === 'fees') setFeeRefreshing(true);
    fetchStudentFeeDetails(activeStudentId)
      .catch(() => {
        // Keep current cached state if transient offline error
      })
      .finally(() => {
        if (!cancelled) setFeeRefreshing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeStudentId, profileTab, fetchStudentFeeDetails]);

  useLayoutEffect(() => {
    const el = idCardStageContainerRef.current;
    if (!el || profileTab !== 'id-card') return;
    const measure = () => {
      setIdCardStageWidth(Math.max(0, el.clientWidth - 8));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [profileTab, activeStudentId]);

  const effectiveStageWidth =
    idCardStageWidth > 0
      ? idCardStageWidth
      : typeof window !== 'undefined'
        ? Math.max(240, window.innerWidth - 68)
        : 330;
  const portraitCardScale = Math.min(1, effectiveStageWidth / 330);
  const horizontalCardScale = Math.min(1, effectiveStageWidth / 524);
  const activeCardScale =
    idCardOrientation === 'portrait' ? portraitCardScale : horizontalCardScale;
  const scaledStageWidth = Math.floor(
    (idCardOrientation === 'portrait' ? 330 : 524) * activeCardScale,
  );
  const scaledStageHeight = Math.floor(
    (idCardOrientation === 'portrait' ? 524 : 330) * activeCardScale,
  );

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingTargetStudent, setEditingTargetStudent] = useState<Student | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [eFirstName, setEFirstName] = useState('');
  const [eMiddleName, setEMiddleName] = useState('');
  const [eSurname, setESurname] = useState('');
  const [eDob, setEDob] = useState('');
  const [eGender, setEGender] = useState<'Female' | 'Male' | 'Other'>('Female');
  const [eBlood, setEBlood] = useState('O+');
  const [eMedical, setEMedical] = useState('No known allergies.');
  const [eStatus, setEStatus] = useState<'Active' | 'Withdrawn'>('Active');
  const [eBranchId, setEBranchId] = useState('');
  const [eClassName, setEClassName] = useState('');
  const [eDivisionName, setEDivisionName] = useState('');
  const [eParentName, setEParentName] = useState('');
  const [eParentRelation, setEParentRelation] = useState<'Father' | 'Mother' | 'Guardian'>('Father');
  const [eParentPhone, setEParentPhone] = useState('');
  const [eParentEmail, setEParentEmail] = useState('');
  const [eParentOccupation, setEParentOccupation] = useState('');
  const [eAddress, setEAddress] = useState('');
  const [eShowSecondParent, setEShowSecondParent] = useState(false);
  const [eSecondParentName, setESecondParentName] = useState('');
  const [eSecondParentRelation, setESecondParentRelation] = useState<
    'Father' | 'Mother' | 'Guardian'
  >('Mother');
  const [eSecondParentPhone, setESecondParentPhone] = useState('');
  const [eSecondParentEmail, setESecondParentEmail] = useState('');
  const [eSecondParentOccupation, setESecondParentOccupation] = useState('');
  const [eAnnualFee, setEAnnualFee] = useState('0');
  const [eDiscount, setEDiscount] = useState('0');
  const [eDueDate, setEDueDate] = useState(DEFAULT_ANNUAL_DUE_DATE);
  const [eFollowStructure, setEFollowStructure] = useState(true);

  const [modifyFeeModalOpen, setModifyFeeModalOpen] = useState(false);
  const [mHeadDiscounts, setMHeadDiscounts] = useState<Record<string, FeeHeadDiscount>>({});
  const [savingFeeEdit, setSavingFeeEdit] = useState(false);
  const [feeEditError, setFeeEditError] = useState<string | null>(null);

  // Promote to Next Class state
  const [promoteModalOpen, setPromoteModalOpen] = useState(false);
  const [promoteTargetOverride, setPromoteTargetOverride] = useState<Student | null>(null);
  const [prevPromoteModalOpen, setPrevPromoteModalOpen] = useState(false);
  const [prevPromotableStudents, setPrevPromotableStudents] = useState<Student[]>([]);
  const [prevPromotableLoading, setPrevPromotableLoading] = useState(false);
  const [prevPromoteSearch, setPrevPromoteSearch] = useState('');
  const [pAcademicYear, setPAcademicYear] = useState('');
  const [pBranchId, setPBranchId] = useState('');
  const [pClassName, setPClassName] = useState('');
  const [pDivisionName, setPDivisionName] = useState('');
  const [pRemarks, setPRemarks] = useState('');
  const [promoting, setPromoting] = useState(false);
  const [promoteError, setPromoteError] = useState<string | null>(null);

  const getPromotionEligibility = (stu: Student) => {
    const branchObj = branches.find((b) => b.id === stu.branchId);
    const curSession = stu.academicYear?.trim() || branchObj?.academicYear || '2026-27';
    const curSessionObj = academicSessions.find(
      (s) => s.name.trim().toLowerCase() === curSession.toLowerCase(),
    );
    const parseStartYear = (name: string): number => {
      const m = /^(\d{4})/.exec(name.trim());
      return m ? Number(m[1]) : 0;
    };
    const curStartYear = parseStartYear(curSession);
    const forwardSessions = academicSessions
      .filter((s) => {
        if (s.name.trim().toLowerCase() === curSession.toLowerCase()) return false;
        if (curSessionObj?.startDate && s.startDate) {
          return s.startDate > curSessionObj.startDate;
        }
        const yr = parseStartYear(s.name);
        return yr > 0 && curStartYear > 0
          ? yr > curStartYear
          : s.name.localeCompare(curSession) > 0;
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    const branchCreatedClasses = getDistinctClasses(divisions, stu.branchId);
    const branchClassSet = new Set(branchCreatedClasses.map((c) => c.trim().toLowerCase()));
    const allClassesCreated = CLASS_NAMES.every((cls) =>
      branchClassSet.has(cls.toLowerCase()),
    );
    const curIdx = branchCreatedClasses.findIndex(
      (c) => c.trim().toLowerCase() === stu.className.trim().toLowerCase(),
    );
    const nextClasses = curIdx >= 0 ? branchCreatedClasses.slice(curIdx + 1) : [];

    const alreadyPromoted = Boolean(stu.promotedToSession?.trim());

    return {
      curSession,
      forwardSessions,
      branchCreatedClasses,
      allClassesCreated,
      nextClasses,
      alreadyPromoted,
      canPromote:
        !alreadyPromoted &&
        forwardSessions.length > 0 &&
        allClassesCreated &&
        nextClasses.length > 0,
    };
  };

  const openPromoteModal = (stu: Student, overrideTarget = false) => {
    setPromoteError(null);
    const eligibility = getPromotionEligibility(stu);
    if (!eligibility.canPromote) return;

    setPromoteTargetOverride(overrideTarget ? stu : null);
    const firstForward = eligibility.forwardSessions[0];
    setPAcademicYear(firstForward?.name || '');

    const targetBranch = stu.branchId;
    setPBranchId(targetBranch);

    const suggestedClass = eligibility.nextClasses[0] || '';
    setPClassName(suggestedClass);
    const targetDivs = divisions
      .filter((d) => d.branchId === targetBranch && d.className === suggestedClass)
      .map((d) => (d.divisionName || '').trim())
      .filter((d) => d && d.toLowerCase() !== 'no division');
    setPDivisionName(
      targetDivs.includes(stu.divisionName) ? stu.divisionName : targetDivs[0] || '',
    );
    setPRemarks('Promoted to next class');
    setPromoteModalOpen(true);
  };

  const openPrevSessionPromoteModal = async () => {
    setPrevPromoteSearch('');
    setPrevPromoteModalOpen(true);
    setPrevPromotableLoading(true);
    try {
      const list = await fetchPromotableStudents();
      setPrevPromotableStudents(list);
    } catch {
      setPrevPromotableStudents([]);
    } finally {
      setPrevPromotableLoading(false);
    }
  };

  const buildEffectiveStudentHeadAmounts = (
    stu: Student,
    fs: FeeStructure | null,
  ): {hasCustomHeads: boolean; amounts: Record<string, number>} => {
    const customHeads =
      stu.feeOverride && stu.feeHeadAmounts && Object.keys(stu.feeHeadAmounts).length > 0
        ? stu.feeHeadAmounts
        : null;
    if (customHeads) {
      return {
        hasCustomHeads: true,
        amounts: Object.fromEntries(
          activeFeeHeads.map((h) => [
            h.id,
            Math.max(0, Math.round(Number(customHeads[h.id]) || 0)),
          ]),
        ),
      };
    }
    if (fs) {
      return {
        hasCustomHeads: false,
        amounts: Object.fromEntries(
          activeFeeHeads.map((h) => [h.id, getStructureHeadAmount(fs, h.id)]),
        ),
      };
    }
    return {
      hasCustomHeads: false,
      amounts: Object.fromEntries(activeFeeHeads.map((h) => [h.id, 0])),
    };
  };

  const editMatchedStructure = useMemo(
    () => (eBranchId && eClassName ? findMappedStructure(eBranchId, eClassName) : null),
    [feeStructures, eBranchId, eClassName],
  );

  const editMatchedStructureTotal = useMemo(
    () => (editMatchedStructure ? getStructureTotal(editMatchedStructure, activeFeeHeads) : 0),
    [editMatchedStructure, activeFeeHeads],
  );

  const editClassOptions = useMemo(() => {
    const base = eBranchId ? getDistinctClasses(divisions, eBranchId) : [];
    const list = base.length > 0 ? base : [...CLASS_NAMES];
    if (eClassName && !list.includes(eClassName)) {
      return [...list, eClassName];
    }
    return list;
  }, [divisions, eBranchId, eClassName]);

  const editDivisionOptions = useMemo(() => {
    if (!eBranchId || !eClassName) return [];
    const list = divisions
      .filter((d) => d.branchId === eBranchId && d.className === eClassName)
      .map((d) => (d.divisionName || '').trim())
      .filter((d) => d && d.toLowerCase() !== 'no division');
    return Array.from(new Set(list));
  }, [divisions, eBranchId, eClassName]);

  const openEditProfile = (stu: Student) => {
    const parts = splitFullName(stu.name);
    const primaryRel =
      (stu.parentRelation as 'Father' | 'Mother' | 'Guardian') ||
      inferParentRelation(stu) ||
      'Father';
    const hasSecond = Boolean(
      stu.secondaryParentName?.trim() ||
        stu.secondaryParentPhone?.trim() ||
        stu.secondaryParentEmail?.trim(),
    );
    const targetBranch = role === 'branch_head' ? branchHeadBranchId : stu.branchId;
    const matchedFs = findMappedStructure(targetBranch, stu.className, stu.feeStructureId);
    const fsTotal = matchedFs ? getStructureTotal(matchedFs, activeFeeHeads) : 0;
    const isLinkedToStructure =
      Boolean(matchedFs) && !stu.feeOverride && Number(stu.annualFee ?? 0) === fsTotal;

    setEditError(null);
    setEditingTargetStudent(stu);
    setEFirstName(parts.first);
    setEMiddleName(parts.middle);
    setESurname(parts.surname);
    setEDob(stu.dob);
    setEGender(stu.gender);
    setEBlood(stu.bloodGroup || 'O+');
    setEMedical(stu.medicalNotes || 'No known allergies.');
    setEStatus(stu.status || 'Active');
    setEBranchId(targetBranch);
    setEClassName(stu.className);
    setEDivisionName(stu.divisionName || '');
    setEParentName(stu.parentName);
    setEParentRelation(primaryRel);
    setEParentPhone(stu.parentPhone);
    setEParentEmail(stu.parentEmail || '');
    setEParentOccupation(stu.parentOccupation || '');
    setEAddress(stu.address || '');
    setEShowSecondParent(hasSecond);
    setESecondParentName(stu.secondaryParentName || '');
    setESecondParentRelation(
      (stu.secondaryParentRelation as 'Father' | 'Mother' | 'Guardian') ||
        (primaryRel === 'Mother' ? 'Father' : 'Mother'),
    );
    setESecondParentPhone(stu.secondaryParentPhone || '');
    setESecondParentEmail(stu.secondaryParentEmail || '');
    setESecondParentOccupation(stu.secondaryParentOccupation || '');
    setEFollowStructure(isLinkedToStructure);
    setEAnnualFee(String(isLinkedToStructure ? fsTotal : (stu.annualFee ?? 0)));
    setEDiscount(String(stu.discountAmount ?? 0));
    setEDueDate(stu.dueDate || DEFAULT_ANNUAL_DUE_DATE);
    setEditModalOpen(true);
  };

  const handleSaveEditProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTargetStudent || savingEdit) return;
    setEditError(null);

    if (!eFirstName.trim() || !eSurname.trim()) {
      setEditError('Please enter both student first name and surname.');
      return;
    }
    const fullName = joinFullName(eFirstName, eMiddleName, eSurname);
    if (fullName.length < 2) {
      setEditError('Student full name must be at least 2 characters.');
      return;
    }
    if (!eDob) {
      setEditError('Please select date of birth.');
      return;
    }
    const targetBranch = role === 'branch_head' ? branchHeadBranchId : eBranchId;
    if (!targetBranch || !eClassName.trim()) {
      setEditError('Please select campus branch and class.');
      return;
    }
    if (!eParentName.trim() || !eParentPhone.trim() || !eParentEmail.trim()) {
      setEditError('Primary parent name, mobile number, and email are required.');
      return;
    }
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRe.test(eParentEmail.trim())) {
      setEditError('Please enter a valid primary parent email address.');
      return;
    }
    if (eShowSecondParent && eSecondParentEmail.trim() && !emailRe.test(eSecondParentEmail.trim())) {
      setEditError('Please enter a valid secondary parent email address.');
      return;
    }
    const feeVal =
      eFollowStructure && editMatchedStructure ? editMatchedStructureTotal : Number(eAnnualFee);
    const discVal = Number(eDiscount);
    if (!Number.isFinite(feeVal) || feeVal < 0 || !Number.isFinite(discVal) || discVal < 0) {
      setEditError('Annual fee and discount must be valid non-negative numbers.');
      return;
    }

    const validDivision =
      editDivisionOptions.length > 0
        ? editDivisionOptions.includes(eDivisionName)
          ? eDivisionName
          : editDivisionOptions[0]
        : '';

    const secName = eShowSecondParent ? eSecondParentName.trim() : '';
    const secPhone = eShowSecondParent ? eSecondParentPhone.trim() : '';
    const secEmail = eShowSecondParent ? eSecondParentEmail.trim() : '';
    const secOccupation = eShowSecondParent ? eSecondParentOccupation.trim() : '';

    setSavingEdit(true);
    try {
      await updateStudent(editingTargetStudent.id, {
        name: fullName,
        dob: eDob,
        gender: eGender,
        branchId: targetBranch,
        className: eClassName,
        divisionName: validDivision,
        parentName: eParentName.trim(),
        parentRelation: eParentRelation,
        parentPhone: eParentPhone.trim(),
        parentEmail: eParentEmail.trim(),
        parentOccupation: eParentOccupation.trim(),
        secondaryParentName: secName,
        secondaryParentRelation:
          secName || secPhone || secEmail || secOccupation ? eSecondParentRelation : '',
        secondaryParentPhone: secPhone,
        secondaryParentEmail: secEmail,
        secondaryParentOccupation: secOccupation,
        address: eAddress.trim() || 'Pune',
        bloodGroup: eBlood.trim() || 'O+',
        medicalNotes: eMedical.trim() || 'No known allergies.',
        feeStructureId: editMatchedStructure?.id ?? null,
        feeOverride: !eFollowStructure || !editMatchedStructure,
        annualFee: Math.round(feeVal),
        discountAmount: Math.round(discVal),
        dueDate: eDueDate || DEFAULT_ANNUAL_DUE_DATE,
        status: eStatus,
      });
      setEditModalOpen(false);
      setEditingTargetStudent(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to update student profile.');
    } finally {
      setSavingEdit(false);
    }
  };

  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkBranchId, setBulkBranchId] = useState('');
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [bulkFileName, setBulkFileName] = useState('');
  const [dryRunLoading, setDryRunLoading] = useState(false);
  const [dryRunResult, setDryRunResult] = useState<BulkStudentDryRunResponse | null>(null);
  const [dryRunFilter, setDryRunFilter] = useState<'ALL' | 'ERRORS' | 'VALID'>('ALL');
  const [dryRunConfirmed, setDryRunConfirmed] = useState(false);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkUploadError, setBulkUploadError] = useState<string | null>(null);
  const [bulkResult, setBulkResult] = useState<{
    createdCount: number;
    students: Student[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const closingBulkRef = useRef(false);

  const effectiveBulkBranchId =
    role === 'branch_head' ? branchHeadBranchId : bulkBranchId || branches[0]?.id || '';

  const bulkBranchTabs = useMemo(() => {
    if (!effectiveBulkBranchId) return [];
    const CLASS_ORDER = ['Playgroup', 'Nursery', 'Jr. KG', 'Sr. KG'];
    const dedup = new Map<string, {className: string; divisionName: string; label: string}>();
    for (const d of divisions) {
      if (d.branchId !== effectiveBulkBranchId) continue;
      const cls = (d.className || '').trim();
      const rawDiv = (d.divisionName || '').trim();
      const div = rawDiv.toLowerCase() === 'no division' ? '' : rawDiv;
      if (!cls) continue;
      const key = `${cls.toLowerCase()}::${div.toLowerCase()}`;
      if (!dedup.has(key)) {
        dedup.set(key, {
          className: cls,
          divisionName: div,
          label: div ? `${cls} - ${div}` : cls,
        });
      }
    }
    return Array.from(dedup.values()).sort((a, b) => {
      const ia = CLASS_ORDER.indexOf(a.className);
      const ib = CLASS_ORDER.indexOf(b.className);
      if (ia !== -1 && ib !== -1 && ia !== ib) return ia - ib;
      if (ia !== -1 && ib === -1) return -1;
      if (ia === -1 && ib !== -1) return 1;
      const clsCmp = a.className.localeCompare(b.className);
      if (clsCmp !== 0) return clsCmp;
      if (!a.divisionName && b.divisionName) return -1;
      if (a.divisionName && !b.divisionName) return 1;
      return a.divisionName.localeCompare(b.divisionName);
    });
  }, [divisions, effectiveBulkBranchId]);

  const clearBulkUploadLocalState = () => {
    setBulkFileName('');
    setDryRunLoading(false);
    setDryRunResult(null);
    setDryRunFilter('ALL');
    setDryRunConfirmed(false);
    setBulkResult(null);
    setBulkUploadError(null);
  };

  const openStudentDetail = (id: string, tab: StudentProfileTab = 'profile') => {
    if (onSelectStudent) {
      onSelectStudent(id, tab);
    } else {
      setLocalProfileTab(tab);
      setLocalStudentId(id);
    }
  };

  const handleProfileTabChange = (tab: StudentProfileTab) => {
    if (selectedDetailId !== undefined && onSelectProfileTab) {
      onSelectProfileTab(tab);
    } else {
      setLocalProfileTab(tab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const closeSubView = () => {
    closingBulkRef.current = true;
    clearBulkUploadLocalState();
    if (onCloseSubView) {
      onCloseSubView();
    } else {
      setLocalStudentId(null);
    }
  };

  useEffect(() => {
    if (selectedDetailId === undefined) return;
    if (selectedDetailId !== 'bulk-dry-run') {
      closingBulkRef.current = false;
      clearBulkUploadLocalState();
    } else if (!dryRunResult && !bulkResult && !dryRunLoading && !closingBulkRef.current) {
      closingBulkRef.current = true;
      onCloseSubView?.();
    }
  }, [selectedDetailId, dryRunResult, bulkResult, dryRunLoading, onCloseSubView]);

  const resetBulkUploadState = () => {
    closingBulkRef.current = true;
    clearBulkUploadLocalState();
    if (selectedDetailId === 'bulk-dry-run' && onCloseSubView) {
      onCloseSubView();
    }
  };

  const openBulkModal = () => {
    const defaultBr =
      role === 'branch_head'
        ? branchHeadBranchId
        : selectedBranchId !== 'ALL'
          ? selectedBranchId
          : branches[0]?.id || '';
    setBulkBranchId(defaultBr);
    resetBulkUploadState();
    setBulkModalOpen(true);
  };

  const handleDownloadExcelFormat = async () => {
    if (downloadingTemplate || !effectiveBulkBranchId) return;
    setDownloadingTemplate(true);
    try {
      const selectedBr = branches.find((b) => b.id === effectiveBulkBranchId);
      const safeCode = (selectedBr?.code || 'BRANCH').replace(/[^A-Za-z0-9-_]/g, '');
      await apiDownloadBlob(
        `/students/bulk-template?branchId=${encodeURIComponent(effectiveBulkBranchId)}`,
        `Sanskar_${safeCode}_Students_Bulk_Template.xlsx`,
      );
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleExcelFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkFileName(file.name);
    setDryRunResult(null);
    setDryRunFilter('ALL');
    setDryRunConfirmed(false);
    setBulkResult(null);
    setBulkUploadError(null);
    setDryRunLoading(true);

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });

      const readRaw = (row: Record<string, unknown>, keys: string[]): unknown => {
        for (const [k, v] of Object.entries(row)) {
          const norm = k.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
          if (keys.includes(norm)) return v;
        }
        return '';
      };

      const readStr = (row: Record<string, unknown>, keys: string[]): string =>
        String(readRaw(row, keys) ?? '').trim();

      const sheetMap = new Map<
        string,
        {branchId: string; branchName: string; className: string; divisionName: string}
      >();
      const optionsSheetName = wb.SheetNames.find((s) => s.trim().toLowerCase() === 'options');
      if (optionsSheetName) {
        const optRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
          wb.Sheets[optionsSheetName],
          { defval: '' },
        );
        for (const optRow of optRows) {
          const sName = readStr(optRow, ['sheetname']);
          if (!sName) continue;
          sheetMap.set(sName.toLowerCase(), {
            branchId: readStr(optRow, ['branchid']),
            branchName: readStr(optRow, ['branchname']),
            className: readStr(optRow, ['sheetclass']),
            divisionName: readStr(optRow, ['sheetdivision']),
          });
        }
      }

      const SKIP_SHEETS = new Set(['options', 'sample guide', 'sample', 'instructions', 'sheet index']);
      const dataSheets = wb.SheetNames.filter((s) => !SKIP_SHEETS.has(s.trim().toLowerCase()));
      const dryRunRows: BulkStudentDryRunRowInput[] = [];

      for (const sheetName of dataSheets) {
        const ws = wb.Sheets[sheetName];
        if (!ws) continue;
        const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
        if (rawRows.length === 0) continue;

        const mappedMeta = sheetMap.get(sheetName.trim().toLowerCase());
        const fallbackBranchId = mappedMeta?.branchId || effectiveBulkBranchId;

        let sheetClassDefault = mappedMeta?.className || '';
        let sheetDivDefault =
          mappedMeta?.divisionName && mappedMeta.divisionName.toLowerCase() !== 'no division'
            ? mappedMeta.divisionName
            : '';

        if (!sheetClassDefault && sheetName.trim().toLowerCase() !== 'student data') {
          const matchingBranchDiv = divisions.find((d) => {
            if (fallbackBranchId && d.branchId !== fallbackBranchId) return false;
            const rawDiv = (d.divisionName || '').trim();
            const divPart = rawDiv.toLowerCase() === 'no division' ? '' : rawDiv;
            const fullLabel = divPart ? `${d.className} - ${divPart}` : d.className;
            const shortLabel = divPart
              ? `${d.className} - ${divPart.replace(/^Division\s+/i, 'Div ')}`
              : d.className;
            return (
              fullLabel.toLowerCase() === sheetName.trim().toLowerCase() ||
              shortLabel.slice(0, 31).toLowerCase() === sheetName.trim().toLowerCase()
            );
          });
          if (matchingBranchDiv) {
            sheetClassDefault = matchingBranchDiv.className;
            sheetDivDefault =
              (matchingBranchDiv.divisionName || '').trim().toLowerCase() === 'no division'
                ? ''
                : (matchingBranchDiv.divisionName || '').trim();
          } else {
            const parts = sheetName.split(/\s+-\s+/);
            if (parts.length >= 1) {
              sheetClassDefault = parts[0].trim();
              if (parts.length >= 2) {
                const dPart = parts.slice(1).join(' - ').trim();
                sheetDivDefault = dPart.toLowerCase() === 'no division' ? '' : dPart;
              }
            }
          }
        }

        for (let idx = 0; idx < rawRows.length; idx += 1) {
          const row = rawRows[idx];
          const name = readStr(row, ['studentfullname', 'studentname', 'childname', 'fullname', 'name']);
          const dobRaw = readRaw(row, ['dateofbirthyyyymmdd', 'dateofbirth', 'dob', 'birthdate']);
          const dob = normalizeExcelDate(dobRaw);
          const gender = readStr(row, ['gender', 'sex']);
          const branchInput = readStr(row, ['branchname', 'branch', 'branchnameorcode', 'branchcode']);
          const className =
            readStr(row, ['class', 'classname', 'targetclass', 'grade']) || sheetClassDefault;
          const explicitDiv = readStr(row, ['division', 'divisionname', 'section']);
          const divisionName = explicitDiv || sheetDivDefault;
          const parentName = readStr(row, [
            'primaryparentname',
            'parentname',
            'guardianname',
            'fathername',
            'mothername',
          ]);
          const parentRelation = readStr(row, ['primaryrelation', 'parentrelation', 'relation']);
          const parentPhone = readStr(row, [
            'primarymobile',
            'parentphone',
            'parentmobile',
            'mobile',
            'mobilenumber',
            'phone',
            'phonenumber',
          ]);
          const parentEmail = readStr(row, ['primaryemail', 'parentemail', 'email', 'emailid']);
          const secondaryParentName = readStr(row, [
            'secondaryparentname',
            'secondparentname',
            'alternateparentname',
          ]);
          const secondaryParentRelation = readStr(row, ['secondaryrelation', 'secondparentrelation']);
          const secondaryParentPhone = readStr(row, [
            'secondarymobile',
            'secondparentmobile',
            'secondaryphone',
          ]);
          const secondaryParentEmail = readStr(row, ['secondaryemail', 'secondparentemail']);
          const bloodGroup = readStr(row, ['bloodgroup', 'blood']);
          const medicalNotes = readStr(row, [
            'medicalnotes',
            'healthmedicalnotes',
            'healthnotes',
            'allergies',
          ]);
          const address = readStr(row, ['address', 'residentialaddress', 'city']);
          const annualFeeRaw = readStr(row, ['annualfeers', 'annualfee', 'decidedfee', 'fee']);
          const discountRaw = readStr(row, ['discountrs', 'discount', 'discountamount']);
          const dueDateRaw = readRaw(row, ['duedateyyyymmdd', 'duedate']);
          const dueDate = normalizeExcelDate(dueDateRaw);

          const hasAnyCell = Boolean(
            name ||
              dob ||
              gender ||
              branchInput ||
              explicitDiv ||
              parentName ||
              parentPhone ||
              parentEmail ||
              secondaryParentName ||
              annualFeeRaw ||
              discountRaw,
          );
          if (!hasAnyCell) continue;

          dryRunRows.push({
            rowKey: `${sheetName}#${idx + 2}`,
            sheetName,
            rowNum: idx + 2,
            name,
            dob,
            gender,
            branchId: branchInput ? '' : fallbackBranchId,
            branchInput: branchInput || mappedMeta?.branchName || '',
            className,
            divisionName,
            parentName,
            parentRelation,
            parentPhone,
            parentEmail,
            secondaryParentName,
            secondaryParentRelation,
            secondaryParentPhone,
            secondaryParentEmail,
            address,
            bloodGroup,
            medicalNotes,
            annualFeeRaw,
            discountRaw,
            dueDate,
          });
        }
      }

      if (dryRunRows.length === 0) {
        setBulkUploadError(
          'No student rows found in the uploaded file. Please add student rows starting from Row 2 in the class & division sheet(s).',
        );
        return;
      }

      const res = await dryRunBulkStudents(dryRunRows);
      closingBulkRef.current = false;
      setDryRunResult(res);
      setDryRunFilter(res.errorCount > 0 ? 'ERRORS' : 'ALL');
      setBulkModalOpen(false);
      onOpenBulkDryRun?.();
    } catch (err) {
      setBulkUploadError(
        err instanceof Error
          ? err.message
          : 'Could not verify the Excel file. Please use the downloaded .xlsx format.',
      );
    } finally {
      setDryRunLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const validDryRunRows = useMemo(
    () => (dryRunResult ? dryRunResult.results.filter((r) => r.valid) : []),
    [dryRunResult],
  );

  const errorDryRunRows = useMemo(
    () => (dryRunResult ? dryRunResult.results.filter((r) => !r.valid) : []),
    [dryRunResult],
  );

  const filteredDryRunRows = useMemo(() => {
    if (!dryRunResult) return [];
    if (dryRunFilter === 'ERRORS') return errorDryRunRows;
    if (dryRunFilter === 'VALID') return validDryRunRows;
    return dryRunResult.results;
  }, [dryRunResult, dryRunFilter, errorDryRunRows, validDryRunRows]);

  const handleSubmitBulkUpload = async () => {
    if (
      !dryRunResult ||
      dryRunResult.errorCount > 0 ||
      validDryRunRows.length === 0 ||
      !dryRunConfirmed ||
      bulkUploading
    ) {
      return;
    }
    setBulkUploading(true);
    setBulkUploadError(null);
    try {
      const res = await bulkUploadStudents(
        validDryRunRows.map((r) => ({
          name: r.resolved.name,
          dob: r.resolved.dob,
          gender: r.resolved.gender,
          branchId: r.resolved.branchId,
          className: r.resolved.className,
          divisionName: r.resolved.divisionName,
          parentName: r.resolved.parentName,
          parentRelation: r.resolved.parentRelation,
          parentPhone: r.resolved.parentPhone,
          parentEmail: r.resolved.parentEmail,
          secondaryParentName: r.resolved.secondaryParentName,
          secondaryParentRelation: r.resolved.secondaryParentRelation,
          secondaryParentPhone: r.resolved.secondaryParentPhone,
          secondaryParentEmail: r.resolved.secondaryParentEmail,
          address: r.resolved.address,
          bloodGroup: r.resolved.bloodGroup,
          medicalNotes: r.resolved.medicalNotes,
          annualFee: r.resolved.annualFee,
          discountAmount: r.resolved.discountAmount,
          dueDate: r.resolved.dueDate,
        })),
      );
      setBulkResult(res);
      setDryRunResult(null);
      setDryRunConfirmed(false);
    } catch (err) {
      setBulkUploadError(err instanceof Error ? err.message : 'Failed to upload students');
    } finally {
      setBulkUploading(false);
    }
  };

  const effectiveBranch =
    role === 'teacher'
      ? teacherScope.branchId
      : role === 'branch_head'
        ? branchHeadBranchId
        : selectedBranchId !== 'ALL'
          ? selectedBranchId
          : branchFilter;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (effectiveBranch !== 'ALL' && s.branchId !== effectiveBranch) return false;
      if (role === 'teacher' || (role === 'branch_head' && hasRole('teacher') && myClassOnly)) {
        if (s.className !== teacherScope.className || s.divisionName !== teacherScope.divisionName) {
          return false;
        }
      } else {
        if (classFilter !== 'ALL' && s.className !== classFilter) return false;
        if (divFilter !== 'ALL' && s.divisionName !== divFilter) return false;
      }
      if (q) {
        return (
          s.name.toLowerCase().includes(q) ||
          s.admissionNo.toLowerCase().includes(q) ||
          s.parentName.toLowerCase().includes(q) ||
          s.parentPhone.includes(q)
        );
      }
      return true;
    });
  }, [students, effectiveBranch, role, hasRole, myClassOnly, teacherScope, classFilter, divFilter, search]);

  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.length === 0) return prev;
      const validIds = new Set(students.map((s) => s.id));
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [students]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedStudentsForShift = useMemo(
    () => students.filter((s) => selectedIdSet.has(s.id)),
    [students, selectedIdSet],
  );
  const allVisibleSelected =
    filtered.length > 0 && filtered.every((s) => selectedIdSet.has(s.id));

  const toggleSelectStudent = (studentId: string) => {
    setSelectedIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId],
    );
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filtered.map((s) => s.id);
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const openShiftBranchModal = (targets: Student[]) => {
    if (!canShiftBranch || targets.length === 0) return;
    setShiftTargets(targets);
    const commonBranch =
      targets.every((t) => t.branchId === targets[0].branchId) ? targets[0].branchId : null;
    const defaultTarget =
      branches.find((b) => b.id !== commonBranch)?.id || branches[0]?.id || '';
    setSTargetBranchId(defaultTarget);
    setSClassName('');
    setSDivisionName('');
    setSSyncFee(true);
    setSRemarks('');
    setSError(null);
    setShiftModalOpen(true);
  };

  const shiftEligibleToMove = useMemo(
    () => shiftTargets.filter((s) => s.branchId !== sTargetBranchId),
    [shiftTargets, sTargetBranchId],
  );
  const shiftSkippedCount = shiftTargets.length - shiftEligibleToMove.length;
  const shiftTargetClasses = useMemo(
    () => (sTargetBranchId ? getDistinctClasses(divisions, sTargetBranchId, CLASS_NAMES) : []),
    [divisions, sTargetBranchId],
  );
  const shiftTargetDivisions = useMemo(() => {
    if (!sTargetBranchId || !sClassName) return [];
    const unique = new Set<string>();
    for (const d of divisions) {
      if (
        d.branchId === sTargetBranchId &&
        d.className.trim().toLowerCase() === sClassName.trim().toLowerCase() &&
        d.divisionName
      ) {
        unique.add(d.divisionName);
      }
    }
    return Array.from(unique);
  }, [divisions, sTargetBranchId, sClassName]);
  const linkedDaycareCountForShift = useMemo(() => {
    const moveIds = new Set(shiftEligibleToMove.map((s) => s.id));
    return daycareChildren.filter((dc) => dc.studentId && moveIds.has(dc.studentId)).length;
  }, [daycareChildren, shiftEligibleToMove]);

  const handleConfirmShiftBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sTargetBranchId || shiftEligibleToMove.length === 0 || shiftingBranch) return;
    setShiftingBranch(true);
    setSError(null);
    try {
      await shiftStudentsBranch({
        studentIds: shiftTargets.map((s) => s.id),
        targetBranchId: sTargetBranchId,
        className: sClassName || undefined,
        divisionName: sClassName && sDivisionName ? sDivisionName : undefined,
        syncFeeStructure: sSyncFee,
        remarks: sRemarks.trim(),
      });
      setShiftModalOpen(false);
      setShiftTargets([]);
      setSelectedIds([]);
    } catch (err) {
      setSError(err instanceof Error ? err.message : 'Unable to shift student(s) to branch.');
    } finally {
      setShiftingBranch(false);
    }
  };

  const shiftBranchModal = (
    <Modal
      open={shiftModalOpen}
      onClose={() => {
        if (!shiftingBranch) {
          setShiftModalOpen(false);
          setSError(null);
        }
      }}
      title={
        shiftTargets.length === 1
          ? 'Shift Student to Another Branch'
          : `Shift ${shiftTargets.length} Students to Another Branch`
      }
      subtitle="Move selected student(s) to a different branch within the current academic session"
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleConfirmShiftBranch} className="space-y-4">
        {sError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            {sError}
          </div>
        )}

        {/* Selected Students Preview */}
        <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#5B21B6]">
              Selected Student{shiftTargets.length === 1 ? '' : 's'} ({shiftTargets.length})
            </span>
            {shiftSkippedCount > 0 && sTargetBranchId && (
              <span className="text-[11px] font-semibold text-[#B45309]">
                {shiftSkippedCount} already in target branch
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
            {shiftTargets.map((stu) => {
              const alreadyThere = stu.branchId === sTargetBranchId;
              return (
                <span
                  key={stu.id}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                    alreadyThere
                      ? 'border-[#FDE68A] bg-[#FEF9E7] text-[#92400E] line-through opacity-80'
                      : 'border-[#DDD6FE] bg-white text-slate-800'
                  }`}
                >
                  <span>{stu.name}</span>
                  <span className="text-slate-400">
                    ({getBranchName(stu.branchId)} · {stu.className})
                  </span>
                </span>
              );
            })}
          </div>
        </div>

        <div>
          <FieldLabel label="Target Branch" required />
          <PastelSelect
            ariaLabel="Target Branch"
            value={sTargetBranchId}
            onChange={(val) => {
              setSTargetBranchId(val);
              setSClassName('');
              setSDivisionName('');
            }}
            options={branches.map((b) => ({value: b.id, label: b.name}))}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel label="Class in New Branch" />
            <PastelSelect
              ariaLabel="Class in New Branch"
              value={sClassName}
              onChange={(val) => {
                setSClassName(val);
                setSDivisionName('');
              }}
              options={[
                {value: '', label: 'Keep Current Class'},
                ...shiftTargetClasses.map((cls) => ({value: cls, label: cls})),
              ]}
            />
          </div>
          <div>
            <FieldLabel label="Division" />
            <PastelSelect
              ariaLabel="Division in New Branch"
              disabled={!sClassName}
              value={sDivisionName}
              onChange={setSDivisionName}
              options={[
                {value: '', label: 'Auto / Keep Same'},
                ...shiftTargetDivisions.map((div) => ({value: div, label: div})),
              ]}
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 rounded-2xl border border-[#EFEBF5] bg-[#FAF9FC] p-3 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={sSyncFee}
            onChange={(e) => setSSyncFee(e.target.checked)}
            className="mt-0.5 rounded border-slate-300 text-[#6D28D9] focus:ring-[#6D28D9]"
          />
          <span className="text-slate-700 leading-snug">
            <strong className="text-slate-900">Sync annual fee to target branch&apos;s fee structure</strong>
            <span className="block text-[11px] text-slate-500 mt-0.5">
              Custom fee overrides are preserved. Existing receipts and past attendance remain linked to their original branch.
            </span>
          </span>
        </label>

        {linkedDaycareCountForShift > 0 && sTargetBranchId && (
          <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2 text-xs text-[#065F46]">
            <strong>{linkedDaycareCountForShift}</strong> linked daycare enrollment
            {linkedDaycareCountForShift === 1 ? '' : 's'} will also move to{' '}
            <strong>{getBranchName(sTargetBranchId)}</strong>.
          </div>
        )}

        <div>
          <FieldLabel label="Remarks / Reason (Optional)" />
          <input
            value={sRemarks}
            onChange={(e) => setSRemarks(e.target.value)}
            maxLength={240}
            placeholder="e.g. Family relocated closer to new branch"
            className={inputClassName}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[#EFEBF5]">
          <button
            type="button"
            disabled={shiftingBranch}
            onClick={() => {
              setShiftModalOpen(false);
              setSError(null);
            }}
            className={secondaryButtonClassName}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={
              !sTargetBranchId || shiftEligibleToMove.length === 0 || shiftingBranch
            }
            className={primaryButtonClassName}
          >
            <ArrowRightLeft className="w-4 h-4" />
            <span>
              {shiftingBranch
                ? 'Shifting...'
                : `Shift ${shiftEligibleToMove.length} Student${shiftEligibleToMove.length === 1 ? '' : 's'}`}
            </span>
          </button>
        </div>
      </form>
    </Modal>
  );

  if ((dryRunResult || bulkResult) && (selectedDetailId === undefined || selectedDetailId === 'bulk-dry-run')) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Bulk Student Upload"
          title={bulkResult ? 'Bulk Students Enrolled' : 'Student Import Summary'}
          subtitle={
            bulkResult
              ? `${bulkResult.createdCount} student${bulkResult.createdCount === 1 ? '' : 's'} enrolled from "${bulkFileName}"`
              : `Student upload summary for "${bulkFileName}"`
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {dryRunResult && (
                <label className={`${secondaryButtonClassName} cursor-pointer`}>
                  <Upload className="w-4 h-4 text-[#6D28D9]" />
                  <span>{dryRunLoading ? 'Checking...' : 'Upload Fixed File'}</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    disabled={dryRunLoading}
                    onChange={handleExcelFileUpload}
                    className="hidden"
                  />
                </label>
              )}
              <button
                type="button"
                onClick={resetBulkUploadState}
                className={secondaryButtonClassName}
              >
                <ArrowLeft className="w-4 h-4 text-slate-600" />
                <span>Back to Students</span>
              </button>
            </div>
          }
        />

        {dryRunLoading && (
          <div className="luxury-card rounded-3xl px-5 py-8 text-center space-y-2">
            <RefreshCw className="w-6 h-6 text-[#6D28D9] animate-spin mx-auto" />
            <p className="text-sm font-bold text-[#5B21B6]">Running Dry Run Verification...</p>
            <p className="text-xs text-slate-600">
              Checking mandatory fields, classes, divisions, fee structures, and duplicate entries.
            </p>
          </div>
        )}

        {bulkUploadError && (
          <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-3 text-xs font-semibold text-[#BE123C] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{bulkUploadError}</span>
          </div>
        )}

        {dryRunResult && !dryRunLoading && (
          <div className="space-y-5">
            {/* Dry Run KPI Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <KpiCard
                label="Total Excel Entries"
                value={dryRunResult.totalCount}
                subtitle={bulkFileName}
                icon={FileSpreadsheet}
                tone="lavender"
              />
              <KpiCard
                label="Ready & Complete"
                value={dryRunResult.validCount}
                subtitle="All mandatory fields verified"
                icon={CheckCircle2}
                tone="emerald"
              />
              <KpiCard
                label="Incomplete / Errors"
                value={dryRunResult.errorCount}
                subtitle={
                  dryRunResult.errorCount > 0
                    ? 'Fix in Excel before saving'
                    : 'Zero errors detected'
                }
                icon={AlertCircle}
                tone="rose"
              />
            </div>

            {/* Explicit Incomplete / Missing Fields Banner */}
            {dryRunResult.errorCount > 0 && (
              <div className="rounded-3xl border border-[#FECDD6] bg-[#FFF1F3] p-5 space-y-2.5">
                <div className="flex items-start gap-2.5 text-sm font-bold text-[#9F1239]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>
                    Dry run failed for {dryRunResult.errorCount} entr
                    {dryRunResult.errorCount === 1 ? 'y' : 'ies'}. Complete all mandatory fields in your Excel sheet and click Upload Fixed File:
                  </p>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1 pl-6 text-xs text-[#BE123C]">
                  {errorDryRunRows.map((errRow) => (
                    <p key={errRow.rowKey}>
                      • <strong>{errRow.sheetName} · Row #{errRow.rowNum}</strong>
                      {errRow.resolved.name ? ` (${errRow.resolved.name})` : ''}:{' '}
                      {errRow.errors.join(' · ')}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {/* Filter Bar & Confirmation */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1.5 rounded-2xl border border-[#EAE6F0] bg-white p-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setDryRunFilter('ALL')}
                  className={`px-3.5 py-1.5 rounded-xl font-semibold transition-colors ${
                    dryRunFilter === 'ALL'
                      ? 'bg-[#6D28D9] text-white'
                      : 'text-slate-700 hover:bg-[#FAF8FF]'
                  }`}
                >
                  All Entries ({dryRunResult.totalCount})
                </button>
                <button
                  type="button"
                  onClick={() => setDryRunFilter('ERRORS')}
                  className={`px-3.5 py-1.5 rounded-xl font-semibold transition-colors ${
                    dryRunFilter === 'ERRORS'
                      ? 'bg-[#BE123C] text-white'
                      : 'text-slate-700 hover:bg-[#FFF1F3]'
                  }`}
                >
                  Incomplete ({dryRunResult.errorCount})
                </button>
                <button
                  type="button"
                  onClick={() => setDryRunFilter('VALID')}
                  className={`px-3.5 py-1.5 rounded-xl font-semibold transition-colors ${
                    dryRunFilter === 'VALID'
                      ? 'bg-[#047857] text-white'
                      : 'text-slate-700 hover:bg-[#ECFDF5]'
                  }`}
                >
                  Verified ({dryRunResult.validCount})
                </button>
              </div>
            </div>

            {/* Full-Width Dry Run Data Table (Desktop) */}
            <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#EFEBF5] pastel-table-head text-slate-700 font-bold">
                      <th className="py-3.5 px-4">Sheet / Row</th>
                      <th className="py-3.5 px-4">Student &amp; Predicted Adm. No</th>
                      <th className="py-3.5 px-4">DOB &amp; Gender</th>
                      <th className="py-3.5 px-4">Branch, Class &amp; Division</th>
                      <th className="py-3.5 px-4">Primary Parent</th>
                      <th className="py-3.5 px-4 text-right">Net Fee</th>
                      <th className="py-3.5 px-4">Dry Run Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2EEF7]">
                    {filteredDryRunRows.map((r) => (
                      <tr key={r.rowKey} className={!r.valid ? 'bg-[#FFF1F3]/70' : 'hover:bg-[#FAF8FF]'}>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          <p className="font-semibold text-slate-900">{r.sheetName}</p>
                          <p className="text-[11px] text-slate-500">Row #{r.rowNum}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{r.resolved.name || '—'}</p>
                          <p className="text-[11px] text-slate-600">
                            {r.predictedAdmissionNo || 'Pending verification'}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          <p className="font-medium text-slate-900">{r.resolved.dob || 'Missing DOB'}</p>
                          <p className="text-[11px] text-slate-500">{r.resolved.gender}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          <p className="font-medium text-slate-900">{r.resolved.branchName}</p>
                          <p className="text-[11px] text-slate-600">
                            {r.resolved.className || '—'}
                            {r.resolved.divisionName ? ` · ${r.resolved.divisionName}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">
                            {r.resolved.parentName || '—'}
                            {r.resolved.parentRelation ? ` (${r.resolved.parentRelation})` : ''}
                          </p>
                          <p className="text-[11px] text-slate-600">{r.resolved.parentPhone || 'No mobile'}</p>
                          <p className="text-[11px] text-slate-600">{r.resolved.parentEmail || 'No email'}</p>
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-bold text-slate-900 whitespace-nowrap">
                          {formatINR(
                            Math.max(0, r.resolved.annualFee - r.resolved.discountAmount),
                          )}
                        </td>
                        <td className="py-3 px-4 min-w-[220px]">
                          {!r.valid ? (
                            <span className="inline-flex items-start gap-1.5 text-[#BE123C] font-semibold">
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span>{r.errors.join('; ')}</span>
                            </span>
                          ) : (
                            <StatusLabel label="Verified · Ready" tone="emerald" />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Dry Run Cards */}
            <div className="md:hidden space-y-3">
              {filteredDryRunRows.map((r) => (
                <div
                  key={r.rowKey}
                  className={`rounded-3xl border p-4 space-y-2 text-xs ${
                    !r.valid ? 'bg-[#FFF1F3] border-[#FECDD6]' : 'bg-white border-[#EAE6F0]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {r.resolved.name || 'Missing Name'}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        {r.sheetName} · Row #{r.rowNum}
                        {r.predictedAdmissionNo ? ` · ${r.predictedAdmissionNo}` : ''}
                      </p>
                    </div>
                    {r.valid ? (
                      <StatusLabel label="Verified" tone="emerald" />
                    ) : (
                      <StatusLabel label="Incomplete" tone="rose" />
                    )}
                  </div>
                  <div className="text-slate-700 space-y-0.5">
                    <p>
                      <strong>Class:</strong> {r.resolved.branchName} · {r.resolved.className || '—'}
                      {r.resolved.divisionName ? ` · ${r.resolved.divisionName}` : ''}
                    </p>
                    <p>
                      <strong>DOB &amp; Gender:</strong> {r.resolved.dob || '—'} · {r.resolved.gender}
                    </p>
                    <p>
                      <strong>Parent:</strong> {r.resolved.parentName || '—'} · {r.resolved.parentPhone || '—'} · {r.resolved.parentEmail || '—'}
                    </p>
                    <p className="font-semibold text-slate-900 tabular-nums">
                      Net Fee: {formatINR(Math.max(0, r.resolved.annualFee - r.resolved.discountAmount))}
                    </p>
                  </div>
                  {!r.valid && (
                    <p className="inline-flex items-start gap-1.5 text-[#BE123C] font-semibold pt-1 border-t border-[#FECDD6]">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{r.errors.join('; ')}</span>
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* Confirmation & Save Bar */}
            <div className="luxury-card rounded-3xl p-5 space-y-4">
              {dryRunResult.errorCount === 0 && dryRunResult.validCount > 0 ? (
                <label className="flex items-start gap-3 text-xs sm:text-sm font-medium text-slate-800 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={dryRunConfirmed}
                    onChange={(e) => setDryRunConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-[#DDD6FE] text-[#6D28D9] focus:ring-[#6D28D9]"
                  />
                  <span>
                    I have reviewed all <strong>{dryRunResult.validCount}</strong> verified student
                    entr{dryRunResult.validCount === 1 ? 'y' : 'ies'} in this dry run and confirm saving them to the school database.
                  </span>
                </label>
              ) : (
                <p className="text-xs sm:text-sm font-semibold text-[#BE123C]">
                  Saving is disabled until all {dryRunResult.errorCount} incomplete/invalid entr
                  {dryRunResult.errorCount === 1 ? 'y is' : 'ies are'} fixed in Excel and re-verified.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EFEBF5]">
                <span className="text-xs text-slate-600">
                  <strong>{dryRunResult.validCount}</strong> verified ·{' '}
                  <strong>{dryRunResult.errorCount}</strong> incomplete
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={resetBulkUploadState}
                    className={secondaryButtonClassName}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={
                      dryRunResult.errorCount > 0 ||
                      validDryRunRows.length === 0 ||
                      !dryRunConfirmed ||
                      bulkUploading
                    }
                    onClick={handleSubmitBulkUpload}
                    className={`${primaryButtonClassName} disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {bulkUploading
                        ? 'Saving Students...'
                        : `Confirm & Save ${validDryRunRows.length} Student${validDryRunRows.length === 1 ? '' : 's'}`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Post-Upload Confirmation Summary Page */}
        {bulkResult && (
          <div className="luxury-card rounded-3xl p-6 space-y-4 border-t-[3px] border-t-[#10B981]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {bulkResult.createdCount} Student{bulkResult.createdCount === 1 ? '' : 's'} Enrolled Successfully
                  </h2>
                  <p className="text-xs text-slate-600">
                    Admission numbers and fee ledgers are ready below.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={resetBulkUploadState}
                className={primaryButtonClassName}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>View All Students</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {bulkResult.students.map((s) => (
                <div
                  key={s.id}
                  className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-3.5 text-xs space-y-1"
                >
                  <p className="font-bold text-slate-900">{s.name}</p>
                  <p className="font-semibold text-[#047857]">{s.admissionNo}</p>
                  <p className="text-slate-700">
                    {getBranchName(s.branchId)} · {s.className}
                    {s.divisionName ? ` · ${s.divisionName}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const selectedStudentView = (() => {
    if (!selectedStudent) return null;
    const branchObj = branches.find((b) => b.id === selectedStudent.branchId) || null;
    const feeSnapshot = resolveStudentFeeSnapshot(
      selectedStudent,
      feeStructures,
      activeFeeHeads,
      academicSessions,
      branches,
      transactions,
    );
    const {
      mappedStructure,
      grossAnnualFee: effectiveAnnualFee,
      discountAmount: effectiveDiscountAmount,
      netFee,
      balance,
      feeState,
      effectiveDueDate,
      isAnnualDueWholeYear,
    } = feeSnapshot;
    const academicSessionYear =
      selectedStudent.academicYear?.trim() || branchObj?.academicYear || '2026-27';
    const studentTransactions = transactions
      .filter((t) => t.studentId === selectedStudent.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const activeStudentTransactions = studentTransactions.filter(
      (t) =>
        t.status !== 'Cancelled' &&
        (!t.academicYear ||
          t.academicYear.trim().toLowerCase() === academicSessionYear.toLowerCase()),
    );
    const studentAttendance = attendance
      .filter(
        (a) =>
          a.studentId === selectedStudent.id &&
          (!a.academicYear ||
            a.academicYear.trim().toLowerCase() === academicSessionYear.toLowerCase()),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
    const presentCount = studentAttendance.filter((a) => a.status !== 'Absent').length;
    const absentCount = studentAttendance.filter((a) => a.status === 'Absent').length;

    const mappedStructureTotal = mappedStructure
      ? getStructureTotal(mappedStructure, activeFeeHeads)
      : 0;
    const isSyncedToStructure =
      Boolean(mappedStructure) &&
      !selectedStudent.feeOverride &&
      Number(effectiveAnnualFee) === mappedStructureTotal;
    const studentHeadInfo = buildEffectiveStudentHeadAmounts(selectedStudent, mappedStructure);

    const openModifyFeeModal = () => {
      setFeeEditError(null);
      const hasStructure = Boolean(mappedStructure);
      const baseAmounts =
        hasStructure && mappedStructure
          ? Object.fromEntries(
              activeFeeHeads.map((h) => [h.id, getStructureHeadAmount(mappedStructure, h.id)]),
            )
          : studentHeadInfo.amounts;

      const savedDiscounts = selectedStudent.feeHeadDiscounts || {};
      const hasSavedHeadDiscounts = Object.values(savedDiscounts).some(
        (d) => Number(d?.value) > 0,
      );
      if (hasSavedHeadDiscounts) {
        setMHeadDiscounts(
          Object.fromEntries(
            Object.entries(savedDiscounts).map(([k, v]) => [
              k,
              {type: v.type === 'percent' ? 'percent' : 'fixed', value: Number(v.value) || 0},
            ]),
          ),
        );
      } else if ((selectedStudent.discountAmount ?? 0) > 0 && activeFeeHeads.length > 0) {
        const preferredHead =
          activeFeeHeads.find(
            (h) => h.id === 'fh-academic' && (baseAmounts[h.id] ?? 0) > 0,
          ) ||
          activeFeeHeads.find((h) => (baseAmounts[h.id] ?? 0) > 0) ||
          activeFeeHeads[0];
        setMHeadDiscounts(
          preferredHead
            ? {
                [preferredHead.id]: {
                  type: 'fixed',
                  value: Math.round(selectedStudent.discountAmount),
                },
              }
            : {},
        );
      } else {
        setMHeadDiscounts({});
      }

      setModifyFeeModalOpen(true);
    };

    const handleDownloadPdf = (
      suffix:
        | 'Profile'
        | 'Parent_Profile'
        | 'ID_Card_Portrait'
        | 'ID_Card_Horizontal'
        | 'Fee_Ledger',
    ) => {
      const prevTitle = document.title;
      const safeName = selectedStudent.name.replace(/[^A-Za-z0-9]+/g, '_');
      document.title = `${selectedStudent.admissionNo}_${safeName}_${suffix}`;
      window.print();
      window.setTimeout(() => {
        document.title = prevTitle;
      }, 500);
    };

    const handleDownloadIdCard = () => {
      handleDownloadPdf(
        idCardOrientation === 'portrait' ? 'ID_Card_Portrait' : 'ID_Card_Horizontal',
      );
    };

    const currentPdfSuffix =
      profileTab === 'fees'
        ? 'Fee_Ledger'
        : profileTab === 'parent-profile'
          ? 'Parent_Profile'
          : 'Profile';
    const currentPdfLabel =
      profileTab === 'fees'
        ? 'Download Fee PDF'
        : profileTab === 'parent-profile'
          ? 'Download Parent PDF'
          : 'Download Profile PDF';

    const secondaryContactMatches =
      Boolean(selectedStudent.secondaryParentPhone?.trim()) &&
      selectedStudent.secondaryParentPhone?.trim() !== selectedStudent.parentPhone?.trim();

    const renderIdCardCareDetails = (compact = false) => (
      <div
        className={`divide-y divide-slate-300/75 ${
          compact ? 'text-[10.5px]' : 'text-[11px]'
        }`}
      >
        <div className={`${compact ? 'py-1.5' : 'py-2'} flex items-start gap-2`}>
          <span
            className={`${
              compact ? 'w-5 h-5 mt-0.5' : 'w-5.5 h-5.5 mt-0.5'
            } rounded-md bg-[#D1FAE5] text-[#065F46] flex items-center justify-center shrink-0`}
          >
            <Phone className="w-3 h-3" />
          </span>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center justify-between gap-2">
              <p
                className={`font-bold text-slate-950 truncate ${
                  compact ? 'text-[11px]' : 'text-[11.5px]'
                }`}
              >
                {selectedStudent.parentName}
                {selectedStudent.parentRelation ? (
                  <span className="font-semibold text-slate-700 text-[10px]">
                    {' '}
                    ({selectedStudent.parentRelation})
                  </span>
                ) : null}
              </p>
              <span className="font-bold text-[#065F46] tabular-nums shrink-0">
                <PhoneLink phone={selectedStudent.parentPhone} />
              </span>
            </div>
            {secondaryContactMatches && (
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-slate-900 truncate text-[10.5px]">
                  {selectedStudent.secondaryParentName?.trim()
                    ? selectedStudent.secondaryParentName
                    : 'Alternate Contact'}
                  {selectedStudent.secondaryParentName?.trim() &&
                  selectedStudent.secondaryParentRelation ? (
                    <span className="font-medium text-slate-700 text-[9.5px]">
                      {' '}
                      ({selectedStudent.secondaryParentRelation})
                    </span>
                  ) : null}
                </p>
                <span className="font-bold text-[#065F46] tabular-nums shrink-0 text-[10.5px]">
                  <PhoneLink phone={selectedStudent.secondaryParentPhone} />
                </span>
              </div>
            )}
          </div>
        </div>

        <div
          className={`${
            compact ? 'py-1.5' : 'py-2'
          } flex items-start gap-2`}
        >
          <span
            className={`${
              compact ? 'w-5 h-5 mt-0.5' : 'w-5.5 h-5.5 mt-0.5'
            } rounded-md bg-[#FDE68A] text-[#92400E] flex items-center justify-center shrink-0`}
          >
            <HeartPulse className="w-3 h-3" />
          </span>
          <div className="min-w-0 flex-1">
            <span className="text-[9.5px] font-bold text-[#92400E] block leading-none">
              Care / Allergy
            </span>
            <p
              className={`${
                compact ? 'text-[10.5px] line-clamp-1' : 'text-[11px] line-clamp-2'
              } font-semibold text-slate-950 leading-snug mt-0.5`}
            >
              {selectedStudent.medicalNotes || 'No known allergies.'}
            </p>
          </div>
        </div>

        <div className={`${compact ? 'py-1.5' : 'py-2'} flex items-start gap-2`}>
          <span
            className={`${
              compact ? 'w-5 h-5 mt-0.5' : 'w-5.5 h-5.5 mt-0.5'
            } rounded-md bg-[#DBEAFE] text-[#1E40AF] flex items-center justify-center shrink-0`}
          >
            <MapPin className="w-3 h-3" />
          </span>
          <p
            className={`${
              compact ? 'text-[10.5px] line-clamp-1' : 'text-[11px] line-clamp-2'
            } font-semibold text-slate-900 leading-snug`}
          >
            {selectedStudent.address || '—'}
          </p>
        </div>
      </div>
    );

    const renderIdCardQrTile = (sizePx: number) => (
      <div className="shrink-0 rounded-lg bg-white p-0.5 shadow-xs">
        {idCardQrUrl ? (
          <img
            src={idCardQrUrl}
            alt={`QR code for ${selectedStudent.name}`}
            className="block rounded"
            style={{ width: `${sizePx}px`, height: `${sizePx}px` }}
          />
        ) : (
          <div
            className="rounded bg-white flex items-center justify-center text-slate-800"
            style={{ width: `${sizePx}px`, height: `${sizePx}px` }}
          >
            <QrCode className="w-5 h-5" />
          </div>
        )}
      </div>
    );

    const profilePageLabel =
      profileTab === 'id-card'
        ? 'ID Card'
        : profileTab === 'fees'
          ? 'Fee Section'
          : profileTab === 'parent-profile'
            ? 'Parent Profile'
            : 'Student Profile';

    const existingDaycareChild =
      daycareChildren.find(
        (dc) =>
          dc.studentId === selectedStudent.id ||
          (dc.childName.trim().toLowerCase() === selectedStudent.name.trim().toLowerCase() &&
            dc.parentPhone.replace(/\D/g, '') === selectedStudent.parentPhone.replace(/\D/g, '')),
      ) || null;

    const handleStudentPhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || uploadingPhoto) return;
      setPhotoError(null);
      setUploadingPhoto(true);
      try {
        const dataUrl = await readCompressedImageDataUrl(file, 640);
        await updateStudentPhoto(selectedStudent.id, dataUrl);
      } catch (err) {
        setPhotoError(err instanceof Error ? err.message : 'Unable to upload student photo.');
      } finally {
        setUploadingPhoto(false);
        if (photoFileInputRef.current) {
          photoFileInputRef.current.value = '';
        }
      }
    };

    const handleRemoveStudentPhoto = async () => {
      if (uploadingPhoto) return;
      if (!window.confirm(`Remove photo for ${selectedStudent.name}?`)) return;
      setPhotoError(null);
      setUploadingPhoto(true);
      try {
        await updateStudentPhoto(selectedStudent.id, null);
      } catch (err) {
        setPhotoError(err instanceof Error ? err.message : 'Unable to remove student photo.');
      } finally {
        setUploadingPhoto(false);
      }
    };

    return (
      <div className="space-y-4">
        <div className="no-print">
          <PageHeader
            eyebrow={`Student Dossier · ${profilePageLabel}`}
            title={selectedStudent.name}
            subtitle={`${selectedStudent.admissionNo} · ${getBranchName(selectedStudent.branchId)} · ${selectedStudent.className}${selectedStudent.divisionName ? ` · ${selectedStudent.divisionName}` : ''}`}
            actions={
              !isParentView ? (
                <button
                  type="button"
                  onClick={closeSubView}
                  className={secondaryButtonClassName}
                >
                  <ArrowLeft className="w-4 h-4 text-slate-600" />
                  <span>Back to Students</span>
                </button>
              ) : undefined
            }
          />

          <TabMenuBar
            tabs={[
              {
                key: 'profile',
                label: 'Student Profile',
                icon: User,
                activeTone: 'rose',
              },
              {
                key: 'parent-profile',
                label: 'Parent Profile',
                icon: Users,
                activeTone: 'amber',
              },
              {
                key: 'id-card',
                label: 'ID Card',
                icon: BadgeCheck,
                activeTone: 'lavender',
              },
              ...(!isParentView
                ? [
                    {
                      key: 'fees' as const,
                      label: 'Fee Section',
                      icon: ReceiptIndianRupee,
                      count: studentTransactions.length,
                      activeTone: 'emerald' as const,
                    },
                  ]
                : []),
            ]}
            activeKey={profileTab}
            onChange={handleProfileTabChange}
            className="mb-1"
          />

          {profileTab !== 'id-card' && (
            <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
              {!isParentView &&
                profileTab === 'profile' &&
                canManageDaycare &&
                existingDaycareChild &&
                onViewDaycareChild && (
                <button
                  type="button"
                  onClick={() => onViewDaycareChild(existingDaycareChild.id)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-semibold text-[#047857] hover:bg-[#D1FAE5] inline-flex items-center gap-1.5 shadow-2xs"
                >
                  <Baby className="w-4 h-4 text-[#047857]" />
                  <span>In Daycare · View</span>
                </button>
              )}
              {!isParentView &&
                profileTab === 'profile' &&
                canManageDaycare &&
                !existingDaycareChild &&
                onShiftToDaycare && (
                <button
                  type="button"
                  onClick={() => onShiftToDaycare(selectedStudent.id)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#A7F3D0] bg-gradient-to-r from-[#ECFDF5] to-[#F0FDF9] text-xs font-semibold text-[#047857] hover:from-[#D1FAE5] hover:to-[#ECFDF5] inline-flex items-center gap-1.5 shadow-2xs"
                >
                  <Baby className="w-4 h-4 text-[#047857]" />
                  <span>Shift to Daycare</span>
                </button>
              )}
              {!isParentView &&
                profileTab === 'profile' &&
                canEditStudent &&
                selectedStudent.promotedToSession?.trim() && (
                <span className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-semibold text-[#047857] inline-flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-[#059669]" />
                  <span>Promoted → {selectedStudent.promotedToSession}</span>
                </span>
              )}
              {!isParentView &&
                profileTab === 'profile' &&
                canEditStudent &&
                getPromotionEligibility(selectedStudent).canPromote && (
                <button
                  type="button"
                  onClick={() => openPromoteModal(selectedStudent)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#BFDBFE] bg-gradient-to-r from-[#EFF6FF] to-[#F5F3FF] text-xs font-semibold text-[#1D4ED8] hover:from-[#DBEAFE] hover:to-[#EDE9FE] inline-flex items-center gap-1.5 shadow-2xs"
                >
                  <GraduationCap className="w-4 h-4 text-[#2563EB]" />
                  <span>Promote to Next Class</span>
                </button>
              )}
              {!isParentView && profileTab === 'profile' && canShiftBranch && (
                <button
                  type="button"
                  onClick={() => openShiftBranchModal([selectedStudent])}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] text-xs font-semibold text-[#6D28D9] hover:bg-[#EDE9FE] inline-flex items-center gap-1.5 shadow-2xs"
                >
                  <ArrowRightLeft className="w-4 h-4" />
                  <span>Shift Branch</span>
                </button>
              )}
              {!isParentView && profileTab === 'profile' && canEditStudent && (
                <button
                  type="button"
                  onClick={() => openEditProfile(selectedStudent)}
                  className={secondaryButtonClassName}
                >
                  <Pencil className="w-4 h-4 text-[#6D28D9]" />
                  <span>Edit Profile</span>
                </button>
              )}
              {profileTab === 'parent-profile' && canEditParentProfile && (
                <button
                  type="button"
                  onClick={() => {
                    setExpandAddParentOnOpen(false);
                    setParentProfileModalOpen(true);
                  }}
                  className={secondaryButtonClassName}
                >
                  <Pencil className="w-4 h-4 text-[#B45309]" />
                  <span>Edit Parent Profile</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleDownloadPdf(currentPdfSuffix)}
                className={primaryButtonClassName}
              >
                <Download className="w-4 h-4" />
                <span>{currentPdfLabel}</span>
              </button>
              {!isParentView && profileTab === 'profile' && canDeleteStudent && (
                <button
                  type="button"
                  onClick={async () => {
                    if (
                      window.confirm(
                        `Remove student "${selectedStudent.name}" (${selectedStudent.admissionNo})?`,
                      )
                    ) {
                      await deleteStudent(selectedStudent.id);
                      closeSubView();
                    }
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Student</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* ============================================================ */}
        {/* TAB 1: CREATIVE EDITORIAL STUDENT PROFILE SHEET (PDF-READY)  */}
        {/* ============================================================ */}
        {profileTab === 'profile' && (
          <div className="pb-2 grid grid-cols-1 xl:grid-cols-12 gap-5 items-start print:block print:overflow-visible print:pb-0">
            <div className="xl:col-span-8 min-w-0">
              <div className="printable-document a4-sheet w-full max-w-[794px] sm:min-h-[1040px] mx-auto rounded-2xl border border-[#DDD6FE] bg-white shadow-[0_18px_46px_-18px_rgba(30,27,75,0.16)] overflow-hidden flex flex-col">
              <div className="h-[5px] w-full pastel-ribbon shrink-0" />

              {/* Top School Details Header (School Info Only) */}
              <div className="px-4 py-4 sm:px-7 sm:py-5 print:px-7 print:py-5 bg-gradient-to-r from-white via-[#F0FDF7] to-[#FFF1F3] border-b border-[#EFEBF5] flex flex-col sm:flex-row print:flex-row items-start sm:items-center print:items-center justify-between gap-3 sm:gap-4 print:gap-4 shrink-0 print-avoid-break">
                <div className="flex items-center gap-3 sm:gap-4 print:gap-4 min-w-0">
                  <img
                    src="/logo.jpg"
                    alt="Sanskar Pre-school and Daycare"
                    className="h-11 sm:h-14 print:h-14 w-auto object-contain shrink-0 mix-blend-multiply"
                  />
                  <div className="space-y-0.5 min-w-0">
                    <h2 className="text-lg sm:text-xl print:text-xl font-bold tracking-tight text-slate-900 leading-tight">
                      Sanskar Pre-school &amp; Daycare
                    </h2>
                    <p className="text-xs font-bold text-[#6D28D9]">
                      {branchObj?.name || getBranchName(selectedStudent.branchId)}
                      {branchObj?.code ? ` (${branchObj.code})` : ''}
                    </p>
                    <p className="text-xs font-semibold text-slate-700">
                      Academic Session: <strong className="text-slate-900">{academicSessionYear}</strong>
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-start sm:items-end print:items-end gap-1.5 shrink-0 text-[11px] text-left sm:text-right print:text-right w-full sm:w-auto sm:max-w-[215px] print:max-w-[215px]">
                  <p className="font-medium text-slate-700 flex items-start flex-row sm:flex-row-reverse print:flex-row-reverse gap-1.5 leading-snug">
                    <MapPin className="w-3.5 h-3.5 text-[#BE123C] shrink-0 mt-0.5" />
                    <span>{branchObj?.address || 'Campus'}</span>
                  </p>
                  {branchObj?.phone && (
                    <div className="font-semibold text-slate-800 flex items-center flex-row sm:flex-row-reverse print:flex-row-reverse gap-1.5 tabular-nums">
                      <CallIconButton phone={branchObj.phone} label={branchObj.name} size="sm" />
                      <Phone className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0 hidden print:inline" />
                      <PhoneLink phone={branchObj.phone} />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex-1 p-4 sm:p-7 print:p-7 flex flex-col justify-between gap-4 sm:gap-5 print:gap-5">
                <div className="space-y-4">
                  {/* Section 1: Photo + Student-Only Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 gap-4 sm:gap-5 print:gap-5 items-start print-avoid-break">
                    {/* Student Photo Column */}
                    <div className="sm:col-span-3 print:col-span-3 flex flex-col items-center gap-2">
                      <input
                        ref={photoFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleStudentPhotoFileChange}
                        className="hidden"
                      />
                      {selectedStudent.photoUrl ? (
                        <div className="w-28 sm:w-36 print:w-36 aspect-[4/5] rounded-2xl border-2 border-[#DDD6FE] bg-white overflow-hidden relative shadow-xs">
                          <img
                            src={resolveStorageUrl(selectedStudent.photoUrl)}
                            alt={selectedStudent.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-28 sm:w-36 print:w-36 aspect-[4/5] rounded-2xl border-2 border-dashed border-[#C4B5FD] bg-gradient-to-b from-[#FAF8FF] to-[#FFF5F7] p-2.5 flex flex-col items-center justify-center text-center relative shadow-xs">
                          <span className="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#DDD6FE] text-[#6D28D9]">
                            {getInitials(selectedStudent.name)}
                          </span>
                          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-white border border-[#DDD6FE] text-[#7C3AED] flex items-center justify-center mb-1.5 sm:mb-2 shadow-2xs">
                            <Camera className="w-4 h-4 sm:w-5 sm:h-5" />
                          </div>
                          <p className="text-[11px] sm:text-xs font-bold text-slate-800">Student Photo</p>
                          <p className="text-[9.5px] sm:text-[10px] font-medium text-slate-500 mt-0.5">
                            Placeholder (35 × 45 mm)
                          </p>
                        </div>
                      )}
                      {canUploadStudentPhoto && (
                        <div className="no-print flex flex-wrap items-center justify-center gap-1.5">
                          <button
                            type="button"
                            disabled={uploadingPhoto}
                            onClick={() => photoFileInputRef.current?.click()}
                            className="px-2.5 py-1 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-[11px] font-semibold text-[#5B21B6] hover:bg-[#EDE9FE] inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <Camera className="w-3 h-3" />
                            <span>
                              {uploadingPhoto
                                ? 'Saving...'
                                : selectedStudent.photoUrl
                                  ? 'Change Photo'
                                  : 'Upload Photo'}
                            </span>
                          </button>
                          {selectedStudent.photoUrl && (
                            <button
                              type="button"
                              disabled={uploadingPhoto}
                              onClick={handleRemoveStudentPhoto}
                              aria-label="Remove student photo"
                              className="px-2 py-1 rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-[11px] font-semibold text-[#BE123C] hover:bg-[#FFE4E8] disabled:opacity-50"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                      {photoError && (
                        <p className="no-print text-[10.5px] text-[#BE123C] text-center font-medium">
                          {photoError}
                        </p>
                      )}
                    </div>

                    {/* Student Bio, Academic & Health Details */}
                    <div className="sm:col-span-9 print:col-span-9 space-y-3 min-w-0">
                      <div className="rounded-2xl bg-gradient-to-r from-[#FAF8FF] via-white to-[#FFF5F7] border border-[#DDD6FE]/80 px-3.5 py-3 sm:px-4 flex flex-col sm:flex-row print:flex-row items-start sm:items-center print:items-center justify-between gap-2.5 sm:gap-3">
                        <div className="min-w-0">
                          <p className="text-[10.5px] font-semibold text-[#6D28D9]">
                            Student Details
                          </p>
                          <h3 className="text-lg sm:text-xl print:text-xl font-bold tracking-tight text-slate-900 leading-snug break-words">
                            {selectedStudent.name}
                          </h3>
                          <p className="text-xs font-medium text-slate-600 mt-0.5">
                            Admission No:{' '}
                            <strong className="text-[#BE123C]">{selectedStudent.admissionNo}</strong>
                          </p>
                          {selectedStudent.promotionHistory &&
                            selectedStudent.promotionHistory.length > 0 && (
                              <p className="text-[11px] font-medium text-[#1D4ED8] mt-0.5">
                                Promoted from {selectedStudent.promotionHistory[0].fromClass} (AY{' '}
                                {selectedStudent.promotionHistory[0].fromAcademicYear})
                              </p>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <span className="inline-flex items-center rounded-full border border-[#DDD6FE] bg-white px-3 py-1 text-xs font-bold text-slate-900">
                            {selectedStudent.className}
                          </span>
                          {selectedStudent.divisionName && (
                            <StatusLabel
                              label={selectedStudent.divisionName}
                              tone={getDivisionTone(selectedStudent.divisionName)}
                            />
                          )}
                          <StatusLabel
                            label={selectedStudent.status}
                            tone={getToneForStatus(selectedStudent.status)}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 print:grid-cols-3 gap-2.5 sm:gap-3 print:gap-3 text-xs">
                        <div className="rounded-2xl border border-[#EAE6F0] bg-[#FCFBFE] px-3 sm:px-3.5 py-2.5">
                          <span className="text-[10.5px] font-bold text-slate-500 block">
                            Date of Birth
                          </span>
                          <span className="text-sm font-bold text-slate-900 mt-0.5 block tabular-nums">
                            {formatShortDate(selectedStudent.dob)}
                          </span>
                        </div>
                        <div className="rounded-2xl border border-[#EAE6F0] bg-[#FCFBFE] px-3 sm:px-3.5 py-2.5">
                          <span className="text-[10.5px] font-bold text-slate-500 block">
                            Gender
                          </span>
                          <span className="text-sm font-bold text-slate-900 mt-0.5 block">
                            {selectedStudent.gender}
                          </span>
                        </div>
                        <div className="col-span-2 sm:col-span-1 print:col-span-1 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3]/65 px-3 sm:px-3.5 py-2.5">
                          <span className="text-[10.5px] font-bold text-[#9F1239] block">
                            Blood Group
                          </span>
                          <span className="text-sm font-bold text-[#BE123C] mt-0.5 block">
                            {selectedStudent.bloodGroup || 'O+'}
                          </span>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF9E7] px-3.5 py-2.5 text-xs">
                        <span className="text-[10.5px] font-bold text-[#B45309] flex items-center gap-1.5">
                          <HeartPulse className="w-3.5 h-3.5" />
                          Health &amp; Allergy Notes
                        </span>
                        <p className="text-xs font-semibold text-slate-800 mt-0.5 leading-relaxed">
                          {selectedStudent.medicalNotes || 'No known allergies.'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Contact & Residential Address */}
                  <div className="space-y-2.5 pt-2 border-t border-[#EFEBF5] print-avoid-break">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-xl bg-[#FFF1F3] text-[#BE123C] flex items-center justify-center">
                        <Phone className="w-3.5 h-3.5" />
                      </span>
                      <h3 className="text-xs font-semibold text-slate-800">
                        Contact &amp; Address
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-[auto_auto_minmax(0,1fr)] print:grid-cols-[auto_auto_minmax(0,1fr)] gap-2.5 sm:gap-3 print:gap-3 text-xs">
                      <div className="rounded-2xl border border-[#EAE6F0] bg-[#FCFBFE] px-3.5 py-3 sm:whitespace-nowrap print:whitespace-nowrap">
                        <span className="text-[10.5px] font-bold text-slate-500 block">
                          Primary Contact Phone
                        </span>
                        <div className="mt-1 flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 tabular-nums">
                            <PhoneLink phone={selectedStudent.parentPhone} />
                          </span>
                          <CallIconButton
                            phone={selectedStudent.parentPhone}
                            label={selectedStudent.parentName}
                            size="sm"
                          />
                        </div>
                      </div>
                      <div className="rounded-2xl border border-[#EAE6F0] bg-[#FCFBFE] px-3.5 py-3 sm:whitespace-nowrap print:whitespace-nowrap min-w-0">
                        <span className="text-[10.5px] font-bold text-slate-500 block">
                          Family Email
                        </span>
                        <span className="text-xs font-bold text-slate-900 mt-1 block break-words">
                          {selectedStudent.parentEmail || '—'}
                        </span>
                      </div>
                      <div className="rounded-2xl border border-[#EAE6F0] bg-[#FCFBFE] px-3.5 py-3 min-w-0">
                        <span className="text-[10.5px] font-bold text-slate-500 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#BE123C]" />
                          Residential Address
                        </span>
                        <p className="text-xs font-semibold text-slate-800 mt-1 leading-relaxed">
                          {selectedStudent.address || '—'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Parents & Guardians Band */}
                  <div className="space-y-3 pt-2 border-t border-[#EFEBF5] print-avoid-break">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center">
                          <Users className="w-3.5 h-3.5" />
                        </span>
                        <h3 className="text-xs font-semibold text-slate-800">
                          Parents &amp; Guardians
                        </h3>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {/* Primary Parent */}
                      <div className="rounded-2xl border border-[#BFDBFE] bg-gradient-to-br from-[#F8FBFF] to-white p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFF6FF] pb-2">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <p className="text-sm font-bold text-slate-900">
                              {selectedStudent.parentName}
                            </p>
                            <p className="text-[11px] font-semibold text-[#1D4ED8]">
                              Primary Guardian
                              {selectedStudent.parentRelation ? ` · ${selectedStudent.parentRelation}` : ''}
                              {selectedStudent.parentOccupation ? ` · ${selectedStudent.parentOccupation}` : ''}
                            </p>
                          </div>
                          <StatusLabel label="Primary Contact" tone="emerald" />
                        </div>
                        <div className="flex flex-col sm:flex-row sm:flex-wrap print:flex-row print:flex-wrap items-start gap-x-5 gap-y-1.5 text-xs">
                          <div className="font-semibold text-slate-800 flex items-center gap-1.5 tabular-nums whitespace-nowrap shrink-0">
                            <Phone className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                            <PhoneLink phone={selectedStudent.parentPhone} />
                            <CallIconButton
                              phone={selectedStudent.parentPhone}
                              label={selectedStudent.parentName}
                              size="sm"
                            />
                          </div>
                          <p className="font-semibold text-slate-800 flex items-center gap-1.5 max-w-full break-words">
                            <Mail className="w-3.5 h-3.5 text-[#6D28D9] shrink-0" />
                            <span>{selectedStudent.parentEmail}</span>
                          </p>
                          <p className="text-[11.5px] text-slate-600 flex items-start gap-1.5 min-w-0 sm:min-w-[220px] print:min-w-[220px] flex-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span className="leading-snug">{selectedStudent.address || '—'}</span>
                          </p>
                        </div>
                      </div>

                      {/* Secondary Parent (or Clean Placeholder Notice) */}
                      {selectedStudent.secondaryParentName ? (
                        <div className="rounded-2xl border border-[#DDD6FE] bg-gradient-to-br from-[#FAF8FF] to-white p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F5F3FF] pb-2">
                            <div className="flex items-baseline gap-2 flex-wrap">
                              <p className="text-sm font-bold text-slate-900">
                                {selectedStudent.secondaryParentName}
                              </p>
                              <p className="text-[11px] font-semibold text-[#6D28D9]">
                                Secondary Guardian
                                {selectedStudent.secondaryParentRelation
                                  ? ` · ${selectedStudent.secondaryParentRelation}`
                                  : ''}
                                {selectedStudent.secondaryParentOccupation
                                  ? ` · ${selectedStudent.secondaryParentOccupation}`
                                  : ''}
                              </p>
                            </div>
                            <StatusLabel label="Emergency Contact" tone="lavender" />
                          </div>
                          <div className="flex flex-col sm:flex-row sm:flex-wrap print:flex-row print:flex-wrap items-start gap-x-5 gap-y-1.5 text-xs">
                            <div className="font-semibold text-slate-800 flex items-center gap-1.5 tabular-nums whitespace-nowrap shrink-0">
                              <Phone className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                              <PhoneLink phone={selectedStudent.secondaryParentPhone} />
                              <CallIconButton
                                phone={selectedStudent.secondaryParentPhone}
                                label={selectedStudent.secondaryParentName}
                                size="sm"
                              />
                            </div>
                            <p className="font-semibold text-slate-800 flex items-center gap-1.5 max-w-full break-words">
                              <Mail className="w-3.5 h-3.5 text-[#6D28D9] shrink-0" />
                              <span>{selectedStudent.secondaryParentEmail || '—'}</span>
                            </p>
                            <p className="text-[11.5px] text-slate-600 flex items-start gap-1.5 min-w-0 sm:min-w-[220px] print:min-w-[220px] flex-1">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                              <span className="leading-snug">{selectedStudent.address || '—'}</span>
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-dashed border-[#E5E0EE] bg-[#FAF9FC] px-4 py-3 flex flex-col sm:flex-row print:flex-row items-start sm:items-center print:items-center justify-between gap-1.5 sm:gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-slate-700">Secondary Guardian</span>
                          <span>No secondary parent details recorded for this student.</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Attendance Summary Strip */}
                  <div className="pt-2 border-t border-[#EFEBF5] print-avoid-break">
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                        <CalendarDays className="w-3.5 h-3.5 text-[#6D28D9]" />
                        <span>Attendance Summary ({studentAttendance.length} Days)</span>
                      </p>
                      <div className="grid grid-cols-2 gap-2 sm:gap-3 print:gap-3 text-center text-xs">
                        <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] py-2.5 px-2 sm:px-3">
                          <p className="font-bold text-[#047857] text-sm tabular-nums">{presentCount}</p>
                          <p className="text-[10.5px] font-semibold text-[#065F46]">Present</p>
                        </div>
                        <div className="rounded-xl border border-[#FECDD6] bg-[#FFF1F3] py-2.5 px-2 sm:px-3">
                          <p className="font-bold text-[#BE123C] text-sm tabular-nums">{absentCount}</p>
                          <p className="text-[10.5px] font-semibold text-[#9F1239]">Absent</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Document Footer (Pinned to Bottom of A4 Sheet) */}
                <div className="pt-4 border-t border-[#EFEBF5] flex flex-col sm:flex-row print:flex-row items-start sm:items-center print:items-center justify-between gap-1.5 sm:gap-2 text-[11px] text-slate-500 print-avoid-break">
                  <span>Official Student Profile · Sanskar Pre-school and Daycare</span>
                  <span className="font-semibold text-slate-700">Principal / Authorised Signature</span>
                </div>
              </div>
            </div>
            </div>
            <div className="xl:col-span-4 no-print">
              <StudentDocumentsPanel
                layout="vertical"
                studentId={selectedStudent.id}
                studentName={selectedStudent.name}
                canUpload={canUploadStudentDocs}
                canDelete={canDeleteStudentDocs}
              />
            </div>
            <div className="xl:col-span-12 no-print">
              <StoreCouponsPanel student={selectedStudent} isParentView={isParentView} />
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB: PARENT PROFILE (Single or Both Parents + Photos)        */}
        {/* ============================================================ */}
        {profileTab === 'parent-profile' && (() => {
          const hasBothParents = hasSecondaryParentDetails(selectedStudent);
          const guardians = [
            {
              key: 'primary',
              roleLabel: hasBothParents ? 'Primary Contact' : 'Parent / Guardian',
              roleTone: 'bg-[#F5F3FF] border-[#E9D5FF] text-[#6D28D9]',
              accentBar: 'from-[#8B5CF6] via-[#A78BFA] to-[#C4B5FD]',
              name: selectedStudent.parentName || '—',
              relation:
                selectedStudent.parentRelation ||
                inferParentRelation({
                  parentName: selectedStudent.parentName,
                  parentRelation: selectedStudent.parentRelation,
                }) ||
                'Parent',
              phone: selectedStudent.parentPhone || '',
              email: selectedStudent.parentEmail || '',
              occupation: selectedStudent.parentOccupation || '',
              photoUrl: selectedStudent.parentPhotoUrl
                ? resolveStorageUrl(selectedStudent.parentPhotoUrl)
                : '',
            },
            ...(hasBothParents
              ? [
                  {
                    key: 'secondary',
                    roleLabel: 'Secondary Contact',
                    roleTone: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]',
                    accentBar: 'from-[#10B981] via-[#34D399] to-[#6EE7B7]',
                    name: selectedStudent.secondaryParentName || '—',
                    relation:
                      selectedStudent.secondaryParentRelation ||
                      inferParentRelation({
                        parentName: selectedStudent.secondaryParentName,
                        parentRelation: selectedStudent.secondaryParentRelation,
                      }) ||
                      'Parent',
                    phone: selectedStudent.secondaryParentPhone || '',
                    email: selectedStudent.secondaryParentEmail || '',
                    occupation: selectedStudent.secondaryParentOccupation || '',
                    photoUrl: selectedStudent.secondaryParentPhotoUrl
                      ? resolveStorageUrl(selectedStudent.secondaryParentPhotoUrl)
                      : '',
                  },
                ]
              : []),
          ];

          return (
            <div className="space-y-4">
              {/* Summary Strip */}
              <div className="luxury-card rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
                    {hasBothParents ? (
                      <Users className="w-5 h-5" />
                    ) : (
                      <User className="w-5 h-5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-slate-900">Parent Profile</h2>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      Guardian details &amp; photos for {selectedStudent.name} ({selectedStudent.admissionNo})
                    </p>
                  </div>
                </div>

                {canEditParentProfile && (
                  <div className="no-print flex flex-wrap items-center gap-2">
                    {!hasBothParents && (
                      <button
                        type="button"
                        onClick={() => {
                          setExpandAddParentOnOpen(true);
                          setParentProfileModalOpen(true);
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-semibold text-[#047857] hover:bg-[#D1FAE5] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Parent</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setExpandAddParentOnOpen(false);
                        setParentProfileModalOpen(true);
                      }}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] text-xs font-semibold text-[#B45309] hover:bg-[#FEF3C7] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{hasBothParents ? 'Edit Parent Profile' : 'Edit Profile'}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Guardian Card(s) */}
              <div
                className={
                  hasBothParents
                    ? 'grid grid-cols-1 lg:grid-cols-2 gap-4'
                    : 'max-w-3xl'
                }
              >
                {guardians.map((g) => (
                  <div
                    key={g.key}
                    className="luxury-card rounded-3xl overflow-hidden border border-[#EAE6F0] bg-white"
                  >
                    <div className={`h-1.5 w-full bg-gradient-to-r ${g.accentBar}`} />
                    <div className="p-4 sm:p-6 flex flex-col sm:flex-row gap-5 items-center sm:items-start">
                      <div className="shrink-0">
                        {g.photoUrl ? (
                          <img
                            src={g.photoUrl}
                            alt={g.name}
                            className="w-28 h-36 sm:w-32 sm:h-40 rounded-2xl object-cover object-top border-2 border-[#EAE6F0] bg-slate-50 shadow-sm"
                          />
                        ) : (
                          <div
                            className={`w-28 h-36 sm:w-32 sm:h-40 rounded-2xl border-2 border-dashed border-[#DDD6FE] flex flex-col items-center justify-center shadow-2xs ${getPastelAvatarClass(
                              g.name || g.key,
                            )}`}
                          >
                            <span className="text-3xl font-semibold tracking-tight">
                              {getInitials(g.name || 'P')}
                            </span>
                            <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-wide opacity-75">
                              No Photo
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 w-full space-y-3 text-center sm:text-left">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${g.roleTone}`}
                            >
                              {g.roleLabel}
                            </span>
                            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                              {g.relation}
                            </span>
                          </div>
                          <h3 className="text-lg font-bold text-slate-900 break-words">
                            {g.name}
                          </h3>
                        </div>

                        <div className="divide-y divide-[#F3EFF8] rounded-2xl border border-[#EFEBF5] bg-[#FCFBFE] px-3.5 py-1 text-left">
                          <div className="py-2.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Phone className="w-4 h-4 text-[#059669] shrink-0" />
                              <div className="min-w-0">
                                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                                  Mobile Number
                                </p>
                                {g.phone ? (
                                  <PhoneLink
                                    phone={g.phone}
                                    className="text-sm font-semibold text-slate-900"
                                  />
                                ) : (
                                  <p className="text-sm font-medium text-slate-400">Not provided</p>
                                )}
                              </div>
                            </div>
                            {g.phone && (
                              <CallIconButton
                                phone={g.phone}
                                label={`Call ${g.name}`}
                                size="sm"
                                className="no-print shrink-0"
                              />
                            )}
                          </div>

                          <div className="py-2.5 flex items-start gap-2.5 min-w-0">
                            <Mail className="w-4 h-4 text-[#6D28D9] mt-0.5 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                                Email Address
                              </p>
                              {g.email ? (
                                <a
                                  href={`mailto:${g.email}`}
                                  className="text-sm font-medium text-slate-800 hover:text-[#6D28D9] hover:underline break-all"
                                >
                                  {g.email}
                                </a>
                              ) : (
                                <p className="text-sm font-medium text-slate-400">Not provided</p>
                              )}
                            </div>
                          </div>

                          <div className="py-2.5 flex items-start gap-2.5 min-w-0">
                            <Briefcase className="w-4 h-4 text-[#D97706] mt-0.5 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                                Occupation
                              </p>
                              <p
                                className={`text-sm ${
                                  g.occupation
                                    ? 'font-medium text-slate-800'
                                    : 'font-medium text-slate-400'
                                }`}
                              >
                                {g.occupation || 'Not provided'}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Residential Address Card */}
              <div className="luxury-card rounded-3xl p-4 sm:p-5 flex items-start gap-3 border border-[#EAE6F0]">
                <span className="w-10 h-10 rounded-2xl bg-[#FFF1F3] border border-[#FECDD6] text-[#BE123C] flex items-center justify-center shrink-0">
                  <MapPin className="w-4.5 h-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Residential Address
                  </p>
                  <p className="text-sm font-medium text-slate-800 mt-0.5 leading-relaxed">
                    {selectedStudent.address || 'Not provided'}
                  </p>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ============================================================ */}
        {/* TAB 2: PORTRAIT / HORIZONTAL STUDENT ID CARD WITH VIEW SWAP  */}
        {/* ============================================================ */}
        {profileTab === 'id-card' && (
          <div className="luxury-card rounded-3xl p-4 sm:p-6 space-y-4 overflow-hidden print:overflow-visible">
            <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEBF5] pb-3.5">
              <div>
                <h2 className="text-base font-bold text-slate-900">Student Identity Card</h2>
                <p className="text-[11.5px] font-medium text-slate-500">
                  {idCardOrientation === 'portrait'
                    ? 'Vertical Layout · 54 × 86 mm (CR80)'
                    : 'Horizontal Layout · 86 × 54 mm (CR80)'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end">
                <div
                  role="group"
                  aria-label="ID Card Orientation"
                  className="relative grid grid-cols-2 items-center rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-1 w-[196px] sm:w-[212px]"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-xl bg-[#4C1D95] shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      idCardOrientation === 'horizontal' ? 'translate-x-full' : 'translate-x-0'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setIdCardOrientation('portrait')}
                    className={`relative z-10 py-1.5 rounded-xl text-xs font-semibold text-center transition-colors duration-300 ${
                      idCardOrientation === 'portrait'
                        ? 'text-white'
                        : 'text-slate-700 hover:text-[#4C1D95]'
                    }`}
                  >
                    Vertical
                  </button>
                  <button
                    type="button"
                    onClick={() => setIdCardOrientation('horizontal')}
                    className={`relative z-10 py-1.5 rounded-xl text-xs font-semibold text-center transition-colors duration-300 ${
                      idCardOrientation === 'horizontal'
                        ? 'text-white'
                        : 'text-slate-700 hover:text-[#4C1D95]'
                    }`}
                  >
                    Horizontal
                  </button>
                </div>

                {!isParentView && (
                  <a
                    href={idCardPublicProfileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={secondaryButtonClassName}
                  >
                    <QrCode className="w-4 h-4 text-[#6D28D9]" />
                    <span>Preview Scanned Profile</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={handleDownloadIdCard}
                  className={primaryButtonClassName}
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {idCardOrientation === 'portrait'
                      ? 'Download Vertical PDF'
                      : 'Download Horizontal PDF'}
                  </span>
                </button>
              </div>
            </div>

            <div
              ref={idCardStageContainerRef}
              className="w-full flex items-center justify-center py-3 sm:py-5 overflow-hidden print:overflow-visible print:p-0"
            >
              <div
                className="id-card-print-stage relative shrink-0 transition-[width,height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  width: scaledStageWidth,
                  height: scaledStageHeight,
                  perspective: '1400px',
                }}
              >
                <div
                  aria-hidden={idCardOrientation !== 'portrait'}
                  className={
                    idCardOrientation === 'portrait'
                      ? 'printable-document id-card-print-slot absolute top-0 left-0 w-[330px] h-[524px] origin-top-left print:p-6'
                      : 'no-print pointer-events-none absolute top-0 left-0 w-[330px] h-[524px] origin-top-left'
                  }
                  style={{ transform: `scale(${portraitCardScale})` }}
                >
                  <div
                    className="w-full h-full flex items-center justify-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] print:!opacity-100 print:!transform-none"
                    style={{
                      opacity: idCardOrientation === 'portrait' ? 1 : 0,
                      transform:
                        idCardOrientation === 'portrait'
                          ? 'perspective(1400px) rotateY(0deg) rotateZ(0deg) scale(1)'
                          : 'perspective(1400px) rotateY(16deg) rotateZ(3deg) scale(0.9)',
                    }}
                  >
                    <div
                      className="print-avoid-break w-[330px] h-[524px] shrink-0 rounded-[22px] border-2 border-[#DDD6FE] bg-white shadow-[0_22px_54px_-14px_rgba(109,40,217,0.28)] overflow-hidden flex flex-col"
                      style={KIDS_DOODLE_BG_STYLE}
                    >
                  {/* Multicolor Preschool Crown Ribbon */}
                  <div
                    className="h-2 w-full shrink-0"
                    style={{
                      background:
                        'linear-gradient(90deg, #E11D48 0%, #F59E0B 34%, #10B981 68%, #6D28D9 100%)',
                    }}
                  />

                  {/* Clean Logo-Only Header (Transparent Logo, Pure White Doodle Surface) */}
                  <div className="px-5 py-3 text-center shrink-0">
                    <img
                      src="/logo-transparent.png"
                      alt="Sanskar Pre-school and Daycare"
                      className="h-[50px] w-auto object-contain mx-auto"
                    />
                  </div>

                  {/* Curved Berry-to-Violet Student Identity Hero */}
                  <div className="relative bg-gradient-to-br from-[#881337] via-[#BE123C] to-[#6D28D9] text-white px-5 pt-3.5 pb-6 flex items-center gap-3.5 shrink-0">
                    <div className="w-[80px] h-[98px] shrink-0 rounded-xl border-2 border-white ring-2 ring-[#FCD34D] bg-white shadow-md overflow-hidden flex flex-col items-center justify-center text-center relative z-10">
                      {selectedStudent.photoUrl ? (
                        <img
                          src={resolveStorageUrl(selectedStudent.photoUrl)}
                          alt={selectedStudent.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="px-1.5 flex flex-col items-center justify-center">
                          <div className="w-8 h-8 rounded-lg bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#B45309] flex items-center justify-center mb-1">
                            <Camera className="w-3.5 h-3.5" />
                          </div>
                          <span className="text-[10px] font-bold text-slate-800 leading-tight">
                            Student Photo
                          </span>
                          <span className="text-[9px] font-medium text-slate-500 mt-0.5">
                            {getInitials(selectedStudent.name)}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5 relative z-10">
                      <div>
                        <h3 className="text-[18px] font-bold tracking-tight text-white leading-snug break-words">
                          {selectedStudent.name}
                        </h3>
                        <p className="text-[12px] font-semibold text-[#FEF3C7] mt-0.5 truncate">
                          {selectedStudent.className}
                          {selectedStudent.divisionName ? ` · ${selectedStudent.divisionName}` : ''}
                        </p>
                      </div>

                      <div className="pt-1 border-t border-white/25">
                        <span className="text-[10px] font-medium text-white/80 block">
                          Admission No
                        </span>
                        <span className="text-[13px] font-bold text-white tabular-nums block leading-snug">
                          {selectedStudent.admissionNo}
                        </span>
                      </div>
                    </div>

                    {/* Smooth Storybook Wave Into Pure White Body */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 330 20"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute bottom-0 left-0 w-full h-4 text-white"
                      fill="currentColor"
                    >
                      <path d="M0,20 L0,8 Q82,0 165,10 T330,6 L330,20 Z" />
                    </svg>
                  </div>

                  {/* Pure White Kids-Doodle Open Details Body */}
                  <div className="flex-1 px-5 pt-2 pb-2.5 flex flex-col justify-between gap-1.5 min-h-0">
                    {/* Borderless Rule-Divided Bio Strip */}
                    <div className="grid grid-cols-3 divide-x divide-slate-300/75 pb-2 border-b border-dashed border-slate-300/80 text-center shrink-0">
                      <div className="px-1">
                        <span className="text-[9.5px] font-bold text-slate-700 block">
                          Birth Date
                        </span>
                        <span className="text-[11px] font-bold text-slate-950 tabular-nums block">
                          {formatShortDate(selectedStudent.dob)}
                        </span>
                      </div>
                      <div className="px-1">
                        <span className="text-[9.5px] font-bold text-slate-700 block">
                          Blood Group
                        </span>
                        <span className="text-[11.5px] font-bold text-[#9F1239] block">
                          {selectedStudent.bloodGroup || 'O+'}
                        </span>
                      </div>
                      <div className="px-1">
                        <span className="text-[9.5px] font-bold text-slate-700 block">
                          Session
                        </span>
                        <span className="text-[11px] font-bold text-[#4C1D95] tabular-nums block">
                          {academicSessionYear}
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 flex flex-col justify-center">
                      {renderIdCardCareDetails(false)}
                    </div>
                  </div>

                  {/* Rich Plum Campus Footer: QR on Left, Branch Name + Address + Contact on Right */}
                  <div className="bg-[#4C1D95] text-white px-4 pt-2 pb-4 flex items-center justify-between gap-3 shrink-0">
                    {renderIdCardQrTile(46)}
                    <div className="min-w-0 flex-1 text-right space-y-0.5">
                      <p className="text-[11px] font-bold text-white truncate">
                        {branchObj?.name || getBranchName(selectedStudent.branchId)}
                      </p>
                      <p className="text-[9px] font-medium text-[#EDE9FE] leading-snug line-clamp-2">
                        {branchObj?.address || 'Campus'}
                      </p>
                      <p className="text-[9.5px] font-semibold text-white tabular-nums">
                        Tel: {branchObj?.phone || '—'}
                      </p>
                    </div>
                  </div>
                  </div>
                  </div>
                </div>

                <div
                  aria-hidden={idCardOrientation !== 'horizontal'}
                  className={
                    idCardOrientation === 'horizontal'
                      ? 'printable-document id-card-print-slot absolute top-0 left-0 w-[524px] h-[330px] origin-top-left print:p-6'
                      : 'no-print pointer-events-none absolute top-0 left-0 w-[524px] h-[330px] origin-top-left'
                  }
                  style={{ transform: `scale(${horizontalCardScale})` }}
                >
                  <div
                    className="w-full h-full flex items-center justify-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] print:!opacity-100 print:!transform-none"
                    style={{
                      opacity: idCardOrientation === 'horizontal' ? 1 : 0,
                      transform:
                        idCardOrientation === 'horizontal'
                          ? 'perspective(1400px) rotateY(0deg) rotateZ(0deg) scale(1)'
                          : 'perspective(1400px) rotateY(-16deg) rotateZ(-3deg) scale(0.9)',
                    }}
                  >
                    <div className="print-avoid-break w-[524px] h-[330px] shrink-0 rounded-[22px] border-2 border-[#DDD6FE] bg-white shadow-[0_22px_54px_-14px_rgba(109,40,217,0.28)] overflow-hidden flex flex-col">
                  {/* Multicolor Preschool Crown Ribbon */}
                  <div
                    className="h-2 w-full shrink-0"
                    style={{
                      background:
                        'linear-gradient(90deg, #E11D48 0%, #F59E0B 34%, #10B981 68%, #6D28D9 100%)',
                    }}
                  />

                  {/* Asymmetric Two-Column Horizontal Layout */}
                  <div className="flex-1 grid grid-cols-[150px_1fr] min-h-0">
                    {/* Left Column: Full-Height Berry-to-Plum Photo & Class Spine */}
                    <div className="bg-gradient-to-b from-[#881337] via-[#BE123C] to-[#6D28D9] text-white px-3.5 py-4 flex flex-col items-center justify-center gap-3.5 text-center">
                      <div className="w-[90px] h-[110px] rounded-xl border-2 border-white ring-2 ring-[#FCD34D] bg-white shadow-md overflow-hidden flex flex-col items-center justify-center">
                        {selectedStudent.photoUrl ? (
                          <img
                            src={resolveStorageUrl(selectedStudent.photoUrl)}
                            alt={selectedStudent.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="px-1.5 flex flex-col items-center justify-center">
                            <div className="w-8 h-8 rounded-lg bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#B45309] flex items-center justify-center mb-1">
                              <Camera className="w-3.5 h-3.5" />
                            </div>
                            <span className="text-[10px] font-bold text-slate-800 leading-tight">
                              Student Photo
                            </span>
                            <span className="text-[9px] font-medium text-slate-500 mt-0.5">
                              {getInitials(selectedStudent.name)}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="w-full space-y-1.5 pt-2 border-t border-white/25">
                        <div>
                          <span className="text-[11px] font-bold text-[#FEF3C7] block truncate">
                            {selectedStudent.className}
                            {selectedStudent.divisionName
                              ? ` · ${selectedStudent.divisionName}`
                              : ''}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-1 text-[10px]">
                          <div>
                            <span className="text-[9px] font-medium text-white/75 block">
                              Admission No
                            </span>
                            <span className="text-[11.5px] font-bold text-white tabular-nums block truncate">
                              {selectedStudent.admissionNo}
                            </span>
                          </div>
                          <div>
                            <span className="text-[9px] font-medium text-white/75 block">
                              Session: <strong className="text-white">{academicSessionYear}</strong>
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Right Column: Pure White Kids-Doodle Details Canvas */}
                    <div
                      className="px-5 py-2.5 flex flex-col justify-between min-w-0 min-h-0"
                      style={KIDS_DOODLE_BG_STYLE}
                    >
                      {/* Clean Logo-Only Strip (Transparent Logo, Zero Extra Text) */}
                      <div className="flex items-center justify-center pb-1.5 border-b border-slate-200 shrink-0">
                        <img
                          src="/logo-transparent.png"
                          alt="Sanskar Pre-school and Daycare"
                          className="h-9 w-auto object-contain"
                        />
                      </div>

                      {/* Full Name + Rule-Separated Birth Date & Blood Group */}
                      <div className="flex items-center justify-between gap-2.5 py-1.5 border-b border-dashed border-slate-300/80 shrink-0">
                        <h3 className="text-[17px] font-bold tracking-tight text-slate-950 leading-snug break-words min-w-0 flex-1">
                          {selectedStudent.name}
                        </h3>
                        <div className="flex items-center divide-x divide-slate-300/75 shrink-0 text-right">
                          <div className="pr-2.5">
                            <span className="text-[9px] font-bold text-slate-700 block">
                              Birth Date
                            </span>
                            <span className="text-[10.5px] font-bold text-slate-950 tabular-nums block">
                              {formatShortDate(selectedStudent.dob)}
                            </span>
                          </div>
                          <div className="pl-2.5">
                            <span className="text-[9px] font-bold text-slate-700 block">
                              Blood
                            </span>
                            <span className="text-[11px] font-bold text-[#9F1239] block">
                              {selectedStudent.bloodGroup || 'O+'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Open Borderless Care & Contact Details */}
                      <div className="flex-1 flex flex-col justify-center">
                        {renderIdCardCareDetails(true)}
                      </div>
                    </div>
                  </div>

                  {/* Rich Plum Campus Footer: QR on Left, Branch Name + Address + Contact on Right */}
                  <div className="bg-[#4C1D95] text-white px-4 pt-1.5 pb-3.5 flex items-center justify-between gap-3 shrink-0">
                    {renderIdCardQrTile(40)}
                    <div className="min-w-0 flex-1 text-right space-y-0.5">
                      <div className="flex items-center justify-end gap-2 min-w-0">
                        <span className="text-[11px] font-bold text-white truncate">
                          {branchObj?.name || getBranchName(selectedStudent.branchId)}
                        </span>
                        <span className="text-white/50">·</span>
                        <span className="text-[9.5px] font-semibold text-white tabular-nums whitespace-nowrap shrink-0">
                          Tel: {branchObj?.phone || '—'}
                        </span>
                      </div>
                      <p className="text-[9px] font-medium text-[#EDE9FE] leading-tight truncate">
                        {branchObj?.address || 'Campus'}
                      </p>
                    </div>
                  </div>
                  </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 3: SEPARATE FEE SECTION & PAYMENT RECEIPTS               */}
        {/* ============================================================ */}
        {profileTab === 'fees' && (
          <div className="printable-document space-y-5">
            {/* Print-Only Header for Fee Ledger PDF */}
            <div className="hidden print:flex items-center justify-between border-b border-[#EAE6F0] pb-4 mb-4">
              <div>
                <p className="text-xs font-bold text-[#047857]">
                  Sanskar Pre-school &amp; Daycare · Fee Ledger Statement
                </p>
                <h2 className="text-xl font-bold text-slate-900">
                  {selectedStudent.name} ({selectedStudent.admissionNo})
                </h2>
                <p className="text-xs text-slate-600">
                  {branchObj?.name || getBranchName(selectedStudent.branchId)} · {selectedStudent.className}
                  {selectedStudent.divisionName ? ` — ${selectedStudent.divisionName}` : ''}
                </p>
              </div>
              <img src="/logo.jpg" alt="Sanskar Logo" className="h-12 w-auto object-contain" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch print:grid-cols-12 print-avoid-break">
              {/* Left: Compact KPI Summary Cards (Decided Fee & Balance Highlighted) */}
              <div className="lg:col-span-5 xl:col-span-4 print:col-span-5 grid grid-cols-2 gap-2.5 sm:gap-3 content-start">
                <KpiCard
                  size="xs"
                  label="Annual Fee"
                  value={formatINR(effectiveAnnualFee)}
                  subtitle={`Discount: ${formatINR(effectiveDiscountAmount)}`}
                  icon={ReceiptIndianRupee}
                  tone="lavender"
                />
                <KpiCard
                  size="xs"
                  highlighted
                  label="Decided Fee"
                  value={formatINR(netFee)}
                  subtitle={
                    isAnnualDueWholeYear
                      ? `Valid till ${formatShortDate(effectiveDueDate)} · Full Year`
                      : `Due: ${formatShortDate(effectiveDueDate)}`
                  }
                  icon={Wallet}
                  tone="sky"
                />
                <KpiCard
                  size="xs"
                  label="Total Paid"
                  value={formatINR(selectedStudent.paidAmount)}
                  subtitle={`${activeStudentTransactions.length} receipt${activeStudentTransactions.length === 1 ? '' : 's'}`}
                  icon={CheckCircle2}
                  tone="emerald"
                />
                <KpiCard
                  size="xs"
                  highlighted
                  label="Pending Balance"
                  value={formatINR(balance)}
                  subtitle={`Status: ${feeState}`}
                  icon={AlertCircle}
                  tone={balance > 0 ? 'rose' : 'emerald'}
                />
              </div>

              {/* Right: Mapped Branch & Class Fee Structure + Modify Option */}
              <div className="lg:col-span-7 xl:col-span-8 print:col-span-7 luxury-card rounded-3xl p-4 sm:p-5 space-y-3.5 border-t-[3px] border-t-[#8B5CF6] flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3 border-b border-[#EFEBF5] pb-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span className="w-8 h-8 rounded-xl bg-[#F5F3FF] text-[#6D28D9] flex items-center justify-center shrink-0 mt-0.5">
                      <ReceiptIndianRupee className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900">
                        Fee Structure · {branchObj?.name || getBranchName(selectedStudent.branchId)} · {selectedStudent.className}
                      </h3>
                      <p className="text-xs text-slate-600">
                        Class-wise fee heads, discounts, and annual payable summary
                      </p>
                    </div>
                  </div>

                  {canEditStudent && (
                    <button
                      type="button"
                      onClick={openModifyFeeModal}
                      disabled={feeRefreshing}
                      className={`${primaryButtonClassName} shrink-0 no-print`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{feeRefreshing ? 'Syncing Fees...' : 'Modify Student Fee'}</span>
                    </button>
                  )}
                </div>

                {mappedStructure || studentHeadInfo.hasCustomHeads ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2.5 text-xs">
                    {activeFeeHeads.map((head) => {
                      const effectiveAmt = studentHeadInfo.amounts[head.id] ?? 0;
                      const classAmt = mappedStructure
                        ? getStructureHeadAmount(mappedStructure, head.id)
                        : 0;
                      const discRule = selectedStudent.feeHeadDiscounts?.[head.id];
                      const discRs = computeFeeHeadDiscountRupees(effectiveAmt, discRule);
                      const netHeadAmt = Math.max(0, effectiveAmt - discRs);
                      const isHeadModified =
                        studentHeadInfo.hasCustomHeads &&
                        Boolean(mappedStructure) &&
                        effectiveAmt !== classAmt;
                      const termSplit =
                        head.frequency === 'Term' && netHeadAmt > 0
                          ? splitTermAmount(netHeadAmt)
                          : null;
                      return (
                        <div
                          key={head.id}
                          className={`rounded-2xl border px-3 py-2.5 ${
                            isHeadModified
                              ? 'border-[#FDE68A] bg-[#FFFBEB]'
                              : discRs > 0
                                ? 'border-[#A7F3D0] bg-[#ECFDF5]/60'
                                : 'border-[#EAE6F0] bg-[#FAF8FF]'
                          }`}
                        >
                          <span className="text-[11px] font-medium text-slate-600 block truncate">
                            {head.name}
                          </span>
                          <span className="text-sm font-bold text-slate-900 tabular-nums mt-0.5 block">
                            {formatINR(effectiveAmt)}
                          </span>
                          {discRs > 0 && discRule && (
                            <span className="text-[10.5px] font-semibold text-[#047857] tabular-nums block mt-0.5">
                              -{formatINR(discRs)} (
                              {discRule.type === 'percent' ? `${discRule.value}%` : 'Fixed'}) · Net{' '}
                              {formatINR(netHeadAmt)}
                            </span>
                          )}
                          {termSplit && (
                            <span className="text-[10px] font-medium text-[#5B21B6] tabular-nums block mt-0.5">
                              T1 (Till 31 Oct): {formatINR(termSplit.term1)} · T2 (Nov Onwards):{' '}
                              {formatINR(termSplit.term2)}
                            </span>
                          )}
                          {isHeadModified && (
                            <span className="text-[10px] font-medium text-[#92400E] tabular-nums block mt-0.5">
                              Class: {formatINR(classAmt)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-2.5">
                      <span className="text-[11px] font-semibold text-[#5B21B6] block">
                        {isSyncedToStructure ? 'Structure Total' : 'Student Fee Total'}
                      </span>
                      <span className="text-sm font-bold text-[#4C1D95] tabular-nums mt-0.5 block">
                        {formatINR(
                          studentHeadInfo.hasCustomHeads
                            ? activeFeeHeads.reduce(
                                (sum, h) => sum + (studentHeadInfo.amounts[h.id] ?? 0),
                                0,
                              )
                            : selectedStudent.annualFee,
                        )}
                      </span>
                      {selectedStudent.discountAmount > 0 && (
                        <span className="text-[10.5px] font-semibold text-[#047857] tabular-nums block mt-0.5">
                          Net: {formatINR(netFee)}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Configure a class fee structure under Fee Management for {branchObj?.name || getBranchName(selectedStudent.branchId)} · {selectedStudent.className}, or use Modify Student Fee to configure fee heads directly.
                  </p>
                )}
              </div>
            </div>

            <div className="luxury-card rounded-3xl p-5 sm:p-6 space-y-4 border-t-[3px] border-t-[#10B981] print-avoid-break">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEBF5] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-[#ECFDF5] text-[#047857] flex items-center justify-center">
                    <ReceiptIndianRupee className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Fee Receipts &amp; Ledger History ({studentTransactions.length})
                    </h3>
                    <p className="text-xs text-slate-600">
                      Complete tuition &amp; fee installment history for {selectedStudent.name}
                    </p>
                  </div>
                </div>
                <StatusLabel label={`Fee Status: ${feeState}`} tone={getToneForStatus(feeState)} />
              </div>

              {studentTransactions.length === 0 ? (
                <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-6 text-center text-xs text-slate-500">
                  No fee receipts recorded yet for this student.
                </div>
              ) : (
                <div className="rounded-2xl border border-[#EAE6F0] bg-white overflow-x-auto print:overflow-visible">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF8FF] border-b border-[#EFEBF5] text-slate-700 font-bold">
                        <th className="py-3 px-4">Receipt No</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Fee Head</th>
                        <th className="py-3 px-4">Payment Mode</th>
                        <th className="py-3 px-4">Remarks</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2EEF7]">
                      {studentTransactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                            <span>{tx.receiptNo}</span>
                            {tx.academicYear &&
                              tx.academicYear.trim().toLowerCase() !==
                                academicSessionYear.toLowerCase() && (
                                <span className="ml-1.5 inline-flex items-center rounded-full border border-[#FDE68A] bg-[#FEF9E7] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                                  AY {tx.academicYear}
                                </span>
                              )}
                          </td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                            {formatShortDate(tx.date)}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">{tx.feeHead}</td>
                          <td className="py-3 px-4 text-slate-700">{tx.paymentMode}</td>
                          <td className="py-3 px-4 text-slate-600">{tx.remarks || '—'}</td>
                          <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatINR(tx.amount)}
                          </td>
                          <td className="py-3 px-4">
                            <StatusLabel label={tx.status} tone={getToneForStatus(tx.status)} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  })();

  const editStudentModal = editingTargetStudent ? (
    <Modal
      open={editModalOpen}
      onClose={() => {
        if (!savingEdit) {
          setEditModalOpen(false);
          setEditingTargetStudent(null);
        }
      }}
      title="Edit Student Profile"
      subtitle={`${editingTargetStudent.admissionNo} · Update child, placement, parent contact, and fee details`}
      maxWidth="max-w-3xl"
    >
          <form onSubmit={handleSaveEditProfile} className="space-y-4">
            {editError && (
              <div className="rounded-xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-semibold text-[#BE123C] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            {/* Section 1: Student Details */}
            <div className="rounded-2xl border border-[#FECDD6] overflow-hidden">
              <div className="bg-[#FFF1F3] border-b border-[#FECDD6] px-4 py-2.5 flex items-center justify-between">
                <span className="text-xs font-bold text-[#9F1239]">Student Details</span>
                <span className="text-[11px] font-semibold text-[#BE123C]">
                  {editingTargetStudent.admissionNo}
                </span>
              </div>
              <div className="p-4 bg-[#FCFBFE] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Name <span className="text-[#E11D48]">*</span>
                    </label>
                    <input
                      value={eFirstName}
                      onChange={(e) => setEFirstName(e.target.value)}
                      required
                      placeholder="First name"
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Middle Name
                    </label>
                    <input
                      value={eMiddleName}
                      onChange={(e) => setEMiddleName(e.target.value)}
                      placeholder="Middle name"
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Surname <span className="text-[#E11D48]">*</span>
                    </label>
                    <input
                      value={eSurname}
                      onChange={(e) => setESurname(e.target.value)}
                      required
                      placeholder="Surname"
                      className={inputClassName}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Date of Birth <span className="text-[#E11D48]">*</span>
                    </label>
                    <input
                      type="date"
                      value={eDob}
                      onChange={(e) => setEDob(e.target.value)}
                      required
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                    <PastelSelect
                      ariaLabel="Student Gender"
                      value={eGender}
                      onChange={(val) => setEGender(val as 'Female' | 'Male' | 'Other')}
                      options={[
                        {value: 'Female', label: 'Female'},
                        {value: 'Male', label: 'Male'},
                        {value: 'Other', label: 'Other'},
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Blood Group
                    </label>
                    <input
                      value={eBlood}
                      data-no-autocase="true"
                      onChange={(e) => setEBlood(e.target.value)}
                      placeholder="e.g. O+"
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                    <PastelSelect
                      ariaLabel="Student Status"
                      value={eStatus}
                      onChange={(val) => setEStatus(val as 'Active' | 'Withdrawn')}
                      options={[
                        {value: 'Active', label: 'Active'},
                        {value: 'Withdrawn', label: 'Withdrawn'},
                      ]}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Health &amp; Allergy Notes
                  </label>
                  <input
                    value={eMedical}
                    onChange={(e) => setEMedical(e.target.value)}
                    placeholder="Allergies or care notes"
                    className={inputClassName}
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Campus & Class Placement */}
            <div className="rounded-2xl border border-[#BFDBFE] overflow-hidden">
              <div className="bg-[#EFF6FF] border-b border-[#BFDBFE] px-4 py-2.5">
                <span className="text-xs font-bold text-[#1E40AF]">
                  Branch &amp; Class Placement
                </span>
              </div>
              <div className="p-4 bg-[#FCFBFE] grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Branch <span className="text-[#E11D48]">*</span>
                  </label>
                  {role === 'branch_head' ? (
                    <div className="min-h-[38px] rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/60 px-3 py-2 text-xs font-semibold text-slate-800 flex items-center">
                      {getBranchName(branchHeadBranchId)}
                    </div>
                  ) : (
                    <PastelSelect
                      ariaLabel="Student Branch"
                      value={eBranchId}
                      onChange={(val) => {
                        setEBranchId(val);
                        const branchClasses = getDistinctClasses(divisions, val);
                        const nextClass =
                          branchClasses.length > 0 && !branchClasses.includes(eClassName)
                            ? branchClasses[0]
                            : eClassName;
                        setEClassName(nextClass);
                        const nextDivs = divisions
                          .filter((d) => d.branchId === val && d.className === nextClass)
                          .map((d) => (d.divisionName || '').trim())
                          .filter((d) => d && d.toLowerCase() !== 'no division');
                        setEDivisionName(nextDivs[0] || '');
                        if (eFollowStructure) {
                          const nextFs = findMappedStructure(val, nextClass);
                          if (nextFs) {
                            setEAnnualFee(String(getStructureTotal(nextFs, activeFeeHeads)));
                          }
                        }
                      }}
                      options={branches.map((b) => ({
                        value: b.id,
                        label: `${b.name} (${b.code})`,
                      }))}
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Class <span className="text-[#E11D48]">*</span>
                  </label>
                  <PastelSelect
                    ariaLabel="Student Class"
                    value={eClassName}
                    onChange={(val) => {
                      setEClassName(val);
                      const nextDivs = divisions
                        .filter((d) => d.branchId === eBranchId && d.className === val)
                        .map((d) => (d.divisionName || '').trim())
                        .filter((d) => d && d.toLowerCase() !== 'no division');
                      setEDivisionName(nextDivs.includes(eDivisionName) ? eDivisionName : nextDivs[0] || '');
                      if (eFollowStructure) {
                        const nextFs = findMappedStructure(eBranchId, val);
                        if (nextFs) {
                          setEAnnualFee(String(getStructureTotal(nextFs, activeFeeHeads)));
                        }
                      }
                    }}
                    options={editClassOptions.map((c) => ({value: c, label: c}))}
                  />
                </div>

                {editDivisionOptions.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Division
                    </label>
                    <PastelSelect
                      ariaLabel="Student Division"
                      value={
                        editDivisionOptions.includes(eDivisionName)
                          ? eDivisionName
                          : editDivisionOptions[0]
                      }
                      onChange={(val) => setEDivisionName(val)}
                      options={editDivisionOptions.map((d) => ({value: d, label: d}))}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Section 3: Parents & Contact Details */}
            <div className="rounded-2xl border border-[#DDD6FE] overflow-hidden">
              <div className="bg-[#F5F3FF] border-b border-[#DDD6FE] px-4 py-2.5">
                <span className="text-xs font-bold text-[#5B21B6]">
                  Parents &amp; Family Contact
                </span>
              </div>
              <div className="p-4 bg-[#FCFBFE] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Primary Parent Name <span className="text-[#E11D48]">*</span>
                    </label>
                    <input
                      value={eParentName}
                      onChange={(e) => setEParentName(e.target.value)}
                      required
                      placeholder="Parent name"
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Relation
                    </label>
                    <PastelSelect
                      ariaLabel="Primary Parent Relation"
                      value={eParentRelation}
                      onChange={(val) =>
                        setEParentRelation(val as 'Father' | 'Mother' | 'Guardian')
                      }
                      options={[
                        {value: 'Father', label: 'Father'},
                        {value: 'Mother', label: 'Mother'},
                        {value: 'Guardian', label: 'Guardian'},
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mobile Number <span className="text-[#E11D48]">*</span>
                    </label>
                    <input
                      value={eParentPhone}
                      onChange={(e) => setEParentPhone(e.target.value)}
                      required
                      placeholder="+91 98XXX XXXXX"
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Parent Email <span className="text-[#E11D48]">*</span>
                    </label>
                    <input
                      type="email"
                      data-no-autocase="true"
                      value={eParentEmail}
                      onChange={(e) => setEParentEmail(e.target.value)}
                      required
                      placeholder="parent@example.com"
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Occupation
                    </label>
                    <input
                      value={eParentOccupation}
                      onChange={(e) => setEParentOccupation(e.target.value)}
                      placeholder="e.g. Engineer, Business"
                      className={inputClassName}
                    />
                  </div>
                </div>

                {!eShowSecondParent ? (
                  <button
                    type="button"
                    onClick={() => {
                      setESecondParentRelation(eParentRelation === 'Mother' ? 'Father' : 'Mother');
                      setEShowSecondParent(true);
                    }}
                    className="w-full h-9 rounded-xl border border-dashed border-[#C4B5FD] bg-white hover:bg-[#F5F3FF]/50 text-xs font-semibold text-[#6D28D9] inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add 2nd Parent Details (Optional)</span>
                  </button>
                ) : (
                  <div className="rounded-xl border border-[#DDD6FE] bg-white p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#6D28D9]">
                        Secondary Parent / Emergency Contact
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEShowSecondParent(false);
                          setESecondParentName('');
                          setESecondParentPhone('');
                          setESecondParentEmail('');
                          setESecondParentOccupation('');
                        }}
                        className="text-[11px] font-semibold text-[#BE123C] hover:underline"
                      >
                        Remove 2nd Parent
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      <input
                        value={eSecondParentName}
                        onChange={(e) => setESecondParentName(e.target.value)}
                        placeholder="Parent 2 name"
                        className={inputClassName}
                      />
                      <PastelSelect
                        ariaLabel="Secondary Parent Relation"
                        value={eSecondParentRelation}
                        onChange={(val) =>
                          setESecondParentRelation(val as 'Father' | 'Mother' | 'Guardian')
                        }
                        options={[
                          {value: 'Mother', label: 'Mother'},
                          {value: 'Father', label: 'Father'},
                          {value: 'Guardian', label: 'Guardian'},
                        ]}
                      />
                      <input
                        value={eSecondParentPhone}
                        onChange={(e) => setESecondParentPhone(e.target.value)}
                        placeholder="Alternate mobile no."
                        className={inputClassName}
                      />
                      <input
                        type="email"
                        data-no-autocase="true"
                        value={eSecondParentEmail}
                        onChange={(e) => setESecondParentEmail(e.target.value)}
                        placeholder="Parent 2 email"
                        className={inputClassName}
                      />
                      <input
                        value={eSecondParentOccupation}
                        onChange={(e) => setESecondParentOccupation(e.target.value)}
                        placeholder="Parent 2 occupation"
                        className={inputClassName}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Residential Address
                  </label>
                  <input
                    value={eAddress}
                    onChange={(e) => setEAddress(e.target.value)}
                    placeholder="House / flat, society, locality, city"
                    className={inputClassName}
                  />
                </div>
              </div>
            </div>

            {/* Section 4: Fee Terms */}
            <div className="rounded-2xl border border-[#A7F3D0] overflow-hidden">
              <div className="bg-[#ECFDF5] border-b border-[#A7F3D0] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#047857]">Fee Schedule</span>
                  {editMatchedStructure && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextFollow = !eFollowStructure;
                        setEFollowStructure(nextFollow);
                        if (nextFollow) {
                          setEAnnualFee(String(editMatchedStructureTotal));
                        }
                      }}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${
                        eFollowStructure
                          ? 'bg-white border-[#6EE7B7] text-[#047857]'
                          : 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]'
                      }`}
                    >
                      {eFollowStructure
                        ? `Linked to ${eClassName} Structure (${formatINR(editMatchedStructureTotal)})`
                        : 'Custom Override (Click to Re-link)'}
                    </button>
                  )}
                </div>
                <span className="text-[11px] font-semibold text-[#065F46] tabular-nums">
                  Paid So Far: {formatINR(editingTargetStudent.paidAmount)}
                </span>
              </div>
              <div className="p-4 bg-[#FCFBFE] grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Annual Fee (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    disabled={eFollowStructure && Boolean(editMatchedStructure)}
                    value={
                      eFollowStructure && editMatchedStructure
                        ? String(editMatchedStructureTotal)
                        : eAnnualFee
                    }
                    onChange={(e) => {
                      setEFollowStructure(false);
                      setEAnnualFee(e.target.value);
                    }}
                    className={`${inputClassName} disabled:bg-[#F5F3FF] disabled:text-slate-700`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Discount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={eDiscount}
                    onChange={(e) => setEDiscount(e.target.value)}
                    className={inputClassName}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={eDueDate}
                    onChange={(e) => setEDueDate(e.target.value)}
                    className={inputClassName}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => {
                  setEditModalOpen(false);
                  setEditingTargetStudent(null);
                }}
                className={secondaryButtonClassName}
              >
                <span>Cancel</span>
              </button>
              <button type="submit" disabled={savingEdit} className={primaryButtonClassName}>
                <span>{savingEdit ? 'Saving Changes...' : 'Save Student Profile'}</span>
              </button>
            </div>
          </form>
        </Modal>
  ) : null;

  const modifyFeeModal =
    selectedStudent && modifyFeeModalOpen ? (
      (() => {
        const branchName = getBranchName(selectedStudent.branchId);
        const modalFs = findMappedStructure(
          selectedStudent.branchId,
          selectedStudent.className,
          selectedStudent.feeStructureId,
        );
        const studentHeadInfo = buildEffectiveStudentHeadAmounts(selectedStudent, modalFs);
        return (
          <StudentFeeModifyModal
            open={modifyFeeModalOpen}
            onClose={() => {
              setModifyFeeModalOpen(false);
              setFeeEditError(null);
            }}
            subtitle={`${selectedStudent.name} (${selectedStudent.admissionNo}) · ${branchName} · ${selectedStudent.className}`}
            branchId={selectedStudent.branchId}
            branchName={branchName}
            className={selectedStudent.className}
            feeStructureId={selectedStudent.feeStructureId}
            paidAmount={selectedStudent.paidAmount}
            fallbackAnnualFee={selectedStudent.annualFee ?? 0}
            fallbackHeadAmounts={studentHeadInfo.amounts}
            initialHeadDiscounts={mHeadDiscounts}
            initialFlatDiscount={selectedStudent.discountAmount ?? 0}
            feeHeads={feeHeads}
            feeStructures={feeStructures}
            saving={savingFeeEdit}
            error={feeEditError}
            onSave={async (result) => {
              setFeeEditError(null);
              setSavingFeeEdit(true);
              try {
                await updateStudentFee(selectedStudent.id, {
                  feeMode: result.feeMode,
                  feeStructureId: result.feeStructureId,
                  feeHeadAmounts: result.feeHeadAmounts,
                  feeHeadDiscounts: result.feeHeadDiscounts,
                  annualFee: result.annualFee,
                  discountAmount: result.discountAmount,
                  dueDate: selectedStudent.dueDate || DEFAULT_ANNUAL_DUE_DATE,
                });
                setModifyFeeModalOpen(false);
              } catch (err) {
                setFeeEditError(
                  err instanceof Error ? err.message : 'Unable to update student fee.',
                );
              } finally {
                setSavingFeeEdit(false);
              }
            }}
          />
        );
      })()
    ) : null;

  const promoteTargetStudent = promoteTargetOverride || selectedStudent;

  const promoteStudentModal =
    promoteTargetStudent && promoteModalOpen ? (
      (() => {
        const eligibility = getPromotionEligibility(promoteTargetStudent);
        const curSession = eligibility.curSession;
        const forwardSessions = eligibility.forwardSessions;
        const targetBranchClasses = getDistinctClasses(divisions, pBranchId);
        const targetBranchDivisions = divisions
          .filter((d) => d.branchId === pBranchId && d.className === pClassName)
          .map((d) => (d.divisionName || '').trim())
          .filter((d) => d && d.toLowerCase() !== 'no division');

        const selectedExistingSession = forwardSessions.find(
          (s) => s.name.trim().toLowerCase() === pAcademicYear.trim().toLowerCase(),
        );
        const resolvedSessionName = selectedExistingSession?.name || pAcademicYear.trim();
        const resolvedDueDate = selectedExistingSession?.endDate || DEFAULT_ANNUAL_DUE_DATE;

        const targetFs = findMappedStructure(pBranchId, pClassName);
        const targetFeeTotal = targetFs ? getStructureTotal(targetFs, activeFeeHeads) : 0;

        const handleConfirmPromote = async (e: React.FormEvent) => {
          e.preventDefault();
          if (promoting) return;
          if (!resolvedSessionName) {
            setPromoteError('Please select a forward Academic Session.');
            return;
          }
          if (!pBranchId || !pClassName) {
            setPromoteError('Please select the Branch and Class to promote into.');
            return;
          }
          setPromoteError(null);
          setPromoting(true);
          try {
            await promoteStudent(promoteTargetStudent.id, {
              academicYear: resolvedSessionName,
              branchId: pBranchId,
              className: pClassName,
              divisionName: pDivisionName,
              dueDate: resolvedDueDate,
              remarks: pRemarks.trim() || 'Promoted to next class',
            });
            setPromoteModalOpen(false);
            setPromoteTargetOverride(null);
            if (prevPromoteModalOpen) {
              const refreshed = await fetchPromotableStudents();
              setPrevPromotableStudents(refreshed);
            }
          } catch (err) {
            setPromoteError(
              err instanceof Error ? err.message : 'Unable to promote student to next class.',
            );
          } finally {
            setPromoting(false);
          }
        };

        return (
          <Modal
            open={promoteModalOpen}
            onClose={() => {
              if (!promoting) {
                setPromoteModalOpen(false);
                setPromoteTargetOverride(null);
                setPromoteError(null);
              }
            }}
            title="Promote Student to Next Class"
            subtitle={`${promoteTargetStudent.name} (${promoteTargetStudent.admissionNo}) · Apply new academic session, class, division & fee structure`}
            maxWidth="max-w-xl"
          >
            <form onSubmit={handleConfirmPromote} className="space-y-4">
              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3.5 text-xs">
                <div>
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                    Current Class &amp; Session
                  </span>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {promoteTargetStudent.className}
                    {promoteTargetStudent.divisionName ? ` · ${promoteTargetStudent.divisionName}` : ''}
                  </p>
                  <p className="text-slate-600">AY {curSession}</p>
                </div>
                <div className="border-l border-[#E5E0EE] pl-3">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#1D4ED8] block">
                    Promoting To
                  </span>
                  <p className="font-bold text-[#1D4ED8] mt-0.5">
                    {pClassName || '—'}
                    {pDivisionName ? ` · ${pDivisionName}` : ''}
                  </p>
                  <p className="text-[#5B21B6] font-semibold">
                    AY {resolvedSessionName || '—'}
                  </p>
                </div>
              </div>

              {promoteError && (
                <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
                  {promoteError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Academic Session <span className="text-[#E11D48]">*</span>
                </label>
                <PastelSelect
                  ariaLabel="Target Academic Session"
                  value={pAcademicYear}
                  onChange={setPAcademicYear}
                  options={forwardSessions.map((s) => ({
                    value: s.name,
                    label: `${s.name} (${formatShortDate(s.startDate)} – ${formatShortDate(s.endDate)})`,
                  }))}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Branch</label>
                  <PastelSelect
                    ariaLabel="Target Branch"
                    disabled={role === 'branch_head'}
                    value={pBranchId}
                    onChange={(nextBranch) => {
                      setPBranchId(nextBranch);
                      const nextClasses = getDistinctClasses(divisions, nextBranch);
                      const nextCls = nextClasses.includes(pClassName)
                        ? pClassName
                        : nextClasses[0] || '';
                      setPClassName(nextCls);
                      const nextDivs = divisions
                        .filter((d) => d.branchId === nextBranch && d.className === nextCls)
                        .map((d) => (d.divisionName || '').trim())
                        .filter((d) => d && d.toLowerCase() !== 'no division');
                      setPDivisionName(nextDivs[0] || '');
                    }}
                    options={branches.map((b) => ({
                      value: b.id,
                      label: b.name,
                    }))}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Next Class <span className="text-[#E11D48]">*</span>
                  </label>
                  <PastelSelect
                    ariaLabel="Next Class"
                    value={pClassName}
                    onChange={(nextCls) => {
                      setPClassName(nextCls);
                      const nextDivs = divisions
                        .filter((d) => d.branchId === pBranchId && d.className === nextCls)
                        .map((d) => (d.divisionName || '').trim())
                        .filter((d) => d && d.toLowerCase() !== 'no division');
                      setPDivisionName(
                        nextDivs.includes(pDivisionName) ? pDivisionName : nextDivs[0] || '',
                      );
                    }}
                    options={(targetBranchClasses.length > 0
                      ? targetBranchClasses
                      : [...CLASS_NAMES]
                    ).map((c) => ({value: c, label: c}))}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Division
                  </label>
                  {targetBranchDivisions.length > 0 ? (
                    <PastelSelect
                      ariaLabel="Target Division"
                      value={pDivisionName}
                      onChange={setPDivisionName}
                      options={targetBranchDivisions.map((d) => ({value: d, label: d}))}
                    />
                  ) : (
                    <input
                      value={pDivisionName}
                      onChange={(e) => setPDivisionName(e.target.value)}
                      placeholder="Division (optional)"
                      className={inputClassName}
                    />
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/60 px-3.5 py-2.5 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#065F46]">New Class Fee Structure</span>
                  <strong className="text-sm font-bold text-[#047857] tabular-nums">
                    {targetFs ? formatINR(targetFeeTotal) : 'Not set (₹0)'}
                  </strong>
                </div>
                <p className="text-[11px] text-[#047857]">
                  Applies the {pClassName || 'selected class'} fee structure, resets paid balance &amp;
                  session attendance to 0 for AY {resolvedSessionName || 'new session'}, and keeps
                  prior receipts &amp; attendance archived in history.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Promotion Note
                </label>
                <input
                  value={pRemarks}
                  onChange={(e) => setPRemarks(e.target.value)}
                  placeholder="Optional promotion note"
                  className={inputClassName}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#EFEBF5]">
                <button
                  type="button"
                  disabled={promoting}
                  onClick={() => setPromoteModalOpen(false)}
                  className={secondaryButtonClassName}
                >
                  Cancel
                </button>
                <button type="submit" disabled={promoting} className={primaryButtonClassName}>
                  <GraduationCap className="w-4 h-4" />
                  <span>{promoting ? 'Promoting Student...' : 'Promote to Next Class'}</span>
                </button>
              </div>
            </form>
          </Modal>
        );
      })()
    ) : null;

  if (selectedStudentView) {
    return (
      <>
        {selectedStudentView}
        {editStudentModal}
        {modifyFeeModal}
        {promoteStudentModal}
        {shiftBranchModal}
        <ParentProfileEditorModal
          open={parentProfileModalOpen}
          onClose={() => {
            setParentProfileModalOpen(false);
            setExpandAddParentOnOpen(false);
          }}
          student={selectedStudent}
          initialExpandSecondParent={expandAddParentOnOpen}
        />
      </>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Students"
        title="All Students"
        subtitle={
          role === 'teacher'
            ? `${teacherScope.className} · ${teacherScope.divisionName} · ${getBranchName(teacherScope.branchId)}`
            : `Enrolled students across branches and classes (${filtered.length})`
        }
        actions={
          canBulkUpload || (canEditStudent && hasPreviousSession) ? (
            <div className="flex flex-wrap items-center gap-2.5">
              {canEditStudent && hasPreviousSession && (
                <button
                  type="button"
                  onClick={openPrevSessionPromoteModal}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#BFDBFE] bg-gradient-to-r from-[#EFF6FF] to-[#F5F3FF] text-xs font-semibold text-[#1D4ED8] hover:from-[#DBEAFE] hover:to-[#EDE9FE] inline-flex items-center gap-1.5 shadow-2xs"
                >
                  <GraduationCap className="w-4 h-4 text-[#2563EB]" />
                  <span>Promote from Previous Session</span>
                </button>
              )}
              {canBulkUpload && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (onAddStudent) {
                        onAddStudent();
                      } else {
                        window.location.hash = '#/admissions/new';
                      }
                    }}
                    className={primaryButtonClassName}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Student</span>
                  </button>
                  <button
                    type="button"
                    onClick={openBulkModal}
                    className={secondaryButtonClassName}
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Bulk Upload Excel</span>
                  </button>
                </>
              )}
            </div>
          ) : undefined
        }
      />

      <div className="luxury-card rounded-3xl p-4 mb-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#6D28D9] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student, roll no., parent..."
            className={`${inputClassName} pl-10`}
          />
        </div>

        {role !== 'teacher' && role !== 'branch_head' && selectedBranchId === 'ALL' && (
          <PastelSelect
            ariaLabel="Filter by Branch"
            value={branchFilter}
            onChange={setBranchFilter}
            options={[
              { value: 'ALL', label: 'All Branches' },
              ...branches.map((b) => ({ value: b.id, label: b.name })),
            ]}
          />
        )}

        {role !== 'teacher' && (
          <>
            <PastelSelect
              ariaLabel="Filter by Class"
              value={classFilter}
              onChange={setClassFilter}
              options={[
                { value: 'ALL', label: 'All Classes' },
                ...getDistinctClasses(divisions, effectiveBranch, CLASS_NAMES).map((cls) => ({
                  value: cls,
                  label: cls,
                })),
              ]}
            />

            <PastelSelect
              ariaLabel="Filter by Division"
              value={divFilter}
              onChange={setDivFilter}
              options={[
                { value: 'ALL', label: 'All Divisions' },
                ...DIVISION_NAMES.map((div) => ({ value: div, label: div })),
              ]}
            />
          </>
        )}
        {role === 'branch_head' && hasRole('teacher') && (
          <button
            type="button"
            onClick={() => setMyClassOnly(!myClassOnly)}
            className={`min-h-[40px] rounded-2xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${myClassOnly
              ? 'border-[#86EFAC] bg-[#ECFDF5] text-[#047857]'
              : 'border-[#E5E0EE] bg-[#FCFBFE] text-slate-700 hover:bg-[#FAF8FF]'
              }`}
          >
            {myClassOnly
              ? `Showing My Class (${teacherScope.className} · ${teacherScope.divisionName})`
              : `My Class Only (${teacherScope.className})`}
          </button>
        )}
      </div>

      {canShiftBranch && selectedStudentsForShift.length > 0 && (
        <div className="luxury-card rounded-2xl border border-[#C4B5FD] bg-gradient-to-r from-[#F5F3FF] via-white to-[#EFF6FF] px-4 py-3 mb-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5 text-xs">
            <span className="inline-flex items-center justify-center min-w-[26px] h-[26px] px-2 rounded-full bg-[#6D28D9] text-white font-bold tabular-nums">
              {selectedStudentsForShift.length}
            </span>
            <span className="font-semibold text-slate-900">
              student{selectedStudentsForShift.length === 1 ? '' : 's'} selected
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className={secondaryButtonClassName}
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => openShiftBranchModal(selectedStudentsForShift)}
              className={primaryButtonClassName}
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>Shift Branch</span>
            </button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          title={students.length === 0 ? 'No students enrolled in this academic session yet' : 'No students found'}
          description={
            students.length === 0
              ? hasPreviousSession
                ? 'New sessions start with blank academic data. Admit new students or promote eligible students from a previous session.'
                : 'No students enrolled yet in this academic session. Use Add Student or Bulk Upload Excel to enroll students.'
              : 'Try clearing your search or selecting another Branch, Class, or Division.'
          }
          action={
            students.length === 0 && canEditStudent && hasPreviousSession ? (
              <button
                type="button"
                onClick={openPrevSessionPromoteModal}
                className="min-h-[38px] px-4 py-2 rounded-2xl border border-[#BFDBFE] bg-gradient-to-r from-[#EFF6FF] to-[#F5F3FF] text-xs font-semibold text-[#1D4ED8] hover:from-[#DBEAFE] hover:to-[#EDE9FE] inline-flex items-center gap-1.5"
              >
                <GraduationCap className="w-4 h-4 text-[#2563EB]" />
                <span>Promote from Previous Session</span>
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="hidden md:block luxury-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFEBF5] pastel-table-head text-xs font-bold text-slate-600">
                    {canShiftBranch && (
                      <th className="py-3.5 pl-4 pr-1 w-10">
                        <input
                          type="checkbox"
                          aria-label="Select all visible students"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAllVisible}
                          className="h-4 w-4 rounded border-slate-300 text-[#6D28D9] focus:ring-[#6D28D9] cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="py-3.5 px-5">Student</th>
                    <th className="py-3.5 px-4">Branch</th>
                    <th className="py-3.5 px-4">Class &amp; Division</th>
                    <th className="py-3.5 px-4">Parent / Guardian</th>
                    <th className="py-3.5 px-4 text-right">Fee Balance</th>
                    <th className="py-3.5 px-5 text-right">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EEF7] text-sm">
                  {filtered.map((stu) => {
                    const {balance, feeState} = resolveStudentFeeSnapshot(
                      stu,
                      feeStructures,
                      activeFeeHeads,
                      academicSessions,
                      branches,
                      transactions,
                    );
                    return (
                      <tr
                        key={stu.id}
                        onClick={() => openStudentDetail(stu.id)}
                        className={`hover:bg-[#FAF8FF] cursor-pointer transition-colors ${
                          selectedIdSet.has(stu.id) ? 'bg-[#F5F3FF]/60' : ''
                        }`}
                      >
                        {canShiftBranch && (
                          <td
                            className="py-3.5 pl-4 pr-1 w-10"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              aria-label={`Select ${stu.name}`}
                              checked={selectedIdSet.has(stu.id)}
                              onChange={() => toggleSelectStudent(stu.id)}
                              className="h-4 w-4 rounded border-slate-300 text-[#6D28D9] focus:ring-[#6D28D9] cursor-pointer"
                            />
                          </td>
                        )}
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-9 h-9 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(stu.id)}`}
                            >
                              {getInitials(stu.name)}
                            </div>
                            <div>
                              <p className="font-bold text-slate-900">{stu.name}</p>
                              <p className="text-xs text-slate-500">{stu.admissionNo}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">{getBranchName(stu.branchId)}</td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-slate-900">{stu.className}</span>
                            {stu.divisionName && (
                              <StatusLabel
                                label={stu.divisionName}
                                tone={getDivisionTone(stu.divisionName)}
                              />
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="text-slate-800">{stu.parentName}</p>
                          <p className="text-xs text-slate-500">
                            <PhoneLink phone={stu.parentPhone} />
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <p className="tabular-nums font-bold text-slate-900">
                            {formatINR(balance)}
                          </p>
                          <div className="mt-0.5">
                            <StatusLabel label={feeState} tone={getToneForStatus(feeState)} />
                          </div>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <CallIconButton
                              phone={stu.parentPhone}
                              label={`${stu.name} parent`}
                            />
                            <button
                              type="button"
                              title="View Details"
                              aria-label={`View details for ${stu.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                openStudentDetail(stu.id);
                              }}
                              className="min-h-[36px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9] hover:bg-[#EDE9FE]"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {canShiftBranch && (
                              <button
                                type="button"
                                title="Shift Branch"
                                aria-label={`Shift branch for ${stu.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openShiftBranchModal([stu]);
                                }}
                                className="min-h-[36px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9] hover:bg-[#EDE9FE]"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canEditStudent && (
                              <button
                                type="button"
                                title="Edit Details"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditProfile(stu);
                                }}
                                aria-label={`Edit ${stu.name}`}
                                className="min-h-[36px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canDeleteStudent && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (window.confirm(`Remove student "${stu.name}" (${stu.admissionNo})?`)) {
                                    deleteStudent(stu.id);
                                  }
                                }}
                                aria-label={`Delete ${stu.name}`}
                                className="min-h-[36px] w-9 inline-flex items-center justify-center rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8]"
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

          <div className="md:hidden space-y-3">
            {filtered.map((stu) => {
              const {balance, feeState} = resolveStudentFeeSnapshot(
                stu,
                feeStructures,
                activeFeeHeads,
                academicSessions,
                branches,
                transactions,
              );
              return (
                <div
                  key={stu.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openStudentDetail(stu.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openStudentDetail(stu.id);
                    }
                  }}
                  className={`w-full text-left luxury-card luxury-card-hover rounded-3xl p-4 space-y-2.5 border-t-[3px] cursor-pointer ${
                    selectedIdSet.has(stu.id)
                      ? 'border-t-[#8B5CF6] ring-2 ring-[#DDD6FE]'
                      : 'border-t-[#A7F3D0]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {canShiftBranch && (
                        <input
                          type="checkbox"
                          aria-label={`Select ${stu.name}`}
                          checked={selectedIdSet.has(stu.id)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelectStudent(stu.id)}
                          className="h-4 w-4 rounded border-slate-300 text-[#6D28D9] focus:ring-[#6D28D9] shrink-0"
                        />
                      )}
                      <div
                        className={`w-10 h-10 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${getPastelAvatarClass(stu.id)}`}
                      >
                        {getInitials(stu.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{stu.name}</p>
                        <p className="text-xs text-slate-500 truncate flex items-center gap-1.5 flex-wrap">
                          <span>{stu.className}</span>
                          {stu.divisionName && (
                            <StatusLabel
                              label={stu.divisionName}
                              tone={getDivisionTone(stu.divisionName)}
                            />
                          )}
                          <span>· {getBranchName(stu.branchId)}</span>
                        </p>
                      </div>
                    </div>
                    <StatusLabel label={feeState} tone={getToneForStatus(feeState)} />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 pt-2 border-t border-[#F4F0F9]">
                    <span>{stu.admissionNo}</span>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums font-bold text-slate-800">
                        Due: {formatINR(balance)}
                      </span>
                      <CallIconButton
                        phone={stu.parentPhone}
                        label={`${stu.name} parent`}
                        size="sm"
                        className="min-h-[30px] w-8 rounded-xl"
                      />
                      {canShiftBranch && (
                        <button
                          type="button"
                          title="Shift Branch"
                          aria-label={`Shift branch for ${stu.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openShiftBranchModal([stu]);
                          }}
                          className="min-h-[30px] w-8 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9] hover:bg-[#EDE9FE] inline-flex items-center justify-center"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canEditStudent && (
                        <button
                          type="button"
                          title="Edit Details"
                          aria-label={`Edit ${stu.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditProfile(stu);
                          }}
                          className="min-h-[30px] w-8 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center justify-center"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Bulk Students Excel Upload Modal (Step 1 & 2) */}
      {shiftBranchModal}
      <Modal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title="Bulk Student Excel Upload"
        subtitle="Download the branch Excel template with class & division sheets, fill it out, and upload to open the Dry Run Verification page"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          {/* Step 1: Select Branch & Download Format */}
          <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 space-y-3">
            <div>
              <p className="text-xs font-bold text-[#065F46]">
                1. Select Branch &amp; Download Excel Format (.xlsx)
              </p>
              <p className="text-[11px] text-[#047857] mt-0.5">
                Creates separate Excel sheets for each class &amp; division configured in that branch.
              </p>
            </div>

            <div className="rounded-xl bg-white border-2 border-[#10B981]/60 p-3 flex flex-col sm:flex-row sm:items-end justify-between gap-3 shadow-xs">
              <div className="flex-1 min-w-0">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#065F46] mb-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#047857]" />
                  <span>Select Branch</span>
                  <span className="text-[#E11D48]">*</span>
                </label>
                {role === 'branch_head' ? (
                  <div className="inline-flex items-center gap-2 rounded-lg bg-slate-800 border border-slate-800 px-3.5 py-2 text-xs font-semibold text-white">
                    <Building2 className="w-3.5 h-3.5 text-emerald-300" />
                    <span>{getBranchName(effectiveBulkBranchId)}</span>
                  </div>
                ) : (
                  <PastelSelect
                    ariaLabel="Select branch for Excel template"
                    value={effectiveBulkBranchId}
                    onChange={(val) => {
                      setBulkBranchId(val);
                      resetBulkUploadState();
                    }}
                    tone="dark"
                    highlighted
                    icon={Building2}
                    options={branches.map((b) => ({
                      value: b.id,
                      label: `${b.name} (${b.code})`,
                    }))}
                  />
                )}
              </div>
              <button
                type="button"
                disabled={downloadingTemplate || !effectiveBulkBranchId}
                onClick={handleDownloadExcelFormat}
                className="min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#047857] px-4 py-2 text-xs font-semibold text-white hover:bg-[#065F46] disabled:opacity-50 transition-colors shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>{downloadingTemplate ? 'Downloading...' : 'Download Format'}</span>
              </button>
            </div>

            {effectiveBulkBranchId && (
              <div className="rounded-xl bg-white/85 border border-[#A7F3D0] px-3 py-2 text-[11px] text-[#065F46]">
                {bulkBranchTabs.length > 0 ? (
                  <span>
                    <strong>{bulkBranchTabs.length} Class &amp; Division sheet{bulkBranchTabs.length === 1 ? '' : 's'}:</strong>{' '}
                    {bulkBranchTabs.map((t) => t.label).join(' · ')}
                  </span>
                ) : (
                  <span>
                    No classes/divisions created under this branch yet — downloads a standard Student Data sheet with Class &amp; Division columns.
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Step 2: Upload Filled Excel for Dry Run */}
          <div className="rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#5B21B6]">
                  2. Upload Filled Excel Sheet for Dry Run (.xlsx, .xls, .csv)
                </p>
                <p className="text-[11px] text-[#6D28D9] mt-0.5">
                  Verifies mandatory fields, divisions, fee structures, and duplicates on a full Dry Run page before saving.
                </p>
              </div>
              <label className={`${primaryButtonClassName} cursor-pointer`}>
                <Upload className="w-4 h-4" />
                <span>{dryRunLoading ? 'Checking...' : 'Select File & Run Dry Run'}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  disabled={dryRunLoading}
                  onChange={handleExcelFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            {bulkFileName && (
              <p className="text-xs font-medium text-slate-700">
                Selected file: <strong>{bulkFileName}</strong>
              </p>
            )}
          </div>

          {dryRunLoading && (
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/70 px-4 py-5 text-center space-y-1.5">
              <RefreshCw className="w-5 h-5 text-[#6D28D9] animate-spin mx-auto" />
              <p className="text-xs font-bold text-[#5B21B6]">Running Dry Run Verification...</p>
              <p className="text-[11px] text-[#6D28D9]">
                Checking mandatory fields, classes, divisions, fee structures, and duplicate entries.
              </p>
            </div>
          )}

          {bulkUploadError && (
            <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-3 text-xs font-semibold text-[#BE123C] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{bulkUploadError}</span>
            </div>
          )}
        </div>
      </Modal>
      <Modal
        open={prevPromoteModalOpen}
        onClose={() => {
          setPrevPromoteModalOpen(false);
          setPrevPromoteSearch('');
        }}
        title="Promote from Previous Academic Session"
        subtitle="Select a student from a prior session to promote into the new session without carrying over old class fees or attendance."
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6D28D9] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={prevPromoteSearch}
              onChange={(e) => setPrevPromoteSearch(e.target.value)}
              placeholder="Search student name, admission no., branch, or class..."
              className={`${inputClassName} pl-10`}
            />
          </div>

          {prevPromotableLoading ? (
            <div className="py-10 text-center text-xs font-medium text-slate-500">
              Loading students from previous academic sessions...
            </div>
          ) : (() => {
            const q = prevPromoteSearch.trim().toLowerCase();
            const list = prevPromotableStudents.filter((stu) => {
              if (!q) return true;
              return (
                stu.name.toLowerCase().includes(q) ||
                stu.admissionNo.toLowerCase().includes(q) ||
                stu.className.toLowerCase().includes(q) ||
                getBranchName(stu.branchId).toLowerCase().includes(q)
              );
            });
            if (list.length === 0) {
              return (
                <div className="rounded-2xl border border-[#EFEBF5] bg-[#FAF8FF] p-6 text-center text-xs text-slate-600">
                  No eligible unpromoted students found from previous academic sessions.
                </div>
              );
            }
            return (
              <div className="max-h-[420px] overflow-y-auto divide-y divide-[#F2EEF7] rounded-2xl border border-[#EFEBF5]">
                {list.map((stu) => {
                  const elig = getPromotionEligibility(stu);
                  return (
                    <div
                      key={stu.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-white hover:bg-[#FAF8FF]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">
                          {stu.name}{' '}
                          <span className="text-xs font-medium text-slate-500">
                            ({stu.admissionNo})
                          </span>
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          AY {stu.academicYear || '—'} · {getBranchName(stu.branchId)} ·{' '}
                          <strong className="text-slate-800">{stu.className}</strong>
                          {stu.divisionName ? ` (${stu.divisionName})` : ''}
                        </p>
                      </div>
                      {elig.canPromote ? (
                        <button
                          type="button"
                          onClick={() => openPromoteModal(stu, true)}
                          className="min-h-[34px] px-3.5 py-1.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1.5"
                        >
                          <GraduationCap className="w-3.5 h-3.5" />
                          <span>Promote</span>
                        </button>
                      ) : (
                        <span className="text-[11px] font-medium text-slate-400">
                          {elig.nextClasses.length === 0
                            ? 'Completed Sr. KG'
                            : !elig.allClassesCreated
                              ? 'Setup classes missing'
                              : 'Not eligible'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      </Modal>
      {promoteStudentModal}
      {editStudentModal}
    </div>
  );
};
