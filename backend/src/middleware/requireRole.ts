import {NextFunction, Request, Response} from 'express';
import {UserRole} from '../shared/types.js';

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function requireRoles(...allowed: UserRole[]) {
  const expanded = new Set<UserRole>(allowed);
  if (allowed.includes('admin')) {
    expanded.add('principal');
    expanded.add('vice_principal');
  }
  return (req: Request, _res: Response, next: NextFunction) => {
    const actorRoles = req.actor.roles?.length ? req.actor.roles : [req.actor.role];
    if (!actorRoles.some((r) => expanded.has(r))) {
      return next(new HttpError(403, `Role "${req.actor.roleLabel}" is not permitted for this action.`));
    }
    next();
  };
}

export function enforceBranchAccess(req: Request, targetBranchId: string) {
  if (req.actor.role === 'branch_head' && targetBranchId !== req.actor.assignedBranchId) {
    throw new HttpError(403, 'Branch Head can only access or modify records in their assigned branch.');
  }
  if (req.actor.role === 'teacher' && targetBranchId !== req.actor.teacherScope.branchId) {
    throw new HttpError(403, 'Class Teacher can only access records in their assigned branch.');
  }
}
