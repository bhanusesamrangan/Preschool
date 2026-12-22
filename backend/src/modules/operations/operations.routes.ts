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
  updateExpenseSchema,
  updateStaffAccessSchema,
  updateStaffProfileSchema,
  updateStaffRolesSchema,
  updateStaffSalarySchema,
} from './operations.service.js';
import {
  createSalarySheetSchema,
  salarySheetsService,
  updateSalarySheetSchema,
} from './salarySheets.service.js';
import {enforceBranchAccess, HttpError, requireRoles} from '../../middleware/requireRole.js';

export const operationsRouter = Router();

operationsRouter.get(
  '/staff',
  requireRoles('super_admin', 'owner', 'branch_head', 'admin'),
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

operationsRouter.patch(
  '/staff/:id/access',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (req.actor.role !== 'super_admin' && req.actor.role !== 'admin') {
        throw new HttpError(403, 'Only Admin and Super Admin can edit app access for staff.');
      }
      const parsed = updateStaffAccessSchema.parse(req.body);
      res.json(
        await operationsService.updateStaffAccess(String(req.params.id), parsed, req.actor),
      );
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.patch(
  '/staff/:id/salary',
  requireRoles('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateStaffSalarySchema.parse(req.body);
      res.json(
        await operationsService.updateStaffSalary(String(req.params.id), parsed, req.actor),
      );
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.get(
  '/salaries/report',
  requireRoles('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const month = typeof req.query.month === 'string' ? req.query.month.trim() : '';
      res.json(await operationsService.getSalaryReport(month, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.get(
  '/salary-sheets/preview-attendance',
  requireRoles('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const from = typeof req.query.from === 'string' ? req.query.from.trim() : '';
      const to = typeof req.query.to === 'string' ? req.query.to.trim() : '';
      res.json(await salarySheetsService.previewAttendance(from, to, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.get(
  '/salary-sheets',
  requireRoles('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await salarySheetsService.list(req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.get(
  '/salary-sheets/:id',
  requireRoles('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await salarySheetsService.getById(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.post(
  '/salary-sheets',
  requireRoles('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createSalarySheetSchema.parse(req.body);
      res.status(201).json(await salarySheetsService.create(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.patch(
  '/salary-sheets/:id',
  requireRoles('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateSalarySheetSchema.parse(req.body);
      res.json(await salarySheetsService.update(String(req.params.id), parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.post(
  '/salary-sheets/:id/mark-done',
  requireRoles('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await salarySheetsService.markDone(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.delete(
  '/salary-sheets/:id',
  requireRoles('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await salarySheetsService.remove(String(req.params.id), req.actor));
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
  requireRoles('super_admin', 'owner', 'admin', 'branch_head'),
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
  requireRoles('owner'),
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
  requireRoles('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createExpenseSchema.parse(req.body);
      res.status(201).json(await operationsService.createExpense(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.patch(
  '/expenses/:id',
  requireRoles('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateExpenseSchema.parse(req.body);
      res.json(await operationsService.updateExpense(String(req.params.id), parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

operationsRouter.patch(
  '/expenses/:id/decision',
  requireRoles('owner'),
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
  requireRoles('owner'),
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
  requireRoles('super_admin', 'owner', 'branch_head', 'admin'),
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
  requireRoles('super_admin', 'owner', 'admin', 'branch_head', 'teacher'),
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
  requireRoles('super_admin', 'owner', 'admin', 'branch_head'),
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
