import {NextFunction, Request, Response, Router} from 'express';
import {
  attendanceService,
  daycareLogSchema,
  decideRegularizationSchema,
  markAttendanceSchema,
  regularizeAttendanceSchema,
  staffCheckInSchema,
} from './attendance.service.js';
import {requireRoles} from '../../middleware/requireRole.js';

export const attendanceRouter = Router();

attendanceRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await attendanceService.list(req.actor));
  } catch (err) {
    next(err);
  }
});

attendanceRouter.get(
  '/staff/me',
  requireRoles('super_admin', 'admin', 'branch_head', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await attendanceService.listMyStaffAttendance(req.actor));
    } catch (err) {
      next(err);
    }
  },
);

attendanceRouter.post(
  '/staff/check-in',
  requireRoles('super_admin', 'admin', 'branch_head', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = staffCheckInSchema.parse(req.body);
      res.status(201).json(await attendanceService.markStaffQrAttendance(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

attendanceRouter.post(
  '/staff/:logId/regularize',
  requireRoles('super_admin', 'admin', 'branch_head', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = regularizeAttendanceSchema.parse(req.body);
      res.status(201).json(
        await attendanceService.requestStaffAttendanceRegularization(
          String(req.params.logId),
          parsed,
          req.actor,
        ),
      );
    } catch (err) {
      next(err);
    }
  },
);

attendanceRouter.get(
  '/staff/today',
  requireRoles('super_admin', 'owner', 'admin', 'branch_head'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId = typeof req.query.branchId === 'string' ? req.query.branchId : undefined;
      res.json(await attendanceService.listTodayStaffAttendanceOverview(branchId, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

attendanceRouter.get(
  '/staff/history',
  requireRoles('super_admin', 'owner', 'admin', 'branch_head'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staffId = typeof req.query.staffId === 'string' ? req.query.staffId.trim() : undefined;
      const branchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : undefined;
      const from = typeof req.query.from === 'string' ? req.query.from.trim() : undefined;
      const to = typeof req.query.to === 'string' ? req.query.to.trim() : undefined;
      res.json(
        await attendanceService.listStaffAttendanceHistory(
          {staffId, branchId, from, to},
          req.actor,
        ),
      );
    } catch (err) {
      next(err);
    }
  },
);

attendanceRouter.get(
  '/staff/regularizations',
  requireRoles('super_admin', 'owner', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const requests = await attendanceService.listStaffRegularizations(req.actor);
      res.json({requests});
    } catch (err) {
      next(err);
    }
  },
);

attendanceRouter.patch(
  '/staff/regularizations/:requestId',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = decideRegularizationSchema.parse(req.body);
      res.json(
        await attendanceService.decideStaffRegularization(
          String(req.params.requestId),
          parsed,
          req.actor,
        ),
      );
    } catch (err) {
      next(err);
    }
  },
);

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
