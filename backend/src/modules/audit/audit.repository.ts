import {PoolClient} from 'pg';
import {pool} from '../../config/db.js';
import {clampStr, nowTimestamp, sanitizeId} from '../../shared/utils.js';

export interface AuditLogRow {
  id: string;
  ownerId: string;
  action: string;
  module: string;
  actorName: string;
  actorRole: string;
  branchId: string | null;
  branchName: string;
  details: string;
  timestamp: string;
}

export const auditRepository = {
  async list(branchId?: string): Promise<AuditLogRow[]> {
    const query =
      branchId && branchId !== 'ALL'
        ? `SELECT id, owner_id AS "ownerId", action, module, actor_name AS "actorName", actor_role AS "actorRole", branch_id AS "branchId", branch_name AS "branchName", details, timestamp
           FROM audit_logs
           WHERE branch_id = $1 OR branch_id = 'ALL'
           ORDER BY created_at DESC, timestamp DESC`
        : `SELECT id, owner_id AS "ownerId", action, module, actor_name AS "actorName", actor_role AS "actorRole", branch_id AS "branchId", branch_name AS "branchName", details, timestamp
           FROM audit_logs
           ORDER BY created_at DESC, timestamp DESC`;
    const params = branchId && branchId !== 'ALL' ? [branchId] : [];
    const res = await pool.query<AuditLogRow>(query, params);
    return res.rows;
  },

  async append(
    params: {
      action: string;
      module: string;
      actorName: string;
      actorRole: string;
      branchId: string;
      details: string;
    },
    client?: PoolClient,
  ): Promise<AuditLogRow> {
    const runner = client ?? pool;
    const id = sanitizeId(`aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
    let branchName = 'All Branches';
    if (params.branchId && params.branchId !== 'ALL') {
      const br = await runner.query<{name: string}>('SELECT name FROM branches WHERE id = $1', [
        params.branchId,
      ]);
      branchName = br.rows[0]?.name || 'Main Branch';
    }
    const timestamp = nowTimestamp();
    const res = await runner.query<AuditLogRow>(
      `INSERT INTO audit_logs (id, owner_id, action, module, actor_name, actor_role, branch_id, branch_name, details, timestamp)
       VALUES ($1, 'demo-owner', $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, owner_id AS "ownerId", action, module, actor_name AS "actorName", actor_role AS "actorRole", branch_id AS "branchId", branch_name AS "branchName", details, timestamp`,
      [
        id,
        clampStr(params.action, 80),
        clampStr(params.module, 48),
        clampStr(params.actorName, 80),
        clampStr(params.actorRole, 48),
        params.branchId || 'ALL',
        clampStr(branchName, 80),
        clampStr(params.details, 400),
        timestamp,
      ],
    );
    return res.rows[0];
  },
};
