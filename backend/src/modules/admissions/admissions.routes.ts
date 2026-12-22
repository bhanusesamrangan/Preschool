import {NextFunction, Request, Response, Router} from 'express';
import {
  addEnquiryFollowUpSchema,
  admissionsService,
  createEnquirySchema,
  updateEnquiryStatusSchema,
} from './admissions.service.js';
import {enforceBranchAccess, requireRoles} from '../../middleware/requireRole.js';

export const admissionsRouter = Router();

admissionsRouter.get(
  '/enquiries',
  requireRoles('super_admin', 'owner', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await admissionsService.list(req.actor));
    } catch (err) {
      next(err);
    }
  },
);

admissionsRouter.post(
  '/enquiries',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createEnquirySchema.parse(req.body);
      enforceBranchAccess(req, parsed.branchId);
      res.status(201).json(await admissionsService.create(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

admissionsRouter.patch(
  '/enquiries/:id/status',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateEnquiryStatusSchema.parse(req.body);
      res.json(
        await admissionsService.updateStatus(String(req.params.id), parsed.status, req.actor),
      );
    } catch (err) {
      next(err);
    }
  },
);

admissionsRouter.post(
  '/enquiries/:id/follow-ups',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = addEnquiryFollowUpSchema.parse(req.body);
      res.status(201).json(
        await admissionsService.addFollowUp(String(req.params.id), parsed, req.actor),
      );
    } catch (err) {
      next(err);
    }
  },
);

admissionsRouter.delete(
  '/enquiries/:id/follow-ups/:followUpId',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(
        await admissionsService.removeFollowUp(
          String(req.params.id),
          String(req.params.followUpId),
          req.actor,
        ),
      );
    } catch (err) {
      next(err);
    }
  },
);

admissionsRouter.delete(
  '/enquiries/:id',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await admissionsService.remove(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);
