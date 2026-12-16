import React, { useRef } from 'react';
import { Camera, Pencil, Trash2 } from 'lucide-react';
import { uploadStorageFile } from '../api/client';
import { getInitials } from '../utils/formatters';
import { readCompressedImageDataUrl } from '../utils/media';
import { getPastelAvatarClass } from './SharedUI';

export interface ProfilePhotoPickerProps {
  idPrefix: string;
  avatarKey: string;
  displayName: string;
  photoUrl: string | null;
  error: string | null;
  folder: 'staff' | 'profiles';
  variant?: 'panel' | 'portrait-slot';
  uploadImmediately?: boolean;
  readOnly?: boolean;
  hideCaption?: boolean;
  onChangePhoto: (next: string | null) => void;
  onError: (msg: string | null) => void;
}

/**
 * Shared portrait profile photo picker with hover-revealed edit and delete controls
 * and client-side scaling + optional immediate upload to local storage.
 */
export const ProfilePhotoPicker: React.FC<ProfilePhotoPickerProps> = ({
  idPrefix,
  avatarKey,
  displayName,
  photoUrl,
  error,
  folder,
  variant = 'panel',
  uploadImmediately = false,
  readOnly = false,
  hideCaption = false,
  onChangePhoto,
  onError,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const openPicker = () => {
    inputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onError(null);
    try {
      const compressed = await readCompressedImageDataUrl(file);
      if (uploadImmediately) {
        const uploaded = await uploadStorageFile({
          category: 'images',
          folder,
          fileName: displayName || file.name,
          dataUrl: compressed,
        });
        onChangePhoto(uploaded.url);
      } else {
        onChangePhoto(compressed);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not process selected photo.');
    }
  };

  const isSlot = variant === 'portrait-slot';
  const frameSizeClass = isSlot ? 'w-36 h-48' : 'w-32 h-40';

  return (
    <div
      className={
        isSlot
          ? 'flex flex-col items-center text-center gap-2'
          : 'rounded-2xl border border-[#EAE6F0] bg-[#FAF8FF] px-4 py-4 flex flex-col items-center text-center gap-2.5'
      }
    >
      <input
        ref={inputRef}
        id={idPrefix}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {photoUrl ? (
        <div
          className={`group relative ${frameSizeClass} rounded-2xl overflow-hidden border-2 border-[#DDD6FE] bg-white shadow-sm shrink-0`}
        >
          <img
            src={photoUrl}
            alt={displayName || 'Profile portrait'}
            className="w-full h-full object-cover object-top"
          />
          {!readOnly && (
            <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-[1px] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity duration-150 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={openPicker}
                title="Edit photo"
                aria-label="Edit profile photo"
                className="w-9 h-9 rounded-xl bg-white/95 text-[#6D28D9] hover:bg-white shadow-sm flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onError(null);
                  onChangePhoto(null);
                }}
                title="Delete photo"
                aria-label="Delete profile photo"
                className="w-9 h-9 rounded-xl bg-white/95 text-[#BE123C] hover:bg-[#FFF1F3] shadow-sm flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      ) : readOnly ? (
        <div
          className={`relative ${frameSizeClass} rounded-2xl overflow-hidden border border-[#DDD6FE] flex flex-col items-center justify-center shadow-2xs ${getPastelAvatarClass(avatarKey)}`}
        >
          <span className="text-2xl font-semibold tracking-tight">
            {getInitials(displayName || 'U')}
          </span>
        </div>
      ) : (
        <button
          type="button"
          onClick={openPicker}
          aria-label="Add profile photo"
          className={`group relative ${frameSizeClass} rounded-2xl overflow-hidden border-2 border-dashed border-[#C4B5FD] flex flex-col items-center justify-center shadow-2xs transition-colors hover:border-[#7C3AED] cursor-pointer ${getPastelAvatarClass(avatarKey)}`}
        >
          <span className="text-2xl font-semibold tracking-tight">
            {getInitials(displayName || 'U')}
          </span>
          <span className="mt-2 inline-flex items-center gap-1 rounded-xl bg-white/90 px-2.5 py-1 text-[11px] font-medium text-[#6D28D9] shadow-2xs group-hover:bg-white transition-colors">
            <Camera className="w-3.5 h-3.5" />
            <span>Add Photo</span>
          </span>
        </button>
      )}

      {(!hideCaption || error) && (
        <div>
          {!isSlot && !hideCaption && (
            <p className="text-xs font-semibold text-slate-800">Profile Photo</p>
          )}
          {!hideCaption && !readOnly && (
            <p className="text-[11px] text-slate-500 leading-snug">
              {photoUrl
                ? isSlot
                  ? 'Hover to edit or delete'
                  : 'Hover over photo to edit or delete'
                : isSlot
                  ? 'Click frame to add photo'
                  : 'Click portrait card to add photo (JPG, PNG, WebP)'}
            </p>
          )}
          {error && (
            <p className="text-[11px] font-medium text-[#BE123C] mt-0.5">{error}</p>
          )}
        </div>
      )}
    </div>
  );
};
