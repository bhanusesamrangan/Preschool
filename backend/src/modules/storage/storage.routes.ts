import {NextFunction, Request, Response, Router} from 'express';
import {requireRoles} from '../../middleware/requireRole.js';
import {
  StorageCategory,
  storageService,
  uploadStorageSchema,
} from './storage.service.js';

export const storageRouter = Router();

storageRouter.get('/files', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawCat = typeof req.query.category === 'string' ? req.query.category : undefined;
    const category: StorageCategory | undefined =
      rawCat === 'images' || rawCat === 'documents' ? rawCat : undefined;
    const folder = typeof req.query.folder === 'string' ? req.query.folder : undefined;
    res.json({files: storageService.listFiles(category, folder)});
  } catch (err) {
    next(err);
  }
});

storageRouter.post(
  '/upload',
  requireRoles('super_admin', 'owner', 'admin', 'branch_head', 'teacher'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = uploadStorageSchema.parse(req.body);
      if (req.actor.role === 'owner' && parsed.folder !== 'expenses' && parsed.folder !== 'profiles') {
        res.status(403).json({error: 'Owner can only upload expense bills or own profile photos.'});
        return;
      }
      const saved = storageService.saveBase64File(parsed);
      res.status(201).json(saved);
    } catch (err) {
      next(err);
    }
  },
);

storageRouter.delete(
  '/',
  requireRoles('super_admin', 'admin', 'branch_head'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const url = typeof req.body?.url === 'string' ? req.body.url : '';
      const deleted = storageService.deleteByUrl(url);
      res.json({deleted});
    } catch (err) {
      next(err);
    }
  },
);
