import express, {NextFunction, Request, Response} from 'express';
import cors from 'cors';
import {isAdminEquivalentRole} from './shared/types.js';
import {actorContext} from './middleware/actorContext.js';
import {errorHandler} from './middleware/errorHandler.js';
import {authRouter, getActorProfile} from './modules/auth/auth.routes.js';
import {branchesRepository} from './modules/branches/branches.service.js';
import {branchesRouter} from './modules/branches/branches.routes.js';
import {sessionsRepository} from './modules/sessions/sessions.service.js';
import {sessionsRouter} from './modules/sessions/sessions.routes.js';
import {
  admissionsService,
  publicCreateEnquirySchema,
} from './modules/admissions/admissions.service.js';
import {admissionsRouter} from './modules/admissions/admissions.routes.js';
import {studentsRepository} from './modules/students/students.service.js';
import {studentDocumentsService} from './modules/students/studentDocuments.service.js';
import {studentsRouter} from './modules/students/students.routes.js';
import {attendanceService} from './modules/attendance/attendance.service.js';
import {attendanceRouter} from './modules/attendance/attendance.routes.js';
import {feesService} from './modules/fees/fees.service.js';
import {feesRouter} from './modules/fees/fees.routes.js';
import {canActorScanStoreQr, storeCouponsService} from './modules/fees/storeCoupons.service.js';
import {diaryService} from './modules/diary/diary.service.js';
import {diaryRouter} from './modules/diary/diary.routes.js';
import {timetableService} from './modules/timetable/timetable.service.js';
import {timetableRouter} from './modules/timetable/timetable.routes.js';
import {operationsService} from './modules/operations/operations.service.js';
import {operationsRouter} from './modules/operations/operations.routes.js';
import {auditRepository} from './modules/audit/audit.repository.js';
import {auditRouter} from './modules/audit/audit.routes.js';
import {daycareService} from './modules/daycare/daycare.service.js';
import {daycareRouter} from './modules/daycare/daycare.routes.js';
import {getStorageRoot, storageService} from './modules/storage/storage.service.js';
import {storageRouter} from './modules/storage/storage.routes.js';
import {seedDatabase} from './db/seed.js';
import {pool} from './config/db.js';
import {
  assertWritableSessionForActor,
  getActiveAcademicSessionName,
  getActorAccessibleSessionNames,
  getGlobalActiveSessionName,
} from './db/sessionPartitions.js';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({limit: '10mb'}));
  app.use(actorContext);
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.actor.role !== 'owner') {
      return next();
    }
    const method = req.method.toUpperCase();
    if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
      return next();
    }
    const p = (req.path || '').replace(/\/+$/, '');
    const allowedOwnerWrite =
      (method === 'POST' && p === '/api/operations/expenses') ||
      ((method === 'PATCH' || method === 'DELETE') &&
        /^\/api\/operations\/expenses\/[^/]+$/.test(p)) ||
      (method === 'PATCH' && /^\/api\/operations\/staff\/[^/]+\/salary$/.test(p)) ||
      (method === 'PUT' && /^\/api\/operations\/staff\/[^/]+\/leave-allotments$/.test(p)) ||
      (method === 'POST' && p === '/api/operations/salary-sheets') ||
      ((method === 'PATCH' || method === 'DELETE') &&
        /^\/api\/operations\/salary-sheets\/[^/]+$/.test(p)) ||
      (method === 'POST' && /^\/api\/operations\/salary-sheets\/[^/]+\/mark-done$/.test(p)) ||
      (method === 'PATCH' && /^\/api\/operations\/leaves\/[^/]+\/decision$/.test(p)) ||
      (method === 'PATCH' && /^\/api\/operations\/staff\/[^/]+\/leave$/.test(p)) ||
      (method === 'POST' && p === '/api/diary/circulars') ||
      (method === 'DELETE' && /^\/api\/diary\/circulars\/[^/]+$/.test(p)) ||
      (method === 'POST' && p === '/api/storage/upload') ||
      (method === 'PATCH' && p === '/api/auth/profile') ||
      (method === 'POST' && p === '/api/auth/verify-login');

    if (!allowedOwnerWrite) {
      res.status(403).json({
        error: 'Owner role has view-only monitoring access outside Expense & Salary Management.',
      });
      return;
    }
    next();
  });
  app.use(async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const p = req.path || '';
      if (
        p.startsWith('/api/health') ||
        p.startsWith('/api/public/') ||
        p.startsWith('/api/storage') ||
        p.startsWith('/api/auth') ||
        p.startsWith('/api/sessions') ||
        p.startsWith('/api/system')
      ) {
        return next();
      }
      if (req.actor.requestedAcademicYear) {
        if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method.toUpperCase())) {
          await assertWritableSessionForActor(pool, req.actor);
        } else {
          await getActiveAcademicSessionName(pool, req.actor);
        }
      }
      next();
    } catch (err) {
      next(err);
    }
  });
  storageService.ensureFolders();
  app.use(
    '/api/storage',
    express.static(getStorageRoot(), {
      dotfiles: 'deny',
      fallthrough: true,
      maxAge: '7d',
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    }),
  );

  app.get('/api/health', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await pool.query('SELECT 1');
      res.json({status: 'ok', database: 'postgresql'});
    } catch (err) {
      next(err);
    }
  });

  // Public read-only student profile for ID Card QR code camera scans (excludes attendance & fees)
  app.get(
    '/api/public/student-profile/:id',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        res.json(await studentsRepository.getPublicProfile(String(req.params.id || '')));
      } catch (err) {
        next(err);
      }
    },
  );

  // Public enquiry form config & parent QR submission (no staff session required)
  const enquiryRateBuckets = new Map<string, {count: number; resetAt: number}>();
  const ENQUIRY_RATE_LIMIT = 20;
  const ENQUIRY_RATE_WINDOW_MS = 15 * 60 * 1000;

  app.get(
    '/api/public/enquiry-form',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const branchId =
          typeof req.query.branch === 'string' ? req.query.branch.trim() : undefined;
        res.json(await admissionsService.getPublicEnquiryFormConfig(branchId));
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/public/enquiries',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const now = Date.now();
        if (enquiryRateBuckets.size > 500) {
          for (const [key, entry] of enquiryRateBuckets.entries()) {
            if (entry.resetAt <= now) enquiryRateBuckets.delete(key);
          }
        }
        const ip = req.ip || req.socket.remoteAddress || 'unknown';
        const bucket = enquiryRateBuckets.get(ip);
        if (!bucket || bucket.resetAt <= now) {
          enquiryRateBuckets.set(ip, {count: 1, resetAt: now + ENQUIRY_RATE_WINDOW_MS});
        } else if (bucket.count >= ENQUIRY_RATE_LIMIT) {
          res.status(429).json({
            error: 'Too many enquiries submitted from this device. Please try again shortly.',
          });
          return;
        } else {
          bucket.count += 1;
        }

        const parsed = publicCreateEnquirySchema.parse(req.body);
        res.status(201).json(await admissionsService.createPublicEnquiry(parsed));
      } catch (err) {
        next(err);
      }
    },
  );

  // Role-scoped bootstrap payload
  app.get('/api/bootstrap', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const role = req.actor.role;
      const canSeeCRM =
        role === 'super_admin' ||
        role === 'owner' ||
        isAdminEquivalentRole(role) ||
        role === 'branch_head';
      const canSeeOps =
        role === 'super_admin' ||
        role === 'owner' ||
        isAdminEquivalentRole(role) ||
        role === 'branch_head';
      const canSeeDaycare = canSeeOps || role === 'parent';
      const canSeeAudit =
        role === 'super_admin' ||
        role === 'owner' ||
        isAdminEquivalentRole(role) ||
        role === 'branch_head';
      const canSeeStaffRegularizations =
        role === 'super_admin' || role === 'owner' || isAdminEquivalentRole(role);
      const branchScope = role === 'branch_head' ? req.actor.assignedBranchId : undefined;

      const [
        academicSessions,
        branches,
        divisions,
        subjects,
        enquiries,
        students,
        attendance,
        feeHeads,
        feeStructures,
        transactions,
        diaryEntries,
        circulars,
        schoolActivities,
        timetableEntries,
        staff,
        expenses,
        inventory,
        inventoryTransfers,
        storeCoupons,
        storePurchases,
        couponTransferRequests,
        canScanStoreQr,
        auditLogs,
        daycareChildren,
        daycarePayments,
        daycareAttendance,
        staffRegularizations,
        documentRequirements,
        studentDocuments,
        profile,
        globalActiveSession,
        accessibleSessionNames,
        viewingSession,
      ] = await Promise.all([
        sessionsRepository.list(),
        branchesRepository.listBranches(),
        branchesRepository.listDivisions(branchScope),
        branchesRepository.listSubjects(branchScope),
        canSeeCRM ? admissionsService.list(req.actor) : Promise.resolve([]),
        studentsRepository.list(req.actor),
        attendanceService.list(req.actor),
        feesService.listHeads(),
        feesService.listStructures(req.actor),
        feesService.listTransactions(req.actor),
        diaryService.listEntries(req.actor),
        diaryService.listCirculars(req.actor),
        role === 'owner' ? Promise.resolve([]) : diaryService.listActivities(req.actor),
        timetableService.list(req.actor),
        canSeeOps ? operationsService.listStaff(req.actor) : Promise.resolve([]),
        role === 'owner' ? operationsService.listExpenses(req.actor) : Promise.resolve([]),
        canSeeOps ? operationsService.listInventory(req.actor) : Promise.resolve([]),
        canSeeOps ? operationsService.listInventoryTransfers(req.actor) : Promise.resolve([]),
        storeCouponsService.listCoupons(req.actor),
        storeCouponsService.listStorePurchases(req.actor),
        role === 'parent' || canSeeOps
          ? storeCouponsService.listTransferRequests(req.actor)
          : Promise.resolve([]),
        canActorScanStoreQr(pool, req.actor).then((r) => r.allowed),
        canSeeAudit ? auditRepository.list(branchScope) : Promise.resolve([]),
        canSeeDaycare ? daycareService.listChildren(req.actor) : Promise.resolve([]),
        canSeeDaycare ? daycareService.listPayments(req.actor) : Promise.resolve([]),
        canSeeDaycare ? daycareService.listAttendance(req.actor) : Promise.resolve([]),
        canSeeStaffRegularizations ? attendanceService.listStaffRegularizations(req.actor) : Promise.resolve([]),
        studentDocumentsService.listRequirements(),
        studentDocumentsService.listDocumentsForActor(req.actor),
        getActorProfile(req.actor),
        getGlobalActiveSessionName(pool),
        getActorAccessibleSessionNames(pool, req.actor),
        getActiveAcademicSessionName(pool, req.actor),
      ]);

      res.json({
        actor: {
          ...req.actor,
          name: profile.displayName || req.actor.name,
          canScanStoreQr,
        },
        profile,
        globalActiveSession,
        viewingSession,
        accessibleSessionNames,
        academicSessions,
        branches,
        divisions,
        subjects,
        enquiries,
        students,
        attendance,
        feeHeads,
        feeStructures,
        transactions,
        diaryEntries,
        circulars,
        schoolActivities,
        timetableEntries,
        staff,
        expenses,
        inventory,
        inventoryTransfers,
        storeCoupons,
        storePurchases,
        couponTransferRequests,
        auditLogs,
        daycareChildren,
        daycarePayments,
        daycareAttendance,
        staffRegularizations,
        documentRequirements,
        studentDocuments,
      });
    } catch (err) {
      next(err);
    }
  });

  // Reset PostgreSQL to the initial dummy seed data
  app.post('/api/system/reset-demo', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await seedDatabase(true);
      res.json({ok: true});
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/sessions', sessionsRouter);
  app.use('/api/branches', branchesRouter);
  app.use('/api/admissions', admissionsRouter);
  app.use('/api/students', studentsRouter);
  app.use('/api/attendance', attendanceRouter);
  app.use('/api/fees', feesRouter);
  app.use('/api/diary', diaryRouter);
  app.use('/api/timetable', timetableRouter);
  app.use('/api/operations', operationsRouter);
  app.use('/api/daycare', daycareRouter);
  app.use('/api/storage', storageRouter);
  app.use('/api/audit', auditRouter);

  app.use(errorHandler);
  return app;
}
