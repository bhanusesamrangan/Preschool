import {PoolClient} from 'pg';
import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {
  ensureAllSessionPartitions,
  ensurePartitionsForSession,
  getActiveAcademicSessionName,
} from '../../db/sessionPartitions.js';
import {HttpError} from '../../middleware/requireRole.js';
import {ActorContext} from '../../shared/types.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {auditRepository} from '../audit/audit.repository.js';

export const TIMETABLE_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const TIMETABLE_ENTRY_TYPES = ['Period', 'Break', 'Activity', 'Assembly'] as const;

const time24Schema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:MM 24-hour format');

export const createTimetableSlotsSchema = z
  .object({
    branchId: z.string().min(1),
    className: z.string().trim().min(1).max(32),
    divisionName: z.string().trim().max(32).optional().default(''),
    daysOfWeek: z
      .array(z.enum(TIMETABLE_DAYS))
      .min(1, 'Select at least one day')
      .max(6),
    startTime: time24Schema,
    endTime: time24Schema,
    entryType: z.enum(TIMETABLE_ENTRY_TYPES).default('Period'),
    subjectId: z.string().trim().max(64).optional().nullable(),
    subjectName: z.string().trim().min(1, 'Subject or activity title is required').max(100),
    staffId: z.string().trim().max(64).optional().nullable(),
    teacherName: z.string().trim().max(100).optional().default(''),
    roomNumber: z.string().trim().max(32).optional().default(''),
    notes: z.string().trim().max(240).optional().default(''),
  })
  .refine((v) => v.endTime > v.startTime, {
    message: 'End time must be later than start time.',
  });

export const updateTimetableSlotSchema = z
  .object({
    branchId: z.string().min(1),
    className: z.string().trim().min(1).max(32),
    divisionName: z.string().trim().max(32).optional().default(''),
    dayOfWeek: z.enum(TIMETABLE_DAYS),
    startTime: time24Schema,
    endTime: time24Schema,
    entryType: z.enum(TIMETABLE_ENTRY_TYPES).default('Period'),
    subjectId: z.string().trim().max(64).optional().nullable(),
    subjectName: z.string().trim().min(1, 'Subject or activity title is required').max(100),
    staffId: z.string().trim().max(64).optional().nullable(),
    teacherName: z.string().trim().max(100).optional().default(''),
    roomNumber: z.string().trim().max(32).optional().default(''),
    notes: z.string().trim().max(240).optional().default(''),
  })
  .refine((v) => v.endTime > v.startTime, {
    message: 'End time must be later than start time.',
  });

export const copyTimetableDaySchema = z
  .object({
    branchId: z.string().min(1),
    className: z.string().trim().min(1).max(32),
    divisionName: z.string().trim().max(32).optional().default(''),
    sourceDay: z.enum(TIMETABLE_DAYS),
    targetDays: z.array(z.enum(TIMETABLE_DAYS)).min(1).max(6),
    replaceExisting: z.boolean().optional().default(false),
  })
  .refine((v) => v.targetDays.some((d) => d !== v.sourceDay), {
    message: 'Select at least one target day different from the source day.',
  });

const TIMETABLE_RETURNING_COLS = `
  t.id,
  t.owner_id AS "ownerId",
  t.branch_id AS "branchId",
  t.class_name AS "className",
  t.division_name AS "divisionName",
  t.day_of_week AS "dayOfWeek",
  t.start_time AS "startTime",
  t.end_time AS "endTime",
  t.entry_type AS "entryType",
  t.subject_id AS "subjectId",
  t.subject_name AS "subjectName",
  t.staff_id AS "staffId",
  t.teacher_name AS "teacherName",
  t.room_number AS "roomNumber",
  t.notes,
  t.academic_year AS "academicYear",
  COALESCE(cs.code, '') AS "subjectCode"
`;

let timetableTableEnsured = false;
async function ensureTimetableTable(): Promise<void> {
  if (timetableTableEnsured) return;
  await withTransaction(async (client) => {
    await ensureAllSessionPartitions(client);
  });
  timetableTableEnsured = true;
}

async function resolveSlotMetadata(
  runner: Pick<PoolClient, 'query'>,
  input: {
    subjectId?: string | null;
    subjectName: string;
    staffId?: string | null;
    teacherName?: string;
    entryType: (typeof TIMETABLE_ENTRY_TYPES)[number] | string;
  },
) {
  let subjectId: string | null = input.subjectId?.trim() || null;
  let subjectName = clampStr(input.subjectName, 100);
  if (subjectId) {
    const subRes = await runner.query<{id: string; name: string}>(
      'SELECT id, name FROM class_subjects WHERE id = $1',
      [subjectId],
    );
    if (subRes.rows[0]) {
      subjectId = subRes.rows[0].id;
      subjectName = subRes.rows[0].name;
    } else {
      subjectId = null;
    }
  }

  let staffId: string | null = input.staffId?.trim() || null;
  let teacherName = clampStr(input.teacherName || '', 100);
  if (staffId) {
    const stRes = await runner.query<{id: string; name: string}>(
      'SELECT id, name FROM staff_members WHERE id = $1',
      [staffId],
    );
    if (stRes.rows[0]) {
      staffId = stRes.rows[0].id;
      teacherName = stRes.rows[0].name;
    } else {
      staffId = null;
    }
  }

  if (input.entryType === 'Break' || input.entryType === 'Assembly') {
    subjectId = null;
  }

  return {subjectId, subjectName, staffId, teacherName};
}

async function checkSlotConflicts(
  runner: Pick<PoolClient, 'query'>,
  params: {
    academicYear: string;
    branchId: string;
    className: string;
    divisionName: string;
    dayOfWeek: string;
    startTime: string;
    endTime: string;
    staffId: string | null;
    entryType: string;
    excludeId?: string;
  },
) {
  const classConflict = await runner.query<{
    subject_name: string;
    start_time: string;
    end_time: string;
  }>(
    `SELECT subject_name, start_time, end_time
     FROM timetable_entries
     WHERE academic_year = $1
       AND branch_id = $2
       AND LOWER(TRIM(class_name)) = LOWER(TRIM($3))
       AND LOWER(TRIM(division_name)) = LOWER(TRIM($4))
       AND day_of_week = $5
       AND ($6::text IS NULL OR id <> $6)
       AND start_time < $8
       AND end_time > $7
     LIMIT 1`,
    [
      params.academicYear,
      params.branchId,
      params.className,
      params.divisionName,
      params.dayOfWeek,
      params.excludeId ?? null,
      params.startTime,
      params.endTime,
    ],
  );
  if (classConflict.rows[0]) {
    const c = classConflict.rows[0];
    throw new HttpError(
      409,
      `${params.dayOfWeek}: Overlaps with "${c.subject_name}" (${c.start_time}–${c.end_time}) for ${params.className}${params.divisionName ? ` ${params.divisionName}` : ''}.`,
    );
  }

  if (params.staffId && params.entryType === 'Period') {
    const teacherConflict = await runner.query<{
      class_name: string;
      division_name: string;
      subject_name: string;
      start_time: string;
      end_time: string;
      teacher_name: string;
    }>(
      `SELECT class_name, division_name, subject_name, start_time, end_time, teacher_name
       FROM timetable_entries
       WHERE academic_year = $1
         AND staff_id = $2
         AND day_of_week = $3
         AND ($4::text IS NULL OR id <> $4)
         AND start_time < $6
         AND end_time > $5
       LIMIT 1`,
      [
        params.academicYear,
        params.staffId,
        params.dayOfWeek,
        params.excludeId ?? null,
        params.startTime,
        params.endTime,
      ],
    );
    if (teacherConflict.rows[0]) {
      const t = teacherConflict.rows[0];
      throw new HttpError(
        409,
        `${params.dayOfWeek}: ${t.teacher_name || 'Selected teacher'} is already scheduled for ${t.class_name}${t.division_name ? ` ${t.division_name}` : ''} (${t.subject_name}, ${t.start_time}–${t.end_time}).`,
      );
    }
  }
}

export const timetableService = {
  async list(actor: ActorContext) {
    await ensureTimetableTable();
    const activeSession = await getActiveAcademicSessionName(pool, actor);

    const conditions = ['t.academic_year = $1'];
    const values: unknown[] = [activeSession];

    if (actor.role === 'branch_head') {
      values.push(actor.assignedBranchId);
      conditions.push(`t.branch_id = $${values.length}`);
    } else if (actor.role === 'teacher') {
      values.push(actor.teacherScope.branchId);
      conditions.push(`t.branch_id = $${values.length}`);
    } else if (actor.role === 'parent') {
      const stuRes = await pool.query<{
        branch_id: string;
        class_name: string;
        division_name: string;
      }>(
        `SELECT branch_id, class_name, division_name
         FROM students
         WHERE id = $1 AND academic_year = $2
         LIMIT 1`,
        [actor.parentStudentId, activeSession],
      );
      const stu = stuRes.rows[0];
      if (!stu) return [];
      values.push(stu.branch_id, stu.class_name, stu.division_name);
      conditions.push(
        `t.branch_id = $${values.length - 2}`,
        `LOWER(TRIM(t.class_name)) = LOWER(TRIM($${values.length - 1}))`,
        `(COALESCE(TRIM(t.division_name), '') = '' OR LOWER(TRIM(t.division_name)) = LOWER(TRIM($${values.length})))`,
      );
    }

    const res = await pool.query(
      `SELECT ${TIMETABLE_RETURNING_COLS}
       FROM timetable_entries t
       LEFT JOIN class_subjects cs ON cs.id = t.subject_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY
         CASE t.day_of_week
           WHEN 'Mon' THEN 1
           WHEN 'Tue' THEN 2
           WHEN 'Wed' THEN 3
           WHEN 'Thu' THEN 4
           WHEN 'Fri' THEN 5
           WHEN 'Sat' THEN 6
           ELSE 7
         END ASC,
         t.start_time ASC,
         t.created_at ASC`,
      values,
    );
    return res.rows;
  },

  async createSlots(input: z.infer<typeof createTimetableSlotsSchema>, actor: ActorContext) {
    await ensureTimetableTable();
    const className = clampStr(input.className, 32);
    const divisionName = clampStr(input.divisionName || '', 32);
    const days = Array.from(new Set(input.daysOfWeek));

    return withTransaction(async (client) => {
      const activeSession = await getActiveAcademicSessionName(client, actor);
      await ensurePartitionsForSession(client, activeSession);

      const meta = await resolveSlotMetadata(client, input);
      const createdSlots = [];

      for (let i = 0; i < days.length; i += 1) {
        const day = days[i];
        await checkSlotConflicts(client, {
          academicYear: activeSession,
          branchId: input.branchId,
          className,
          divisionName,
          dayOfWeek: day,
          startTime: input.startTime,
          endTime: input.endTime,
          staffId: meta.staffId,
          entryType: input.entryType,
        });

        const id = sanitizeId(`tt-${Date.now()}-${i}-${day.toLowerCase()}`);
        const ins = await client.query<{id: string}>(
          `INSERT INTO timetable_entries (
             id, owner_id, branch_id, class_name, division_name, day_of_week,
             start_time, end_time, entry_type, subject_id, subject_name,
             staff_id, teacher_name, room_number, notes, academic_year
           )
           VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
           RETURNING id`,
          [
            id,
            input.branchId,
            className,
            divisionName,
            day,
            input.startTime,
            input.endTime,
            input.entryType,
            meta.subjectId,
            meta.subjectName,
            meta.staffId,
            meta.teacherName,
            clampStr(input.roomNumber || '', 32),
            clampStr(input.notes || '', 240),
            activeSession,
          ],
        );

        const rowRes = await client.query(
          `SELECT ${TIMETABLE_RETURNING_COLS}
           FROM timetable_entries t
           LEFT JOIN class_subjects cs ON cs.id = t.subject_id
           WHERE t.id = $1 AND t.academic_year = $2`,
          [ins.rows[0].id, activeSession],
        );
        createdSlots.push(rowRes.rows[0]);
      }

      const auditLog = await auditRepository.append(
        {
          action: 'Time Table Slot Added',
          module: 'Time Table',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: input.branchId,
          details: `Added "${meta.subjectName}" (${input.startTime}–${input.endTime}) for ${className}${divisionName ? ` ${divisionName}` : ''} on ${days.join(', ')}.`,
        },
        client,
      );

      return {entries: createdSlots, auditLog};
    });
  },

  async updateSlot(
    id: string,
    input: z.infer<typeof updateTimetableSlotSchema>,
    actor: ActorContext,
  ) {
    await ensureTimetableTable();
    const className = clampStr(input.className, 32);
    const divisionName = clampStr(input.divisionName || '', 32);

    return withTransaction(async (client) => {
      const activeSession = await getActiveAcademicSessionName(client, actor);
      const existing = await client.query<{id: string; branch_id: string}>(
        'SELECT id, branch_id FROM timetable_entries WHERE id = $1 AND academic_year = $2',
        [id, activeSession],
      );
      if (!existing.rows[0]) {
        throw new HttpError(404, 'Time table slot not found');
      }
      if (actor.role === 'branch_head' && existing.rows[0].branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Heads can only edit their assigned branch timetable.');
      }

      const meta = await resolveSlotMetadata(client, input);
      await checkSlotConflicts(client, {
        academicYear: activeSession,
        branchId: input.branchId,
        className,
        divisionName,
        dayOfWeek: input.dayOfWeek,
        startTime: input.startTime,
        endTime: input.endTime,
        staffId: meta.staffId,
        entryType: input.entryType,
        excludeId: id,
      });

      await client.query(
        `UPDATE timetable_entries
         SET branch_id = $1,
             class_name = $2,
             division_name = $3,
             day_of_week = $4,
             start_time = $5,
             end_time = $6,
             entry_type = $7,
             subject_id = $8,
             subject_name = $9,
             staff_id = $10,
             teacher_name = $11,
             room_number = $12,
             notes = $13
         WHERE id = $14 AND academic_year = $15`,
        [
          input.branchId,
          className,
          divisionName,
          input.dayOfWeek,
          input.startTime,
          input.endTime,
          input.entryType,
          meta.subjectId,
          meta.subjectName,
          meta.staffId,
          meta.teacherName,
          clampStr(input.roomNumber || '', 32),
          clampStr(input.notes || '', 240),
          id,
          activeSession,
        ],
      );

      const rowRes = await client.query(
        `SELECT ${TIMETABLE_RETURNING_COLS}
         FROM timetable_entries t
         LEFT JOIN class_subjects cs ON cs.id = t.subject_id
         WHERE t.id = $1 AND t.academic_year = $2`,
        [id, activeSession],
      );
      const entry = rowRes.rows[0];

      const auditLog = await auditRepository.append(
        {
          action: 'Time Table Slot Updated',
          module: 'Time Table',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: input.branchId,
          details: `Updated "${meta.subjectName}" on ${input.dayOfWeek} (${input.startTime}–${input.endTime}) for ${className}${divisionName ? ` ${divisionName}` : ''}.`,
        },
        client,
      );

      return {entry, auditLog};
    });
  },

  async copyDay(input: z.infer<typeof copyTimetableDaySchema>, actor: ActorContext) {
    await ensureTimetableTable();
    const className = clampStr(input.className, 32);
    const divisionName = clampStr(input.divisionName || '', 32);
    const targetDays = Array.from(new Set(input.targetDays)).filter((d) => d !== input.sourceDay);

    return withTransaction(async (client) => {
      const activeSession = await getActiveAcademicSessionName(client, actor);
      await ensurePartitionsForSession(client, activeSession);

      const sourceRes = await client.query<{
        start_time: string;
        end_time: string;
        entry_type: string;
        subject_id: string | null;
        subject_name: string;
        staff_id: string | null;
        teacher_name: string;
        room_number: string;
        notes: string;
      }>(
        `SELECT start_time, end_time, entry_type, subject_id, subject_name, staff_id, teacher_name, room_number, notes
         FROM timetable_entries
         WHERE academic_year = $1
           AND branch_id = $2
           AND LOWER(TRIM(class_name)) = LOWER(TRIM($3))
           AND LOWER(TRIM(division_name)) = LOWER(TRIM($4))
           AND day_of_week = $5
         ORDER BY start_time ASC`,
        [activeSession, input.branchId, className, divisionName, input.sourceDay],
      );

      if (sourceRes.rows.length === 0) {
        throw new HttpError(400, `No slots found on ${input.sourceDay} to copy.`);
      }

      if (input.replaceExisting) {
        await client.query(
          `DELETE FROM timetable_entries
           WHERE academic_year = $1
             AND branch_id = $2
             AND LOWER(TRIM(class_name)) = LOWER(TRIM($3))
             AND LOWER(TRIM(division_name)) = LOWER(TRIM($4))
             AND day_of_week = ANY($5::text[])`,
          [activeSession, input.branchId, className, divisionName, targetDays],
        );
      }

      const createdEntries = [];
      let skippedCount = 0;

      for (const targetDay of targetDays) {
        for (let i = 0; i < sourceRes.rows.length; i += 1) {
          const src = sourceRes.rows[i];
          try {
            await checkSlotConflicts(client, {
              academicYear: activeSession,
              branchId: input.branchId,
              className,
              divisionName,
              dayOfWeek: targetDay,
              startTime: src.start_time,
              endTime: src.end_time,
              staffId: src.staff_id,
              entryType: src.entry_type,
            });
          } catch {
            skippedCount += 1;
            continue;
          }

          const newId = sanitizeId(`tt-${Date.now()}-${targetDay.toLowerCase()}-${i}`);
          await client.query(
            `INSERT INTO timetable_entries (
               id, owner_id, branch_id, class_name, division_name, day_of_week,
               start_time, end_time, entry_type, subject_id, subject_name,
               staff_id, teacher_name, room_number, notes, academic_year
             )
             VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
            [
              newId,
              input.branchId,
              className,
              divisionName,
              targetDay,
              src.start_time,
              src.end_time,
              src.entry_type,
              src.subject_id,
              src.subject_name,
              src.staff_id,
              src.teacher_name,
              src.room_number,
              src.notes,
              activeSession,
            ],
          );

          const rowRes = await client.query(
            `SELECT ${TIMETABLE_RETURNING_COLS}
             FROM timetable_entries t
             LEFT JOIN class_subjects cs ON cs.id = t.subject_id
             WHERE t.id = $1 AND t.academic_year = $2`,
            [newId, activeSession],
          );
          createdEntries.push(rowRes.rows[0]);
        }
      }

      const fullList = await timetableService.list(actor);
      const auditLog = await auditRepository.append(
        {
          action: 'Time Table Copied',
          module: 'Time Table',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: input.branchId,
          details: `Copied ${input.sourceDay} schedule for ${className}${divisionName ? ` ${divisionName}` : ''} to ${targetDays.join(', ')} (${createdEntries.length} created${skippedCount > 0 ? `, ${skippedCount} skipped due to conflicts` : ''}).`,
        },
        client,
      );

      return {entries: fullList, createdCount: createdEntries.length, skippedCount, auditLog};
    });
  },

  async deleteSlot(id: string, actor: ActorContext) {
    await ensureTimetableTable();
    return withTransaction(async (client) => {
      const activeSession = await getActiveAcademicSessionName(client, actor);
      const existing = await client.query<{
        id: string;
        branch_id: string;
        class_name: string;
        day_of_week: string;
        subject_name: string;
      }>(
        'SELECT id, branch_id, class_name, day_of_week, subject_name FROM timetable_entries WHERE id = $1 AND academic_year = $2',
        [id, activeSession],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Time table slot not found');
      if (actor.role === 'branch_head' && target.branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Heads can only delete their assigned branch timetable slots.');
      }
      await client.query(
        'DELETE FROM timetable_entries WHERE id = $1 AND academic_year = $2',
        [id, activeSession],
      );

      const auditLog = await auditRepository.append(
        {
          action: 'Time Table Slot Deleted',
          module: 'Time Table',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: target.branch_id,
          details: `Removed "${target.subject_name}" on ${target.day_of_week} for ${target.class_name}.`,
        },
        client,
      );
      return {id: target.id, auditLog};
    });
  },
};
