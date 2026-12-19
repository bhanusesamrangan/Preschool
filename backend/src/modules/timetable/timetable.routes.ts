import {NextFunction, Request, Response, Router} from 'express';
import {enforceBranchAccess, requireRoles} from '../../middleware/requireRole.js';
import {
  copyTimetableDaySchema,
  createTimetableSlotsSchema,
  timetableService,
  updateTimetableSlotSchema,
} from './timetable.service.js';

export const timetableRouter = Router();

timetableRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await timetableService.list(req.actor));
  } catch (err) {
    next(err);
  }
});

timetableRouter.post(
  '/',
  requireRoles('super_admin', 'admin', 'branch_head', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createTimetableSlotsSchema.parse(req.body);
      enforceBranchAccess(req, parsed.branchId);
      res.status(201).json(await timetableService.createSlots(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

timetableRouter.post(
  '/copy-day',
  requireRoles('super_admin', 'admin', 'branch_head', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = copyTimetableDaySchema.parse(req.body);
      enforceBranchAccess(req, parsed.branchId);
      res.status(201).json(await timetableService.copyDay(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

timetableRouter.patch(
  '/:id',
  requireRoles('super_admin', 'admin', 'branch_head', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateTimetableSlotSchema.parse(req.body);
      enforceBranchAccess(req, parsed.branchId);
      res.json(
        await timetableService.updateSlot(String(req.params.id), parsed, req.actor),
      );
    } catch (err) {
      next(err);
    }
  },
);

timetableRouter.delete(
  '/:id',
  requireRoles('super_admin', 'admin', 'branch_head', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await timetableService.deleteSlot(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);
