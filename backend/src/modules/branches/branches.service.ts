import crypto from 'crypto';
import {PoolClient} from 'pg';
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

export const createSubjectSchema = z.object({
  branchId: z.string().trim().max(64).optional().nullable(),
  className: z.string().trim().max(32).optional().default('All Classes'),
  name: z.string().trim().min(1, 'Subject name is required').max(80),
  code: z.string().trim().max(24).optional().default(''),
  assignedBranches: z.array(z.string().trim().min(1).max(64)).max(50).optional().default([]),
  assignedClasses: z.array(z.string().trim().min(1).max(32)).max(50).optional().default([]),
});

export const assignSubjectClassesSchema = z.object({
  assignedBranches: z.array(z.string().trim().min(1).max(64)).max(50).optional(),
  assignedClasses: z.array(z.string().trim().min(1).max(32)).max(50).optional(),
});

function normalizeStringTags(raw: Array<string | null | undefined> | undefined | null, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = clampStr((item || '').trim(), maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 50) break;
  }
  return out;
}

function buildLetterOnlySubjectCode(subjectName: string, usedCodes: Set<string>): string {
  const tokens = subjectName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return 'SUB';

  const candidates: string[] = [];
  if (tokens.length === 1) {
    const word = tokens[0].replace(/[0-9]/g, '') || tokens[0];
    for (let len = 3; len <= word.length; len += 1) {
      candidates.push(word.slice(0, len));
    }
    if (word.length < 3) {
      candidates.unshift(word);
    }
  } else {
    candidates.push(tokens.map((w) => w[0]).join(''));
    for (let idx = 0; idx < tokens.length; idx += 1) {
      const expanded = tokens.map((w, i) => (i === idx ? w.slice(0, 2) : w[0])).join('');
      candidates.push(expanded);
    }
    candidates.push(tokens.map((w) => w.slice(0, 2)).join(''));
  }

  for (const cand of candidates) {
    const clean = cand.slice(0, 12);
    if (clean && !usedCodes.has(clean)) {
      return clean;
    }
  }

  const base = (candidates[0] || 'SUB').slice(0, 10);
  for (let ch = 65; ch <= 90; ch += 1) {
    const next = `${base}${String.fromCharCode(ch)}`;
    if (!usedCodes.has(next)) {
      return next;
    }
  }
  return base;
}

async function generateSubjectCode(
  runner: Pick<PoolClient, 'query'>,
  subjectName: string,
  excludeId?: string,
): Promise<string> {
  const existing = await runner.query<{id: string; code: string}>(
    `SELECT id, code FROM class_subjects`,
  );
  const used = new Set(
    existing.rows
      .filter((r) => !excludeId || r.id !== excludeId)
      .map((r) => (r.code || '').trim().toUpperCase())
      .filter(Boolean),
  );
  return buildLetterOnlySubjectCode(subjectName, used);
}

export const FIXED_ATTENDANCE_RADIUS_METERS = 50;

export const updateAttendanceGeolocationSchema = z
  .object({
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
  })
  .refine(
    (v) => (v.latitude === null && v.longitude === null) || (v.latitude !== null && v.longitude !== null),
    {message: 'Both latitude and longitude are required when setting geolocation.'},
  );

const BRANCH_RETURN_COLS = `id, owner_id AS "ownerId", name, code, address, phone, receipt_prefix AS "receiptPrefix", academic_year AS "academicYear", status, daycare_available AS "daycareAvailable", attendance_qr_token AS "attendanceQrToken", attendance_qr_generated_at AS "attendanceQrGeneratedAt", attendance_lat AS "attendanceLat", attendance_lng AS "attendanceLng", attendance_radius_meters AS "attendanceRadiusMeters", attendance_geo_updated_at AS "attendanceGeoUpdatedAt"`;

function generateBranchQrToken(branchCode: string): string {
  const cleanCode = (branchCode || 'BR').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'BR';
  return `sanskar-att-${cleanCode}-${crypto.randomBytes(6).toString('hex')}`;
}

let branchAttendanceColumnsEnsured = false;
async function ensureBranchAttendanceColumns(): Promise<void> {
  if (branchAttendanceColumnsEnsured) return;
  await pool.query(`
    ALTER TABLE branches ADD COLUMN IF NOT EXISTS attendance_qr_token VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE branches ADD COLUMN IF NOT EXISTS attendance_qr_generated_at TIMESTAMPTZ;
    ALTER TABLE branches ADD COLUMN IF NOT EXISTS attendance_lat DOUBLE PRECISION;
    ALTER TABLE branches ADD COLUMN IF NOT EXISTS attendance_lng DOUBLE PRECISION;
    ALTER TABLE branches ADD COLUMN IF NOT EXISTS attendance_radius_meters INTEGER NOT NULL DEFAULT 50;
    ALTER TABLE branches ADD COLUMN IF NOT EXISTS attendance_geo_updated_at TIMESTAMPTZ;
    ALTER TABLE branches ALTER COLUMN attendance_radius_meters SET DEFAULT 50;
    UPDATE branches SET attendance_radius_meters = 50 WHERE attendance_radius_meters IS DISTINCT FROM 50;
  `);
  const missingTokens = await pool.query<{id: string; code: string}>(
    `SELECT id, code FROM branches WHERE COALESCE(attendance_qr_token, '') = ''`,
  );
  for (const row of missingTokens.rows) {
    await pool.query(
      `UPDATE branches
       SET attendance_qr_token = $1,
           attendance_qr_generated_at = COALESCE(attendance_qr_generated_at, NOW()),
           attendance_radius_meters = ${FIXED_ATTENDANCE_RADIUS_METERS}
       WHERE id = $2 AND COALESCE(attendance_qr_token, '') = ''`,
      [generateBranchQrToken(row.code), row.id],
    );
  }
  branchAttendanceColumnsEnsured = true;
}

let classSubjectsTableEnsured = false;
async function ensureClassSubjectsTable(): Promise<void> {
  if (classSubjectsTableEnsured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS class_subjects (
      id VARCHAR(64) PRIMARY KEY,
      owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
      branch_id VARCHAR(64) REFERENCES branches(id) ON DELETE SET NULL,
      class_name VARCHAR(32) NOT NULL DEFAULT 'All Classes',
      name VARCHAR(80) NOT NULL,
      code VARCHAR(24) NOT NULL DEFAULT '',
      assigned_branches JSONB NOT NULL DEFAULT '[]'::jsonb,
      assigned_classes JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE class_subjects ALTER COLUMN branch_id DROP NOT NULL;
    ALTER TABLE class_subjects ADD COLUMN IF NOT EXISTS assigned_branches JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE class_subjects ADD COLUMN IF NOT EXISTS assigned_classes JSONB NOT NULL DEFAULT '[]'::jsonb;
    UPDATE class_subjects
    SET assigned_branches = jsonb_build_array(branch_id)
    WHERE jsonb_array_length(COALESCE(assigned_branches, '[]'::jsonb)) = 0
      AND COALESCE(branch_id, '') <> '';
    DROP INDEX IF EXISTS uq_class_subjects_branch_class_name;
    DROP INDEX IF EXISTS uq_class_subjects_branch_name;
  `);
  // Merge any duplicate names across legacy branch-scoped rows before creating global unique index
  const rows = await pool.query<{
    id: string;
    owner_id: string;
    name: string;
    assigned_branches: string[] | null;
    assigned_classes: string[] | null;
  }>(
    `SELECT id, owner_id, name, assigned_branches, assigned_classes
     FROM class_subjects ORDER BY created_at ASC, id ASC`,
  );
  const byName = new Map<string, (typeof rows.rows)[number]>();
  for (const r of rows.rows) {
    const key = `${r.owner_id}::${r.name.trim().toLowerCase()}`;
    const keeper = byName.get(key);
    if (!keeper) {
      byName.set(key, r);
      continue;
    }
    const mergedBranches = normalizeStringTags(
      [...(keeper.assigned_branches || []), ...(r.assigned_branches || [])],
      64,
    );
    const mergedClasses = normalizeStringTags(
      [...(keeper.assigned_classes || []), ...(r.assigned_classes || [])],
      32,
    );
    keeper.assigned_branches = mergedBranches;
    keeper.assigned_classes = mergedClasses;
    await pool.query(
      `UPDATE class_subjects SET assigned_branches = $1::jsonb, assigned_classes = $2::jsonb WHERE id = $3`,
      [JSON.stringify(mergedBranches), JSON.stringify(mergedClasses), keeper.id],
    );
    await pool.query('DELETE FROM class_subjects WHERE id = $1', [r.id]);
  }
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_class_subjects_owner_name
      ON class_subjects (owner_id, LOWER(TRIM(name)));
  `);
  classSubjectsTableEnsured = true;
}

export const branchesRepository = {
  async listBranches() {
    await ensureBranchAttendanceColumns();
    const res = await pool.query(
      `SELECT ${BRANCH_RETURN_COLS}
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

  async listSubjects(branchId?: string) {
    await ensureClassSubjectsTable();
    const hasFilter = branchId && branchId !== 'ALL';
    const res = await pool.query(
      `SELECT id,
              owner_id AS "ownerId",
              branch_id AS "branchId",
              class_name AS "className",
              name,
              code,
              COALESCE(assigned_branches, '[]'::jsonb) AS "assignedBranches",
              COALESCE(assigned_classes, '[]'::jsonb) AS "assignedClasses",
              created_at::text AS "createdAt"
       FROM class_subjects
       ${hasFilter ? `WHERE (COALESCE(assigned_branches, '[]'::jsonb) @> to_jsonb(ARRAY[$1]::text[]) OR branch_id = $1)` : ''}
       ORDER BY name ASC, created_at ASC`,
      hasFilter ? [branchId] : [],
    );
    return res.rows;
  },
};

export const branchesService = {
  async createBranch(input: z.infer<typeof createBranchSchema>, actor: ActorContext) {
    await ensureBranchAttendanceColumns();
    const id = sanitizeId(`br-${Date.now()}`);
    const code = clampStr(input.code.toUpperCase().replace(/[^A-Z0-9-]/g, ''), 16);
    const receiptPrefix = clampStr(
      input.receiptPrefix.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
      16,
    );
    const qrToken = generateBranchQrToken(code);
    return withTransaction(async (client) => {
      const res = await client.query(
        `INSERT INTO branches (id, owner_id, name, code, address, phone, receipt_prefix, academic_year, status, daycare_available, attendance_qr_token, attendance_qr_generated_at, attendance_radius_meters)
         VALUES ($1, 'demo-owner', $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), ${FIXED_ATTENDANCE_RADIUS_METERS})
         RETURNING ${BRANCH_RETURN_COLS}`,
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
          qrToken,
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
         RETURNING ${BRANCH_RETURN_COLS}`,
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
         RETURNING ${BRANCH_RETURN_COLS}`,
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
         RETURNING ${BRANCH_RETURN_COLS}`,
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

  async regenerateAttendanceQr(branchId: string, actor: ActorContext) {
    await ensureBranchAttendanceColumns();
    return withTransaction(async (client) => {
      const current = await client.query<{id: string; name: string; code: string}>(
        'SELECT id, name, code FROM branches WHERE id = $1',
        [branchId],
      );
      if (!current.rows[0]) {
        throw new HttpError(404, 'Branch not found');
      }
      const nextToken = generateBranchQrToken(current.rows[0].code);
      const res = await client.query(
        `UPDATE branches
         SET attendance_qr_token = $1,
             attendance_qr_generated_at = NOW()
         WHERE id = $2
         RETURNING ${BRANCH_RETURN_COLS}`,
        [nextToken, branchId],
      );
      const auditLog = await auditRepository.append(
        {
          action: 'Attendance QR Regenerated',
          module: 'Staff Attendance',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId,
          details: `Regenerated attendance QR code for ${current.rows[0].name} (${current.rows[0].code}).`,
        },
        client,
      );
      return {branch: res.rows[0], auditLog};
    });
  },

  async updateAttendanceGeolocation(
    branchId: string,
    input: z.infer<typeof updateAttendanceGeolocationSchema>,
    actor: ActorContext,
  ) {
    await ensureBranchAttendanceColumns();
    return withTransaction(async (client) => {
      const current = await client.query<{id: string; name: string; code: string}>(
        'SELECT id, name, code FROM branches WHERE id = $1',
        [branchId],
      );
      if (!current.rows[0]) {
        throw new HttpError(404, 'Branch not found');
      }
      const clearing = input.latitude === null || input.longitude === null;
      const res = await client.query(
        `UPDATE branches
         SET attendance_lat = $1,
             attendance_lng = $2,
             attendance_radius_meters = $3,
             attendance_geo_updated_at = NOW()
         WHERE id = $4
         RETURNING ${BRANCH_RETURN_COLS}`,
        [
          clearing ? null : input.latitude,
          clearing ? null : input.longitude,
          FIXED_ATTENDANCE_RADIUS_METERS,
          branchId,
        ],
      );
      const auditLog = await auditRepository.append(
        {
          action: clearing ? 'Attendance Geolocation Cleared' : 'Attendance Geolocation Updated',
          module: 'Staff Attendance',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId,
          details: clearing
            ? `Cleared campus attendance geolocation for ${current.rows[0].name}.`
            : `Set campus geolocation for ${current.rows[0].name} (${input.latitude?.toFixed(6)}, ${input.longitude?.toFixed(6)}).`,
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

  async createSubject(input: z.infer<typeof createSubjectSchema>, actor: ActorContext) {
    await ensureClassSubjectsTable();
    const id = sanitizeId(`sub-${Date.now()}`);
    const className = clampStr(input.className?.trim() || 'All Classes', 32);
    const name = clampStr(input.name, 80);
    const explicitCode = clampStr(input.code || '', 24).toUpperCase();
    const assignedBranches = normalizeStringTags(
      input.assignedBranches && input.assignedBranches.length > 0
        ? input.assignedBranches
        : input.branchId
          ? [input.branchId]
          : [],
      64,
    );
    const primaryBranchId = assignedBranches[0] || null;
    const assignedClasses = normalizeStringTags(input.assignedClasses, 32);
    return withTransaction(async (client) => {
      const dup = await client.query<{id: string}>(
        `SELECT id FROM class_subjects
         WHERE owner_id = 'demo-owner' AND LOWER(TRIM(name)) = LOWER(TRIM($1))`,
        [name],
      );
      if (dup.rows[0]) {
        throw new HttpError(409, `Subject "${name}" already exists.`);
      }
      const code = explicitCode || (await generateSubjectCode(client, name));
      const res = await client.query(
        `INSERT INTO class_subjects (id, owner_id, branch_id, class_name, name, code, assigned_branches, assigned_classes)
         VALUES ($1, 'demo-owner', $2, $3, $4, $5, $6::jsonb, $7::jsonb)
         RETURNING id, owner_id AS "ownerId", branch_id AS "branchId", class_name AS "className", name, code, COALESCE(assigned_branches, '[]'::jsonb) AS "assignedBranches", COALESCE(assigned_classes, '[]'::jsonb) AS "assignedClasses", created_at::text AS "createdAt"`,
        [
          id,
          primaryBranchId,
          className,
          name,
          code,
          JSON.stringify(assignedBranches),
          JSON.stringify(assignedClasses),
        ],
      );
      const subject = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Subject Added',
          module: 'Branches',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: primaryBranchId || 'ALL',
          details: `Added subject "${subject.name}"${subject.code ? ` (${subject.code})` : ''}${assignedBranches.length > 0 ? ` · Branches: ${assignedBranches.length}` : ''}${assignedClasses.length > 0 ? ` · Classes: ${assignedClasses.join(', ')}` : ''}.`,
        },
        client,
      );
      return {subject, auditLog};
    });
  },

  async updateSubject(
    id: string,
    input: z.infer<typeof createSubjectSchema>,
    actor: ActorContext,
  ) {
    await ensureClassSubjectsTable();
    const className = clampStr(input.className?.trim() || 'All Classes', 32);
    const name = clampStr(input.name, 80);
    const explicitCode = clampStr(input.code || '', 24).toUpperCase();
    const assignedBranches = normalizeStringTags(
      input.assignedBranches !== undefined
        ? input.assignedBranches
        : input.branchId
          ? [input.branchId]
          : [],
      64,
    );
    const primaryBranchId = assignedBranches[0] || null;
    const assignedClasses = normalizeStringTags(input.assignedClasses, 32);
    return withTransaction(async (client) => {
      const existing = await client.query<{id: string; code: string}>(
        'SELECT id, code FROM class_subjects WHERE id = $1',
        [id],
      );
      if (!existing.rows[0]) {
        throw new HttpError(404, 'Subject not found');
      }
      const dup = await client.query<{id: string}>(
        `SELECT id FROM class_subjects
         WHERE owner_id = 'demo-owner' AND LOWER(TRIM(name)) = LOWER(TRIM($1)) AND id <> $2`,
        [name, id],
      );
      if (dup.rows[0]) {
        throw new HttpError(409, `Subject "${name}" already exists.`);
      }
      const code =
        explicitCode ||
        existing.rows[0].code ||
        (await generateSubjectCode(client, name));
      const res = await client.query(
        `UPDATE class_subjects
         SET branch_id = $1, class_name = $2, name = $3, code = $4, assigned_branches = $5::jsonb, assigned_classes = $6::jsonb
         WHERE id = $7
         RETURNING id, owner_id AS "ownerId", branch_id AS "branchId", class_name AS "className", name, code, COALESCE(assigned_branches, '[]'::jsonb) AS "assignedBranches", COALESCE(assigned_classes, '[]'::jsonb) AS "assignedClasses", created_at::text AS "createdAt"`,
        [
          primaryBranchId,
          className,
          name,
          code,
          JSON.stringify(assignedBranches),
          JSON.stringify(assignedClasses),
          id,
        ],
      );
      const subject = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Subject Updated',
          module: 'Branches',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: primaryBranchId || 'ALL',
          details: `Updated subject "${subject.name}"${subject.code ? ` (${subject.code})` : ''}${assignedBranches.length > 0 ? ` · Branches: ${assignedBranches.length}` : ''}${assignedClasses.length > 0 ? ` · Classes: ${assignedClasses.join(', ')}` : ''}.`,
        },
        client,
      );
      return {subject, auditLog};
    });
  },

  async assignSubjectClasses(
    id: string,
    input: z.infer<typeof assignSubjectClassesSchema>,
    actor: ActorContext,
  ) {
    await ensureClassSubjectsTable();
    return withTransaction(async (client) => {
      const existing = await client.query<{
        id: string;
        branch_id: string | null;
        name: string;
        assigned_branches: string[] | null;
        assigned_classes: string[] | null;
      }>(
        'SELECT id, branch_id, name, assigned_branches, assigned_classes FROM class_subjects WHERE id = $1',
        [id],
      );
      const cur = existing.rows[0];
      if (!cur) {
        throw new HttpError(404, 'Subject not found');
      }
      const nextBranches =
        input.assignedBranches !== undefined
          ? normalizeStringTags(input.assignedBranches, 64)
          : normalizeStringTags(cur.assigned_branches, 64);
      const nextClasses =
        input.assignedClasses !== undefined
          ? normalizeStringTags(input.assignedClasses, 32)
          : normalizeStringTags(cur.assigned_classes, 32);
      const primaryBranchId = nextBranches[0] || null;

      const res = await client.query(
        `UPDATE class_subjects
         SET branch_id = $1, assigned_branches = $2::jsonb, assigned_classes = $3::jsonb
         WHERE id = $4
         RETURNING id, owner_id AS "ownerId", branch_id AS "branchId", class_name AS "className", name, code, COALESCE(assigned_branches, '[]'::jsonb) AS "assignedBranches", COALESCE(assigned_classes, '[]'::jsonb) AS "assignedClasses", created_at::text AS "createdAt"`,
        [primaryBranchId, JSON.stringify(nextBranches), JSON.stringify(nextClasses), id],
      );
      const subject = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Subject Assignments Updated',
          module: 'Branches',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: primaryBranchId || 'ALL',
          details: `Tagged "${subject.name}" to ${nextBranches.length} branch(es) and ${nextClasses.length > 0 ? `class(es): ${nextClasses.join(', ')}` : 'no classes yet'}.`,
        },
        client,
      );
      return {subject, auditLog};
    });
  },

  async deleteSubject(id: string, actor: ActorContext) {
    await ensureClassSubjectsTable();
    return withTransaction(async (client) => {
      const existing = await client.query<{id: string; branch_id: string | null; class_name: string; name: string}>(
        'SELECT id, branch_id, class_name, name FROM class_subjects WHERE id = $1',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Subject not found');
      await client.query('DELETE FROM class_subjects WHERE id = $1', [id]);
      const auditLog = await auditRepository.append(
        {
          action: 'Subject Deleted',
          module: 'Branches',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: target.branch_id || 'ALL',
          details: `Deleted subject "${target.name}".`,
        },
        client,
      );
      return {id: target.id, auditLog};
    });
  },
};
