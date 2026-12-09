import {ClassName, DivisionName, UserRole} from '../types/erp';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export interface RequestActorHeaders {
  role: UserRole;
  roles: UserRole[];
  branchId: string;
  studentId: string;
  teacherClass?: ClassName;
  teacherDivision?: DivisionName;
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

export async function apiDownloadBlob(path: string, filename: string): Promise<void> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers: {
      'x-demo-role': currentHeaders.role,
      'x-demo-roles': currentHeaders.roles.join(','),
      'x-demo-branch-id': currentHeaders.branchId,
      'x-demo-student-id': currentHeaders.studentId,
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to download file (${res.status})`);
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
