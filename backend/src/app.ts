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
import {admissionsService} from './modules/admissions/admissions.service.js';
import {admissionsRouter} from './modules/admissions/admissions.routes.js';
import {studentsRepository} from './modules/students/students.service.js';
import {studentsRouter} from './modules/students/students.routes.js';
import {attendanceService} from './modules/attendance/attendance.service.js';
import {attendanceRouter} from './modules/attendance/attendance.routes.js';
import {feesService} from './modules/fees/fees.service.js';
import {feesRouter} from './modules/fees/fees.routes.js';
import {diaryService} from './modules/diary/diary.service.js';
import {diaryRouter} from './modules/diary/diary.routes.js';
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

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({limit: '10mb'}));
  app.use(actorContext);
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

  // Role-scoped bootstrap payload
  app.get('/api/bootstrap', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const role = req.actor.role;
      const canSeeCRM = role === 'super_admin' || isAdminEquivalentRole(role) || role === 'branch_head';
      const canSeeOps = role === 'super_admin' || isAdminEquivalentRole(role) || role === 'branch_head';
      const canSeeAudit = role === 'super_admin' || isAdminEquivalentRole(role) || role === 'branch_head';
      const canSeeStaffRegularizations = role === 'super_admin' || isAdminEquivalentRole(role);
      const branchScope = role === 'branch_head' ? req.actor.assignedBranchId : undefined;

      const [
        academicSessions,
        branches,
        divisions,
        enquiries,
        students,
        attendance,
        feeHeads,
        feeStructures,
        transactions,
        diaryEntries,
        syllabusItems,
        circulars,
        staff,
        expenses,
        inventory,
        auditLogs,
        daycareChildren,
        daycarePayments,
        staffRegularizations,
        profile,
      ] = await Promise.all([
        sessionsRepository.list(),
        branchesRepository.listBranches(),
        branchesRepository.listDivisions(branchScope),
        canSeeCRM ? admissionsService.list(req.actor) : Promise.resolve([]),
        studentsRepository.list(req.actor),
        attendanceService.list(req.actor),
        feesService.listHeads(),
        feesService.listStructures(req.actor),
        feesService.listTransactions(req.actor),
        diaryService.listEntries(req.actor),
        diaryService.listSyllabus(),
        diaryService.listCirculars(),
        canSeeOps ? operationsService.listStaff(req.actor) : Promise.resolve([]),
        canSeeOps ? operationsService.listExpenses(req.actor) : Promise.resolve([]),
        canSeeOps ? operationsService.listInventory(req.actor) : Promise.resolve([]),
        canSeeAudit ? auditRepository.list(branchScope) : Promise.resolve([]),
        canSeeOps ? daycareService.listChildren(req.actor) : Promise.resolve([]),
        canSeeOps ? daycareService.listPayments(req.actor) : Promise.resolve([]),
        canSeeStaffRegularizations ? attendanceService.listStaffRegularizations(req.actor) : Promise.resolve([]),
        getActorProfile(req.actor),
      ]);

      res.json({
        actor: {
          ...req.actor,
          name: profile.displayName || req.actor.name,
        },
        profile,
        academicSessions,
        branches,
        divisions,
        enquiries,
        students,
        attendance,
        feeHeads,
        feeStructures,
        transactions,
        diaryEntries,
        syllabusItems,
        circulars,
        staff,
        expenses,
        inventory,
        auditLogs,
        daycareChildren,
        daycarePayments,
        staffRegularizations,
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
  app.use('/api/operations', operationsRouter);
  app.use('/api/daycare', daycareRouter);
  app.use('/api/storage', storageRouter);
  app.use('/api/audit', auditRouter);

  app.use(errorHandler);
  return app;
}
