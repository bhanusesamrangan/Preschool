import {NextFunction, Request, Response, Router} from 'express';
import {auditRepository} from './audit.repository.js';
import {requireRoles} from '../../middleware/requireRole.js';

export const auditRouter = Router();

auditRouter.get(
  '/',
  requireRoles('super_admin', 'owner', 'admin', 'branch_head'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchScope =
        req.actor.role === 'branch_head' ? req.actor.assignedBranchId : undefined;
      const logs = await auditRepository.list(branchScope);
      res.json(logs);
    } catch (err) {
      next(err);
    }
  },
);
