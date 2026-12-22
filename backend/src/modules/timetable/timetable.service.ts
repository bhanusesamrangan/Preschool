import crypto from 'crypto';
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

export const bulkTimetableSlotItemSchema = z
  .object({
    startTime: time24Schema,
    endTime: time24Schema,
    entryType: z.enum(TIMETABLE_ENTRY_TYPES).default('Period'),
    subjectId: z.string().trim().max(64).optional().nullable(),
    subjectName: z.string().trim().min(1, 'Subject or label is required').max(100),
    staffId: z.string().trim().max(64).optional().nullable(),
    teacherName: z.string().trim().max(100).optional().default(''),
    roomNumber: z.string().trim().max(32).optional().default(''),
    notes: z.string().trim().max(240).optional().default(''),
  })
  .refine((v) => v.endTime > v.startTime, {
    message: 'Each slot end time must be later than its start time.',
  });

export const bulkBuildTimetableSchema = z
  .object({
    branchId: z.string().min(1),
    className: z.string().trim().min(1).max(32),
    divisionName: z.string().trim().max(32).optional().default(''),
    daysOfWeek: z.array(z.enum(TIMETABLE_DAYS)).min(1).max(6).optional(),
    replaceExisting: z.boolean().optional().default(true),
    slots: z.array(bulkTimetableSlotItemSchema).min(1).max(20).optional(),
    dayEntries: z
      .array(
        z.object({
          dayOfWeek: z.enum(TIMETABLE_DAYS),
          slots: z.array(bulkTimetableSlotItemSchema).min(1, 'Add at least one slot per day').max(20),
        }),
      )
      .min(1)
      .max(6)
      .optional(),
  })
  .refine(
    (v) =>
      (Array.isArray(v.dayEntries) && v.dayEntries.length > 0) ||
      (Array.isArray(v.daysOfWeek) &&
        v.daysOfWeek.length > 0 &&
        Array.isArray(v.slots) &&
        v.slots.length > 0),
    {message: 'Provide either day-wise entries or days and slots.'},
  );

export const copyTimetableClassSchema = z
  .object({
    branchId: z.string().min(1),
    sourceClassName: z.string().trim().min(1).max(32),
    sourceDivisionName: z.string().trim().max(32).optional().default(''),
    targetClassName: z.string().trim().min(1).max(32),
    targetDivisionName: z.string().trim().max(32).optional().default(''),
    replaceExisting: z.boolean().optional().default(true),
  })
  .refine(
    (v) =>
      v.sourceClassName.trim().toLowerCase() !== v.targetClassName.trim().toLowerCase() ||
      v.sourceDivisionName.trim().toLowerCase() !== v.targetDivisionName.trim().toLowerCase(),
    {message: 'Target class and division must be different from the source.'},
  );

export const clearTimetableSchema = z.object({
  branchId: z.string().min(1),
  className: z.string().trim().min(1).max(32),
  divisionName: z.string().trim().max(32).optional().default(''),
  dayOfWeek: z.enum(TIMETABLE_DAYS).optional(),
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

interface ShiftWindow {
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  totalMinutes: number;
  rawLabel: string;
}

function parseTime12To24(raw: string): string | null {
  const m = /^(\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(raw.trim());
  if (!m) return null;
  let hh = Number(m[1]);
  const mm = Number(m[2]);
  const suffix = m[3].toUpperCase();
  if (hh < 1 || hh > 12 || mm < 0 || mm > 59) return null;
  if (suffix === 'PM' && hh < 12) hh += 12;
  if (suffix === 'AM' && hh === 12) hh = 0;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function time24ToMins(time24: string): number {
  const [hh, mm] = time24.split(':').map(Number);
  return (hh || 0) * 60 + (mm || 0);
}

function minsToTime24(mins: number): string {
  const clamped = Math.min(Math.max(Math.round(mins), 0), 23 * 60 + 59);
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatTime12Short(time24: string): string {
  const [hhStr, mmStr] = time24.split(':');
  const hh = Number(hhStr);
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${mmStr} ${suffix}`;
}

function parseShiftString(shift?: string | null): ShiftWindow | null {
  const raw = (shift || '').trim();
  if (!raw) return null;
  let startTime: string | null = null;
  let endTime: string | null = null;
  const m12 = /(\d{1,2}:\d{2}\s*[AP]M)\s*[-–—]\s*(\d{1,2}:\d{2}\s*[AP]M)/i.exec(raw);
  if (m12) {
    startTime = parseTime12To24(m12[1]);
    endTime = parseTime12To24(m12[2]);
  } else {
    const m24 = /(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})/.exec(raw);
    if (m24) {
      const [sh, sm] = m24[1].split(':').map(Number);
      const [eh, em] = m24[2].split(':').map(Number);
      if (sh <= 23 && sm <= 59 && eh <= 23 && em <= 59) {
        startTime = `${String(sh).padStart(2, '0')}:${String(sm).padStart(2, '0')}`;
        endTime = `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
      }
    }
  }
  if (!startTime || !endTime) return null;
  const startMinutes = time24ToMins(startTime);
  const endMinutes = time24ToMins(endTime);
  if (endMinutes <= startMinutes) return null;
  return {
    startTime,
    endTime,
    startMinutes,
    endMinutes,
    totalMinutes: endMinutes - startMinutes,
    rawLabel: raw,
  };
}

async function resolveClassShiftWindow(
  runner: Pick<PoolClient, 'query'>,
  branchId: string,
  className: string,
  divisionName: string,
): Promise<ShiftWindow | null> {
  const res = divisionName.trim()
    ? await runner.query<{shift: string}>(
        `SELECT shift
         FROM class_divisions
         WHERE branch_id = $1
           AND LOWER(TRIM(class_name)) = LOWER(TRIM($2))
           AND LOWER(TRIM(division_name)) = LOWER(TRIM($3))
         LIMIT 1`,
        [branchId, className, divisionName],
      )
    : await runner.query<{shift: string}>(
        `SELECT shift
         FROM class_divisions
         WHERE branch_id = $1
           AND LOWER(TRIM(class_name)) = LOWER(TRIM($2))`,
        [branchId, className],
      );

  const parsed = res.rows
    .map((r) => parseShiftString(r.shift))
    .filter((w): w is ShiftWindow => Boolean(w));
  if (parsed.length === 0) return null;
  if (parsed.length === 1) return parsed[0];

  const first = parsed[0];
  const allSame = parsed.every(
    (w) => w.startTime === first.startTime && w.endTime === first.endTime,
  );
  return allSame ? first : null;
}

function assertSlotWithinShift(
  shiftWindow: ShiftWindow | null,
  startTime: string,
  endTime: string,
  classLabel: string,
  slotLabel?: string,
) {
  if (!shiftWindow) return;
  if (startTime < shiftWindow.startTime || endTime > shiftWindow.endTime) {
    const prefix = slotLabel ? `"${slotLabel}" (${formatTime12Short(startTime)}–${formatTime12Short(endTime)})` : `${formatTime12Short(startTime)}–${formatTime12Short(endTime)}`;
    throw new HttpError(
      400,
      `${prefix} is outside ${classLabel}'s decided class timing (${formatTime12Short(shiftWindow.startTime)} – ${formatTime12Short(shiftWindow.endTime)}).`,
    );
  }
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

async function listEntriesForActor(
  runner: Pick<PoolClient, 'query'>,
  actor: ActorContext,
  activeSession: string,
) {
  const conditions = ['t.academic_year = $1'];
  const values: unknown[] = [activeSession];

  if (actor.role === 'branch_head') {
    values.push(actor.assignedBranchId);
    conditions.push(`t.branch_id = $${values.length}`);
  } else if (actor.role === 'teacher') {
    values.push(actor.teacherScope.branchId);
    conditions.push(`t.branch_id = $${values.length}`);
  } else if (actor.role === 'parent') {
    const stuRes = await runner.query<{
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

  const res = await runner.query(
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
}

async function hasClassOverlap(
  runner: Pick<PoolClient, 'query'>,
  params: {
    academicYear: string;
    branchId: string;
    className: string;
    divisionName: string;
    dayOfWeek: string;
    startTime: string;
    endTime: string;
  },
): Promise<boolean> {
  const res = await runner.query(
    `SELECT 1
     FROM timetable_entries
     WHERE academic_year = $1
       AND branch_id = $2
       AND LOWER(TRIM(class_name)) = LOWER(TRIM($3))
       AND LOWER(TRIM(division_name)) = LOWER(TRIM($4))
       AND day_of_week = $5
       AND start_time < $7
       AND end_time > $6
     LIMIT 1`,
    [
      params.academicYear,
      params.branchId,
      params.className,
      params.divisionName,
      params.dayOfWeek,
      params.startTime,
      params.endTime,
    ],
  );
  return Boolean(res.rows[0]);
}

async function hasTeacherOverlap(
  runner: Pick<PoolClient, 'query'>,
  params: {
    academicYear: string;
    staffId: string;
    dayOfWeek: string;
    startTime: string;
    endTime: string;
  },
): Promise<boolean> {
  const res = await runner.query(
    `SELECT 1
     FROM timetable_entries
     WHERE academic_year = $1
       AND staff_id = $2
       AND day_of_week = $3
       AND start_time < $5
       AND end_time > $4
     LIMIT 1`,
    [params.academicYear, params.staffId, params.dayOfWeek, params.startTime, params.endTime],
  );
  return Boolean(res.rows[0]);
}

export const timetableService = {
  async list(actor: ActorContext) {
    await ensureTimetableTable();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    return listEntriesForActor(pool, actor, activeSession);
  },

  async createSlots(input: z.infer<typeof createTimetableSlotsSchema>, actor: ActorContext) {
    await ensureTimetableTable();
    const className = clampStr(input.className, 32);
    const divisionName = clampStr(input.divisionName || '', 32);
    const days = Array.from(new Set(input.daysOfWeek));

    return withTransaction(async (client) => {
      const activeSession = await getActiveAcademicSessionName(client, actor);
      await ensurePartitionsForSession(client, activeSession);

      const shiftWindow = await resolveClassShiftWindow(
        client,
        input.branchId,
        className,
        divisionName,
      );
      const classLabel = `${className}${divisionName ? ` ${divisionName}` : ''}`;
      assertSlotWithinShift(
        shiftWindow,
        input.startTime,
        input.endTime,
        classLabel,
        input.subjectName,
      );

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

      const shiftWindow = await resolveClassShiftWindow(
        client,
        input.branchId,
        className,
        divisionName,
      );
      const classLabel = `${className}${divisionName ? ` ${divisionName}` : ''}`;
      assertSlotWithinShift(
        shiftWindow,
        input.startTime,
        input.endTime,
        classLabel,
        input.subjectName,
      );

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

      const fullList = await listEntriesForActor(client, actor, activeSession);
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

  async bulkBuild(input: z.infer<typeof bulkBuildTimetableSchema>, actor: ActorContext) {
    await ensureTimetableTable();
    const className = clampStr(input.className, 32);
    const divisionName = clampStr(input.divisionName || '', 32);

    const normalizedByDay: Array<{
      day: (typeof TIMETABLE_DAYS)[number];
      slots: Array<z.infer<typeof bulkTimetableSlotItemSchema>>;
    }> = [];

    if (input.dayEntries && input.dayEntries.length > 0) {
      const seenDays = new Set<string>();
      for (const entry of input.dayEntries) {
        if (seenDays.has(entry.dayOfWeek)) continue;
        seenDays.add(entry.dayOfWeek);
        const sorted = [...entry.slots].sort((a, b) =>
          a.startTime !== b.startTime
            ? a.startTime.localeCompare(b.startTime)
            : a.endTime.localeCompare(b.endTime),
        );
        normalizedByDay.push({day: entry.dayOfWeek, slots: sorted});
      }
    } else {
      const days = Array.from(new Set(input.daysOfWeek || []));
      const sorted = [...(input.slots || [])].sort((a, b) =>
        a.startTime !== b.startTime
          ? a.startTime.localeCompare(b.startTime)
          : a.endTime.localeCompare(b.endTime),
      );
      for (const day of days) {
        normalizedByDay.push({day, slots: sorted});
      }
    }

    for (const {day, slots} of normalizedByDay) {
      for (let i = 1; i < slots.length; i += 1) {
        if (slots[i].startTime < slots[i - 1].endTime) {
          throw new HttpError(
            400,
            `${day}: Time overlap between "${slots[i - 1].subjectName}" (${slots[i - 1].startTime}–${slots[i - 1].endTime}) and "${slots[i].subjectName}" (${slots[i].startTime}–${slots[i].endTime}).`,
          );
        }
      }
    }

    const days = normalizedByDay.map((d) => d.day);

    return withTransaction(async (client) => {
      const activeSession = await getActiveAcademicSessionName(client, actor);
      await ensurePartitionsForSession(client, activeSession);

      const shiftWindow = await resolveClassShiftWindow(
        client,
        input.branchId,
        className,
        divisionName,
      );
      const classLabel = `${className}${divisionName ? ` ${divisionName}` : ''}`;
      for (const {day, slots} of normalizedByDay) {
        for (const slot of slots) {
          assertSlotWithinShift(
            shiftWindow,
            slot.startTime,
            slot.endTime,
            classLabel,
            `${day} · ${slot.subjectName}`,
          );
        }
      }

      if (input.replaceExisting) {
        await client.query(
          `DELETE FROM timetable_entries
           WHERE academic_year = $1
             AND branch_id = $2
             AND LOWER(TRIM(class_name)) = LOWER(TRIM($3))
             AND LOWER(TRIM(division_name)) = LOWER(TRIM($4))
             AND day_of_week = ANY($5::text[])`,
          [activeSession, input.branchId, className, divisionName, days],
        );
      }

      let createdCount = 0;
      let skippedCount = 0;
      let unassignedTeacherCount = 0;

      for (const {day, slots} of normalizedByDay) {
        for (let i = 0; i < slots.length; i += 1) {
          const slot = slots[i];
          const meta = await resolveSlotMetadata(client, slot);
          const overlapsClass = await hasClassOverlap(client, {
            academicYear: activeSession,
            branchId: input.branchId,
            className,
            divisionName,
            dayOfWeek: day,
            startTime: slot.startTime,
            endTime: slot.endTime,
          });
          if (overlapsClass) {
            skippedCount += 1;
            continue;
          }

          let staffId = meta.staffId;
          let teacherName = meta.teacherName;
          if (staffId && slot.entryType === 'Period') {
            const busy = await hasTeacherOverlap(client, {
              academicYear: activeSession,
              staffId,
              dayOfWeek: day,
              startTime: slot.startTime,
              endTime: slot.endTime,
            });
            if (busy) {
              staffId = null;
              teacherName = '';
              unassignedTeacherCount += 1;
            }
          }

          const newId = sanitizeId(
            `tt-${Date.now()}-${day.toLowerCase()}-${i}-${crypto.randomBytes(2).toString('hex')}`,
          );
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
              day,
              slot.startTime,
              slot.endTime,
              slot.entryType,
              meta.subjectId,
              meta.subjectName,
              staffId,
              teacherName,
              clampStr(slot.roomNumber || '', 32),
              clampStr(slot.notes || '', 240),
              activeSession,
            ],
          );
          createdCount += 1;
        }
      }

      const fullList = await listEntriesForActor(client, actor, activeSession);
      const auditLog = await auditRepository.append(
        {
          action: 'Time Table Quick Built',
          module: 'Time Table',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: input.branchId,
          details: `Built ${createdCount} slot${createdCount === 1 ? '' : 's'} for ${className}${divisionName ? ` ${divisionName}` : ''} across ${days.join(', ')}${input.dayEntries?.length ? ' (day-wise)' : ''}${unassignedTeacherCount > 0 ? ` (${unassignedTeacherCount} teacher conflict${unassignedTeacherCount === 1 ? '' : 's'} left unassigned)` : ''}.`,
        },
        client,
      );

      return {entries: fullList, createdCount, skippedCount, unassignedTeacherCount, auditLog};
    });
  },

  async copyClass(input: z.infer<typeof copyTimetableClassSchema>, actor: ActorContext) {
    await ensureTimetableTable();
    const srcClass = clampStr(input.sourceClassName, 32);
    const srcDiv = clampStr(input.sourceDivisionName || '', 32);
    const tgtClass = clampStr(input.targetClassName, 32);
    const tgtDiv = clampStr(input.targetDivisionName || '', 32);

    return withTransaction(async (client) => {
      const activeSession = await getActiveAcademicSessionName(client, actor);
      await ensurePartitionsForSession(client, activeSession);

      const sourceRes = await client.query<{
        day_of_week: string;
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
        `SELECT day_of_week, start_time, end_time, entry_type, subject_id, subject_name, staff_id, teacher_name, room_number, notes
         FROM timetable_entries
         WHERE academic_year = $1
           AND branch_id = $2
           AND LOWER(TRIM(class_name)) = LOWER(TRIM($3))
           AND LOWER(TRIM(division_name)) = LOWER(TRIM($4))
         ORDER BY day_of_week ASC, start_time ASC`,
        [activeSession, input.branchId, srcClass, srcDiv],
      );

      if (sourceRes.rows.length === 0) {
        throw new HttpError(
          400,
          `No timetable slots found in ${srcClass}${srcDiv ? ` (${srcDiv})` : ''} to copy.`,
        );
      }

      if (input.replaceExisting) {
        await client.query(
          `DELETE FROM timetable_entries
           WHERE academic_year = $1
             AND branch_id = $2
             AND LOWER(TRIM(class_name)) = LOWER(TRIM($3))
             AND LOWER(TRIM(division_name)) = LOWER(TRIM($4))`,
          [activeSession, input.branchId, tgtClass, tgtDiv],
        );
      }

      const [srcShift, tgtShift] = await Promise.all([
        resolveClassShiftWindow(client, input.branchId, srcClass, srcDiv),
        resolveClassShiftWindow(client, input.branchId, tgtClass, tgtDiv),
      ]);
      const shiftDeltaMins =
        srcShift && tgtShift ? tgtShift.startMinutes - srcShift.startMinutes : 0;

      let createdCount = 0;
      let skippedCount = 0;
      let unassignedTeacherCount = 0;

      for (let i = 0; i < sourceRes.rows.length; i += 1) {
        const src = sourceRes.rows[i];
        const shiftedStart =
          shiftDeltaMins !== 0
            ? minsToTime24(time24ToMins(src.start_time) + shiftDeltaMins)
            : src.start_time;
        const shiftedEnd =
          shiftDeltaMins !== 0
            ? minsToTime24(time24ToMins(src.end_time) + shiftDeltaMins)
            : src.end_time;

        if (
          tgtShift &&
          (shiftedStart < tgtShift.startTime ||
            shiftedEnd > tgtShift.endTime ||
            shiftedEnd <= shiftedStart)
        ) {
          skippedCount += 1;
          continue;
        }

        const overlapsClass = await hasClassOverlap(client, {
          academicYear: activeSession,
          branchId: input.branchId,
          className: tgtClass,
          divisionName: tgtDiv,
          dayOfWeek: src.day_of_week,
          startTime: shiftedStart,
          endTime: shiftedEnd,
        });
        if (overlapsClass) {
          skippedCount += 1;
          continue;
        }

        let staffId = src.staff_id;
        let teacherName = src.teacher_name;
        if (staffId && src.entry_type === 'Period') {
          const busy = await hasTeacherOverlap(client, {
            academicYear: activeSession,
            staffId,
            dayOfWeek: src.day_of_week,
            startTime: shiftedStart,
            endTime: shiftedEnd,
          });
          if (busy) {
            staffId = null;
            teacherName = '';
            unassignedTeacherCount += 1;
          }
        }

        const newId = sanitizeId(
          `tt-${Date.now()}-cc-${i}-${crypto.randomBytes(2).toString('hex')}`,
        );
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
            tgtClass,
            tgtDiv,
            src.day_of_week,
            shiftedStart,
            shiftedEnd,
            src.entry_type,
            src.subject_id,
            src.subject_name,
            staffId,
            teacherName,
            src.room_number,
            src.notes,
            activeSession,
          ],
        );
        createdCount += 1;
      }

      const fullList = await listEntriesForActor(client, actor, activeSession);
      const auditLog = await auditRepository.append(
        {
          action: 'Time Table Copied From Class',
          module: 'Time Table',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: input.branchId,
          details: `Copied schedule from ${srcClass}${srcDiv ? ` ${srcDiv}` : ''} to ${tgtClass}${tgtDiv ? ` ${tgtDiv}` : ''} (${createdCount} created${unassignedTeacherCount > 0 ? `, ${unassignedTeacherCount} teacher conflicts left unassigned` : ''}).`,
        },
        client,
      );

      return {entries: fullList, createdCount, skippedCount, unassignedTeacherCount, auditLog};
    });
  },

  async clearSlots(input: z.infer<typeof clearTimetableSchema>, actor: ActorContext) {
    await ensureTimetableTable();
    const className = clampStr(input.className, 32);
    const divisionName = clampStr(input.divisionName || '', 32);

    return withTransaction(async (client) => {
      const activeSession = await getActiveAcademicSessionName(client, actor);
      const delRes = input.dayOfWeek
        ? await client.query(
            `DELETE FROM timetable_entries
             WHERE academic_year = $1
               AND branch_id = $2
               AND LOWER(TRIM(class_name)) = LOWER(TRIM($3))
               AND LOWER(TRIM(division_name)) = LOWER(TRIM($4))
               AND day_of_week = $5`,
            [activeSession, input.branchId, className, divisionName, input.dayOfWeek],
          )
        : await client.query(
            `DELETE FROM timetable_entries
             WHERE academic_year = $1
               AND branch_id = $2
               AND LOWER(TRIM(class_name)) = LOWER(TRIM($3))
               AND LOWER(TRIM(division_name)) = LOWER(TRIM($4))`,
            [activeSession, input.branchId, className, divisionName],
          );

      const deletedCount = delRes.rowCount ?? 0;
      const fullList = await listEntriesForActor(client, actor, activeSession);
      const auditLog = await auditRepository.append(
        {
          action: 'Time Table Cleared',
          module: 'Time Table',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: input.branchId,
          details: `Cleared ${deletedCount} slot${deletedCount === 1 ? '' : 's'} for ${className}${divisionName ? ` ${divisionName}` : ''}${input.dayOfWeek ? ` on ${input.dayOfWeek}` : ' (entire week)'}.`,
        },
        client,
      );

      return {entries: fullList, deletedCount, auditLog};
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
