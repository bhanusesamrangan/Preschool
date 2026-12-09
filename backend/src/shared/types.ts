export type UserRole = 'super_admin' | 'admin' | 'branch_head' | 'teacher' | 'parent';

export const ROLE_LABELS: Record<
  UserRole,
  'Super Admin' | 'Admin' | 'Branch Head' | 'Class Teacher' | 'Parent'
> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  branch_head: 'Branch Head',
  teacher: 'Class Teacher',
  parent: 'Parent',
};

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
}

export const EXPENSE_APPROVAL_THRESHOLD = 10000;
