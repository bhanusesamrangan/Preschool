import {z} from 'zod';
import {PoolClient} from 'pg';
import {pool, withTransaction} from '../../config/db.js';
import {
  dropPartitionsForSession,
  ensurePartitionsForSession,
  renamePartitionsForSession,
} from '../../db/sessionPartitions.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {auditRepository} from '../audit/audit.repository.js';
import {HttpError} from '../../middleware/requireRole.js';

export const createSessionSchema = z.object({
  name: z.string().min(4).max(32),
  startDate: z.string().min(4).max(24),
  endDate: z.string().min(4).max(24),
  isActive: z.boolean().default(true),
  carryForwardPrerequisites: z.boolean().default(true),
  sourceSessionId: z.string().max(64).optional(),
});

const SESSION_RETURNING_COLS = `id, owner_id AS "ownerId", name, start_date AS "startDate", end_date AS "endDate", is_active AS "isActive", COALESCE(carried_from_session, '') AS "carriedFromSession", COALESCE(prerequisites_summary, '{}'::jsonb) AS "prerequisitesSummary"`;

let sessionColumnsEnsured = false;

async function ensureSessionColumns(runner: Pick<PoolClient, 'query'> = pool): Promise<void> {
  if (sessionColumnsEnsured) return;
  await runner.query(`
    ALTER TABLE academic_sessions ADD COLUMN IF NOT EXISTS carried_from_session VARCHAR(32) NOT NULL DEFAULT '';
    ALTER TABLE academic_sessions ADD COLUMN IF NOT EXISTS prerequisites_summary JSONB NOT NULL DEFAULT '{}'::jsonb;
    ALTER TABLE students ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32) NOT NULL DEFAULT '';
    ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32) NOT NULL DEFAULT '';
    ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32) NOT NULL DEFAULT '';
  `);
  sessionColumnsEnsured = true;
}

async function backfillUnstampedStudentSessionRecords(
  client: PoolClient,
  fallbackSessionName: string,
): Promise<number> {
  const stuRes = await client.query(
    `UPDATE students s
     SET academic_year = COALESCE(NULLIF(TRIM(b.academic_year), ''), $1)
     FROM branches b
     WHERE b.id = s.branch_id
       AND COALESCE(TRIM(s.academic_year), '') = ''`,
    [fallbackSessionName],
  );
  await client.query(
    `UPDATE fee_transactions ft
     SET academic_year = COALESCE(NULLIF(TRIM(s.academic_year), ''), NULLIF(TRIM(b.academic_year), ''), $1)
     FROM students s
     LEFT JOIN branches b ON b.id = s.branch_id
     WHERE s.id = ft.student_id
       AND COALESCE(TRIM(ft.academic_year), '') = ''`,
    [fallbackSessionName],
  );
  await client.query(
    `UPDATE attendance_records ar
     SET academic_year = COALESCE(NULLIF(TRIM(s.academic_year), ''), NULLIF(TRIM(b.academic_year), ''), $1)
     FROM students s
     LEFT JOIN branches b ON b.id = s.branch_id
     WHERE s.id = ar.student_id
       AND COALESCE(TRIM(ar.academic_year), '') = ''`,
    [fallbackSessionName],
  );
  return stuRes.rowCount ?? 0;
}

async function collectPrerequisiteCounts(client: PoolClient) {
  const [brRes, clsRes, divRes, subRes, headRes, fsRes, docRes, stfRes, invRes] = await Promise.all([
    client.query<{cnt: string}>('SELECT COUNT(*)::text AS cnt FROM branches'),
    client.query<{cnt: string}>('SELECT COUNT(DISTINCT (branch_id, LOWER(TRIM(class_name))))::text AS cnt FROM class_divisions'),
    client.query<{cnt: string}>('SELECT COUNT(*)::text AS cnt FROM class_divisions'),
    client.query<{cnt: string}>('SELECT COUNT(*)::text AS cnt FROM class_subjects'),
    client.query<{cnt: string}>('SELECT COUNT(*)::text AS cnt FROM fee_heads WHERE is_active = TRUE'),
    client.query<{cnt: string}>('SELECT COUNT(*)::text AS cnt FROM fee_structures'),
    client.query<{cnt: string}>('SELECT COUNT(*)::text AS cnt FROM student_document_requirements WHERE is_active = TRUE'),
    client.query<{cnt: string}>('SELECT COUNT(*)::text AS cnt FROM staff_members'),
    client.query<{cnt: string}>('SELECT COUNT(*)::text AS cnt FROM inventory_items'),
  ]);
  return {
    branches: Number(brRes.rows[0]?.cnt || 0),
    classes: Number(clsRes.rows[0]?.cnt || 0),
    divisions: Number(divRes.rows[0]?.cnt || 0),
    subjects: Number(subRes.rows[0]?.cnt || 0),
    feeHeads: Number(headRes.rows[0]?.cnt || 0),
    feeStructures: Number(fsRes.rows[0]?.cnt || 0),
    documentRequirements: Number(docRes.rows[0]?.cnt || 0),
    staff: Number(stfRes.rows[0]?.cnt || 0),
    inventory: Number(invRes.rows[0]?.cnt || 0),
    studentsExcluded: true,
    partitionedTables: 16,
  };
}

export const sessionsRepository = {
  async list() {
    await ensureSessionColumns();
    const res = await pool.query(
      `SELECT ${SESSION_RETURNING_COLS}
       FROM academic_sessions
       ORDER BY start_date DESC, created_at DESC`,
    );
    return res.rows;
  },
};

export const sessionsService = {
  async create(input: z.infer<typeof createSessionSchema>, actor: ActorContext) {
    const id = sanitizeId(`ses-${Date.now()}`);
    const cleanName = clampStr(input.name, 32);
    const shouldCarryForward = input.carryForwardPrerequisites !== false;

    return withTransaction(async (client) => {
      await ensureSessionColumns(client);

      const dup = await client.query('SELECT id FROM academic_sessions WHERE LOWER(name) = LOWER($1)', [
        cleanName,
      ]);
      if (dup.rows[0]) {
        throw new HttpError(409, `Academic session "${cleanName}" already exists.`);
      }

      const sourceRes = input.sourceSessionId?.trim()
        ? await client.query<{name: string}>(
            'SELECT name FROM academic_sessions WHERE id = $1 LIMIT 1',
            [input.sourceSessionId.trim()],
          )
        : await client.query<{name: string}>(
            `SELECT name FROM academic_sessions
             ORDER BY is_active DESC, start_date DESC, created_at DESC
             LIMIT 1`,
          );
      const sourceSessionName = sourceRes.rows[0]?.name || '2026-27';

      // Preserve existing student, receipt, and attendance history strictly under their prior session
      // before linking carried-forward branches to the newly created session.
      const preservedStudentsCount = await backfillUnstampedStudentSessionRecords(
        client,
        sourceSessionName,
      );

      const prerequisitesSummary = shouldCarryForward
        ? await collectPrerequisiteCounts(client)
        : null;

      if (input.isActive) {
        await client.query('UPDATE academic_sessions SET is_active = FALSE');
      }

      const res = await client.query(
        `INSERT INTO academic_sessions (id, owner_id, name, start_date, end_date, is_active, carried_from_session, prerequisites_summary)
         VALUES ($1, 'demo-owner', $2, $3, $4, $5, $6, $7::jsonb)
         RETURNING ${SESSION_RETURNING_COLS}`,
        [
          id,
          cleanName,
          clampStr(input.startDate, 24),
          clampStr(input.endDate, 24),
          input.isActive,
          shouldCarryForward ? sourceSessionName : '',
          JSON.stringify(prerequisitesSummary || {}),
        ],
      );
      const session = res.rows[0];
      const createdPartitions = await ensurePartitionsForSession(client, cleanName);

      let updatedBranchesCount = 0;
      if (shouldCarryForward && input.isActive) {
        const branchUpdateRes = await client.query(
          'UPDATE branches SET academic_year = $1',
          [cleanName],
        );
        updatedBranchesCount = branchUpdateRes.rowCount ?? 0;
      }

      const auditDetails = shouldCarryForward && prerequisitesSummary
        ? `Created academic session ${session.name} (${session.startDate} to ${session.endDate})${session.isActive ? ' as active session' : ''} with ${createdPartitions.length} dedicated DB list partitions. Carried forward setup from ${sourceSessionName}: ${prerequisitesSummary.branches} branches, ${prerequisitesSummary.classes} classes, ${prerequisitesSummary.divisions} divisions, ${prerequisitesSummary.feeHeads} fee heads, ${prerequisitesSummary.feeStructures} fee rates, ${prerequisitesSummary.documentRequirements} required documents, ${prerequisitesSummary.staff} staff members, and ${prerequisitesSummary.inventory} inventory items (all student, daycare & academic records start blank in new partitions; ${preservedStudentsCount} prior-session student rows retained).`
        : `Created academic session ${session.name} (${session.startDate} to ${session.endDate})${session.isActive ? ' as active session' : ''} with ${createdPartitions.length} dedicated DB partitions.`;

      const auditLog = await auditRepository.append(
        {
          action: 'Academic Session Created',
          module: 'Academic Sessions',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: auditDetails,
        },
        client,
      );

      return {
        session,
        createdPartitionsCount: createdPartitions.length,
        updatedBranchesCount,
        preservedStudentsCount,
        auditLog,
      };
    });
  },

  async update(id: string, input: z.infer<typeof createSessionSchema>, actor: ActorContext) {
    const cleanName = clampStr(input.name, 32);

    return withTransaction(async (client) => {
      await ensureSessionColumns(client);
      const existingRes = await client.query<{id: string; name: string}>(
        'SELECT id, name FROM academic_sessions WHERE id = $1',
        [id],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new HttpError(404, 'Academic session not found.');
      }

      const dup = await client.query(
        'SELECT id FROM academic_sessions WHERE LOWER(name) = LOWER($1) AND id <> $2',
        [cleanName, id],
      );
      if (dup.rows[0]) {
        throw new HttpError(409, `Academic session "${cleanName}" already exists.`);
      }

      if (input.isActive) {
        await client.query('UPDATE academic_sessions SET is_active = FALSE WHERE id <> $1', [id]);
      }

      const res = await client.query(
        `UPDATE academic_sessions
         SET name = $1,
             start_date = $2,
             end_date = $3,
             is_active = $4
         WHERE id = $5
         RETURNING ${SESSION_RETURNING_COLS}`,
        [cleanName, clampStr(input.startDate, 24), clampStr(input.endDate, 24), input.isActive, id],
      );
      const session = res.rows[0];

      if (existing.name !== cleanName) {
        await renamePartitionsForSession(client, existing.name, cleanName);
        await client.query('UPDATE branches SET academic_year = $1 WHERE academic_year = $2', [
          cleanName,
          existing.name,
        ]);
      }

      const auditLog = await auditRepository.append(
        {
          action: 'Academic Session Updated',
          module: 'Academic Sessions',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Updated academic session ${session.name} (${session.startDate} to ${session.endDate}).`,
        },
        client,
      );

      return {session, auditLog};
    });
  },

  async activate(id: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      await ensureSessionColumns(client);
      const existing = await client.query<{id: string; name: string; carried_from_session: string}>(
        'SELECT id, name, COALESCE(carried_from_session, \'\') AS carried_from_session FROM academic_sessions WHERE id = $1',
        [id],
      );
      const target = existing.rows[0];
      if (!target) {
        throw new HttpError(404, 'Academic session not found.');
      }

      const prevActiveRes = await client.query<{name: string}>(
        'SELECT name FROM academic_sessions WHERE is_active = TRUE LIMIT 1',
      );
      const fallbackPrevName = prevActiveRes.rows[0]?.name || '2026-27';
      await backfillUnstampedStudentSessionRecords(client, fallbackPrevName);

      await client.query('UPDATE academic_sessions SET is_active = FALSE');
      const res = await client.query(
        `UPDATE academic_sessions SET is_active = TRUE WHERE id = $1
         RETURNING ${SESSION_RETURNING_COLS}`,
        [id],
      );
      const session = res.rows[0];

      await ensurePartitionsForSession(client, session.name);

      // Align branches with the newly activated session while preserving student history in prior sessions
      await client.query('UPDATE branches SET academic_year = $1', [session.name]);

      const auditLog = await auditRepository.append(
        {
          action: 'Active Academic Session Changed',
          module: 'Academic Sessions',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Set ${session.name} as the active school academic session and linked school setup prerequisites.`,
        },
        client,
      );

      return {session, auditLog};
    });
  },

  async remove(id: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{id: string; name: string; is_active: boolean}>(
        'SELECT id, name, is_active FROM academic_sessions WHERE id = $1',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Academic session not found.');
      await client.query('DELETE FROM academic_sessions WHERE id = $1', [id]);
      await dropPartitionsForSession(client, target.name);

      let promotedSessionId: string | null = null;
      if (target.is_active) {
        const nextRes = await client.query<{id: string; name: string}>(
          'SELECT id, name FROM academic_sessions ORDER BY start_date DESC, created_at DESC LIMIT 1',
        );
        if (nextRes.rows[0]) {
          promotedSessionId = nextRes.rows[0].id;
          await client.query('UPDATE academic_sessions SET is_active = TRUE WHERE id = $1', [
            promotedSessionId,
          ]);
          await client.query('UPDATE branches SET academic_year = $1', [nextRes.rows[0].name]);
        }
      }

      const auditLog = await auditRepository.append(
        {
          action: 'Academic Session Deleted',
          module: 'Academic Sessions',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Deleted academic session ${target.name}.`,
        },
        client,
      );
      return {id: target.id, promotedSessionId, auditLog};
    });
  },
};
