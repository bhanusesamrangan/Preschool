import {NextFunction, Request, Response, Router} from 'express';
import {
  collectPaymentSchema,
  createFeeHeadSchema,
  feesService,
  parentOnlinePaymentSchema,
  updateFeeHeadSchema,
  updateFeeStructureSchema,
} from './fees.service.js';
import {requireRoles} from '../../middleware/requireRole.js';

export const feesRouter = Router();

feesRouter.get('/heads', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await feesService.listHeads());
  } catch (err) {
    next(err);
  }
});

feesRouter.post(
  '/heads',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createFeeHeadSchema.parse(req.body);
      res.status(201).json(await feesService.createHead(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

feesRouter.patch(
  '/heads/:id',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateFeeHeadSchema.parse(req.body);
      res.json(await feesService.updateHead(String(req.params.id), parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

feesRouter.delete(
  '/heads/:id',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await feesService.deleteHead(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

feesRouter.get('/structures', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await feesService.listStructures(req.actor));
  } catch (err) {
    next(err);
  }
});

feesRouter.put(
  '/structures',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateFeeStructureSchema.parse(req.body);
      res.json(await feesService.upsertStructure(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

feesRouter.delete(
  '/structures/:id',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await feesService.deleteStructure(String(req.params.id), req.actor));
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
  '/online-payment',
  requireRoles('parent'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = parentOnlinePaymentSchema.parse(req.body);
      res.status(201).json(await feesService.payOnlineViaGateway(parsed, req.actor));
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
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      res.json(await feesService.cancelOrRequestReceipt(String(req.params.id), req.actor, reason));
    } catch (err) {
      next(err);
    }
  },
);

feesRouter.post(
  '/transactions/:id/reject-cancel',
  requireRoles('super_admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      res.json(await feesService.rejectCancelRequest(String(req.params.id), req.actor, reason));
    } catch (err) {
      next(err);
    }
  },
);
