import {z} from 'zod';
import {pool} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {HttpError} from '../../middleware/requireRole.js';
import {
  getActiveAcademicSessionName,
  resolveParentStudentIdsForSession,
} from '../../db/sessionPartitions.js';

export const studyNoteAttachmentSchema = z.object({
  url: z.string().trim().min(1).max(1000),
  name: z.string().trim().min(1).max(200),
  kind: z.enum(['image', 'document']),
  mimeType: z.string().trim().max(120).optional().default(''),
});

export const createDiarySchema = z.object({
  branchId: z.string().min(1),
  className: z.string().min(1).max(32),
  divisionName: z.string().max(32).optional().default(''),
  studentId: z.string().optional(),
  subject: z.string().trim().max(100).optional().default(''),
  date: z.string().min(4).max(24),
  activityNote: z.string().trim().min(1, 'Please enter the study note').max(2000),
  attachments: z.array(studyNoteAttachmentSchema).max(5).optional().default([]),
  externalLink: z.string().trim().max(500).optional().default(''),
  teacherName: z.string().optional(),
});

export const createCircularSchema = z.object({
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().min(2).max(2000),
  targetBranchId: z.string().min(1).optional().default('ALL'),
  targetClass: z.string().min(1).optional().default('ALL'),
  targetDivision: z.string().min(1).optional().default('ALL'),
  publishedBy: z.string().optional(),
  priority: z.enum(['Standard', 'Important']).default('Standard'),
  audience: z.enum(['all', 'staff_only']).optional().default('all'),
  photos: z.array(z.string().trim().min(1)).max(6).optional().default([]),
});

export const createActivitySchema = z.object({
  title: z.string().trim().min(2, 'Enter an activity title').max(160),
  description: z.string().trim().min(2, 'Enter activity details').max(2000),
  branchId: z.string().min(1),
  className: z.string().min(1).optional().default('ALL'),
  divisionName: z.string().min(1).optional().default('ALL'),
  activityDate: z.string().min(4).max(24).optional(),
  photos: z.array(z.string().trim().min(1)).max(6).optional().default([]),
});

let diaryNoticesSchemaEnsured = false;
async function ensureDiaryNoticesSchema() {
  if (diaryNoticesSchemaEnsured) return;
  await pool.query(`
    ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS subject VARCHAR(100) NOT NULL DEFAULT '';
    ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS external_link TEXT NOT NULL DEFAULT '';
    ALTER TABLE circulars ADD COLUMN IF NOT EXISTS published_by_role VARCHAR(32) NOT NULL DEFAULT '';
    ALTER TABLE circulars ADD COLUMN IF NOT EXISTS audience VARCHAR(32) NOT NULL DEFAULT 'all';
    ALTER TABLE circulars ADD COLUMN IF NOT EXISTS photos JSONB NOT NULL DEFAULT '[]'::jsonb;

    CREATE TABLE IF NOT EXISTS school_activities (
      id VARCHAR(64) PRIMARY KEY,
      owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
      branch_id VARCHAR(64) NOT NULL,
      class_name VARCHAR(32) NOT NULL DEFAULT 'ALL',
      division_name VARCHAR(32) NOT NULL DEFAULT 'ALL',
      title VARCHAR(160) NOT NULL,
      description TEXT NOT NULL,
      activity_date VARCHAR(24) NOT NULL,
      photos JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_by VARCHAR(100) NOT NULL,
      created_by_role VARCHAR(32) NOT NULL DEFAULT '',
      academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_school_activities_session_date
      ON school_activities(academic_year, activity_date DESC);
  `);
  diaryNoticesSchemaEnsured = true;
}

const DIARY_SELECT_COLS = `id, owner_id AS "ownerId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", student_id AS "studentId", COALESCE(subject, '') AS subject, date, activity_note AS "activityNote", COALESCE(attachments, '[]'::jsonb) AS attachments, COALESCE(external_link, '') AS "externalLink", teacher_name AS "teacherName"`;
const CIRCULAR_SELECT_COLS = `id, owner_id AS "ownerId", title, body, target_branch_id AS "targetBranchId", target_class AS "targetClass", target_division AS "targetDivision", published_by AS "publishedBy", COALESCE(published_by_role, '') AS "publishedByRole", COALESCE(NULLIF(audience, ''), 'all') AS audience, COALESCE(photos, '[]'::jsonb) AS photos, published_date AS "publishedDate", priority`;
const ACTIVITY_SELECT_COLS = `id, owner_id AS "ownerId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", title, description, activity_date AS "activityDate", COALESCE(photos, '[]'::jsonb) AS photos, created_by AS "createdBy", COALESCE(created_by_role, '') AS "createdByRole", created_at::text AS "createdAt"`;

export const diaryService = {
  async listEntries(actor: ActorContext) {
    await ensureDiaryNoticesSchema();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const isBranchScoped = actor.role === 'branch_head' || actor.role === 'teacher';
    const branchFilter =
      actor.role === 'branch_head' ? actor.assignedBranchId : actor.teacherScope.branchId;
    const res = await pool.query(
      `SELECT ${DIARY_SELECT_COLS}
       FROM diary_entries
       WHERE academic_year = $1 ${isBranchScoped ? 'AND branch_id = $2' : ''}
       ORDER BY date DESC, created_at DESC`,
      isBranchScoped ? [activeSession, branchFilter] : [activeSession],
    );
    return res.rows;
  },

  async createEntry(input: z.infer<typeof createDiarySchema>, actor: ActorContext) {
    await ensureDiaryNoticesSchema();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const id = sanitizeId(`dia-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
    const cleanLinkRaw = (input.externalLink || '').trim();
    let cleanLink = '';
    if (cleanLinkRaw) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(cleanLinkRaw) && !/^https?:\/\//i.test(cleanLinkRaw)) {
        throw new HttpError(400, 'Link must start with http:// or https://');
      }
      cleanLink = /^https?:\/\//i.test(cleanLinkRaw) ? cleanLinkRaw : `https://${cleanLinkRaw}`;
    }
    const cleanAttachments = (input.attachments || []).slice(0, 5);
    const res = await pool.query(
      `INSERT INTO diary_entries (
         id, owner_id, branch_id, class_name, division_name, student_id, subject, date,
         meals, nap_time, mood, activity_note, photo_url, attachments, external_link, teacher_name, academic_year
       )
       VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,'','','Cheerful',$8,NULL,$9::jsonb,$10,$11,$12)
       RETURNING ${DIARY_SELECT_COLS}`,
      [
        id,
        input.branchId,
        input.className,
        input.divisionName,
        input.studentId || null,
        clampStr(input.subject || '', 100),
        input.date,
        clampStr(input.activityNote, 2000),
        JSON.stringify(cleanAttachments),
        clampStr(cleanLink, 500),
        clampStr(input.teacherName || actor.name, 80),
        activeSession,
      ],
    );
    return res.rows[0];
  },

  async listCirculars(actor?: ActorContext) {
    await ensureDiaryNoticesSchema();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    if (actor?.role === 'parent') {
      const res = await pool.query(
        `SELECT ${CIRCULAR_SELECT_COLS}
         FROM circulars
         WHERE academic_year = $1
           AND COALESCE(NULLIF(audience, ''), 'all') <> 'staff_only'
           AND LOWER(COALESCE(published_by_role, '')) <> 'owner'
         ORDER BY published_date DESC, created_at DESC`,
        [activeSession],
      );
      return res.rows;
    }

    const res = await pool.query(
      `SELECT ${CIRCULAR_SELECT_COLS}
       FROM circulars
       WHERE academic_year = $1
       ORDER BY published_date DESC, created_at DESC`,
      [activeSession],
    );
    return res.rows;
  },

  async createCircular(input: z.infer<typeof createCircularSchema>, actor: ActorContext) {
    await ensureDiaryNoticesSchema();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const id = sanitizeId(`cir-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
    const isOwner = actor.role === 'owner';
    // Notices from Owner are strictly visible only to staff & admins, never to parents!
    const effectiveAudience: 'all' | 'staff_only' = isOwner
      ? 'staff_only'
      : input.audience === 'staff_only'
        ? 'staff_only'
        : 'all';
    const targetBranchId =
      actor.role === 'branch_head' ? actor.assignedBranchId : input.targetBranchId || 'ALL';
    const targetClass = isOwner ? 'ALL' : input.targetClass || 'ALL';
    const targetDivision = isOwner ? 'ALL' : input.targetDivision || 'ALL';
    const publishedDate = new Date().toISOString().slice(0, 10);
    const cleanPhotos = (input.photos || []).filter(Boolean).slice(0, 6);

    const res = await pool.query(
      `INSERT INTO circulars (
         id, owner_id, title, body, target_branch_id, target_class, target_division,
         published_by, published_by_role, audience, photos, published_date, priority, academic_year
       )
       VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13)
       RETURNING ${CIRCULAR_SELECT_COLS}`,
      [
        id,
        clampStr(input.title, 160),
        clampStr(input.body, 2000),
        targetBranchId,
        targetClass,
        targetDivision,
        clampStr(isOwner ? actor.name || 'Owner' : input.publishedBy || actor.name, 100),
        actor.role,
        effectiveAudience,
        JSON.stringify(cleanPhotos),
        publishedDate,
        input.priority,
        activeSession,
      ],
    );
    return res.rows[0];
  },

  async listActivities(actor: ActorContext) {
    await ensureDiaryNoticesSchema();
    if (actor.role === 'owner') {
      return [];
    }
    const activeSession = await getActiveAcademicSessionName(pool, actor);

    if (actor.role === 'parent') {
      const parentIds = await resolveParentStudentIdsForSession(
        pool,
        actor.parentStudentId,
        activeSession,
      );
      if (parentIds.length === 0) return [];
      const stuRes = await pool.query<{
        branch_id: string;
        class_name: string;
        division_name: string;
      }>(
        `SELECT branch_id, class_name, division_name
         FROM students WHERE id = ANY($1::text[]) AND academic_year = $2 LIMIT 1`,
        [parentIds, activeSession],
      );
      const stu = stuRes.rows[0];
      if (!stu) return [];
      const res = await pool.query(
        `SELECT ${ACTIVITY_SELECT_COLS}
         FROM school_activities
         WHERE academic_year = $1
           AND (branch_id = 'ALL' OR branch_id = $2)
           AND (class_name = 'ALL' OR class_name = $3)
           AND (division_name = 'ALL' OR division_name = $4 OR division_name = '')
         ORDER BY activity_date DESC, created_at DESC`,
        [activeSession, stu.branch_id, stu.class_name, stu.division_name],
      );
      return res.rows;
    }

    if (actor.role === 'branch_head' || actor.role === 'teacher') {
      const branchId =
        actor.role === 'branch_head' ? actor.assignedBranchId : actor.teacherScope.branchId;
      const res = await pool.query(
        `SELECT ${ACTIVITY_SELECT_COLS}
         FROM school_activities
         WHERE academic_year = $1 AND (branch_id = 'ALL' OR branch_id = $2)
         ORDER BY activity_date DESC, created_at DESC`,
        [activeSession, branchId],
      );
      return res.rows;
    }

    const res = await pool.query(
      `SELECT ${ACTIVITY_SELECT_COLS}
       FROM school_activities
       WHERE academic_year = $1
       ORDER BY activity_date DESC, created_at DESC`,
      [activeSession],
    );
    return res.rows;
  },

  async createActivity(input: z.infer<typeof createActivitySchema>, actor: ActorContext) {
    await ensureDiaryNoticesSchema();
    if (actor.role === 'owner' || actor.role === 'parent') {
      throw new HttpError(403, 'You are not permitted to post school activities.');
    }
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const id = sanitizeId(`act-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
    const branchId =
      actor.role === 'branch_head'
        ? actor.assignedBranchId
        : actor.role === 'teacher'
          ? actor.teacherScope.branchId
          : input.branchId;
    const className = actor.role === 'teacher' ? actor.teacherScope.className : input.className || 'ALL';
    const divisionName =
      actor.role === 'teacher' ? actor.teacherScope.divisionName : input.divisionName || 'ALL';
    const activityDate = (input.activityDate || '').trim() || new Date().toISOString().slice(0, 10);
    const cleanPhotos = (input.photos || []).filter(Boolean).slice(0, 6);

    const res = await pool.query(
      `INSERT INTO school_activities (
         id, owner_id, branch_id, class_name, division_name, title, description,
         activity_date, photos, created_by, created_by_role, academic_year
       )
       VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11)
       RETURNING ${ACTIVITY_SELECT_COLS}`,
      [
        id,
        branchId,
        className,
        divisionName,
        clampStr(input.title, 160),
        clampStr(input.description, 2000),
        activityDate,
        JSON.stringify(cleanPhotos),
        clampStr(actor.name, 100),
        actor.role,
        activeSession,
      ],
    );
    return res.rows[0];
  },

  async deleteActivity(id: string, actor: ActorContext) {
    await ensureDiaryNoticesSchema();
    const existing = await pool.query<{branch_id: string}>(
      'SELECT branch_id FROM school_activities WHERE id = $1',
      [id],
    );
    if (!existing.rows[0]) throw new HttpError(404, 'Activity not found');
    const actorBranch =
      actor.role === 'branch_head'
        ? actor.assignedBranchId
        : actor.role === 'teacher'
          ? actor.teacherScope.branchId
          : null;
    if (actorBranch && existing.rows[0].branch_id !== actorBranch) {
      throw new HttpError(403, 'Cannot delete an activity from another branch.');
    }
    await pool.query('DELETE FROM school_activities WHERE id = $1', [id]);
    return {id};
  },

  async deleteEntry(id: string, actor: ActorContext) {
    await ensureDiaryNoticesSchema();
    const existing = await pool.query<{branch_id: string}>(
      'SELECT branch_id FROM diary_entries WHERE id = $1',
      [id],
    );
    if (!existing.rows[0]) throw new HttpError(404, 'Study note not found');
    const actorBranch =
      actor.role === 'branch_head'
        ? actor.assignedBranchId
        : actor.role === 'teacher'
          ? actor.teacherScope.branchId
          : null;
    if (actorBranch && existing.rows[0].branch_id !== actorBranch) {
      throw new HttpError(403, 'Cannot delete study note from another branch.');
    }
    await pool.query('DELETE FROM diary_entries WHERE id = $1', [id]);
    return {id};
  },

  async deleteCircular(id: string, actor: ActorContext) {
    await ensureDiaryNoticesSchema();
    const existing = await pool.query<{
      target_branch_id: string;
      published_by_role: string;
    }>(
      'SELECT target_branch_id, COALESCE(published_by_role, \'\') AS published_by_role FROM circulars WHERE id = $1',
      [id],
    );
    if (!existing.rows[0]) throw new HttpError(404, 'Notice not found');
    if (actor.role === 'owner' && existing.rows[0].published_by_role !== 'owner') {
      throw new HttpError(403, 'Owner can only delete notices published by Owner.');
    }
    if (
      actor.role === 'branch_head' &&
      existing.rows[0].target_branch_id !== 'ALL' &&
      existing.rows[0].target_branch_id !== actor.assignedBranchId
    ) {
      throw new HttpError(403, 'Branch Head cannot delete notices of another branch.');
    }
    await pool.query('DELETE FROM circulars WHERE id = $1', [id]);
    return {id};
  },
};
