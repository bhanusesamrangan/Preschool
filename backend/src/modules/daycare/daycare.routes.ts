import {Router} from 'express';
import {requireRoles} from '../../middleware/requireRole.js';
import {
  collectDaycarePaymentSchema,
  createDaycareChildSchema,
  daycareService,
  payDaycareOnlineSchema,
  scanDaycareGatePassSchema,
  updateDaycareChildSchema,
  upsertDaycareAttendanceSchema,
} from './daycare.service.js';

export const daycareRouter = Router();

daycareRouter.get(
  '/',
  requireRoles('super_admin', 'owner', 'admin', 'branch_head', 'parent'),
  async (req, res, next) => {
    try {
      const [children, payments] = await Promise.all([
        daycareService.listChildren(req.actor),
        daycareService.listPayments(req.actor),
      ]);
      res.json({children, payments});
    } catch (err) {
      next(err);
    }
  },
);

daycareRouter.post(
  '/children',
  requireRoles('super_admin', 'admin', 'branch_head'),
  async (req, res, next) => {
    try {
      const parsed = createDaycareChildSchema.parse(req.body);
      res.status(201).json(await daycareService.admitChild(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

daycareRouter.patch(
  '/children/:id',
  requireRoles('super_admin', 'admin', 'branch_head'),
  async (req, res, next) => {
    try {
      const parsed = updateDaycareChildSchema.parse(req.body);
      res.json(await daycareService.updateChild(req.params.id, parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

daycareRouter.post(
  '/children/:id/regenerate-gate-pass',
  requireRoles('super_admin', 'admin', 'branch_head'),
  async (req, res, next) => {
    try {
      res.json(await daycareService.regenerateGatePass(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

daycareRouter.delete(
  '/children/:id',
  requireRoles('super_admin', 'admin', 'branch_head'),
  async (req, res, next) => {
    try {
      res.json(await daycareService.removeChild(req.params.id, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

daycareRouter.post(
  '/payments',
  requireRoles('super_admin', 'admin', 'branch_head'),
  async (req, res, next) => {
    try {
      const parsed = collectDaycarePaymentSchema.parse(req.body);
      res.status(201).json(await daycareService.collectPayment(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

daycareRouter.post(
  '/payments/online',
  requireRoles('parent', 'super_admin', 'admin', 'branch_head'),
  async (req, res, next) => {
    try {
      const parsed = payDaycareOnlineSchema.parse(req.body);
      res.status(201).json(await daycareService.payOnlineViaGateway(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

daycareRouter.get(
  '/attendance',
  requireRoles('super_admin', 'owner', 'admin', 'branch_head', 'parent'),
  async (req, res, next) => {
    try {
      const date = typeof req.query.date === 'string' ? req.query.date : undefined;
      res.json({attendance: await daycareService.listAttendance(req.actor, date)});
    } catch (err) {
      next(err);
    }
  },
);

daycareRouter.post(
  '/attendance',
  requireRoles('super_admin', 'admin', 'branch_head'),
  async (req, res, next) => {
    try {
      const parsed = upsertDaycareAttendanceSchema.parse(req.body);
      res.status(201).json(await daycareService.saveAttendance(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

daycareRouter.post(
  '/attendance/scan',
  requireRoles('super_admin', 'admin', 'branch_head'),
  async (req, res, next) => {
    try {
      const parsed = scanDaycareGatePassSchema.parse(req.body);
      res.status(201).json(await daycareService.scanGatePassAttendance(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

daycareRouter.delete(
  '/attendance/:id',
  requireRoles('super_admin', 'admin', 'branch_head'),
  async (req, res, next) => {
    try {
      res.json(await daycareService.deleteAttendance(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);
