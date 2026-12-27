import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  ChevronRight,
  Compass,
  Download,
  LocateFixed,
  LogIn,
  LogOut,
  MapPin,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../../shared/api/client';
import { useERP } from '../../../shared/context/ERPContext';
import {
  ROLE_LABELS,
  StaffSelfAttendanceRecord,
  UserRole,
} from '../../../shared/types/erp';
import {
  formatShortDate,
  formatTime12,
  formatTimestamp12,
  getInitials,
  TODAY_ISO,
} from '../../../shared/utils/formatters';
import { LocationPermissionModal } from '../../../shared/components/LocationPermissionModal';
import {
  GeoPermissionState,
  GeoRequestError,
  requestCurrentCoords,
  reverseGeocodeCoords,
  subscribeGeoPermission,
} from '../../../shared/utils/locationPermission';
import { MapPinPickerModal } from './MapPinPickerModal';
import {
  EmptyState,
  FieldLabel,
  getPastelAvatarClass,
  inputClassName,
  KpiCard,
  PageHeader,
  PastelSelect,
  PhoneLink,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

const FIXED_RADIUS_METERS = 50;

interface TodayBranchStaffRecord extends StaffSelfAttendanceRecord {
  employeeCode?: string | null;
  designation?: string | null;
  photoUrl?: string | null;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export const AttendanceSetupView: React.FC<{
  selectedDetailBranchId?: string | null;
  onSelectBranch?: (branchId: string) => void;
  onCloseBranch?: () => void;
}> = ({ selectedDetailBranchId, onSelectBranch, onCloseBranch }) => {
  const {
    branches,
    staff,
    academicSessions,
    viewingSession,
    selectedBranchId,
    setSelectedSetupBranchId,
    regenerateBranchAttendanceQr,
    updateBranchAttendanceGeolocation,
  } = useERP();

  const [localOpenedBranchId, setLocalOpenedBranchId] = useState<string | null>(null);
  const openedBranchId =
    selectedDetailBranchId !== undefined ? selectedDetailBranchId : localOpenedBranchId;

  const [todayDate, setTodayDate] = useState<string>(TODAY_ISO);
  const [todayRecords, setTodayRecords] = useState<TodayBranchStaffRecord[]>([]);
  const [todayLoading, setTodayLoading] = useState<boolean>(true);
  const [todayError, setTodayError] = useState<string | null>(null);

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [regenerating, setRegenerating] = useState(false);

  const [latInput, setLatInput] = useState<string>('');
  const [lngInput, setLngInput] = useState<string>('');
  const [savingGeo, setSavingGeo] = useState(false);
  const [locating, setLocating] = useState(false);
  const [testingDistance, setTestingDistance] = useState(false);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [geoPermState, setGeoPermState] = useState<GeoPermissionState>('prompt');
  const [pendingGeoAction, setPendingGeoAction] = useState<'capture' | 'test' | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(null);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [distanceResult, setDistanceResult] = useState<{
    withinRadius: boolean;
  } | null>(null);

  const fetchTodayOverview = useCallback(async () => {
    setTodayLoading(true);
    setTodayError(null);
    try {
      const res = await apiRequest<{
        today: string;
        records: TodayBranchStaffRecord[];
      }>('/attendance/staff/today');
      setTodayDate(res.today || TODAY_ISO);
      setTodayRecords(res.records || []);
    } catch (err) {
      setTodayError(
        err instanceof Error ? err.message : "Unable to load today's staff attendance.",
      );
    } finally {
      setTodayLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchTodayOverview();
  }, [fetchTodayOverview, viewingSession]);

  const visibleBranches = useMemo(
    () =>
      selectedBranchId && selectedBranchId !== 'ALL'
        ? branches.filter((b) => b.id === selectedBranchId)
        : branches,
    [branches, selectedBranchId],
  );

  // If the top navbar filters to a branch while another branch detail is open, keep them aligned
  useEffect(() => {
    if (
      openedBranchId &&
      selectedBranchId &&
      selectedBranchId !== 'ALL' &&
      openedBranchId !== selectedBranchId
    ) {
      if (onSelectBranch) {
        onSelectBranch(selectedBranchId);
      } else {
        setLocalOpenedBranchId(selectedBranchId);
      }
    }
  }, [openedBranchId, selectedBranchId, onSelectBranch]);

  const activeBranch = useMemo(
    () =>
      openedBranchId
        ? branches.find((b) => b.id === openedBranchId) || null
        : null,
    [branches, openedBranchId],
  );

  const activeSessionName =
    academicSessions.find((s) => s.isActive)?.name ||
    academicSessions[0]?.name ||
    '2026-27';

  useEffect(() => {
    return subscribeGeoPermission(setGeoPermState);
  }, []);

  useEffect(() => {
    if (!activeBranch) return;
    setLatInput(
      activeBranch.attendanceLat !== null && activeBranch.attendanceLat !== undefined
        ? String(activeBranch.attendanceLat)
        : '',
    );
    setLngInput(
      activeBranch.attendanceLng !== null && activeBranch.attendanceLng !== undefined
        ? String(activeBranch.attendanceLng)
        : '',
    );
    setGeoError(null);
    setDistanceResult(null);
  }, [activeBranch]);

  useEffect(() => {
    if (!activeBranch) {
      setResolvedAddress(null);
      setResolvingAddress(false);
      return;
    }
    const trimmedLat = latInput.trim();
    const trimmedLng = lngInput.trim();
    const parsedLat = Number(trimmedLat);
    const parsedLng = Number(trimmedLng);
    if (
      !trimmedLat ||
      !trimmedLng ||
      Number.isNaN(parsedLat) ||
      Number.isNaN(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setResolvedAddress(null);
      setResolvingAddress(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setResolvingAddress(true);
      reverseGeocodeCoords(parsedLat, parsedLng, controller.signal)
        .then((addr) => {
          if (!controller.signal.aborted) {
            setResolvedAddress(addr);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setResolvedAddress(null);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setResolvingAddress(false);
          }
        });
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeBranch, latInput, lngInput]);

  const qrPayload = useMemo(() => {
    if (!activeBranch) return '';
    const token = activeBranch.attendanceQrToken || `sanskar-att-${activeBranch.code}`;
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://sanskarpreschool.in';
    return `${origin}/#/attendance?qr=${encodeURIComponent(token)}&branch=${encodeURIComponent(
      activeBranch.id,
    )}`;
  }, [activeBranch]);

  useEffect(() => {
    let cancelled = false;
    if (!qrPayload) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(qrPayload, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [qrPayload]);

  const recordsForBranch = useCallback(
    (branchId: string) =>
      todayRecords.filter((r) => r.branchId === branchId || r.punchOutBranchId === branchId),
    [todayRecords],
  );

  const visibleBranchIds = useMemo(
    () => new Set(visibleBranches.map((b) => b.id)),
    [visibleBranches],
  );

  const visiblePresentCount = useMemo(
    () =>
      todayRecords.filter(
        (r) =>
          visibleBranchIds.has(r.branchId) ||
          (r.punchOutBranchId ? visibleBranchIds.has(r.punchOutBranchId) : false),
      ).length,
    [todayRecords, visibleBranchIds],
  );

  const visiblePunchedOutCount = useMemo(
    () =>
      todayRecords.filter(
        (r) =>
          Boolean(r.checkOutTime) &&
          (visibleBranchIds.has(r.branchId) ||
            (r.punchOutBranchId ? visibleBranchIds.has(r.punchOutBranchId) : false)),
      ).length,
    [todayRecords, visibleBranchIds],
  );

  const handleOpenBranch = (branchId: string) => {
    setSelectedSetupBranchId(branchId);
    if (onSelectBranch) {
      onSelectBranch(branchId);
    } else {
      setLocalOpenedBranchId(branchId);
    }
  };

  const handleCloseBranch = () => {
    if (onCloseBranch) {
      onCloseBranch();
    } else {
      setLocalOpenedBranchId(null);
    }
  };

  // =========================================================================
  // INITIAL VIEW: BRANCH-WISE STAFF ATTENDANCE OVERVIEW
  // =========================================================================
  if (!activeBranch) {
    if (visibleBranches.length === 0) {
      return (
        <div className="space-y-5">
          <PageHeader
            eyebrow="School Setup"
            title="Staff Attendance"
            subtitle="Branch-wise daily staff attendance overview and campus setup"
          />
          <EmptyState
            title="No branches found"
            description="Create a branch first before reviewing staff attendance or configuring campus QR codes."
          />
        </div>
      );
    }

    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="School Setup"
          title="Staff Attendance"
          subtitle={`Branch-wise daily staff attendance for ${formatShortDate(todayDate)}`}
          actions={
            <button
              type="button"
              disabled={todayLoading}
              onClick={() => void fetchTodayOverview()}
              className={secondaryButtonClassName}
            >
              <RefreshCw className={`w-4 h-4 text-[#6D28D9] ${todayLoading ? 'animate-spin' : ''}`} />
              <span>{todayLoading ? 'Refreshing...' : 'Refresh Attendance'}</span>
            </button>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <KpiCard
            tone="lavender"
            icon={Building2}
            label="Branches"
            value={visibleBranches.length}
            subtitle="Select a branch to manage"
            compact
          />
          <KpiCard
            tone="emerald"
            icon={CalendarCheck2}
            label="Marked Present Today"
            value={visiblePresentCount}
            subtitle={formatShortDate(todayDate)}
            compact
          />
          <KpiCard
            tone="sky"
            icon={LogOut}
            label="Punched Out Today"
            value={visiblePunchedOutCount}
            subtitle="Completed daily shift"
            compact
          />
        </div>

        {todayError && (
          <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-4 py-3 text-xs font-medium text-[#BE123C] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{todayError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleBranches.map((branch) => {
            const branchRecords = recordsForBranch(branch.id);
            const punchedInCount = branchRecords.filter((r) => r.branchId === branch.id).length;
            const punchedOutCount = branchRecords.filter(
              (r) =>
                Boolean(r.checkOutTime) &&
                (r.punchOutBranchId ? r.punchOutBranchId === branch.id : r.branchId === branch.id),
            ).length;
            const branchStaffCount = staff.filter((s) => s.branchId === branch.id).length;
            const geoConfigured =
              branch.attendanceLat !== null &&
              branch.attendanceLat !== undefined &&
              branch.attendanceLng !== null &&
              branch.attendanceLng !== undefined;

            return (
              <button
                key={branch.id}
                type="button"
                onClick={() => handleOpenBranch(branch.id)}
                className="luxury-card w-full text-left rounded-3xl border border-[#EAE6F0] bg-white overflow-hidden hover:border-[#C4B5FD] hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="h-[3px] w-full bg-gradient-to-r from-[#A7F3D0] via-[#DDD6FE] to-[#BFDBFE]" />
                  <div className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                          <Building2 className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 truncate">
                            {branch.name}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">{branch.code}</p>
                        </div>
                      </div>
                      <StatusLabel
                        label={branch.status}
                        tone={branch.status === 'Active' ? 'emerald' : 'slate'}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-[#EFEBF5] bg-[#FAF9FC] p-3 text-center">
                      <div>
                        <span className="text-[11px] text-slate-500 block">Present Today</span>
                        <span className="text-lg font-semibold text-[#047857]">
                          {branchRecords.length}
                        </span>
                      </div>
                      <div className="border-x border-[#EAE6F0]">
                        <span className="text-[11px] text-slate-500 block">Punched In</span>
                        <span className="text-lg font-semibold text-slate-900">
                          {punchedInCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block">Punched Out</span>
                        <span className="text-lg font-semibold text-slate-900">
                          {punchedOutCount}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                      <span>Assigned Staff</span>
                      <span className="font-semibold text-slate-800">{branchStaffCount}</span>
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3 border-t border-[#EFEBF5] bg-[#FAF9FC] flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <StatusLabel
                      label={geoConfigured ? 'Location Pinned' : 'Location Not Set'}
                      tone={geoConfigured ? 'emerald' : 'amber'}
                    />
                  </div>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#6D28D9]">
                    <span>Open Branch</span>
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // BRANCH DETAIL VIEW: PRESENT-DAY STAFF LIST (LEFT) + QR & GEO SETTINGS (RIGHT)
  // =========================================================================
  const savedLat = activeBranch.attendanceLat ?? null;
  const savedLng = activeBranch.attendanceLng ?? null;
  const hasSavedGeo = savedLat !== null && savedLng !== null;

  const branchTodayRecords = recordsForBranch(activeBranch.id);
  const branchPunchedInCount = branchTodayRecords.filter(
    (r) => r.branchId === activeBranch.id,
  ).length;
  const branchPunchedOutCount = branchTodayRecords.filter(
    (r) =>
      Boolean(r.checkOutTime) &&
      (r.punchOutBranchId ? r.punchOutBranchId === activeBranch.id : r.branchId === activeBranch.id),
  ).length;

  const handleRegenerateQr = async () => {
    if (regenerating) return;
    const confirmed = window.confirm(
      `Regenerate the Attendance QR code for "${activeBranch.name}"? Any previously printed QR code will stop working.`,
    );
    if (!confirmed) return;
    setRegenerating(true);
    try {
      await regenerateBranchAttendanceQr(activeBranch.id);
    } finally {
      setRegenerating(false);
    }
  };

  const handleDownloadQrPdf = () => {
    const prevTitle = document.title;
    const safeCode = (activeBranch.code || 'BRANCH').replace(/[^A-Za-z0-9_-]+/g, '_');
    document.title = `Sanskar_Attendance_QR_${safeCode}`;
    window.print();
    window.setTimeout(() => {
      document.title = prevTitle;
    }, 500);
  };

  const applyCapturedCoords = (coords: { latitude: number; longitude: number }) => {
    setLatInput(coords.latitude.toFixed(6));
    setLngInput(coords.longitude.toFixed(6));
  };

  const applyDistanceCheck = (coords: { latitude: number; longitude: number }) => {
    const parsedLat = Number(latInput);
    const parsedLng = Number(lngInput);
    if (!latInput.trim() || !lngInput.trim() || Number.isNaN(parsedLat) || Number.isNaN(parsedLng)) {
      return;
    }
    const dist = haversineMeters(parsedLat, parsedLng, coords.latitude, coords.longitude);
    setDistanceResult({
      withinRadius: dist <= FIXED_RADIUS_METERS,
    });
  };

  const handleUseCurrentLocation = async () => {
    setGeoError(null);
    setDistanceResult(null);
    setLocating(true);
    try {
      const coords = await requestCurrentCoords();
      setGeoPermState('granted');
      applyCapturedCoords(coords);
    } catch (err) {
      if (err instanceof GeoRequestError && err.code === 'PERMISSION_DENIED') {
        setGeoPermState('denied');
        setPendingGeoAction('capture');
      } else {
        setGeoError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch current GPS coordinates. Try again or enter coordinates manually.',
        );
      }
    } finally {
      setLocating(false);
    }
  };

  const handleTestDistance = async () => {
    setGeoError(null);
    const parsedLat = Number(latInput);
    const parsedLng = Number(lngInput);
    if (
      !latInput.trim() ||
      !lngInput.trim() ||
      Number.isNaN(parsedLat) ||
      Number.isNaN(parsedLng)
    ) {
      setGeoError('Enter valid Latitude and Longitude first to test your distance.');
      return;
    }
    setTestingDistance(true);
    try {
      const coords = await requestCurrentCoords();
      setGeoPermState('granted');
      applyDistanceCheck(coords);
    } catch (err) {
      if (err instanceof GeoRequestError && err.code === 'PERMISSION_DENIED') {
        setGeoPermState('denied');
        setPendingGeoAction('test');
      } else {
        setGeoError(
          err instanceof Error
            ? err.message
            : 'Could not read your current device GPS location to verify distance.',
        );
      }
    } finally {
      setTestingDistance(false);
    }
  };

  const handleSaveGeolocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeoError(null);
    const trimmedLat = latInput.trim();
    const trimmedLng = lngInput.trim();
    const parsedLat = Number(trimmedLat);
    const parsedLng = Number(trimmedLng);

    if (!trimmedLat || !trimmedLng || Number.isNaN(parsedLat) || Number.isNaN(parsedLng)) {
      setGeoError('Please enter valid Latitude and Longitude coordinates.');
      return;
    }
    if (parsedLat < -90 || parsedLat > 90) {
      setGeoError('Latitude must be between -90 and 90.');
      return;
    }
    if (parsedLng < -180 || parsedLng > 180) {
      setGeoError('Longitude must be between -180 and 180.');
      return;
    }

    setSavingGeo(true);
    try {
      await updateBranchAttendanceGeolocation(activeBranch.id, {
        latitude: Number(parsedLat.toFixed(6)),
        longitude: Number(parsedLng.toFixed(6)),
      });
      setDistanceResult(null);
    } catch (err) {
      setGeoError(err instanceof Error ? err.message : 'Unable to save geolocation.');
    } finally {
      setSavingGeo(false);
    }
  };

  const handleClearGeolocation = async () => {
    if (!hasSavedGeo || savingGeo) return;
    if (!window.confirm(`Clear campus geolocation restriction for "${activeBranch.name}"?`)) {
      return;
    }
    setSavingGeo(true);
    setGeoError(null);
    try {
      await updateBranchAttendanceGeolocation(activeBranch.id, {
        latitude: null,
        longitude: null,
      });
      setDistanceResult(null);
    } catch (err) {
      setGeoError(err instanceof Error ? err.message : 'Unable to clear geolocation.');
    } finally {
      setSavingGeo(false);
    }
  };

  const mapLat = Number.isFinite(Number(latInput)) && latInput.trim() ? Number(latInput) : savedLat;
  const mapLng = Number.isFinite(Number(lngInput)) && lngInput.trim() ? Number(lngInput) : savedLng;

  return (
    <div className="space-y-5">
      <div className="no-print">
        <PageHeader
          eyebrow="Staff Attendance"
          title={activeBranch.name}
          subtitle={`Present-day staff attendance (${formatShortDate(todayDate)}), QR code, and campus location`}
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCloseBranch}
                className={secondaryButtonClassName}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>All Branches</span>
              </button>
              <div className="w-64">
                <PastelSelect
                  ariaLabel="Select branch"
                  value={activeBranch.id}
                  onChange={handleOpenBranch}
                  tone="lavender"
                  highlighted
                  icon={Building2}
                  options={branches.map((b) => ({
                    value: b.id,
                    label: `${b.name} (${b.code})`,
                  }))}
                />
              </div>
              <button
                type="button"
                onClick={handleDownloadQrPdf}
                className={primaryButtonClassName}
              >
                <Download className="w-4 h-4" />
                <span>Download QR PDF</span>
              </button>
            </div>
          }
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT SIDE: Staff Attendance Marked for Today */}
        <div className="no-print xl:col-span-5 luxury-card rounded-3xl overflow-hidden border border-[#EAE6F0] border-t-[3px] border-t-[#C4B5FD] bg-white">
          <div className="px-5 py-4 border-b border-[#EFEBF5] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-2xl bg-[#F5F3FF] text-[#6D28D9] flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 truncate">
                  Marked Attendance Today
                </h3>
                <p className="text-xs text-slate-500 truncate">
                  {formatShortDate(todayDate)} · {activeBranch.name}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <StatusLabel label={`${branchTodayRecords.length} Present`} tone="emerald" />
              <button
                type="button"
                disabled={todayLoading}
                onClick={() => void fetchTodayOverview()}
                aria-label="Refresh today's attendance"
                className="h-8 w-8 rounded-xl border border-[#EAE6F0] bg-[#FAF9FC] text-slate-600 hover:text-[#6D28D9] hover:border-[#DDD6FE] inline-flex items-center justify-center transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${todayLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="px-5 py-3 bg-[#FAF9FC] border-b border-[#EFEBF5] flex items-center justify-between gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              <LogIn className="w-3.5 h-3.5 text-indigo-600" />
              Punched In: <strong className="text-slate-900">{branchPunchedInCount}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              <LogOut className="w-3.5 h-3.5 text-rose-600" />
              Punched Out: <strong className="text-slate-900">{branchPunchedOutCount}</strong>
            </span>
          </div>

          {todayLoading ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Loading staff attendance for today...
            </div>
          ) : branchTodayRecords.length === 0 ? (
            <div className="p-7 text-center space-y-2">
              <span className="mx-auto w-10 h-10 rounded-2xl bg-[#F5F3FF] text-[#6D28D9] flex items-center justify-center">
                <CalendarCheck2 className="w-5 h-5" />
              </span>
              <p className="text-sm font-semibold text-slate-900">
                No Attendance Marked Yet Today
              </p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Staff who punch in or punch out at {activeBranch.name} today will appear here
                automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EFEBF5]">
              {branchTodayRecords.map((rec) => (
                <div key={rec.id} className="p-4 sm:px-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {rec.photoUrl ? (
                        <img
                          src={rec.photoUrl}
                          alt={rec.userName}
                          className="w-10 h-10 rounded-full object-cover object-top border border-[#EAE6F0] shrink-0 bg-white"
                        />
                      ) : (
                        <span
                          className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${getPastelAvatarClass(
                            rec.userId,
                          )}`}
                        >
                          {getInitials(rec.userName)}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {rec.userName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {rec.designation ||
                            ROLE_LABELS[rec.userRole as UserRole] ||
                            rec.userRole}
                          {rec.employeeCode ? ` · ${rec.employeeCode}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                      {rec.verificationMethod === 'regularized' && (
                        <StatusLabel label="Regularised" tone="sky" />
                      )}
                      <StatusLabel label={rec.status} tone="emerald" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#EFEBF5] bg-[#FAF9FC] p-2.5 text-xs">
                    <div className="min-w-0">
                      <span className="text-[11px] text-slate-500 flex items-center gap-1">
                        <LogIn className="w-3 h-3 text-indigo-600" />
                        Punch In
                      </span>
                      <p className="font-semibold text-slate-900 mt-0.5">
                        {formatTime12(rec.checkInTime)}
                      </p>
                      {rec.branchId !== activeBranch.id && (
                        <p className="text-[10.5px] text-indigo-700 truncate">
                          at {rec.branchName}
                        </p>
                      )}
                    </div>

                    <div className="min-w-0">
                      <span className="text-[11px] text-slate-500 flex items-center gap-1">
                        <LogOut className="w-3 h-3 text-rose-600" />
                        Punch Out
                      </span>
                      <p className="font-semibold text-slate-900 mt-0.5">
                        {rec.checkOutTime ? formatTime12(rec.checkOutTime) : 'Pending'}
                      </p>
                      {rec.checkOutTime &&
                        rec.punchOutBranchId &&
                        rec.punchOutBranchId !== activeBranch.id && (
                          <p className="text-[10.5px] text-rose-700 truncate">
                            at {rec.punchOutBranchName}
                          </p>
                        )}
                    </div>
                  </div>

                  {rec.verificationMethod !== 'regularized' && (
                    <div className="flex items-center gap-1.5 text-[11px] text-emerald-700">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Verified QR &amp; Campus Location</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* RIGHT SIDE: Attendance QR Code + Campus Geolocation Settings */}
        <div className="xl:col-span-7 space-y-5">
          {/* Attendance QR Code Card (Printable PDF Poster) */}
          <div className="printable-document luxury-card rounded-3xl overflow-hidden border border-[#EAE6F0] border-t-[3px] border-t-[#A7F3D0] bg-white print:border-[#DDD6FE] print:rounded-2xl">
            <div className="h-[5px] w-full pastel-ribbon hidden print:block" />

            {/* Print-Only School Poster Header */}
            <div className="hidden print:flex items-center justify-between gap-4 border-b border-[#EAE6F0] bg-[#FAF8FF] px-7 py-5">
              <div className="flex items-center gap-3.5">
                <img
                  src="/logo-transparent.png"
                  alt="Sanskar Pre-school and Daycare"
                  className="h-14 w-auto object-contain"
                />
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    Sanskar Pre-school &amp; Daycare
                  </h2>
                  <p className="text-xs text-slate-600">
                    {activeBranch.name} ({activeBranch.code}) · Session {activeSessionName}
                  </p>
                </div>
              </div>
              <div className="text-right text-[11px] text-slate-600 max-w-[210px]">
                <p>{activeBranch.address}</p>
                <p className="mt-0.5 font-medium">
                  <PhoneLink phone={activeBranch.phone} />
                </p>
              </div>
            </div>

            {/* Screen Header */}
            <div className="no-print px-5 pt-5 pb-3.5 border-b border-[#EFEBF5] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-2xl bg-[#ECFDF5] text-[#047857] flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 truncate">
                    Attendance Check-In QR
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    {activeBranch.name} ({activeBranch.code})
                  </p>
                </div>
              </div>
              <StatusLabel
                label={hasSavedGeo ? 'Location Verified' : 'QR Active'}
                tone="emerald"
              />
            </div>

            {/* QR Showcase Area */}
            <div className="p-5 sm:p-6 print:py-12 flex flex-col sm:flex-row print:flex-col items-center gap-5 text-center sm:text-left print:text-center">
              <div className="hidden print:block space-y-1">
                <h1 className="text-2xl font-semibold text-slate-900">
                  Campus Attendance QR Code
                </h1>
                <p className="text-sm text-slate-600">
                  Scan at {activeBranch.name} check-in desk
                </p>
              </div>

              <div className="rounded-3xl border-2 border-[#E9D5FF] bg-gradient-to-br from-[#FCFBFD] via-white to-[#F2FBF6] p-3.5 shadow-sm print:p-6 print:border-[#C4B5FD] shrink-0">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`${activeBranch.name} Attendance QR Code`}
                    className="w-44 h-44 sm:w-48 sm:h-48 print:w-72 print:h-72 object-contain rounded-xl bg-white"
                  />
                ) : (
                  <div className="w-44 h-44 sm:w-48 sm:h-48 rounded-xl bg-[#FAF9FC] flex items-center justify-center text-xs text-slate-400">
                    Generating QR...
                  </div>
                )}
              </div>

              <div className="flex-1 w-full space-y-3">
                <div className="w-full rounded-2xl bg-[#FAF9FC] border border-[#EFEBF5] p-3.5 text-xs space-y-2 print:max-w-md print:mx-auto">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">QR Reference</span>
                    <span className="font-mono text-[11px] font-medium text-slate-800 break-all text-right">
                      {activeBranch.attendanceQrToken || 'Pending'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Generated At</span>
                    <span className="font-medium text-slate-800">
                      {activeBranch.attendanceQrGeneratedAt
                        ? formatTimestamp12(activeBranch.attendanceQrGeneratedAt)
                        : 'Initial setup'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Location Lock</span>
                    <span className="font-medium text-[#047857]">
                      {hasSavedGeo ? 'Campus Location Pinned' : 'Location Not Pinned'}
                    </span>
                  </div>
                </div>

                {hasSavedGeo && (
                  <p className="hidden print:block text-xs text-slate-500">
                    Campus geolocation verification active for {activeBranch.name}
                  </p>
                )}

                <div className="no-print flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={regenerating}
                    onClick={handleRegenerateQr}
                    className={`${secondaryButtonClassName} flex-1`}
                  >
                    <RefreshCw
                      className={`w-4 h-4 text-[#6D28D9] ${regenerating ? 'animate-spin' : ''}`}
                    />
                    <span>{regenerating ? 'Regenerating...' : 'Regenerate QR'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadQrPdf}
                    className={`${primaryButtonClassName} flex-1`}
                  >
                    <Download className="w-4 h-4" />
                    <span>Download QR PDF</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Campus Geolocation Card */}
          <div className="no-print luxury-card rounded-3xl overflow-hidden border border-[#EAE6F0] border-t-[3px] border-t-[#DDD6FE] p-5 sm:p-6 space-y-5 bg-white">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFEBF5] pb-4">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-2xl bg-[#F5F3FF] text-[#6D28D9] flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Campus Geolocation</h3>
                  <p className="text-xs text-slate-500">
                    Pin campus GPS coordinates for attendance verification
                  </p>
                </div>
              </div>
              <StatusLabel
                label={hasSavedGeo ? 'Geolocation Pinned' : 'Location Not Set'}
                tone={hasSavedGeo ? 'emerald' : 'amber'}
              />
            </div>

            {geoPermState !== 'granted' && (
              <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 text-xs">
                  <p className="font-semibold text-slate-900">
                    {geoPermState === 'denied'
                      ? 'Location Permission Blocked'
                      : 'Location Permission Required for GPS Setup'}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {geoPermState === 'denied'
                      ? 'Allow Location in your browser site settings to detect or verify campus GPS.'
                      : 'Grant location access when setting campus coordinates automatically.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={locating}
                  onClick={handleUseCurrentLocation}
                  className={secondaryButtonClassName}
                >
                  <LocateFixed className="w-3.5 h-3.5 text-[#6D28D9]" />
                  <span>
                    {geoPermState === 'denied' ? 'Enable Permission' : 'Allow Location'}
                  </span>
                </button>
              </div>
            )}

            {geoError && (
              <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{geoError}</span>
              </div>
            )}

            <form onSubmit={handleSaveGeolocation} className="space-y-4">
              <div className="rounded-2xl border border-[#E9D5FF] bg-gradient-to-r from-[#FAF8FF] to-[#F3FBF8] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-slate-900">
                    Detect Campus Coordinates Automatically
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Stand at the campus entrance and capture exact GPS coordinates
                  </p>
                </div>
                <button
                  type="button"
                  disabled={locating}
                  onClick={handleUseCurrentLocation}
                  className={secondaryButtonClassName}
                >
                  <LocateFixed
                    className={`w-4 h-4 text-[#6D28D9] ${locating ? 'animate-pulse' : ''}`}
                  />
                  <span>{locating ? 'Locating...' : 'Use Current Location'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel label="Latitude" required />
                  <input
                    type="number"
                    step="any"
                    required
                    value={latInput}
                    onChange={(e) => {
                      setLatInput(e.target.value);
                      setDistanceResult(null);
                    }}
                    placeholder="e.g. 18.559001"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Longitude" required />
                  <input
                    type="number"
                    step="any"
                    required
                    value={lngInput}
                    onChange={(e) => {
                      setLngInput(e.target.value);
                      setDistanceResult(null);
                    }}
                    placeholder="e.g. 73.786763"
                    className={inputClassName}
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
                    <MapPin className="w-4 h-4 text-[#047857]" />
                    <span>Campus Location Summary</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setGeoError(null);
                      setMapModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-white px-3 py-1.5 text-xs font-medium text-[#6D28D9] hover:bg-[#F5F3FF] transition-colors cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>View Pin on Map</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-white border border-[#EFEBF5] p-3">
                    <span className="text-[11px] text-slate-400 block">Location Address</span>
                    <span className="font-medium text-slate-800 mt-0.5 block">
                      {resolvingAddress
                        ? 'Fetching address for coordinates...'
                        : resolvedAddress
                          ? resolvedAddress
                          : latInput.trim() && lngInput.trim()
                            ? 'Address unavailable for these coordinates right now'
                            : 'No coordinates set yet'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-white border border-[#EFEBF5] p-3">
                    <span className="text-[11px] text-slate-400 block">Last Location Update</span>
                    <span className="font-medium text-slate-800 mt-0.5 block">
                      {activeBranch.attendanceGeoUpdatedAt
                        ? formatTimestamp12(activeBranch.attendanceGeoUpdatedAt)
                        : 'Not configured yet'}
                    </span>
                  </div>
                </div>

                {distanceResult && (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 ${
                      distanceResult.withinRadius
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                        : 'bg-[#FFF1F3] border-[#FECDD6] text-[#BE123C]'
                    }`}
                  >
                    {distanceResult.withinRadius ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <Compass className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {distanceResult.withinRadius
                        ? 'Your current device is within the allowed campus attendance zone.'
                        : 'Your current device is outside the allowed campus attendance zone.'}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#EFEBF5]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={testingDistance}
                    onClick={handleTestDistance}
                    className={secondaryButtonClassName}
                  >
                    <Compass className="w-4 h-4 text-[#1D4ED8]" />
                    <span>{testingDistance ? 'Checking...' : 'Test My Distance'}</span>
                  </button>
                  {hasSavedGeo && (
                    <button
                      type="button"
                      disabled={savingGeo}
                      onClick={handleClearGeolocation}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-medium text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Clear Location</span>
                    </button>
                  )}
                </div>

                <button type="submit" disabled={savingGeo} className={primaryButtonClassName}>
                  <Save className="w-4 h-4" />
                  <span>{savingGeo ? 'Saving...' : 'Save Geolocation'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <LocationPermissionModal
        open={pendingGeoAction !== null}
        permissionState={geoPermState}
        purposeText={
          pendingGeoAction === 'test'
            ? 'Allow location access while using the app so we can check whether your device is inside the campus zone.'
            : 'Allow location access while using the app so we can detect your campus coordinates while setting location.'
        }
        onClose={() => setPendingGeoAction(null)}
        onPermissionDenied={() => setGeoPermState('denied')}
        onGranted={(coords) => {
          const action = pendingGeoAction;
          setGeoPermState('granted');
          setPendingGeoAction(null);
          if (action === 'capture') {
            applyCapturedCoords(coords);
          } else if (action === 'test') {
            applyDistanceCheck(coords);
          }
        }}
      />

      <MapPinPickerModal
        open={mapModalOpen}
        branchName={activeBranch.name}
        initialLat={mapLat}
        initialLng={mapLng}
        saving={savingGeo}
        onClose={() => setMapModalOpen(false)}
        onConfirmPin={async ({ latitude, longitude }) => {
          const cleanLat = Number(latitude.toFixed(6));
          const cleanLng = Number(longitude.toFixed(6));
          setLatInput(String(cleanLat));
          setLngInput(String(cleanLng));
          setDistanceResult(null);
          setGeoError(null);
          setSavingGeo(true);
          try {
            await updateBranchAttendanceGeolocation(activeBranch.id, {
              latitude: cleanLat,
              longitude: cleanLng,
            });
            setMapModalOpen(false);
          } catch (err) {
            setGeoError(err instanceof Error ? err.message : 'Unable to save map pin location.');
            setMapModalOpen(false);
          } finally {
            setSavingGeo(false);
          }
        }}
      />
    </div>
  );
};
