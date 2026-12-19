import {NextFunction, Request, Response, Router} from 'express';
import {
  createCircularSchema,
  createDiarySchema,
  createSyllabusSchema,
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

diaryRouter.get('/syllabus', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await diaryService.listSyllabus(req.actor));
  } catch (err) {
    next(err);
  }
});

diaryRouter.post(
  '/syllabus',
  requireRoles('super_admin', 'branch_head', 'admin', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createSyllabusSchema.parse(req.body);
      res.status(201).json(await diaryService.createSyllabus(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

diaryRouter.patch(
  '/syllabus/:id/toggle',
  requireRoles('super_admin', 'branch_head', 'admin', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await diaryService.toggleSyllabus(String(req.params.id)));
    } catch (err) {
      next(err);
    }
  },
);

diaryRouter.delete(
  '/syllabus/:id',
  requireRoles('super_admin', 'branch_head', 'admin', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await diaryService.deleteSyllabus(String(req.params.id)));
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

diaryRouter.post(
  '/circulars',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createCircularSchema.parse(req.body);
      if (parsed.targetBranchId !== 'ALL') {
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
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await diaryService.deleteCircular(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);
