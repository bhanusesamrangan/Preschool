import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  Landmark,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  User,
  UserCog,
  Users,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import { isSuperOrAdminRole, NavSection, ROLE_LABELS } from '../types/erp';
import { getInitials } from '../utils/formatters';
import { ProfilePhotoPicker } from '../components/ProfilePhotoPicker';
import { ParentProfileEditorModal } from '../../modules/students/components/ParentProfileEditorModal';
import {
  FieldLabel,
  getPastelAvatarClass,
  inputClassName,
  Modal,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../components/SharedUI';

export const ProfileMenu: React.FC<{
  onNavigate?: (section: NavSection) => void;
  onEnterOwnerView?: (targetSection?: NavSection) => void;
  onExitOwnerView?: (targetSection?: NavSection) => void;
}> = ({ onNavigate, onEnterOwnerView, onExitOwnerView }) => {
  const {
    role,
    isSuperAdminViewingOwner,
    profile,
    students,
    parentStudentId,
    updateProfile,
    logout,
  } = useERP();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [parentProfileModalOpen, setParentProfileModalOpen] = useState(false);

  const linkedStudent =
    role === 'parent'
      ? students.find((s) => s.id === parentStudentId) || students[0] || null
      : null;

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSectionOpen, setPasswordSectionOpen] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [bankHolder, setBankHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNo, setBankAccountNo] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [bankBranchName, setBankBranchName] = useState('');
  const [upiId, setUpiId] = useState('');

  const menuRef = useRef<HTMLDivElement | null>(null);

  const displayTitle = profile?.displayName || ROLE_LABELS[role];
  const displayRole = profile?.roleLabel || ROLE_LABELS[role];
  const displayEmail = profile?.email || '';
  const activePhotoUrl = profile?.photoUrl || null;
  const canEditContact = isSuperOrAdminRole(role);
  const canEditBankDetails = ['admin', 'principal', 'vice_principal', 'branch_head', 'teacher'].includes(role);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const openEditModal = () => {
    setDropdownOpen(false);
    setDisplayName(profile?.displayName || ROLE_LABELS[role]);
    setEmail(profile?.email || '');
    setPhone(profile?.phone || '');
    setPhotoUrl(profile?.photoUrl || null);
    setPhotoError(null);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordSectionOpen(false);
    setShowPasswords(false);
    setFormError(null);
    setBankHolder(profile?.bankDetails?.accountHolderName || '');
    setBankName(profile?.bankDetails?.bankName || '');
    setBankAccountNo(profile?.bankDetails?.accountNumber || '');
    setBankIfsc(profile?.bankDetails?.ifscCode || '');
    setBankBranchName(profile?.bankDetails?.bankBranchName || '');
    setUpiId(profile?.bankDetails?.upiId || '');
    setEditModalOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!displayName.trim()) {
      setFormError('Display name is required.');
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
      if (profile?.hasCustomPassword && !currentPassword) {
        setFormError('Please enter your current password.');
        return;
      }
    }

    setSaving(true);
    try {
      await updateProfile({
        displayName: displayName.trim(),
        ...(canEditContact
          ? {
              email: email.trim(),
              phone: phone.trim(),
            }
          : {}),
        photoUrl,
        currentPassword: wantsPasswordChange ? currentPassword : '',
        newPassword: wantsPasswordChange ? newPassword.trim() : '',
        ...(canEditBankDetails
          ? {
              bankDetails: {
                accountHolderName: bankHolder.trim(),
                bankName: bankName.trim(),
                accountNumber: bankAccountNo.replace(/\s+/g, ''),
                ifscCode: bankIfsc.trim().toUpperCase(),
                bankBranchName: bankBranchName.trim(),
                upiId: upiId.trim(),
              },
            }
          : {}),
      });
      setEditModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div ref={menuRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setDropdownOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={dropdownOpen}
          className="h-9 px-2 rounded-2xl bg-transparent hover:bg-[#F4F1F8]/80 inline-flex items-center gap-2 transition-colors cursor-pointer focus:outline-none"
        >
          {activePhotoUrl ? (
            <img
              src={activePhotoUrl}
              alt={displayTitle}
              className="w-8 h-8 rounded-full object-cover object-top border border-[#DDD6FE] bg-white shrink-0"
            />
          ) : (
            <span
              className={`w-8 h-8 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${getPastelAvatarClass(
                displayTitle,
              )} border-0`}
            >
              {getInitials(displayTitle)}
            </span>
          )}
          <span className="hidden sm:block text-left max-w-[150px]">
            <span className="block text-xs font-semibold text-slate-900 truncate">
              {displayTitle}
            </span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
              dropdownOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {dropdownOpen && (
          <div
            role="menu"
            className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-[#EAE6F0] bg-white shadow-xl overflow-hidden z-50"
          >
            <div className="px-4 py-3 bg-gradient-to-r from-[#FFF5F7] via-[#F7F4FF] to-[#EFFBF6] border-b border-[#EFEBF5] flex items-center gap-2.5">
              {activePhotoUrl ? (
                <img
                  src={activePhotoUrl}
                  alt={displayTitle}
                  className="w-9 h-9 rounded-full object-cover object-top border border-[#DDD6FE] bg-white shrink-0"
                />
              ) : (
                <span
                  className={`w-9 h-9 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${getPastelAvatarClass(
                    displayTitle,
                  )}`}
                >
                  {getInitials(displayTitle)}
                </span>
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#6D28D9] truncate">{displayRole}</p>
                {displayEmail && (
                  <p className="text-[11px] text-slate-600 truncate mt-0.5">{displayEmail}</p>
                )}
              </div>
            </div>

            <div className="p-1.5 space-y-0.5">
              {role === 'parent' && linkedStudent && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setDropdownOpen(false);
                    setParentProfileModalOpen(true);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-[#FFFBEB] hover:text-[#B45309] flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Users className="w-4 h-4 text-[#D97706]" />
                  <span>Parent Profile</span>
                </button>
              )}

              {role === 'super_admin' && (
                <>
                  {onNavigate && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setDropdownOpen(false);
                        onNavigate('owner-profile');
                      }}
                      className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-[#FFF1F3] hover:text-[#BE123C] flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#BE123C]" />
                      <span>Manage Owner Profile</span>
                    </button>
                  )}
                  {onEnterOwnerView && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setDropdownOpen(false);
                        onEnterOwnerView('dashboard');
                      }}
                      className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-[#5B21B6] hover:bg-[#F5F3FF] flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <Eye className="w-4 h-4 text-[#6D28D9]" />
                      <span>Switch to Owner View</span>
                    </button>
                  )}
                </>
              )}

              {isSuperAdminViewingOwner && onExitOwnerView && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setDropdownOpen(false);
                      onExitOwnerView('owner-profile');
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-[#FFF1F3] hover:text-[#BE123C] flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#BE123C]" />
                    <span>Manage Owner Profile</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setDropdownOpen(false);
                      onExitOwnerView('dashboard');
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-[#5B21B6] hover:bg-[#F5F3FF] flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <EyeOff className="w-4 h-4 text-[#6D28D9]" />
                    <span>Exit Owner View</span>
                  </button>
                </>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={openEditModal}
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-[#FAF8FF] hover:text-[#6D28D9] flex items-center gap-2.5 transition-colors"
              >
                <UserCog className="w-4 h-4 text-[#6D28D9]" />
                <span>Edit Profile &amp; Password</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setDropdownOpen(false);
                  logout();
                }}
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F3] flex items-center gap-2.5 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Edit Profile & Change Password Modal */}
      <Modal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Edit Profile"
        subtitle="Update personal details, portrait photo, and account password"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          {formError && (
            <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
              {formError}
            </div>
          )}

          {/* Top Identity Card: Portrait Photo + Account Info */}
          <div className="rounded-2xl border border-[#EAE6F0] bg-gradient-to-br from-[#FCFBFD] via-white to-[#F8F5FF] p-4 sm:p-5">
            <div className="grid grid-cols-1 sm:grid-cols-[152px_1fr] gap-5 items-center">
              <div className="flex justify-center sm:justify-start">
                <ProfilePhotoPicker
                  idPrefix={`login-profile-photo-${role}`}
                  avatarKey={displayName || profile?.id || role}
                  displayName={displayName || ROLE_LABELS[role]}
                  photoUrl={photoUrl}
                  error={photoError}
                  folder="profiles"
                  variant="portrait-slot"
                  onChangePhoto={setPhotoUrl}
                  onError={setPhotoError}
                />
              </div>

              <div className="space-y-3 min-w-0">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F3FF] border border-[#E9D5FF] px-2.5 py-0.5 text-[11px] font-medium text-[#6D28D9]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{displayRole}</span>
                  </span>
                </div>

                <div>
                  <FieldLabel label="Full Name" required />
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Enter your display name"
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
                      readOnly={!canEditContact}
                      disabled={!canEditContact}
                      onChange={(e) => {
                        if (canEditContact) setEmail(e.target.value);
                      }}
                      placeholder="name@sanskarpreschool.in"
                      className={`${inputClassName} pl-9 ${
                        !canEditContact
                          ? 'pr-9 bg-slate-50 text-slate-500 border-slate-200 cursor-not-allowed'
                          : ''
                      }`}
                    />
                    {!canEditContact && (
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    )}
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
                      readOnly={!canEditContact}
                      disabled={!canEditContact}
                      onChange={(e) => {
                        if (canEditContact) setPhone(e.target.value);
                      }}
                      placeholder="+91 98XXX XXXXX"
                      className={`${inputClassName} pl-9 ${
                        !canEditContact
                          ? 'pr-9 bg-slate-50 text-slate-500 border-slate-200 cursor-not-allowed'
                          : ''
                      }`}
                    />
                    {!canEditContact && (
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    )}
                  </div>
                </div>

                {!canEditContact && (
                  <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>Only Super Admin, Admin, Principal, and Vice Principal can update email or mobile number.</span>
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Bank Details Section (for salary transfer) */}
          {canEditBankDetails && (
            <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/50 p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[#D1FAE5] text-[#047857] flex items-center justify-center shrink-0">
                  <Landmark className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[#065F46]">Bank Details (For Salary)</p>
                  <p className="text-[11px] text-[#047857]">
                    Used by the Owner for monthly bank bulk salary transfers
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel label="Account Holder Name" />
                  <input
                    type="text"
                    value={bankHolder}
                    onChange={(e) => setBankHolder(e.target.value)}
                    placeholder="As per bank passbook"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Bank Name" />
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. HDFC Bank / SBI"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Account Number" />
                  <input
                    type="text"
                    data-no-autocase="true"
                    value={bankAccountNo}
                    onChange={(e) => setBankAccountNo(e.target.value)}
                    placeholder="Enter account number"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="IFSC Code" />
                  <input
                    type="text"
                    data-no-autocase="true"
                    value={bankIfsc}
                    onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                    placeholder="e.g. HDFC0001234"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="Bank Branch Name" />
                  <input
                    type="text"
                    value={bankBranchName}
                    onChange={(e) => setBankBranchName(e.target.value)}
                    placeholder="e.g. Kothrud, Pune"
                    className={inputClassName}
                  />
                </div>
                <div>
                  <FieldLabel label="UPI ID (Optional)" />
                  <input
                    type="text"
                    data-no-autocase="true"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="name@upi"
                    className={inputClassName}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Collapsible Security / Password Section */}
          <div className="rounded-2xl border border-[#EFEBF5] bg-[#FAF9FC] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-900">Account Password</p>
                  <p className="text-[11px] text-slate-500">
                    {profile?.hasCustomPassword
                      ? 'Password protected — update anytime'
                      : 'Optional password protection'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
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

                <button
                  type="button"
                  onClick={() => {
                    if (passwordSectionOpen) {
                      setPasswordSectionOpen(false);
                      setCurrentPassword('');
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
                    ? 'Cancel Change'
                    : profile?.hasCustomPassword
                      ? 'Change Password'
                      : 'Set Password'}
                </button>
              </div>
            </div>

            {passwordSectionOpen && (
              <div className="pt-2 border-t border-[#EFEBF5] space-y-3">
                {profile?.hasCustomPassword && (
                  <div>
                    <FieldLabel label="Current Password" />
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      data-no-autocase="true"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter current password"
                      className={inputClassName}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel label="New Password" />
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
                    <FieldLabel label="Confirm Password" />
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
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EFEBF5]">
            <button
              type="button"
              onClick={() => setEditModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className={primaryButtonClassName}>
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </Modal>

      {role === 'parent' && linkedStudent && (
        <ParentProfileEditorModal
          open={parentProfileModalOpen}
          onClose={() => setParentProfileModalOpen(false)}
          student={linkedStudent}
        />
      )}
    </>
  );
};

export const LoginScreen: React.FC = () => {
  const { role, profile, login } = useERP();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSubmitting(true);
    try {
      await login(password);
      setPassword('');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9FC] flex items-center justify-center p-4">
      <div className="w-full max-w-md luxury-card rounded-3xl overflow-hidden border border-[#EAE6F0]">
        <div className="h-1.5 w-full pastel-ribbon" />
        <form onSubmit={handleLogin} className="p-6 sm:p-7 space-y-5">
          <div className="text-center space-y-2">
            <img
              src="/logo.jpg"
              alt="Sanskar Pre-school and Daycare"
              className="h-14 w-auto object-contain mx-auto"
            />
            {profile?.photoUrl && (
              <img
                src={profile.photoUrl}
                alt={profile.displayName || ROLE_LABELS[role]}
                className="w-20 h-24 rounded-2xl object-cover object-top border-2 border-[#DDD6FE] bg-white mx-auto shadow-xs"
              />
            )}
            <h1 className="text-lg font-bold text-slate-900">Sign in to Sanskar ERP</h1>
            <p className="text-xs text-slate-500">
              {profile?.displayName || ROLE_LABELS[role]} · {profile?.roleLabel || ROLE_LABELS[role]}
            </p>
          </div>

          {err && (
            <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
              {err}
            </div>
          )}

          {profile?.email && (
            <div>
              <FieldLabel label="Account Email" />
              <input
                type="text"
                readOnly
                value={profile.email}
                className={`${inputClassName} bg-[#F5F3F8] text-slate-600 cursor-default`}
              />
            </div>
          )}

          <div>
            <FieldLabel
              label={profile?.hasCustomPassword ? 'Password' : 'Password (Optional for Demo)'}
              required={Boolean(profile?.hasCustomPassword)}
            />
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                data-no-autocase="true"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required={Boolean(profile?.hasCustomPassword)}
                placeholder={
                  profile?.hasCustomPassword
                    ? 'Enter your password'
                    : 'Click Sign In below to continue'
                }
                className={`${inputClassName} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label="Toggle password visibility"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={`${primaryButtonClassName} w-full`}
          >
            <LogIn className="w-4 h-4" />
            <span>{submitting ? 'Signing In...' : `Sign In as ${profile?.displayName || ROLE_LABELS[role]}`}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
