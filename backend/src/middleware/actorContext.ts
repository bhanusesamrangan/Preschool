import {NextFunction, Request, Response} from 'express';
import {env} from '../config/env.js';
import {ActorContext, ROLE_LABELS, UserRole} from '../shared/types.js';

declare global {
  namespace Express {
    interface Request {
      actor: ActorContext;
    }
  }
}

const VALID_ROLES: UserRole[] = [
  'super_admin',
  'owner',
  'admin',
  'principal',
  'vice_principal',
  'branch_head',
  'teacher',
  'parent',
];

function defaultActorName(role: UserRole): string {
  switch (role) {
    case 'super_admin':
      return 'Dr. Radhika Deshmukh';
    case 'owner':
      return 'Rajendra Deshmukh';
    case 'admin':
      return 'Suresh Nair';
    case 'principal':
      return 'Dr. Kavita Joshi';
    case 'vice_principal':
      return 'Rajeshwari Patwardhan';
    case 'branch_head':
      return 'Meera Kulkarni';
    case 'teacher':
      return 'Ananya Deshmukh';
    case 'parent':
      return 'Rohan Kulkarni';
  }
}

/**
 * Resolves the active user/role context.
 * Supports multi-role assignment (e.g. Branch Head + Class Teacher for 1 person)
 * via temporary header switching when ALLOW_TEMP_ROLE_SWITCH=true.
 */
export function actorContext(req: Request, _res: Response, next: NextFunction) {
  let role: UserRole = 'super_admin';
  let roles: UserRole[] = ['super_admin'];
  let branchHeader = 'ALL';
  let studentHeader = 'stu-01';
  let teacherClassHeader = '';
  let teacherDivisionHeader = '';
  let requestedSessionHeader = '';

  if (env.allowTempRoleSwitch) {
    const rawRole = String(req.header('x-demo-role') || 'super_admin') as UserRole;
    if (VALID_ROLES.includes(rawRole)) {
      role = rawRole;
    }

    const rawRolesHeader = req.header('x-demo-roles');
    if (rawRolesHeader) {
      const parsedRoles = rawRolesHeader
        .split(',')
        .map((r) => r.trim() as UserRole)
        .filter((r) => VALID_ROLES.includes(r));
      roles = Array.from(new Set([role, ...parsedRoles]));
    } else if (role === 'branch_head') {
      // By default, Branch Head can also act as a Class Teacher (multi-role for 1 person)
      roles = ['branch_head', 'teacher'];
    } else {
      roles = [role];
    }

    const rawBranch = req.header('x-demo-branch-id');
    if (rawBranch) branchHeader = rawBranch;

    const rawStudent = req.header('x-demo-student-id');
    if (rawStudent) studentHeader = rawStudent;

    const rawClass = req.header('x-demo-teacher-class');
    if (rawClass) teacherClassHeader = rawClass;

    const rawDiv = req.header('x-demo-teacher-division');
    if (rawDiv) teacherDivisionHeader = rawDiv;
  }

  const rawRequestedSession = req.header('x-academic-session');
  if (rawRequestedSession && rawRequestedSession.trim()) {
    requestedSessionHeader = rawRequestedSession.trim();
  }

  // Allow Super Admin to switch into Owner view even when temp role switcher is disabled.
  const requestedViewAs = String(req.header('x-view-as') || '').trim().toLowerCase();
  if (role === 'super_admin' && requestedViewAs === 'owner') {
    role = 'owner';
    roles = ['owner'];
    branchHeader = branchHeader || 'ALL';
  }

  const assignedBranchId =
    role === 'branch_head'
      ? branchHeader && branchHeader !== 'ALL'
        ? branchHeader
        : 'br-main'
      : role === 'teacher'
        ? 'br-main'
        : branchHeader || 'ALL';

  const isMultiRoleTeacher = role === 'branch_head' && roles.includes('teacher');
  const actorName = defaultActorName(role);
  const roleLabel = isMultiRoleTeacher ? 'Branch Head & Class Teacher' : ROLE_LABELS[role];

  req.actor = {
    userId: `demo-${role}`,
    name: actorName,
    role,
    roles,
    roleLabel,
    branchId: assignedBranchId,
    assignedBranchId,
    teacherScope: isMultiRoleTeacher
      ? {
          branchId: assignedBranchId,
          className: teacherClassHeader || 'Playgroup',
          divisionName: teacherDivisionHeader || 'Division A',
          teacherName: actorName,
        }
      : {
          branchId: 'br-main',
          className: 'Nursery',
          divisionName: 'Division A',
          teacherName: 'Ananya Deshmukh',
        },
    parentStudentId: studentHeader,
    ...(requestedSessionHeader ? {requestedAcademicYear: requestedSessionHeader} : {}),
  };

  next();
}
