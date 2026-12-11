import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Phone,
  UserCog,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import { ROLE_LABELS } from '../types/erp';
import { getInitials } from '../utils/formatters';
import {
  FieldLabel,
  getPastelAvatarClass,
  inputClassName,
  Modal,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../components/SharedUI';

export const ProfileMenu: React.FC = () => {
  const { role, profile, updateProfile, logout } = useERP();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);

  const displayTitle = profile?.displayName || ROLE_LABELS[role];
  const displayRole = profile?.roleLabel || ROLE_LABELS[role];
  const displayEmail = profile?.email || '';
  const canEditContact = role === 'super_admin' || role === 'admin';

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
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPasswords(false);
    setFormError(null);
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
        currentPassword: wantsPasswordChange ? currentPassword : '',
        newPassword: wantsPasswordChange ? newPassword.trim() : '',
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
          <span
            className={`w-8 h-8 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${getPastelAvatarClass(
              displayTitle,
            )} border-0`}
          >
            {getInitials(displayTitle)}
          </span>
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
            <div className="px-4 py-3 bg-gradient-to-r from-[#FFF5F7] via-[#F7F4FF] to-[#EFFBF6] border-b border-[#EFEBF5]">
              <p className="text-xs font-bold text-[#6D28D9] truncate">{displayRole}</p>
              {displayEmail && (
                <p className="text-[11px] text-slate-600 truncate mt-0.5">{displayEmail}</p>
              )}
            </div>

            <div className="p-1.5 space-y-0.5">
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
        subtitle={`Manage your account details and password (${displayRole})`}
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          {formError && (
            <div className="rounded-2xl border border-[#FECDD6] bg-[#FFF1F3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
              {formError}
            </div>
          )}

          <div>
            <FieldLabel label="Full Name" required />
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter your display name"
              className={inputClassName}
            />
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
            </div>
            {!canEditContact && (
              <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                <span>Only Super Admin and Admin can change Email ID and Mobile Number.</span>
              </p>
            )}
          </div>

          {/* Change Password Section */}
          <div className="rounded-2xl border border-[#EFEBF5] bg-[#FAF9FC] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-xl bg-[#EDE9FE] text-[#6D28D9] flex items-center justify-center">
                  <KeyRound className="w-3.5 h-3.5" />
                </span>
                <div>
                  <p className="text-xs font-bold text-slate-900">Change Password</p>
                  <p className="text-[11px] text-slate-500">
                    {profile?.hasCustomPassword
                      ? 'Leave blank if you do not want to change your password'
                      : 'Optional — set a password for your account'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPasswords((prev) => !prev)}
                className="text-[11px] font-semibold text-[#6D28D9] hover:underline inline-flex items-center gap-1"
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
            </div>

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

          <div className="flex justify-end gap-2 pt-1">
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
