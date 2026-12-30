import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Baby,
  CalendarDays,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Mail,
  Phone,
  ShieldCheck,
  Store,
  Trash2,
  User,
  UsersRound,
  Wallet,
} from 'lucide-react';
import { useERP, UserProfile } from '../../../shared/context/ERPContext';
import { AuditLog, NavSection } from '../../../shared/types/erp';
import { formatTimestamp12 } from '../../../shared/utils/formatters';
import { ProfilePhotoPicker } from '../../../shared/components/ProfilePhotoPicker';
import {
  FieldLabel,
  inputClassName,
  LoadingSkeleton,
  PageHeader,
  primaryButtonClassName,
  secondaryButtonClassName,
  StatusLabel,
} from '../../../shared/components/SharedUI';

const OWNER_VIEW_SHORTCUTS: Array<{
  section: NavSection;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}> = [
  {
    section: 'dashboard',
    label: 'Owner Dashboard',
    desc: 'Monitoring overview, revenue vs expenses & branch summary',
    icon: LayoutDashboard,
    tone: 'bg-[#FFF1F3] text-[#BE123C] border-[#FECDD6]',
  },
  {
    section: 'expenses',
    label: 'Expenses',
    desc: 'View, add, edit expenses & bill receipts',
    icon: Wallet,
    tone: 'bg-[#FFF5EE] text-[#C2410C] border-[#FED3B8]',
  },
  {
    section: 'salary',
    label: 'Salary Sheets',
    desc: 'Manage staff base salary, sheets & bank PDFs',
    icon: Landmark,
    tone: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
  },
  {
    section: 'staff',
    label: 'Staff & Leaves',
    desc: 'Staff overview, attendance & leave approvals',
    icon: UsersRound,
    tone: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  },
  {
    section: 'daycare',
    label: 'Daycare Overview',
    desc: 'Enrollment, daily check-ins & billing snapshot',
    icon: Baby,
    tone: 'bg-[#FEF9E7] text-[#B45309] border-[#FDE68A]',
  },
  {
    section: 'operations',
    label: 'School Store',
    desc: 'Read-only inventory stock & coupon monitoring',
    icon: Store,
    tone: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  },
  {
    section: 'activities-notices',
    label: 'Notices',
    desc: 'School notices & Owner circulars view',
    icon: CalendarDays,
    tone: 'bg-[#F4F3F8] text-slate-700 border-[#E5E2EE]',
  },
];

export const OwnerProfileManagementView: React.FC<{
  onOpenOwnerView: (targetSection?: NavSection) => void;
}> = ({ onOpenOwnerView }) => {
  const { fetchOwnerProfile, updateOwnerProfile } = useERP();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ownerProfile, setOwnerProfile] = useState<UserProfile | null>(null);
  const [recentLogs, setRecentLogs] = useState<AuditLog[]>([]);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [passwordSectionOpen, setPasswordSectionOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);

  const [saving, setSaving] = useState(false);
  const [clearingPassword, setClearingPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const hydrateForm = (p: UserProfile) => {
    setOwnerProfile(p);
    setDisplayName(p.displayName || '');
    setEmail(p.email || '');
    setPhone(p.phone || '');
    setPhotoUrl(p.photoUrl || null);
  };

  const loadOwnerProfile = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchOwnerProfile();
      hydrateForm(data.profile);
      setRecentLogs(data.recentLogs || []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load Owner profile.');
    } finally {
      setLoading(false);
    }
  }, [fetchOwnerProfile]);

  useEffect(() => {
    void loadOwnerProfile();
  }, [loadOwnerProfile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSavedBanner(null);

    if (displayName.trim().length < 2) {
      setFormError('Owner full name must be at least 2 characters.');
      return;
    }

    const wantsPasswordChange = newPassword.trim().length > 0 || confirmPassword.trim().length > 0;
    if (wantsPasswordChange) {
      if (newPassword.trim().length < 6) {
        setFormError('New password must be at least 6 characters.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setFormError('New password and confirm password do not match.');
        return;
      }
    }

    setSaving(true);
    try {
      const res = await updateOwnerProfile({
        displayName: displayName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        photoUrl,
        newPassword: wantsPasswordChange ? newPassword.trim() : '',
      });
      hydrateForm(res.profile);
      if (res.auditLog) {
        setRecentLogs((prev) => [res.auditLog!, ...prev].slice(0, 10));
      }
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSectionOpen(false);
      setShowPasswords(false);
      setSavedBanner(
        wantsPasswordChange
          ? 'Owner profile and password updated successfully.'
          : 'Owner profile saved successfully.',
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update Owner profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearPassword = async () => {
    if (!ownerProfile?.hasCustomPassword || clearingPassword) return;
    const confirmed = window.confirm(
      `Remove the custom password for Owner account "${ownerProfile.displayName}"?`,
    );
    if (!confirmed) return;

    setFormError(null);
    setSavedBanner(null);
    setClearingPassword(true);
    try {
      const res = await updateOwnerProfile({
        displayName: displayName.trim() || ownerProfile.displayName,
        email: email.trim(),
        phone: phone.trim(),
        photoUrl,
        clearPassword: true,
      });
      hydrateForm(res.profile);
      if (res.auditLog) {
        setRecentLogs((prev) => [res.auditLog!, ...prev].slice(0, 10));
      }
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSectionOpen(false);
      setSavedBanner('Custom password removed from the Owner account.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to remove Owner password.');
    } finally {
      setClearingPassword(false);
    }
  };

  if (loading) {
    return <LoadingSkeleton />;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Super Admin Only"
        title="Owner Profile & View Access"
        subtitle="Manage the school Owner account details, photo, and password — or switch directly into the Owner view"
        actions={
          <button
            type="button"
            onClick={() => onOpenOwnerView('dashboard')}
            className={primaryButtonClassName}
          >
            <Eye className="w-4 h-4" />
            <span>Open Owner View</span>
          </button>
        }
      />

      {loadError && (
        <div className="luxury-card rounded-3xl p-5 border border-[#FECDD6] bg-[#FFF1F3] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-medium text-[#BE123C]">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadOwnerProfile()}
            className={secondaryButtonClassName}
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Owner Profile Editor */}
        <form
          onSubmit={handleSave}
          className="xl:col-span-7 luxury-card rounded-3xl overflow-hidden border border-[#EAE6F0]"
        >
          <div className="h-[4px] w-full pastel-ribbon" />
          <div className="px-5 py-4 border-b border-[#EFEBF5] bg-gradient-to-r from-[#FFF5F7] via-[#FAF8FF] to-[#F4FBF7] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Owner Account Profile</h2>
                <p className="text-xs text-slate-500">Account ID: {ownerProfile?.id || 'demo-owner'}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <StatusLabel label="Owner" tone="lavender" />
              <StatusLabel
                label={ownerProfile?.hasCustomPassword ? 'Password Protected' : 'No Password Set'}
                tone={ownerProfile?.hasCustomPassword ? 'emerald' : 'amber'}
              />
            </div>
          </div>

          <div className="p-5 space-y-4">
            {formError && (
              <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
                {formError}
              </div>
            )}
            {savedBanner && (
              <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#047857] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{savedBanner}</span>
              </div>
            )}

            <div className="rounded-2xl border border-[#EAE6F0] bg-gradient-to-br from-[#FCFBFD] via-white to-[#F8F5FF] p-4 sm:p-5">
              <div className="grid grid-cols-1 sm:grid-cols-[152px_1fr] gap-5 items-center">
                <div className="flex justify-center sm:justify-start">
                  <ProfilePhotoPicker
                    idPrefix="owner-managed-profile-photo"
                    avatarKey={displayName || 'demo-owner'}
                    displayName={displayName || 'Owner'}
                    photoUrl={photoUrl}
                    error={photoError}
                    folder="profiles"
                    variant="portrait-slot"
                    onChangePhoto={setPhotoUrl}
                    onError={setPhotoError}
                  />
                </div>

                <div className="space-y-3 min-w-0">
                  <div>
                    <FieldLabel label="Owner Full Name" required />
                    <div className="relative">
                      <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Enter owner name"
                        className={`${inputClassName} pl-9`}
                      />
                    </div>
                  </div>

                  <div>
                    <FieldLabel label="Email Address" />
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        data-no-autocase="true"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="owner@sanskarpreschool.in"
                        className={`${inputClassName} pl-9`}
                      />
                    </div>
                  </div>

                  <div>
                    <FieldLabel label="Mobile Number" />
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        data-no-autocase="true"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98XXX XXXXX"
                        className={`${inputClassName} pl-9`}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Owner Password Reset / Management */}
            <div className="rounded-2xl border border-[#EFEBF5] bg-[#FAF9FC] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Owner Login Password</p>
                    <p className="text-[11px] text-slate-500">
                      {ownerProfile?.hasCustomPassword
                        ? 'Reset without needing the current password, or remove protection'
                        : 'Set a login password for the Owner account'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {passwordSectionOpen && (
                    <button
                      type="button"
                      onClick={() => setShowPasswords((prev) => !prev)}
                      className="text-[11px] font-medium text-[#6D28D9] hover:underline inline-flex items-center gap-1 px-2 py-1"
                    >
                      {showPasswords ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Hide</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Show</span>
                        </>
                      )}
                    </button>
                  )}

                  {ownerProfile?.hasCustomPassword && (
                    <button
                      type="button"
                      disabled={clearingPassword || saving}
                      onClick={() => void handleClearPassword()}
                      className="px-3 py-1.5 rounded-xl border border-[#FECDD6] bg-[#FFF1F3] text-xs font-medium text-[#BE123C] hover:bg-[#FFE4E8] inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{clearingPassword ? 'Removing...' : 'Remove'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (passwordSectionOpen) {
                        setPasswordSectionOpen(false);
                        setNewPassword('');
                        setConfirmPassword('');
                        setShowPasswords(false);
                      } else {
                        setPasswordSectionOpen(true);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl border border-[#DDD6FE] bg-white text-xs font-medium text-[#6D28D9] hover:bg-[#F5F3FF] transition-colors cursor-pointer"
                  >
                    {passwordSectionOpen
                      ? 'Cancel Reset'
                      : ownerProfile?.hasCustomPassword
                        ? 'Reset Password'
                        : 'Set Password'}
                  </button>
                </div>
              </div>

              {passwordSectionOpen && (
                <div className="pt-2 border-t border-[#EFEBF5] grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel label="New Password" required />
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      data-no-autocase="true"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className={inputClassName}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Confirm Password" required />
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      data-no-autocase="true"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className={inputClassName}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t border-[#EFEBF5]">
              <button
                type="button"
                onClick={() => {
                  if (ownerProfile) hydrateForm(ownerProfile);
                  setNewPassword('');
                  setConfirmPassword('');
                  setPasswordSectionOpen(false);
                  setFormError(null);
                  setSavedBanner(null);
                }}
                className={secondaryButtonClassName}
              >
                Reset Changes
              </button>
              <button type="submit" disabled={saving} className={primaryButtonClassName}>
                {saving ? 'Saving...' : 'Save Owner Profile'}
              </button>
            </div>
          </div>
        </form>

        {/* Right: Access Owner View + Audit History */}
        <div className="xl:col-span-5 space-y-5">
          <div className="luxury-card rounded-3xl overflow-hidden border border-[#DDD6FE]">
            <div className="h-[4px] w-full bg-gradient-to-r from-[#6D28D9] via-[#E11D48] to-[#EA580C]" />
            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Access Owner View</h2>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Preview the exact Owner workspace — including Expenses, Salary Sheets, Staff Leaves, and branch monitoring. You can exit back to Super Admin anytime from the top banner.
                  </p>
                </div>
                <span className="w-9 h-9 rounded-2xl bg-[#FFF1F3] text-[#BE123C] flex items-center justify-center shrink-0">
                  <Eye className="w-4 h-4" />
                </span>
              </div>

              <button
                type="button"
                onClick={() => onOpenOwnerView('dashboard')}
                className={`${primaryButtonClassName} w-full`}
              >
                <Eye className="w-4 h-4" />
                <span>Enter Full Owner View</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2 pt-1">
                {OWNER_VIEW_SHORTCUTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.section}
                      type="button"
                      onClick={() => onOpenOwnerView(item.section)}
                      className="w-full text-left rounded-2xl border border-[#EAE6F0] bg-[#FCFBFE] hover:bg-white hover:border-[#DDD6FE] px-3.5 py-2.5 flex items-center justify-between gap-3 transition-all cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${item.tone}`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{item.desc}</p>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#BE123C] shrink-0 transition-colors" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="luxury-card rounded-3xl overflow-hidden border border-[#EAE6F0]">
            <div className="px-5 py-3.5 border-b border-[#EFEBF5] bg-[#FAF9FC] flex items-center gap-2">
              <History className="w-4 h-4 text-[#6D28D9]" />
              <h2 className="text-sm font-bold text-slate-900">Recent Owner Profile Activity</h2>
            </div>
            {recentLogs.length === 0 ? (
              <p className="p-5 text-xs text-slate-500 text-center">
                No Owner profile updates recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-[#F2EEF7] max-h-[280px] overflow-y-auto">
                {recentLogs.map((log) => (
                  <div key={log.id} className="px-5 py-3 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">{log.action}</p>
                      <span className="text-[10.5px] text-slate-400 shrink-0">
                        {formatTimestamp12(log.timestamp)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">{log.details}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
