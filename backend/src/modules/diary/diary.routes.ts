import {NextFunction, Request, Response, Router} from 'express';
import {
  createActivitySchema,
  createCircularSchema,
  createDiarySchema,
  diaryService,
} from './diary.service.js';
import {enforceBranchAccess, requireRoles} from '../../middleware/requireRole.js';

export const diaryRouter = Router();

diaryRouter.get('/entries', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await diaryService.listEntries(req.actor));
  } catch (err) {
    next(err);
  }
});

diaryRouter.post(
  '/entries',
  requireRoles('super_admin', 'branch_head', 'admin', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createDiarySchema.parse(req.body);
      enforceBranchAccess(req, parsed.branchId);
      res.status(201).json(await diaryService.createEntry(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

diaryRouter.delete(
  '/entries/:id',
  requireRoles('super_admin', 'branch_head', 'admin', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await diaryService.deleteEntry(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

diaryRouter.get('/circulars', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await diaryService.listCirculars(req.actor));
  } catch (err) {
    next(err);
  }
});

diaryRouter.get(
  '/activities',
  requireRoles('super_admin', 'admin', 'branch_head', 'teacher', 'parent'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await diaryService.listActivities(req.actor));
    } catch (err) {
      next(err);
    }
  },
);

diaryRouter.post(
  '/activities',
  requireRoles('super_admin', 'admin', 'branch_head', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createActivitySchema.parse(req.body);
      if (parsed.branchId !== 'ALL') {
        enforceBranchAccess(req, parsed.branchId);
      }
      res.status(201).json(await diaryService.createActivity(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

diaryRouter.delete(
  '/activities/:id',
  requireRoles('super_admin', 'admin', 'branch_head', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await diaryService.deleteActivity(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

diaryRouter.post(
  '/circulars',
  requireRoles('super_admin', 'owner', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createCircularSchema.parse(req.body);
      if (parsed.targetBranchId !== 'ALL' && req.actor.role !== 'owner') {
        enforceBranchAccess(req, parsed.targetBranchId);
      }
      res.status(201).json(await diaryService.createCircular(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

diaryRouter.delete(
  '/circulars/:id',
  requireRoles('super_admin', 'owner', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await diaryService.deleteCircular(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);
