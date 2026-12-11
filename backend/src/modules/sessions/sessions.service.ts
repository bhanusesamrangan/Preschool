import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {auditRepository} from '../audit/audit.repository.js';
import {HttpError} from '../../middleware/requireRole.js';

export const createSessionSchema = z.object({
  name: z.string().min(4).max(32),
  startDate: z.string().min(4).max(24),
  endDate: z.string().min(4).max(24),
  isActive: z.boolean().default(true),
});

export const sessionsRepository = {
  async list() {
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", name, start_date AS "startDate", end_date AS "endDate", is_active AS "isActive"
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

    return withTransaction(async (client) => {
      const dup = await client.query('SELECT id FROM academic_sessions WHERE LOWER(name) = LOWER($1)', [
        cleanName,
      ]);
      if (dup.rows[0]) {
        throw new HttpError(409, `Academic session "${cleanName}" already exists.`);
      }

      if (input.isActive) {
        await client.query('UPDATE academic_sessions SET is_active = FALSE');
      }

      const res = await client.query(
        `INSERT INTO academic_sessions (id, owner_id, name, start_date, end_date, is_active)
         VALUES ($1, 'demo-owner', $2, $3, $4, $5)
         RETURNING id, owner_id AS "ownerId", name, start_date AS "startDate", end_date AS "endDate", is_active AS "isActive"`,
        [id, cleanName, clampStr(input.startDate, 24), clampStr(input.endDate, 24), input.isActive],
      );
      const session = res.rows[0];

      const auditLog = await auditRepository.append(
        {
          action: 'Academic Session Created',
          module: 'Academic Sessions',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Created academic session ${session.name} (${session.startDate} to ${session.endDate})${session.isActive ? ' as active session' : ''}.`,
        },
        client,
      );

      return {session, auditLog};
    });
  },

  async update(id: string, input: z.infer<typeof createSessionSchema>, actor: ActorContext) {
    const cleanName = clampStr(input.name, 32);

    return withTransaction(async (client) => {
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
         RETURNING id, owner_id AS "ownerId", name, start_date AS "startDate", end_date AS "endDate", is_active AS "isActive"`,
        [cleanName, clampStr(input.startDate, 24), clampStr(input.endDate, 24), input.isActive, id],
      );
      const session = res.rows[0];

      if (existing.name !== cleanName) {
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
      const existing = await client.query<{id: string; name: string}>(
        'SELECT id, name FROM academic_sessions WHERE id = $1',
        [id],
      );
      if (!existing.rows[0]) {
        throw new HttpError(404, 'Academic session not found.');
      }

      await client.query('UPDATE academic_sessions SET is_active = FALSE');
      const res = await client.query(
        `UPDATE academic_sessions SET is_active = TRUE WHERE id = $1
         RETURNING id, owner_id AS "ownerId", name, start_date AS "startDate", end_date AS "endDate", is_active AS "isActive"`,
        [id],
      );
      const session = res.rows[0];

      const auditLog = await auditRepository.append(
        {
          action: 'Active Academic Session Changed',
          module: 'Academic Sessions',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Set ${session.name} as the active school academic session.`,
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

      let promotedSessionId: string | null = null;
      if (target.is_active) {
        const nextRes = await client.query<{id: string}>(
          'SELECT id FROM academic_sessions ORDER BY start_date DESC, created_at DESC LIMIT 1',
        );
        if (nextRes.rows[0]) {
          promotedSessionId = nextRes.rows[0].id;
          await client.query('UPDATE academic_sessions SET is_active = TRUE WHERE id = $1', [
            promotedSessionId,
          ]);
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
