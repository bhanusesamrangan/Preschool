import {NextFunction, Request, Response, Router} from 'express';
import {
  collectPaymentSchema,
  feesService,
  updateFeeStructureSchema,
} from './fees.service.js';
import {requireRoles} from '../../middleware/requireRole.js';

export const feesRouter = Router();

feesRouter.get('/structures', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await feesService.listStructures(req.actor));
  } catch (err) {
    next(err);
  }
});

feesRouter.put(
  '/structures',
  requireRoles('super_admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateFeeStructureSchema.parse(req.body);
      res.json(await feesService.upsertStructure(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

feesRouter.get('/transactions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await feesService.listTransactions(req.actor));
  } catch (err) {
    next(err);
  }
});

feesRouter.post(
  '/payments',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = collectPaymentSchema.parse(req.body);
      res.status(201).json(await feesService.collectPayment(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

feesRouter.post(
  '/transactions/:id/cancel',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await feesService.cancelOrRequestReceipt(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);
