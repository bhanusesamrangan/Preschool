import {NextFunction, Request, Response, Router} from 'express';
import {requireRoles} from '../../middleware/requireRole.js';
import {createSessionSchema, sessionsRepository, sessionsService} from './sessions.service.js';

export const sessionsRouter = Router();

sessionsRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await sessionsRepository.list());
  } catch (err) {
    next(err);
  }
});

sessionsRouter.post(
  '/',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createSessionSchema.parse(req.body);
      res.status(201).json(await sessionsService.create(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

sessionsRouter.patch(
  '/:id/activate',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await sessionsService.activate(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);

sessionsRouter.patch(
  '/:id',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createSessionSchema.parse(req.body);
      res.json(await sessionsService.update(String(req.params.id), parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

sessionsRouter.delete(
  '/:id',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await sessionsService.remove(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);
