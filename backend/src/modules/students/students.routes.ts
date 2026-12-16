import {NextFunction, Request, Response, Router} from 'express';
import {
  bulkDryRunStudentsSchema,
  bulkStudentsSchema,
  createStudentSchema,
  studentsRepository,
  studentsService,
  updateStudentFeeSchema,
  updateStudentSchema,
} from './students.service.js';
import {enforceBranchAccess, requireRoles} from '../../middleware/requireRole.js';

export const studentsRouter = Router();

studentsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await studentsRepository.list(req.actor));
  } catch (err) {
    next(err);
  }
});

studentsRouter.get('/:id/fees', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await studentsService.getFeeDetails(String(req.params.id), req.actor));
  } catch (err) {
    next(err);
  }
});

studentsRouter.get(
  '/bulk-template',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId =
        typeof req.query.branchId === 'string' && req.query.branchId.trim()
          ? req.query.branchId.trim()
          : undefined;
      if (branchId) {
        enforceBranchAccess(req, branchId);
      }
      const {buffer, filename} = await studentsService.buildBulkTemplate(req.actor, branchId);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.post(
  '/bulk-dry-run',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = bulkDryRunStudentsSchema.parse(req.body);
      res.json(await studentsService.dryRunBulk(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.post(
  '/bulk',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = bulkStudentsSchema.parse(req.body);
      for (const row of parsed.rows) {
        enforceBranchAccess(req, row.branchId);
      }
      res.status(201).json(await studentsService.bulkCreate(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.post(
  '/',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createStudentSchema.parse(req.body);
      enforceBranchAccess(req, parsed.branchId);
      res.status(201).json(await studentsService.create(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.patch(
  '/:id/fee',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateStudentFeeSchema.parse(req.body);
      res.json(await studentsService.updateFee(String(req.params.id), parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.patch(
  '/:id',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateStudentSchema.parse(req.body);
      enforceBranchAccess(req, parsed.branchId);
      res.json(await studentsService.update(String(req.params.id), parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.delete(
  '/:id',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await studentsService.remove(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);
