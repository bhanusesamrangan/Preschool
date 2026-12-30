import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {getActiveAcademicSessionName} from '../../db/sessionPartitions.js';
import {HttpError} from '../../middleware/requireRole.js';
import {ActorContext} from '../../shared/types.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {auditRepository} from '../audit/audit.repository.js';
import {ensureInventorySizeTables, loadItemSizesMap} from './inventorySizes.helper.js';
import {buildStoreAuditPdfBuffer, StoreAuditPdfData} from './storeAuditPdf.js';

export const createStoreAuditSchema = z.object({
  branchId: z.string().trim().min(1, 'Select Main Store or a branch').max(64),
  auditDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Audit date must be YYYY-MM-DD')
    .optional(),
  summaryNote: z.string().max(600).optional().default(''),
  items: z
    .array(
      z.object({
        inventoryItemId: z.string().trim().min(1),
        sizeLabel: z.string().trim().max(40).optional().default(''),
        physicalQty: z.number().int().min(0, 'Physical count cannot be negative').max(1_000_000),
        remark: z.string().max(240).optional().default(''),
      }),
    )
    .min(1, 'At least one store item must be included in the audit.'),
});

export const updateStoreAuditSchema = z.object({
  auditDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Audit date must be YYYY-MM-DD')
    .optional(),
  summaryNote: z.string().max(600).optional(),
  items: z
    .array(
      z.object({
        inventoryItemId: z.string().trim().min(1),
        sizeLabel: z.string().trim().max(40).optional().default(''),
        physicalQty: z.number().int().min(0, 'Physical count cannot be negative').max(1_000_000),
        remark: z.string().max(240).optional().default(''),
      }),
    )
    .min(1, 'At least one store item must be included in the audit.'),
});

export const reviewStoreAuditSchema = z.object({
  note: z.string().max(400).optional().default(''),
});

let schemaEnsured = false;
export async function ensureStoreAuditSchema() {
  if (schemaEnsured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS store_audits (
      id VARCHAR(64) PRIMARY KEY,
      owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
      audit_no VARCHAR(48) NOT NULL UNIQUE,
      scope_type VARCHAR(24) NOT NULL CHECK (scope_type IN ('COMMON', 'BRANCH')),
      branch_id VARCHAR(64),
      branch_name VARCHAR(120) NOT NULL DEFAULT 'Main Store',
      academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
      audit_date VARCHAR(10) NOT NULL,
      status VARCHAR(24) NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted', 'Reviewed')),
      total_items INTEGER NOT NULL DEFAULT 0,
      matched_items INTEGER NOT NULL DEFAULT 0,
      shortage_items INTEGER NOT NULL DEFAULT 0,
      excess_items INTEGER NOT NULL DEFAULT 0,
      total_system_qty INTEGER NOT NULL DEFAULT 0,
      total_physical_qty INTEGER NOT NULL DEFAULT 0,
      total_variance_qty INTEGER NOT NULL DEFAULT 0,
      total_variance_value INTEGER NOT NULL DEFAULT 0,
      summary_note TEXT NOT NULL DEFAULT '',
      submitted_by VARCHAR(120) NOT NULL,
      submitted_by_role VARCHAR(64) NOT NULL DEFAULT '',
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      reviewed_by VARCHAR(120) NOT NULL DEFAULT '',
      reviewed_by_note TEXT NOT NULL DEFAULT '',
      reviewed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS store_audit_items (
      id VARCHAR(64) PRIMARY KEY,
      audit_id VARCHAR(64) NOT NULL REFERENCES store_audits(id) ON DELETE CASCADE,
      inventory_item_id VARCHAR(64) NOT NULL,
      item_name VARCHAR(120) NOT NULL,
      category VARCHAR(48) NOT NULL DEFAULT '',
      size_label VARCHAR(40) NOT NULL DEFAULT '',
      unit_price INTEGER NOT NULL DEFAULT 0,
      system_qty INTEGER NOT NULL DEFAULT 0,
      physical_qty INTEGER NOT NULL DEFAULT 0,
      variance_qty INTEGER NOT NULL DEFAULT 0,
      variance_value INTEGER NOT NULL DEFAULT 0,
      remark TEXT NOT NULL DEFAULT ''
    );

    ALTER TABLE store_audit_items ADD COLUMN IF NOT EXISTS size_label VARCHAR(40) NOT NULL DEFAULT '';

    ALTER TABLE store_audits ADD COLUMN IF NOT EXISTS updated_by VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE store_audits ADD COLUMN IF NOT EXISTS updated_by_role VARCHAR(64) NOT NULL DEFAULT '';
    ALTER TABLE store_audits ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

    CREATE INDEX IF NOT EXISTS idx_store_audits_submitted_at
      ON store_audits(submitted_at DESC);
    CREATE INDEX IF NOT EXISTS idx_store_audits_branch_submitted
      ON store_audits(branch_id, submitted_at DESC);
    CREATE INDEX IF NOT EXISTS idx_store_audit_items_audit_id
      ON store_audit_items(audit_id);
  `);
  schemaEnsured = true;
}

const AUDIT_SELECT = `
  id,
  owner_id AS "ownerId",
  audit_no AS "auditNo",
  scope_type AS "scopeType",
  CASE WHEN scope_type = 'COMMON' OR branch_id IS NULL THEN 'COMMON' ELSE branch_id END AS "branchId",
  branch_name AS "branchName",
  academic_year AS "academicYear",
  audit_date AS "auditDate",
  status,
  total_items AS "totalItems",
  matched_items AS "matchedItems",
  shortage_items AS "shortageItems",
  excess_items AS "excessItems",
  total_system_qty AS "totalSystemQty",
  total_physical_qty AS "totalPhysicalQty",
  total_variance_qty AS "totalVarianceQty",
  total_variance_value AS "totalVarianceValue",
  summary_note AS "summaryNote",
  submitted_by AS "submittedBy",
  submitted_by_role AS "submittedByRole",
  submitted_at AS "submittedAt",
  COALESCE(updated_by, '') AS "updatedBy",
  COALESCE(updated_by_role, '') AS "updatedByRole",
  updated_at AS "updatedAt",
  reviewed_by AS "reviewedBy",
  reviewed_by_note AS "reviewedByNote",
  reviewed_at AS "reviewedAt",
  created_at AS "createdAt"
`;

const AUDIT_ITEM_SELECT = `
  id,
  audit_id AS "auditId",
  inventory_item_id AS "inventoryItemId",
  item_name AS "itemName",
  category,
  COALESCE(size_label, '') AS "sizeLabel",
  unit_price AS "unitPrice",
  system_qty AS "systemQty",
  physical_qty AS "physicalQty",
  variance_qty AS "varianceQty",
  variance_value AS "varianceValue",
  remark
`;

function todayIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface StoreAuditItemDto {
  id: string;
  auditId: string;
  inventoryItemId: string;
  itemName: string;
  category: string;
  sizeLabel: string;
  unitPrice: number;
  systemQty: number;
  physicalQty: number;
  varianceQty: number;
  varianceValue: number;
  remark: string;
}

export interface StoreAuditDto {
  id: string;
  ownerId: string;
  auditNo: string;
  scopeType: 'COMMON' | 'BRANCH';
  branchId: string;
  branchName: string;
  academicYear: string;
  auditDate: string;
  status: 'Submitted' | 'Reviewed';
  totalItems: number;
  matchedItems: number;
  shortageItems: number;
  excessItems: number;
  totalSystemQty: number;
  totalPhysicalQty: number;
  totalVarianceQty: number;
  totalVarianceValue: number;
  summaryNote: string;
  submittedBy: string;
  submittedByRole: string;
  submittedAt: string;
  updatedBy: string;
  updatedByRole: string;
  updatedAt: string | null;
  reviewedBy: string;
  reviewedByNote: string;
  reviewedAt: string | null;
  createdAt: string;
  items: StoreAuditItemDto[];
}

function normalizeAuditDates(row: Omit<StoreAuditDto, 'items'>): Omit<StoreAuditDto, 'items'> {
  return {
    ...row,
    submittedAt: new Date(row.submittedAt).toISOString(),
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : null,
    reviewedAt: row.reviewedAt ? new Date(row.reviewedAt).toISOString() : null,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

function assertBranchScopeForRead(audit: {scopeType: string; branchId: string}, actor: ActorContext) {
  if (actor.role === 'branch_head') {
    if (audit.scopeType === 'COMMON' || audit.branchId !== actor.assignedBranchId) {
      throw new HttpError(403, 'Branch Head can only view store audits for their assigned branch.');
    }
  }
}

export const storeAuditService = {
  async listAudits(actor: ActorContext, branchFilter?: string): Promise<StoreAuditDto[]> {
    await ensureStoreAuditSchema();
    const params: unknown[] = [];
    const clauses: string[] = [];

    if (actor.role === 'branch_head') {
      params.push(actor.assignedBranchId);
      clauses.push(`scope_type = 'BRANCH' AND branch_id = $${params.length}`);
    } else if (branchFilter && branchFilter !== 'ALL') {
      if (branchFilter === 'COMMON') {
        clauses.push(`scope_type = 'COMMON'`);
      } else {
        params.push(branchFilter);
        clauses.push(`scope_type = 'BRANCH' AND branch_id = $${params.length}`);
      }
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const auditRes = await pool.query<Omit<StoreAuditDto, 'items'>>(
      `SELECT ${AUDIT_SELECT} FROM store_audits ${where} ORDER BY submitted_at DESC, created_at DESC LIMIT 200`,
      params,
    );
    if (auditRes.rows.length === 0) return [];

    const ids = auditRes.rows.map((r) => r.id);
    const itemsRes = await pool.query<StoreAuditItemDto>(
      `SELECT ${AUDIT_ITEM_SELECT} FROM store_audit_items WHERE audit_id = ANY($1::text[]) ORDER BY item_name ASC`,
      [ids],
    );

    const byAudit = new Map<string, StoreAuditItemDto[]>();
    for (const item of itemsRes.rows) {
      const list = byAudit.get(item.auditId) || [];
      list.push(item);
      byAudit.set(item.auditId, list);
    }

    return auditRes.rows.map((r) => ({
      ...normalizeAuditDates(r),
      items: byAudit.get(r.id) || [],
    }));
  },

  async getAuditById(id: string, actor: ActorContext): Promise<StoreAuditDto> {
    await ensureStoreAuditSchema();
    const auditRes = await pool.query<Omit<StoreAuditDto, 'items'>>(
      `SELECT ${AUDIT_SELECT} FROM store_audits WHERE id = $1`,
      [id],
    );
    const row = auditRes.rows[0];
    if (!row) throw new HttpError(404, 'Store audit report not found.');
    assertBranchScopeForRead(row, actor);

    const itemsRes = await pool.query<StoreAuditItemDto>(
      `SELECT ${AUDIT_ITEM_SELECT} FROM store_audit_items WHERE audit_id = $1 ORDER BY item_name ASC`,
      [id],
    );

    return {
      ...normalizeAuditDates(row),
      items: itemsRes.rows,
    };
  },

  async createAudit(
    input: z.infer<typeof createStoreAuditSchema>,
    actor: ActorContext,
  ): Promise<{audit: StoreAuditDto; auditLog: unknown}> {
    if (actor.role === 'owner') {
      throw new HttpError(403, 'Owner has view/review access to store audit reports.');
    }
    await ensureStoreAuditSchema();

    const isCommon = input.branchId === 'COMMON';
    if (actor.role === 'branch_head') {
      if (isCommon || input.branchId !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head can only submit store audits for their assigned branch.');
      }
    }

    return withTransaction(async (client) => {
      let branchName = 'Main Store';
      let branchIdValue: string | null = null;
      if (!isCommon) {
        const brRes = await client.query<{id: string; name: string}>(
          'SELECT id, name FROM branches WHERE id = $1',
          [input.branchId],
        );
        if (!brRes.rows[0]) {
          throw new HttpError(404, 'Selected branch not found.');
        }
        branchIdValue = brRes.rows[0].id;
        branchName = brRes.rows[0].name;
      }

      const academicYear =
        actor.requestedAcademicYear || (await getActiveAcademicSessionName(client)) || '2026-27';

      await ensureInventorySizeTables();
      const invRes = await client.query<{
        id: string;
        item_name: string;
        category: string;
        stock_qty: number;
        unit_price: number;
        has_sizes: boolean;
        branch_id: string | null;
        is_common: boolean;
      }>(
        `SELECT id, item_name, category, stock_qty, COALESCE(unit_price, 0) AS unit_price, COALESCE(has_sizes, FALSE) AS has_sizes, branch_id, COALESCE(is_common, FALSE) AS is_common
         FROM inventory_items
         WHERE ${isCommon ? '(COALESCE(is_common, FALSE) = TRUE OR branch_id IS NULL)' : '(COALESCE(is_common, FALSE) = FALSE AND branch_id = $1)'}
         ORDER BY item_name ASC`,
        isCommon ? [] : [branchIdValue],
      );

      if (invRes.rows.length === 0) {
        throw new HttpError(400, `No store items exist in ${branchName} to audit.`);
      }

      const sizesMap = await loadItemSizesMap(
        client,
        invRes.rows.map((r) => r.id),
      );
      const invMap = new Map(invRes.rows.map((r) => [r.id, r]));
      const seen = new Set<string>();
      const preparedItems: Array<{
        id: string;
        inventoryItemId: string;
        itemName: string;
        category: string;
        sizeLabel: string;
        unitPrice: number;
        systemQty: number;
        physicalQty: number;
        varianceQty: number;
        varianceValue: number;
        remark: string;
      }> = [];

      let matchedItems = 0;
      let shortageItems = 0;
      let excessItems = 0;
      let totalSystemQty = 0;
      let totalPhysicalQty = 0;
      let totalVarianceValue = 0;

      for (const entry of input.items) {
        const dbItem = invMap.get(entry.inventoryItemId);
        if (!dbItem) {
          throw new HttpError(400, 'One or more selected items do not belong to this store location.');
        }
        const rawSize = clampStr((entry.sizeLabel || '').trim(), 40);
        const key = `${dbItem.id}::${rawSize.toLowerCase()}`;
        if (seen.has(key)) continue;

        const itemSizes = sizesMap.get(dbItem.id) || [];
        let systemQty = Number(dbItem.stock_qty) || 0;
        let canonicalSize = '';
        if (dbItem.has_sizes && itemSizes.length > 0) {
          const matchedSz = itemSizes.find(
            (s) => s.sizeLabel.trim().toLowerCase() === rawSize.toLowerCase(),
          );
          if (!matchedSz) {
            throw new HttpError(
              400,
              `Invalid size "${rawSize}" for "${dbItem.item_name}".`,
            );
          }
          systemQty = Number(matchedSz.stockQty) || 0;
          canonicalSize = matchedSz.sizeLabel;
        }
        seen.add(key);

        const physicalQty = Number(entry.physicalQty) || 0;
        const unitPrice = Number(dbItem.unit_price) || 0;
        const varianceQty = physicalQty - systemQty;
        const varianceValue = varianceQty * unitPrice;

        if (varianceQty === 0) matchedItems += 1;
        else if (varianceQty < 0) shortageItems += 1;
        else excessItems += 1;

        totalSystemQty += systemQty;
        totalPhysicalQty += physicalQty;
        totalVarianceValue += varianceValue;

        preparedItems.push({
          id: sanitizeId(`aud-item-${Date.now()}-${Math.floor(Math.random() * 100000)}`),
          inventoryItemId: dbItem.id,
          itemName: dbItem.item_name,
          category: dbItem.category || 'General',
          sizeLabel: canonicalSize,
          unitPrice,
          systemQty,
          physicalQty,
          varianceQty,
          varianceValue,
          remark: clampStr(entry.remark || '', 240),
        });
      }

      if (preparedItems.length === 0) {
        throw new HttpError(400, 'No valid store items found for this audit.');
      }

      const auditDate = input.auditDate || todayIsoDate();
      const dateCompact = auditDate.replace(/-/g, '');
      const countRes = await client.query<{cnt: string}>(
        `SELECT COUNT(*)::text AS cnt FROM store_audits WHERE audit_no LIKE $1`,
        [`AUD-${dateCompact}-%`],
      );
      const seq = String((Number(countRes.rows[0]?.cnt || 0) || 0) + 1).padStart(3, '0');
      const randomSuffix = Math.floor(Math.random() * 90 + 10);
      const auditNo = `AUD-${dateCompact}-${seq}${Number(seq) > 99 ? randomSuffix : ''}`;
      const auditId = sanitizeId(`aud-${Date.now()}-${Math.floor(Math.random() * 10000)}`);
      const totalVarianceQty = totalPhysicalQty - totalSystemQty;

      const insertAuditRes = await client.query<Omit<StoreAuditDto, 'items'>>(
        `INSERT INTO store_audits (
          id, audit_no, scope_type, branch_id, branch_name, academic_year, audit_date, status,
          total_items, matched_items, shortage_items, excess_items,
          total_system_qty, total_physical_qty, total_variance_qty, total_variance_value,
          summary_note, submitted_by, submitted_by_role
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, 'Submitted',
          $8, $9, $10, $11,
          $12, $13, $14, $15,
          $16, $17, $18
        )
        RETURNING ${AUDIT_SELECT}`,
        [
          auditId,
          auditNo,
          isCommon ? 'COMMON' : 'BRANCH',
          branchIdValue,
          branchName,
          academicYear,
          auditDate,
          preparedItems.length,
          matchedItems,
          shortageItems,
          excessItems,
          totalSystemQty,
          totalPhysicalQty,
          totalVarianceQty,
          totalVarianceValue,
          clampStr(input.summaryNote || '', 600),
          actor.name,
          actor.roleLabel,
        ],
      );

      for (const line of preparedItems) {
        await client.query(
          `INSERT INTO store_audit_items (
            id, audit_id, inventory_item_id, item_name, category, size_label, unit_price,
            system_qty, physical_qty, variance_qty, variance_value, remark
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [
            line.id,
            auditId,
            line.inventoryItemId,
            line.itemName,
            line.category,
            line.sizeLabel,
            line.unitPrice,
            line.systemQty,
            line.physicalQty,
            line.varianceQty,
            line.varianceValue,
            line.remark,
          ],
        );
      }

      const row = insertAuditRes.rows[0];
      const audit: StoreAuditDto = {
        ...normalizeAuditDates(row),
        items: preparedItems.map((line) => ({...line, auditId})),
      };

      const auditLog = await auditRepository.append(
        {
          action: 'Store Stock Audit Submitted',
          module: 'Operations',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: branchIdValue || 'ALL',
          details: `Submitted store audit ${auditNo} for ${branchName}: ${preparedItems.length} items (${matchedItems} matched, ${shortageItems} short, ${excessItems} excess, net diff ${totalVarianceQty > 0 ? `+${totalVarianceQty}` : totalVarianceQty} pcs).`,
        },
        client,
      );

      return {audit, auditLog};
    });
  },

  async updateAudit(
    id: string,
    input: z.infer<typeof updateStoreAuditSchema>,
    actor: ActorContext,
  ): Promise<{audit: StoreAuditDto; auditLog: unknown}> {
    if (actor.role === 'owner') {
      throw new HttpError(403, 'Owner has view/review access to store audit reports.');
    }
    await ensureStoreAuditSchema();

    return withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        audit_no: string;
        scope_type: 'COMMON' | 'BRANCH';
        branch_id: string | null;
        branch_name: string;
        status: string;
        audit_date: string;
        summary_note: string;
      }>(
        `SELECT id, audit_no, scope_type, branch_id, branch_name, status, audit_date, summary_note
         FROM store_audits
         WHERE id = $1
         FOR UPDATE`,
        [id],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new HttpError(404, 'Store audit report not found.');
      }

      if (actor.role === 'branch_head') {
        if (existing.scope_type === 'COMMON' || existing.branch_id !== actor.assignedBranchId) {
          throw new HttpError(
            403,
            'Branch Head can only edit store audits for their assigned branch.',
          );
        }
      }

      if (existing.status !== 'Submitted') {
        throw new HttpError(
          400,
          'This audit report has already been reviewed by the Owner and can no longer be edited.',
        );
      }

      // Preserve the original snapshot system_qty & unit_price from store_audit_items
      const existingItemsRes = await client.query<{
        id: string;
        inventory_item_id: string;
        item_name: string;
        category: string;
        size_label: string;
        unit_price: number;
        system_qty: number;
        physical_qty: number;
        remark: string;
      }>(
        `SELECT id, inventory_item_id, item_name, category, COALESCE(size_label, '') AS size_label, unit_price, system_qty, physical_qty, remark
         FROM store_audit_items
         WHERE audit_id = $1
         ORDER BY item_name ASC, size_label ASC`,
        [id],
      );
      const inputMap = new Map(
        input.items.map((it) => [
          `${it.inventoryItemId}::${(it.sizeLabel || '').trim().toLowerCase()}`,
          it,
        ]),
      );

      let matchedItems = 0;
      let shortageItems = 0;
      let excessItems = 0;
      let totalSystemQty = 0;
      let totalPhysicalQty = 0;
      let totalVarianceValue = 0;

      for (const dbLine of existingItemsRes.rows) {
        const key = `${dbLine.inventory_item_id}::${(dbLine.size_label || '').trim().toLowerCase()}`;
        const override = inputMap.get(key);
        const systemQty = Number(dbLine.system_qty) || 0;
        const unitPrice = Number(dbLine.unit_price) || 0;
        const physicalQty = override ? Number(override.physicalQty) : Number(dbLine.physical_qty);
        const remark = override ? clampStr(override.remark || '', 240) : dbLine.remark;
        const varianceQty = physicalQty - systemQty;
        const varianceValue = varianceQty * unitPrice;

        if (varianceQty === 0) matchedItems += 1;
        else if (varianceQty < 0) shortageItems += 1;
        else excessItems += 1;

        totalSystemQty += systemQty;
        totalPhysicalQty += physicalQty;
        totalVarianceValue += varianceValue;

        if (override) {
          await client.query(
            `UPDATE store_audit_items
             SET physical_qty = $1,
                 variance_qty = $2,
                 variance_value = $3,
                 remark = $4
             WHERE id = $5`,
            [physicalQty, varianceQty, varianceValue, remark, dbLine.id],
          );
        }
      }

      const nextAuditDate = input.auditDate || existing.audit_date;
      const nextSummaryNote =
        input.summaryNote !== undefined
          ? clampStr(input.summaryNote, 600)
          : existing.summary_note;
      const totalVarianceQty = totalPhysicalQty - totalSystemQty;

      const updatedAuditRes = await client.query<Omit<StoreAuditDto, 'items'>>(
        `UPDATE store_audits
         SET audit_date = $1,
             summary_note = $2,
             matched_items = $3,
             shortage_items = $4,
             excess_items = $5,
             total_system_qty = $6,
             total_physical_qty = $7,
             total_variance_qty = $8,
             total_variance_value = $9,
             updated_by = $10,
             updated_by_role = $11,
             updated_at = NOW()
         WHERE id = $12
         RETURNING ${AUDIT_SELECT}`,
        [
          nextAuditDate,
          nextSummaryNote,
          matchedItems,
          shortageItems,
          excessItems,
          totalSystemQty,
          totalPhysicalQty,
          totalVarianceQty,
          totalVarianceValue,
          actor.name,
          actor.roleLabel,
          id,
        ],
      );

      const refreshedItemsRes = await client.query<StoreAuditItemDto>(
        `SELECT ${AUDIT_ITEM_SELECT} FROM store_audit_items WHERE audit_id = $1 ORDER BY item_name ASC`,
        [id],
      );

      const audit: StoreAuditDto = {
        ...normalizeAuditDates(updatedAuditRes.rows[0]),
        items: refreshedItemsRes.rows,
      };

      const auditLog = await auditRepository.append(
        {
          action: 'Store Stock Audit Updated',
          module: 'Operations',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: existing.branch_id || 'ALL',
          details: `Updated store audit ${existing.audit_no} (${existing.branch_name}): ${matchedItems} matched, ${shortageItems} short, ${excessItems} excess, net diff ${totalVarianceQty > 0 ? `+${totalVarianceQty}` : totalVarianceQty} pcs.`,
        },
        client,
      );

      return {audit, auditLog};
    });
  },

  async reviewAudit(
    id: string,
    input: z.infer<typeof reviewStoreAuditSchema>,
    actor: ActorContext,
  ): Promise<{audit: StoreAuditDto; auditLog: unknown}> {
    if (actor.role !== 'owner') {
      throw new HttpError(403, 'Only Owner can mark a store audit report as reviewed.');
    }
    await ensureStoreAuditSchema();

    return withTransaction(async (client) => {
      const existing = await client.query<{id: string; audit_no: string; branch_id: string | null; branch_name: string}>(
        'SELECT id, audit_no, branch_id, branch_name FROM store_audits WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (!existing.rows[0]) {
        throw new HttpError(404, 'Store audit report not found.');
      }

      const updated = await client.query<Omit<StoreAuditDto, 'items'>>(
        `UPDATE store_audits
         SET status = 'Reviewed',
             reviewed_by = $1,
             reviewed_by_note = $2,
             reviewed_at = NOW()
         WHERE id = $3
         RETURNING ${AUDIT_SELECT}`,
        [actor.name, clampStr(input.note || '', 400), id],
      );

      const itemsRes = await client.query<StoreAuditItemDto>(
        `SELECT ${AUDIT_ITEM_SELECT} FROM store_audit_items WHERE audit_id = $1 ORDER BY item_name ASC`,
        [id],
      );

      const row = updated.rows[0];
      const audit: StoreAuditDto = {
        ...normalizeAuditDates(row),
        items: itemsRes.rows,
      };

      const auditLog = await auditRepository.append(
        {
          action: 'Store Stock Audit Reviewed',
          module: 'Operations',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: existing.rows[0].branch_id || 'ALL',
          details: `Owner marked store audit ${existing.rows[0].audit_no} (${existing.rows[0].branch_name}) as Reviewed.${input.note ? ` Note: ${input.note.trim()}` : ''}`,
        },
        client,
      );

      return {audit, auditLog};
    });
  },

  async buildAuditPdf(id: string, actor: ActorContext): Promise<{filename: string; buffer: Buffer}> {
    const audit = await this.getAuditById(id, actor);
    const pdfData: StoreAuditPdfData = {
      auditNo: audit.auditNo,
      scopeType: audit.scopeType,
      branchName: audit.branchName,
      academicYear: audit.academicYear,
      auditDate: audit.auditDate,
      status: audit.status,
      totalItems: audit.totalItems,
      matchedItems: audit.matchedItems,
      shortageItems: audit.shortageItems,
      excessItems: audit.excessItems,
      totalSystemQty: audit.totalSystemQty,
      totalPhysicalQty: audit.totalPhysicalQty,
      totalVarianceQty: audit.totalVarianceQty,
      totalVarianceValue: audit.totalVarianceValue,
      summaryNote: audit.summaryNote,
      submittedBy: audit.submittedBy,
      submittedByRole: audit.submittedByRole,
      submittedAt: audit.submittedAt,
      updatedBy: audit.updatedBy,
      updatedByRole: audit.updatedByRole,
      updatedAt: audit.updatedAt,
      reviewedBy: audit.reviewedBy,
      reviewedByNote: audit.reviewedByNote,
      reviewedAt: audit.reviewedAt,
      items: audit.items.map((it) => ({
        itemName: it.sizeLabel ? `${it.itemName} [Size: ${it.sizeLabel}]` : it.itemName,
        category: it.category,
        unitPrice: it.unitPrice,
        systemQty: it.systemQty,
        physicalQty: it.physicalQty,
        varianceQty: it.varianceQty,
        varianceValue: it.varianceValue,
        remark: it.remark,
      })),
    };
    const buffer = buildStoreAuditPdfBuffer(pdfData);
    const safeAuditNo = audit.auditNo.replace(/[^a-zA-Z0-9_-]/g, '_');
    return {
      filename: `Store_Audit_${safeAuditNo}.pdf`,
      buffer,
    };
  },
};
