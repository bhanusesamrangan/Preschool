import {NextFunction, Request, Response, Router} from 'express';
import {
  bulkDryRunStudentsSchema,
  bulkStudentsSchema,
  createStudentSchema,
  promoteStudentSchema,
  shiftStudentsBranchSchema,
  studentsRepository,
  studentsService,
  updateStudentFeeSchema,
  updateParentProfileSchema,
  updateStudentPhotoSchema,
  updateStudentSchema,
} from './students.service.js';
import {
  createDocRequirementSchema,
  studentDocumentsService,
  updateDocRequirementSchema,
  uploadStudentDocumentSchema,
} from './studentDocuments.service.js';
import {enforceBranchAccess, requireRoles} from '../../middleware/requireRole.js';

export const studentsRouter = Router();

studentsRouter.get('/document-requirements', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await studentDocumentsService.listRequirements());
  } catch (err) {
    next(err);
  }
});

studentsRouter.post(
  '/document-requirements',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createDocRequirementSchema.parse(req.body);
      res.status(201).json(await studentDocumentsService.createRequirement(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.patch(
  '/document-requirements/:reqId',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateDocRequirementSchema.parse(req.body);
      res.json(
        await studentDocumentsService.updateRequirement(String(req.params.reqId), parsed, req.actor),
      );
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.delete(
  '/document-requirements/:reqId',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(
        await studentDocumentsService.deleteRequirement(String(req.params.reqId), req.actor),
      );
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await studentsRepository.list(req.actor));
  } catch (err) {
    next(err);
  }
});

studentsRouter.get(
  '/promotable',
  requireRoles('super_admin', 'owner', 'admin', 'branch_head'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sourceSession = req.query.sourceSession ? String(req.query.sourceSession) : undefined;
      res.json(await studentsRepository.listPromotableFromPrevious(req.actor, sourceSession));
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.get('/:id/fees', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await studentsService.getFeeDetails(String(req.params.id), req.actor));
  } catch (err) {
    next(err);
  }
});

studentsRouter.get('/:id/documents', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(
      await studentDocumentsService.listStudentDocuments(String(req.params.id), req.actor),
    );
  } catch (err) {
    next(err);
  }
});

studentsRouter.post('/:id/documents', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = uploadStudentDocumentSchema.parse(req.body);
    res
      .status(201)
      .json(
        await studentDocumentsService.uploadStudentDocument(
          String(req.params.id),
          parsed,
          req.actor,
        ),
      );
  } catch (err) {
    next(err);
  }
});

studentsRouter.delete(
  '/:id/documents/:docId',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(
        await studentDocumentsService.deleteStudentDocument(
          String(req.params.id),
          String(req.params.docId),
          req.actor,
        ),
      );
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.get(
  '/bulk-template',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId =
        typeof req.query.branchId === 'string' && req.query.branchId.trim()
          ? req.query.branchId.trim()
          : undefined;
      if (branchId) {
        enforceBranchAccess(req, branchId);
      }
      const {buffer, filename} = await studentsService.buildBulkTemplate(req.actor, branchId);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.post(
  '/bulk-dry-run',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = bulkDryRunStudentsSchema.parse(req.body);
      res.json(await studentsService.dryRunBulk(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.post(
  '/bulk',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = bulkStudentsSchema.parse(req.body);
      for (const row of parsed.rows) {
        enforceBranchAccess(req, row.branchId);
      }
      res.status(201).json(await studentsService.bulkCreate(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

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

studentsRouter.post(
  '/shift-branch',
  requireRoles('super_admin', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = shiftStudentsBranchSchema.parse(req.body);
      res.json(await studentsService.shiftBranch(parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.post(
  '/:id/promote',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = promoteStudentSchema.parse(req.body);
      enforceBranchAccess(req, parsed.branchId);
      res.json(await studentsService.promote(String(req.params.id), parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.patch(
  '/:id/photo',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateStudentPhotoSchema.parse(req.body);
      res.json(await studentsService.updatePhoto(String(req.params.id), parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.patch(
  '/:id/parent-profile',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateParentProfileSchema.parse(req.body);
      res.json(await studentsService.updateParentProfile(String(req.params.id), parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.patch(
  '/:id/fee',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateStudentFeeSchema.parse(req.body);
      res.json(await studentsService.updateFee(String(req.params.id), parsed, req.actor));
    } catch (err) {
      next(err);
    }
  },
);

studentsRouter.patch(
  '/:id',
  requireRoles('super_admin', 'branch_head', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateStudentSchema.parse(req.body);
      enforceBranchAccess(req, parsed.branchId);
      res.json(await studentsService.update(String(req.params.id), parsed, req.actor));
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
