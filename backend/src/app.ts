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
import {studentDocumentsService} from './modules/students/studentDocuments.service.js';
import {studentsRouter} from './modules/students/students.routes.js';
import {attendanceService} from './modules/attendance/attendance.service.js';
import {attendanceRouter} from './modules/attendance/attendance.routes.js';
import {feesService} from './modules/fees/fees.service.js';
import {feesRouter} from './modules/fees/fees.routes.js';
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

  // Role-scoped bootstrap payload
  app.get('/api/bootstrap', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const role = req.actor.role;
      const canSeeCRM = role === 'super_admin' || isAdminEquivalentRole(role) || role === 'branch_head';
      const canSeeOps = role === 'super_admin' || isAdminEquivalentRole(role) || role === 'branch_head';
      const canSeeDaycare = canSeeOps || role === 'parent';
      const canSeeAudit = role === 'super_admin' || isAdminEquivalentRole(role) || role === 'branch_head';
      const canSeeStaffRegularizations = role === 'super_admin' || isAdminEquivalentRole(role);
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
        syllabusItems,
        circulars,
        timetableEntries,
        staff,
        expenses,
        inventory,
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
        diaryService.listSyllabus(req.actor),
        diaryService.listCirculars(req.actor),
        timetableService.list(req.actor),
        canSeeOps ? operationsService.listStaff(req.actor) : Promise.resolve([]),
        canSeeOps ? operationsService.listExpenses(req.actor) : Promise.resolve([]),
        canSeeOps ? operationsService.listInventory(req.actor) : Promise.resolve([]),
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
        syllabusItems,
        circulars,
        timetableEntries,
        staff,
        expenses,
        inventory,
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
