import {ClassName, DivisionName, UserRole} from '../types/erp';

function resolveApiBase(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (!configured) return '/api';
  if (typeof window !== 'undefined') {
    const pageHost = window.location.hostname;
    const isRemoteHost = pageHost !== 'localhost' && pageHost !== '127.0.0.1';
    if (isRemoteHost && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(configured)) {
      return '/api';
    }
  }
  return configured;
}

const API_BASE = resolveApiBase();

export function resolveStorageUrl(url: string): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  if (url.startsWith('/api/') && API_BASE !== '/api') {
    return `${API_BASE}${url.slice('/api'.length)}`;
  }
  return url;
}

export interface RequestActorHeaders {
  role: UserRole;
  roles: UserRole[];
  branchId: string;
  studentId: string;
  teacherClass?: ClassName;
  teacherDivision?: DivisionName;
  academicSession?: string;
  viewAs?: 'owner';
}

let currentHeaders: RequestActorHeaders = {
  role: 'super_admin',
  roles: ['super_admin'],
  branchId: 'ALL',
  studentId: 'stu-01',
};

export function setApiActorHeaders(headers: RequestActorHeaders) {
  currentHeaders = headers;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-demo-role': currentHeaders.role,
      'x-demo-roles': currentHeaders.roles.join(','),
      'x-demo-branch-id': currentHeaders.branchId,
      'x-demo-student-id': currentHeaders.studentId,
      ...(currentHeaders.teacherClass ? {'x-demo-teacher-class': currentHeaders.teacherClass} : {}),
      ...(currentHeaders.teacherDivision
        ? {'x-demo-teacher-division': currentHeaders.teacherDivision}
        : {}),
      ...(currentHeaders.academicSession
        ? {'x-academic-session': currentHeaders.academicSession}
        : {}),
      ...(currentHeaders.viewAs ? {'x-view-as': currentHeaders.viewAs} : {}),
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as {error?: string; details?: string[]};
      if (errBody.error) {
        message = errBody.details?.length
          ? `${errBody.error}: ${errBody.details.join(', ')}`
          : errBody.error;
      }
    } catch {
      // Ignore parse failure
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export async function apiPublicGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as {error?: string; details?: string[]};
      if (errBody.error) {
        message = errBody.details?.length
          ? `${errBody.error}: ${errBody.details.join(', ')}`
          : errBody.error;
      }
    } catch {
      // Ignore parse failure
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export async function apiPublicPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as {error?: string; details?: string[]};
      if (errBody.error) {
        message = errBody.details?.length
          ? `${errBody.error}: ${errBody.details.join(', ')}`
          : errBody.error;
      }
    } catch {
      // Ignore parse failure
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export async function apiDownloadBlob(path: string, filename: string): Promise<void> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers: {
      'x-demo-role': currentHeaders.role,
      'x-demo-roles': currentHeaders.roles.join(','),
      'x-demo-branch-id': currentHeaders.branchId,
      'x-demo-student-id': currentHeaders.studentId,
      ...(currentHeaders.teacherClass ? {'x-demo-teacher-class': currentHeaders.teacherClass} : {}),
      ...(currentHeaders.teacherDivision
        ? {'x-demo-teacher-division': currentHeaders.teacherDivision}
        : {}),
      ...(currentHeaders.academicSession
        ? {'x-academic-session': currentHeaders.academicSession}
        : {}),
      ...(currentHeaders.viewAs ? {'x-view-as': currentHeaders.viewAs} : {}),
    },
  });
  if (!res.ok) {
    let message = `Failed to download file (${res.status})`;
    try {
      const errBody = (await res.json()) as {error?: string};
      if (errBody.error) message = errBody.error;
    } catch {
      // Ignore parse failure
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function uploadStorageFile(input: {
  category: 'images' | 'documents';
  folder?: 'staff' | 'students' | 'diary' | 'profiles' | 'fees' | 'expenses' | 'general';
  fileName?: string;
  dataUrl: string;
}): Promise<{
  url: string;
  category: 'images' | 'documents';
  folder: string;
  fileName: string;
  mimeType: string;
  size: number;
}> {
  return apiRequest('/storage/upload', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
