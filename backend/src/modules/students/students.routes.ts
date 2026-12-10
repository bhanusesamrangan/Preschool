import {NextFunction, Request, Response, Router} from 'express';
import {createStudentSchema, studentsRepository, studentsService} from './students.service.js';
import {enforceBranchAccess, requireRoles} from '../../middleware/requireRole.js';

export const studentsRouter = Router();

studentsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await studentsRepository.list(req.actor));
  } catch (err) {
    next(err);
  }
});

studentsRouter.post(
  '/',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createStudentSchema.parse(req.body);
      enforceBranchAccess(req, parsed.branchId);
      res.status(201).json(await studentsService.create(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.delete(
  '/:id',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await studentsService.remove(String(req.params.id), req.actor));
    } catch (err) {
      next(err);
    }
  },
);
