import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {auditRepository} from '../audit/audit.repository.js';
import {ActorContext} from '../../shared/types.js';
import {HttpError} from '../../middleware/requireRole.js';

export const createBranchSchema = z.object({
  name: z.string().min(2).max(100),
  code: z.string().min(2).max(16),
  address: z.string().min(2).max(240),
  phone: z.string().min(5).max(24),
  receiptPrefix: z.string().min(2).max(16),
  academicYear: z.string().min(4).max(20).default('2026-27'),
  status: z.enum(['Active', 'Inactive']).default('Active'),
  daycareAvailable: z.boolean().default(true),
});

export const createDivisionSchema = z.object({
  branchId: z.string().min(1),
  className: z.string().min(1, 'Class name is required').max(32),
  divisionName: z.string().max(32).optional().default(''),
  shift: z.string().min(3).max(80),
  capacity: z.number().int().min(1).max(200).optional().default(20),
  teacherName: z.string().max(80).optional().default(''),
  roomNumber: z.string().max(32).optional().default(''),
});

export const branchesRepository = {
  async listBranches() {
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", name, code, address, phone, receipt_prefix AS "receiptPrefix", academic_year AS "academicYear", status, daycare_available AS "daycareAvailable"
       FROM branches ORDER BY created_at ASC`,
    );
    return res.rows;
  },

  async listDivisions(branchId?: string) {
    const hasFilter = branchId && branchId !== 'ALL';
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", shift, capacity, teacher_name AS "teacherName", room_number AS "roomNumber"
       FROM class_divisions ${hasFilter ? 'WHERE branch_id = $1' : ''} ORDER BY created_at ASC`,
      hasFilter ? [branchId] : [],
    );
    return res.rows;
  },
};

export const branchesService = {
  async createBranch(input: z.infer<typeof createBranchSchema>, actor: ActorContext) {
    const id = sanitizeId(`br-${Date.now()}`);
    const code = clampStr(input.code.toUpperCase().replace(/[^A-Z0-9-]/g, ''), 16);
    const receiptPrefix = clampStr(
      input.receiptPrefix.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
      16,
    );
    return withTransaction(async (client) => {
      const res = await client.query(
        `INSERT INTO branches (id, owner_id, name, code, address, phone, receipt_prefix, academic_year, status, daycare_available)
         VALUES ($1, 'demo-owner', $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id, owner_id AS "ownerId", name, code, address, phone, receipt_prefix AS "receiptPrefix", academic_year AS "academicYear", status, daycare_available AS "daycareAvailable"`,
        [
          id,
          clampStr(input.name, 100),
          code,
          clampStr(input.address, 240),
          clampStr(input.phone, 24),
          receiptPrefix,
          clampStr(input.academicYear, 20),
          input.status,
          input.daycareAvailable,
        ],
      );
      const branch = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Branch Created',
          module: 'Branches',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: id,
          details: `Created branch ${branch.name} (${branch.code}) · Daycare ${branch.daycareAvailable ? 'Available' : 'Not Available'}.`,
        },
        client,
      );
      return {branch, auditLog};
    });
  },

  async updateBranch(
    branchId: string,
    input: z.infer<typeof createBranchSchema>,
    actor: ActorContext,
  ) {
    const code = clampStr(input.code.toUpperCase().replace(/[^A-Z0-9-]/g, ''), 16);
    const receiptPrefix = clampStr(
      input.receiptPrefix.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
      16,
    );
    return withTransaction(async (client) => {
      const existing = await client.query('SELECT id FROM branches WHERE id = $1', [branchId]);
      if (!existing.rows[0]) {
        throw new HttpError(404, 'Branch not found');
      }
      const res = await client.query(
        `UPDATE branches
         SET name = $1,
             code = $2,
             address = $3,
             phone = $4,
             receipt_prefix = $5,
             academic_year = $6,
             status = $7,
             daycare_available = $8
         WHERE id = $9
         RETURNING id, owner_id AS "ownerId", name, code, address, phone, receipt_prefix AS "receiptPrefix", academic_year AS "academicYear", status, daycare_available AS "daycareAvailable"`,
        [
          clampStr(input.name, 100),
          code,
          clampStr(input.address, 240),
          clampStr(input.phone, 24),
          receiptPrefix,
          clampStr(input.academicYear, 20),
          input.status,
          input.daycareAvailable,
          branchId,
        ],
      );
      const branch = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Branch Updated',
          module: 'Branches',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId,
          details: `Updated branch ${branch.name} (${branch.code}) · Daycare ${branch.daycareAvailable ? 'Available' : 'Not Available'}.`,
        },
        client,
      );
      return {branch, auditLog};
    });
  },

  async toggleBranchStatus(branchId: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const current = await client.query<{id: string; name: string; status: string}>(
        'SELECT id, name, status FROM branches WHERE id = $1',
        [branchId],
      );
      if (!current.rows[0]) {
        throw new HttpError(404, 'Branch not found');
      }
      const nextStatus = current.rows[0].status === 'Active' ? 'Inactive' : 'Active';
      const res = await client.query(
        `UPDATE branches SET status = $1 WHERE id = $2
         RETURNING id, owner_id AS "ownerId", name, code, address, phone, receipt_prefix AS "receiptPrefix", academic_year AS "academicYear", status, daycare_available AS "daycareAvailable"`,
        [nextStatus, branchId],
      );
      const auditLog = await auditRepository.append(
        {
          action: 'Branch Status Changed',
          module: 'Branches',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId,
          details: `${current.rows[0].name} marked ${nextStatus}.`,
        },
        client,
      );
      return {branch: res.rows[0], auditLog};
    });
  },

  async toggleBranchDaycare(branchId: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const current = await client.query<{
        id: string;
        name: string;
        daycare_available: boolean;
      }>('SELECT id, name, daycare_available FROM branches WHERE id = $1', [branchId]);
      if (!current.rows[0]) {
        throw new HttpError(404, 'Branch not found');
      }
      const nextDaycare = !current.rows[0].daycare_available;
      const res = await client.query(
        `UPDATE branches SET daycare_available = $1 WHERE id = $2
         RETURNING id, owner_id AS "ownerId", name, code, address, phone, receipt_prefix AS "receiptPrefix", academic_year AS "academicYear", status, daycare_available AS "daycareAvailable"`,
        [nextDaycare, branchId],
      );
      const auditLog = await auditRepository.append(
        {
          action: 'Branch Daycare Updated',
          module: 'Branches',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId,
          details: `${current.rows[0].name} Daycare set to ${nextDaycare ? 'Available' : 'Not Available'}.`,
        },
        client,
      );
      return {branch: res.rows[0], auditLog};
    });
  },

  async createDivision(input: z.infer<typeof createDivisionSchema>, actor: ActorContext) {
    const id = sanitizeId(`div-${Date.now()}`);
    return withTransaction(async (client) => {
      const className = clampStr(input.className, 32);
      const divisionName = clampStr(input.divisionName || '', 32);
      const teacherName = clampStr(input.teacherName || '', 80);
      const roomNumber = clampStr(input.roomNumber || '', 32);
      const res = await client.query(
        `INSERT INTO class_divisions (id, owner_id, branch_id, class_name, division_name, shift, capacity, teacher_name, room_number)
         VALUES ($1, 'demo-owner', $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, owner_id AS "ownerId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", shift, capacity, teacher_name AS "teacherName", room_number AS "roomNumber"`,
        [
          id,
          input.branchId,
          className,
          divisionName,
          clampStr(input.shift, 80),
          input.capacity,
          teacherName,
          roomNumber,
        ],
      );
      const division = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Class Configured',
          module: 'Branches',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: division.branchId,
          details: `Added ${division.className}${division.divisionName ? ` — ${division.divisionName}` : ''} (${division.shift}).`,
        },
        client,
      );
      return {division, auditLog};
    });
  },

  async updateDivision(
    id: string,
    input: z.infer<typeof createDivisionSchema>,
    actor: ActorContext,
  ) {
    return withTransaction(async (client) => {
      const existing = await client.query<{id: string}>(
        'SELECT id FROM class_divisions WHERE id = $1',
        [id],
      );
      if (!existing.rows[0]) {
        throw new HttpError(404, 'Class not found');
      }

      const className = clampStr(input.className, 32);
      const divisionName = clampStr(input.divisionName || '', 32);
      const res = await client.query(
        `UPDATE class_divisions
         SET branch_id = $1,
             class_name = $2,
             division_name = $3,
             shift = $4
         WHERE id = $5
         RETURNING id, owner_id AS "ownerId", branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", shift, capacity, teacher_name AS "teacherName", room_number AS "roomNumber"`,
        [input.branchId, className, divisionName, clampStr(input.shift, 80), id],
      );
      const division = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Class Updated',
          module: 'Branches',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: division.branchId,
          details: `Updated ${division.className}${division.divisionName ? ` — ${division.divisionName}` : ''} (${division.shift}).`,
        },
        client,
      );
      return {division, auditLog};
    });
  },

  async deleteBranch(id: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const cntRes = await client.query<{cnt: string}>('SELECT COUNT(*)::text AS cnt FROM branches');
      if (Number(cntRes.rows[0]?.cnt || 0) <= 1) {
        throw new HttpError(400, 'At least one school branch must remain.');
      }
      const existing = await client.query<{id: string; name: string; code: string}>(
        'SELECT id, name, code FROM branches WHERE id = $1',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Branch not found');
      await client.query('DELETE FROM branches WHERE id = $1', [id]);
      const auditLog = await auditRepository.append(
        {
          action: 'Branch Deleted',
          module: 'Branches',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Deleted branch ${target.name} (${target.code}).`,
        },
        client,
      );
      return {id: target.id, auditLog};
    });
  },

  async deleteDivision(id: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{id: string; branch_id: string; class_name: string; division_name: string}>(
        'SELECT id, branch_id, class_name, division_name FROM class_divisions WHERE id = $1',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Class not found');
      await client.query('DELETE FROM class_divisions WHERE id = $1', [id]);
      const auditLog = await auditRepository.append(
        {
          action: 'Class Deleted',
          module: 'Branches',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: target.branch_id,
          details: `Deleted class ${target.class_name}${target.division_name ? ` — ${target.division_name}` : ''}.`,
        },
        client,
      );
      return {id: target.id, auditLog};
    });
  },
};
