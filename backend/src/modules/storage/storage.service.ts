import fs from 'fs';
import path from 'path';
import {z} from 'zod';
import {env} from '../../config/env.js';
import {HttpError} from '../../middleware/requireRole.js';

export type StorageCategory = 'images' | 'documents';

const IMAGE_SUBFOLDERS = ['staff', 'students', 'diary', 'profiles', 'fees', 'expenses', 'general'] as const;
const DOCUMENT_SUBFOLDERS = ['staff', 'students', 'expenses', 'general'] as const;

const IMAGE_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const DOCUMENT_MIME_EXT: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

const MAX_DECODED_BYTES = 7 * 1024 * 1024; // 7 MB

export const uploadStorageSchema = z.object({
  category: z.enum(['images', 'documents']),
  folder: z.enum(['staff', 'students', 'diary', 'profiles', 'fees', 'expenses', 'general']).optional().default('general'),
  fileName: z.string().max(160).optional(),
  dataUrl: z.string().min(10).max(10_500_000),
});

export function getStorageRoot(): string {
  return path.resolve(env.storageDir);
}

export function ensureStorageFolders(): void {
  const root = getStorageRoot();
  for (const sub of IMAGE_SUBFOLDERS) {
    fs.mkdirSync(path.join(root, 'images', sub), {recursive: true});
  }
  for (const sub of DOCUMENT_SUBFOLDERS) {
    fs.mkdirSync(path.join(root, 'documents', sub), {recursive: true});
  }
}

function resolveValidFolder(
  category: StorageCategory,
  folder?: string,
): string {
  const raw = (folder || 'general').trim().toLowerCase();
  const allowed: readonly string[] =
    category === 'images' ? IMAGE_SUBFOLDERS : DOCUMENT_SUBFOLDERS;
  if (!allowed.includes(raw)) {
    throw new HttpError(400, `Invalid ${category} subfolder.`);
  }
  return raw;
}

function sanitizeBaseName(name?: string): string {
  if (!name) return 'file';
  const base = path.basename(name, path.extname(name));
  const cleaned = base
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 48);
  return cleaned || 'file';
}

export const storageService = {
  ensureFolders: ensureStorageFolders,

  saveBase64File(input: {
    category: StorageCategory;
    folder?: string;
    fileName?: string;
    dataUrl: string;
  }) {
    ensureStorageFolders();
    const folder = resolveValidFolder(input.category, input.folder);

    const match = /^data:([a-zA-Z0-9.+/-]+);base64,([A-Za-z0-9+/=]+)$/.exec(
      input.dataUrl.trim(),
    );
    if (!match) {
      throw new HttpError(400, 'Invalid base64 data URL payload.');
    }

    const mimeType = match[1].toLowerCase();
    const base64Body = match[2];
    const mimeMap = input.category === 'images' ? IMAGE_MIME_EXT : DOCUMENT_MIME_EXT;
    const ext = mimeMap[mimeType];
    if (!ext) {
      throw new HttpError(
        400,
        `Unsupported file format (${mimeType}) for ${input.category} storage.`,
      );
    }

    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_DECODED_BYTES) {
      throw new HttpError(400, 'File size must be between 1 byte and 7 MB.');
    }

    const safeStem = sanitizeBaseName(input.fileName);
    const uniqueName = `${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}-${safeStem}.${ext}`;
    const targetDir = path.join(getStorageRoot(), input.category, folder);
    const targetPath = path.resolve(targetDir, uniqueName);
    if (!targetPath.startsWith(targetDir + path.sep)) {
      throw new HttpError(400, 'Invalid storage file path.');
    }

    fs.writeFileSync(targetPath, buffer);
    const publicUrl = `/api/storage/${input.category}/${folder}/${uniqueName}`;
    return {
      url: publicUrl,
      category: input.category,
      folder,
      fileName: uniqueName,
      mimeType,
      size: buffer.length,
    };
  },

  deleteByUrl(publicUrl?: string | null): boolean {
    if (!publicUrl || !publicUrl.startsWith('/api/storage/')) return false;
    const relPath = publicUrl.slice('/api/storage/'.length);
    const root = getStorageRoot();
    const resolved = path.resolve(root, relPath);
    if (!resolved.startsWith(root + path.sep)) return false;
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      fs.unlinkSync(resolved);
      return true;
    }
    return false;
  },

  listFiles(category?: StorageCategory, folder?: string) {
    ensureStorageFolders();
    const root = getStorageRoot();
    const categories: StorageCategory[] = category ? [category] : ['images', 'documents'];
    const items: Array<{
      url: string;
      category: StorageCategory;
      folder: string;
      fileName: string;
      size: number;
      updatedAt: string;
    }> = [];

    for (const cat of categories) {
      const catDir = path.join(root, cat);
      const subfolders = folder
        ? [resolveValidFolder(cat, folder)]
        : [...(cat === 'images' ? IMAGE_SUBFOLDERS : DOCUMENT_SUBFOLDERS)];
      for (const sub of subfolders) {
        const subDir = path.join(catDir, sub);
        if (!fs.existsSync(subDir)) continue;
        for (const entry of fs.readdirSync(subDir)) {
          if (entry === '.gitkeep') continue;
          const full = path.join(subDir, entry);
          const stat = fs.statSync(full);
          if (!stat.isFile()) continue;
          items.push({
            url: `/api/storage/${cat}/${sub}/${entry}`,
            category: cat,
            folder: sub,
            fileName: entry,
            size: stat.size,
            updatedAt: stat.mtime.toISOString(),
          });
        }
      }
    }

    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },
};
