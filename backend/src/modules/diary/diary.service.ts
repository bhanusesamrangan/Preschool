import {z} from 'zod';
import {pool} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {HttpError} from '../../middleware/requireRole.js';
import {getActiveAcademicSessionName} from '../../db/sessionPartitions.js';

export const createDiarySchema = z.object({
  branchId: z.string().min(1),
  className: z.string().min(1).max(32),
  divisionName: z.string().max(32).optional().default(''),
  studentId: z.string().optional(),
  date: z.string().min(4).max(24),
  meals: z.string().min(1).max(200),
  napTime: z.string().min(1).max(80),
  mood: z.enum(['Cheerful', 'Calm', 'Curious', 'Sleepy', 'Needs Comfort']),
  activityNote: z.string().min(1).max(500),
  photoUrl: z.string().optional(),
  teacherName: z.string().optional(),
});

export const createSyllabusSchema = z.object({
  className: z.string().min(1).max(32),
  month: z.string().min(2).max(32),
  domain: z.string().min(2).max(64),
  topic: z.string().min(2).max(160),
  completed: z.boolean().default(false),
});

export const createCircularSchema = z.object({
  title: z.string().min(2).max(140),
  body: z.string().min(2).max(1200),
  targetBranchId: z.string().min(1),
  targetClass: z.string().min(1),
  targetDivision: z.string().min(1),
  publishedBy: z.string().optional(),
  priority: z.enum(['Standard', 'Important']).default('Standard'),
});

export const diaryService = {
  async listEntries(actor: ActorContext) {
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const isBranchScoped = actor.role === 'branch_head' || actor.role === 'teacher';
    const branchFilter = actor.role === 'branch_head' ? actor.assignedBranchId : actor.teacherScope.branchId;
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", student_id AS "studentId", date, meals, nap_time AS "napTime", mood, activity_note AS "activityNote", photo_url AS "photoUrl", teacher_name AS "teacherName"
       FROM diary_entries
       WHERE academic_year = $1 ${isBranchScoped ? 'AND branch_id = $2' : ''}
       ORDER BY date DESC, created_at DESC`,
      isBranchScoped ? [activeSession, branchFilter] : [activeSession],
    );
    return res.rows;
  },

  async createEntry(input: z.infer<typeof createDiarySchema>, actor: ActorContext) {
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const id = sanitizeId(`dia-${Date.now()}`);
    const res = await pool.query(
      `INSERT INTO diary_entries (id, owner_id, branch_id, class_name, division_name, student_id, date, meals, nap_time, mood, activity_note, photo_url, teacher_name, academic_year)
       VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING id, owner_id AS "ownerId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", student_id AS "studentId", date, meals, nap_time AS "napTime", mood, activity_note AS "activityNote", photo_url AS "photoUrl", teacher_name AS "teacherName"`,
      [
        id,
        input.branchId,
        input.className,
        input.divisionName,
        input.studentId || null,
        input.date,
        clampStr(input.meals, 200),
        clampStr(input.napTime, 80),
        input.mood,
        clampStr(input.activityNote, 500),
        input.photoUrl || null,
        clampStr(input.teacherName || actor.name, 80),
        activeSession,
      ],
    );
    return res.rows[0];
  },

  async listSyllabus(actor?: ActorContext) {
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", class_name AS "className", month, domain, topic, completed
       FROM syllabus_items WHERE academic_year = $1 ORDER BY created_at ASC`,
      [activeSession],
    );
    return res.rows;
  },

  async createSyllabus(input: z.infer<typeof createSyllabusSchema>, actor?: ActorContext) {
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const id = sanitizeId(`syl-${Date.now()}`);
    const res = await pool.query(
      `INSERT INTO syllabus_items (id, owner_id, class_name, month, domain, topic, completed, academic_year)
       VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7)
       RETURNING id, owner_id AS "ownerId", class_name AS "className", month, domain, topic, completed`,
      [id, input.className, clampStr(input.month, 32), clampStr(input.domain, 64), clampStr(input.topic, 160), input.completed, activeSession],
    );
    return res.rows[0];
  },

  async toggleSyllabus(id: string) {
    const res = await pool.query(
      `UPDATE syllabus_items SET completed = NOT completed WHERE id = $1
       RETURNING id, owner_id AS "ownerId", class_name AS "className", month, domain, topic, completed`,
      [id],
    );
    if (!res.rows[0]) throw new HttpError(404, 'Syllabus item not found');
    return res.rows[0];
  },

  async listCirculars(actor?: ActorContext) {
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", title, body, target_branch_id AS "targetBranchId", target_class AS "targetClass", target_division AS "targetDivision", published_by AS "publishedBy", published_date AS "publishedDate", priority
       FROM circulars WHERE academic_year = $1 ORDER BY published_date DESC, created_at DESC`,
      [activeSession],
    );
    return res.rows;
  },

  async createCircular(input: z.infer<typeof createCircularSchema>, actor: ActorContext) {
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const id = sanitizeId(`cir-${Date.now()}`);
    const res = await pool.query(
      `INSERT INTO circulars (id, owner_id, title, body, target_branch_id, target_class, target_division, published_by, published_date, priority, academic_year)
       VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING id, owner_id AS "ownerId", title, body, target_branch_id AS "targetBranchId", target_class AS "targetClass", target_division AS "targetDivision", published_by AS "publishedBy", published_date AS "publishedDate", priority`,
      [
        id,
        clampStr(input.title, 140),
        clampStr(input.body, 1200),
        input.targetBranchId,
        input.targetClass,
        input.targetDivision,
        clampStr(input.publishedBy || actor.name, 80),
        '2026-12-08',
        input.priority,
        activeSession,
      ],
    );
    return res.rows[0];
  },

  async deleteEntry(id: string, actor: ActorContext) {
    const existing = await pool.query<{branch_id: string}>(
      'SELECT branch_id FROM diary_entries WHERE id = $1',
      [id],
    );
    if (!existing.rows[0]) throw new HttpError(404, 'Diary entry not found');
    if (
      (actor.role === 'branch_head' || actor.role === 'teacher') &&
      existing.rows[0].branch_id !== actor.assignedBranchId
    ) {
      throw new HttpError(403, 'Cannot delete diary entry from another branch.');
    }
    await pool.query('DELETE FROM diary_entries WHERE id = $1', [id]);
    return {id};
  },

  async deleteSyllabus(id: string) {
    const res = await pool.query('DELETE FROM syllabus_items WHERE id = $1 RETURNING id', [id]);
    if (!res.rows[0]) throw new HttpError(404, 'Syllabus item not found');
    return {id};
  },

  async deleteCircular(id: string, actor: ActorContext) {
    const existing = await pool.query<{target_branch_id: string}>(
      'SELECT target_branch_id FROM circulars WHERE id = $1',
      [id],
    );
    if (!existing.rows[0]) throw new HttpError(404, 'Circular not found');
    if (
      actor.role === 'branch_head' &&
      existing.rows[0].target_branch_id !== 'ALL' &&
      existing.rows[0].target_branch_id !== actor.assignedBranchId
    ) {
      throw new HttpError(403, 'Branch Head cannot delete circulars of another branch.');
    }
    await pool.query('DELETE FROM circulars WHERE id = $1', [id]);
    return {id};
  },
};
