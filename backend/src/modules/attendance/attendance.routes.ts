import {NextFunction, Request, Response, Router} from 'express';
import {attendanceService, daycareLogSchema, markAttendanceSchema} from './attendance.service.js';
import {requireRoles} from '../../middleware/requireRole.js';

export const attendanceRouter = Router();

attendanceRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await attendanceService.list(req.actor));
  } catch (err) {
    next(err);
  }
});

attendanceRouter.post(
  '/mark',
  requireRoles('super_admin', 'branch_head', 'admin', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = markAttendanceSchema.parse(req.body);
      res.json(await attendanceService.mark(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

attendanceRouter.post(
  '/daycare',
  requireRoles('super_admin', 'branch_head', 'admin', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = daycareLogSchema.parse(req.body);
      res.json(await attendanceService.logDaycare(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);
