import {NextFunction, Request, Response, Router} from 'express';
import {
  adjustInventorySchema,
  bulkStaffSchema,
  createExpenseSchema,
  createInventorySchema,
  createLeaveRequestSchema,
  createStaffSchema,
  expenseDecisionSchema,
  leaveDecisionSchema,
  operationsService,
  staffAttendanceSchema,
  staffLeaveSchema,
  updateStaffProfileSchema,
  updateStaffRolesSchema,
} from './operations.service.js';
import {enforceBranchAccess, requireRoles} from '../../middleware/requireRole.js';

export const operationsRouter = Router();

operationsRouter.get(
  '/staff',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await operationsService.listStaff(req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.post(
  '/staff',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createStaffSchema.parse(req.body);
      res.status(201).json(await operationsService.createStaff(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.get(
  '/staff/bulk-template',
  requireRoles('super_admin', 'admin'),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const buf = await operationsService.buildStaffBulkTemplate();
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="Sanskar_Staff_Bulk_Template.xlsx"',
      );
      res.send(buf);
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.post(
  '/staff/bulk',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = bulkStaffSchema.parse(req.body);
      res.status(201).json(await operationsService.bulkUpsertStaff(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.patch(
  '/staff/:id',
  requireRoles('super_admin', 'admin', 'branch_head'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateStaffProfileSchema.parse(req.body);
      res.json(
        await operationsService.updateStaffProfile(String(req.params.id), parsed, req.actor),
      );
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.patch(
  '/staff/:id/roles',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateStaffRolesSchema.parse(req.body);
      res.json(await operationsService.updateStaffRoles(String(req.params.id), parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.post(
  '/staff/:id/resend-credentials',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const appBaseUrl = typeof req.body?.appBaseUrl === 'string' ? req.body.appBaseUrl : '';
      res.json(
        await operationsService.resendCredentials(String(req.params.id), appBaseUrl, req.actor),
      );
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.delete(
  '/staff/:id',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await operationsService.deleteStaff(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.patch(
  '/staff/:id/attendance',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = staffAttendanceSchema.parse(req.body);
      res.json(
        await operationsService.updateStaffAttendance(
          String(req.params.id),
          parsed.todayStatus,
          req.actor,
        ),
      );
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.patch(
  '/staff/:id/leave',
  requireRoles('super_admin', 'admin', 'branch_head'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = staffLeaveSchema.parse(req.body);
      res.json(
        await operationsService.updateStaffLeave(
          String(req.params.id),
          parsed.decision,
          req.actor,
          parsed.reason,
        ),
      );
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.get(
  '/expenses',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await operationsService.listExpenses(req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.post(
  '/expenses',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createExpenseSchema.parse(req.body);
      enforceBranchAccess(req, parsed.branchId);
      res.status(201).json(await operationsService.createExpense(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.patch(
  '/expenses/:id/decision',
  requireRoles('super_admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = expenseDecisionSchema.parse(req.body);
      res.json(
        await operationsService.decideExpense(
          String(req.params.id),
          parsed.decision,
          req.actor,
          parsed.reason,
        ),
      );
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.delete(
  '/expenses/:id',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await operationsService.deleteExpense(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.get(
  '/inventory',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await operationsService.listInventory(req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.post(
  '/inventory',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createInventorySchema.parse(req.body);
      enforceBranchAccess(req, parsed.branchId);
      res.status(201).json(await operationsService.createInventory(parsed));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.patch(
  '/inventory/:id/adjust',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = adjustInventorySchema.parse(req.body);
      res.json(
        await operationsService.adjustInventory(String(req.params.id), parsed.delta, req.actor),
      );
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.delete(
  '/inventory/:id',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await operationsService.deleteInventory(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.get(
  '/leaves',
  requireRoles('super_admin', 'admin', 'branch_head', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const requests = await operationsService.listLeaveRequests(req.actor);
      res.json({requests});
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.post(
  '/leaves',
  requireRoles('admin', 'branch_head', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createLeaveRequestSchema.parse(req.body);
      res.status(201).json(await operationsService.createLeaveRequest(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.patch(
  '/leaves/:id/decision',
  requireRoles('super_admin', 'admin', 'branch_head'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = leaveDecisionSchema.parse(req.body);
      res.json(
        await operationsService.decideLeaveRequest(
          String(req.params.id),
          parsed,
          req.actor,
        ),
      );
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.patch(
  '/leaves/:id/cancel',
  requireRoles('super_admin', 'admin', 'branch_head', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await operationsService.cancelLeaveRequest(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);
