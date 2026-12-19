import {NextFunction, Request, Response, Router} from 'express';
import {
  assignSubjectClassesSchema,
  branchesRepository,
  branchesService,
  createBranchSchema,
  createDivisionSchema,
  createSubjectSchema,
  updateAttendanceGeolocationSchema,
} from './branches.service.js';
import {enforceBranchAccess, requireRoles} from '../../middleware/requireRole.js';

export const branchesRouter = Router();

branchesRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await branchesRepository.listBranches());
  } catch (err) {
    next(err);
  }
});

branchesRouter.post(
  '/',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createBranchSchema.parse(req.body);
      res.status(201).json(await branchesService.createBranch(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

branchesRouter.patch(
  '/:id/toggle-status',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await branchesService.toggleBranchStatus(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

branchesRouter.patch(
  '/:id/toggle-daycare',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await branchesService.toggleBranchDaycare(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

branchesRouter.post(
  '/:id/attendance-qr/regenerate',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await branchesService.regenerateAttendanceQr(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

branchesRouter.patch(
  '/:id/attendance-geolocation',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateAttendanceGeolocationSchema.parse(req.body);
      res.json(
        await branchesService.updateAttendanceGeolocation(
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

branchesRouter.patch(
  '/:id',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createBranchSchema.parse(req.body);
      res.json(await branchesService.updateBranch(String(req.params.id), parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

branchesRouter.delete(
  '/:id',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await branchesService.deleteBranch(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

branchesRouter.get('/divisions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const branchId =
      req.actor.role === 'branch_head'
        ? req.actor.assignedBranchId
        : (req.query.branchId as string | undefined);
    res.json(await branchesRepository.listDivisions(branchId));
  } catch (err) {
    next(err);
  }
});

branchesRouter.post(
  '/divisions',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createDivisionSchema.parse(req.body);
      enforceBranchAccess(req, parsed.branchId);
      res.status(201).json(await branchesService.createDivision(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

branchesRouter.patch(
  '/divisions/:id',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createDivisionSchema.parse(req.body);
      enforceBranchAccess(req, parsed.branchId);
      res.json(
        await branchesService.updateDivision(String(req.params.id), parsed, req.actor),
      );
    } catch (err) {
      next(err);
    }
  },
);

branchesRouter.delete(
  '/divisions/:id',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await branchesService.deleteDivision(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

branchesRouter.get('/subjects', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const branchId =
      req.actor.role === 'branch_head'
        ? req.actor.assignedBranchId
        : (req.query.branchId as string | undefined);
    res.json(await branchesRepository.listSubjects(branchId));
  } catch (err) {
    next(err);
  }
});

branchesRouter.post(
  '/subjects',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createSubjectSchema.parse(req.body);
      res.status(201).json(await branchesService.createSubject(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

branchesRouter.patch(
  '/subjects/:id',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createSubjectSchema.parse(req.body);
      res.json(
        await branchesService.updateSubject(String(req.params.id), parsed, req.actor),
      );
    } catch (err) {
      next(err);
    }
  },
);

branchesRouter.patch(
  '/subjects/:id/classes',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = assignSubjectClassesSchema.parse(req.body);
      res.json(
        await branchesService.assignSubjectClasses(String(req.params.id), parsed, req.actor),
      );
    } catch (err) {
      next(err);
    }
  },
);

branchesRouter.delete(
  '/subjects/:id',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await branchesService.deleteSubject(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);
