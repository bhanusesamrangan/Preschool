export type UserRole =
  | 'super_admin'
  | 'owner'
  | 'admin'
  | 'principal'
  | 'vice_principal'
  | 'branch_head'
  | 'teacher'
  | 'parent';

export const ROLE_LABELS: Record<
  UserRole,
  | 'Super Admin'
  | 'Owner'
  | 'Admin'
  | 'Principal'
  | 'Vice Principal'
  | 'Branch Head'
  | 'Class Teacher'
  | 'Parent'
> = {
  super_admin: 'Super Admin',
  owner: 'Owner',
  admin: 'Admin',
  principal: 'Principal',
  vice_principal: 'Vice Principal',
  branch_head: 'Branch Head',
  teacher: 'Class Teacher',
  parent: 'Parent',
};

export function isAdminEquivalentRole(role: UserRole): boolean {
  return role === 'admin' || role === 'principal' || role === 'vice_principal';
}

export interface ActorContext {
  userId: string;
  name: string;
  role: UserRole;
  roles: UserRole[];
  roleLabel: string;
  branchId: string; // 'ALL' for multi-branch super_admin/admin, or specific branchId for branch_head/teacher/parent
  assignedBranchId: string; // Fixed branch for branch_head/teacher
  teacherScope: {
    branchId: string;
    className: string;
    divisionName: string;
    teacherName: string;
  };
  parentStudentId: string;
  canScanStoreQr?: boolean;
  requestedAcademicYear?: string;
}

export const EXPENSE_APPROVAL_THRESHOLD = 10000;
