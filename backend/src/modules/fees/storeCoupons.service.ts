import crypto from 'crypto';
import {PoolClient} from 'pg';
import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {HttpError} from '../../middleware/requireRole.js';
import {ActorContext} from '../../shared/types.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {auditRepository} from '../audit/audit.repository.js';
import {
  getActiveAcademicSessionName,
  resolveParentStudentIdsForSession,
} from '../../db/sessionPartitions.js';
import {
  computeHeadDiscountRupees,
  FeeHeadDiscountRule,
  findStructureForBranchClass,
  getActiveHeadIds,
} from './feeStructureSync.js';
import {
  attachInventorySizes,
  ensureInventorySizeTables,
  upsertItemSizeDelta,
} from '../operations/inventorySizes.helper.js';

export const purchaseStoreItemsSchema = z.object({
  items: z
    .array(
      z.object({
        feeHeadId: z.string().trim().min(1, 'Invalid store item'),
        quantity: z.number().int().min(1, 'Quantity must be at least 1').max(20, 'Maximum 20 units per item'),
      }),
    )
    .min(1, 'Select at least one store item to purchase.'),
  paymentMode: z
    .enum(['UPI', 'Card', 'Net Banking', 'Cash on Delivery'])
    .optional()
    .default('UPI'),
});

export const redeemStoreCouponSchema = z.object({
  qrPayload: z.string().trim().min(3, 'Enter or scan a valid coupon code').max(200),
  branchId: z.string().trim().max(64).optional(),
  sizeLabel: z.string().trim().max(40).optional().default(''),
  note: z.string().trim().max(300).optional().default(''),
  cashCollected: z.boolean().optional().default(false),
});

export const requestCouponFeeTransferSchema = z.object({
  reason: z.string().trim().max(300).optional().default(''),
});

export const decideCouponFeeTransferSchema = z
  .object({
    decision: z.enum(['Approved', 'Rejected']),
    reviewNote: z.string().trim().max(300).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.decision === 'Rejected' && !val.reviewNote.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reviewNote'],
        message: 'Please provide a reason for rejecting this request.',
      });
    }
  });

let schemaEnsured = false;
let inventoryMapped = false;

export async function ensureStoreCouponSchema(runner?: Pick<PoolClient, 'query'>): Promise<void> {
  const q = runner ?? pool;
  if (!schemaEnsured) {
    await q.query(`
      ALTER TABLE fee_heads ADD COLUMN IF NOT EXISTS is_store_coupon BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE fee_heads ADD COLUMN IF NOT EXISTS qty_per_student INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS head_allocations JSONB NOT NULL DEFAULT '{}'::jsonb;
      ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS tx_type VARCHAR(32) NOT NULL DEFAULT 'payment';
      ALTER TABLE inventory_items ALTER COLUMN branch_id DROP NOT NULL;
      ALTER TABLE inventory_items DROP CONSTRAINT IF EXISTS inventory_items_branch_id_fkey;
      ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS is_common BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS fee_head_id VARCHAR(64);
      ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS can_scan_store_qr BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE inventory_student_issues ADD COLUMN IF NOT EXISTS coupon_id VARCHAR(64);
      ALTER TABLE inventory_student_issues ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(40) NOT NULL DEFAULT '';
      ALTER TABLE inventory_student_issues ADD COLUMN IF NOT EXISTS receipt_no VARCHAR(64) NOT NULL DEFAULT '';

      CREATE TABLE IF NOT EXISTS store_coupons (
        id VARCHAR(64) PRIMARY KEY,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        coupon_code VARCHAR(40) NOT NULL UNIQUE,
        qr_token VARCHAR(120) NOT NULL UNIQUE,
        student_id VARCHAR(64) NOT NULL,
        student_name VARCHAR(120) NOT NULL,
        student_admission_no VARCHAR(48) NOT NULL DEFAULT '',
        class_name VARCHAR(40) NOT NULL DEFAULT '',
        division_name VARCHAR(40) NOT NULL DEFAULT '',
        branch_id VARCHAR(64) NOT NULL,
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        fee_head_id VARCHAR(64) NOT NULL,
        fee_head_name VARCHAR(100) NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
        paid_amount INTEGER NOT NULL DEFAULT 0,
        source VARCHAR(32) NOT NULL DEFAULT 'fee_head',
        transaction_id VARCHAR(64),
        receipt_no VARCHAR(64) NOT NULL DEFAULT '',
        status VARCHAR(32) NOT NULL DEFAULT 'Active'
          CHECK (status IN ('Active', 'Collected', 'Transferred to Fee', 'Cancelled')),
        delivered_branch_id VARCHAR(64),
        delivered_item_id VARCHAR(64),
        delivered_by VARCHAR(100) NOT NULL DEFAULT '',
        delivered_by_role VARCHAR(48) NOT NULL DEFAULT '',
        delivered_note TEXT NOT NULL DEFAULT '',
        collected_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE store_coupons ADD COLUMN IF NOT EXISTS source VARCHAR(32) NOT NULL DEFAULT 'fee_head';
      ALTER TABLE store_coupons ADD COLUMN IF NOT EXISTS payment_mode VARCHAR(32) NOT NULL DEFAULT 'Fee Head';
      ALTER TABLE store_coupons ADD COLUMN IF NOT EXISTS payment_status VARCHAR(32) NOT NULL DEFAULT 'Paid';
      ALTER TABLE store_coupons ADD COLUMN IF NOT EXISTS cash_due_amount INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE store_coupons ADD COLUMN IF NOT EXISTS cash_collected_at TIMESTAMPTZ;
      ALTER TABLE store_coupons ADD COLUMN IF NOT EXISTS cash_collected_by VARCHAR(120) NOT NULL DEFAULT '';
      ALTER TABLE store_coupons DROP CONSTRAINT IF EXISTS store_coupons_student_id_fee_head_id_academic_year_key;
      CREATE UNIQUE INDEX IF NOT EXISTS uq_store_coupons_fee_head
        ON store_coupons(student_id, fee_head_id, academic_year)
        WHERE source = 'fee_head';

      CREATE TABLE IF NOT EXISTS store_purchases (
        id VARCHAR(64) PRIMARY KEY,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        receipt_no VARCHAR(64) NOT NULL UNIQUE,
        student_id VARCHAR(64) NOT NULL,
        student_name VARCHAR(120) NOT NULL,
        branch_id VARCHAR(64) NOT NULL,
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        payment_mode VARCHAR(32) NOT NULL DEFAULT 'UPI',
        payment_status VARCHAR(32) NOT NULL DEFAULT 'Paid',
        total_amount INTEGER NOT NULL DEFAULT 0,
        paid_amount INTEGER NOT NULL DEFAULT 0,
        cash_due_amount INTEGER NOT NULL DEFAULT 0,
        items JSONB NOT NULL DEFAULT '[]'::jsonb,
        status VARCHAR(24) NOT NULL DEFAULT 'Completed',
        collection_type VARCHAR(32) NOT NULL DEFAULT 'other_collection',
        forwarded_to_parent BOOLEAN NOT NULL DEFAULT TRUE,
        forwarded_at TIMESTAMPTZ,
        cash_collected_at TIMESTAMPTZ,
        cash_collected_by VARCHAR(120) NOT NULL DEFAULT '',
        purchased_by VARCHAR(120) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE store_purchases ADD COLUMN IF NOT EXISTS payment_status VARCHAR(32) NOT NULL DEFAULT 'Paid';
      ALTER TABLE store_purchases ADD COLUMN IF NOT EXISTS paid_amount INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE store_purchases ADD COLUMN IF NOT EXISTS cash_due_amount INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE store_purchases ADD COLUMN IF NOT EXISTS collection_type VARCHAR(32) NOT NULL DEFAULT 'other_collection';
      ALTER TABLE store_purchases ADD COLUMN IF NOT EXISTS forwarded_to_parent BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE store_purchases ADD COLUMN IF NOT EXISTS forwarded_at TIMESTAMPTZ;
      ALTER TABLE store_purchases ADD COLUMN IF NOT EXISTS cash_collected_at TIMESTAMPTZ;
      ALTER TABLE store_purchases ADD COLUMN IF NOT EXISTS cash_collected_by VARCHAR(120) NOT NULL DEFAULT '';
      UPDATE store_purchases
      SET paid_amount = total_amount,
          forwarded_to_parent = TRUE,
          forwarded_at = COALESCE(forwarded_at, created_at)
      WHERE payment_status = 'Paid' AND paid_amount = 0 AND total_amount > 0;

      CREATE INDEX IF NOT EXISTS idx_store_purchases_student ON store_purchases(student_id, academic_year);

      CREATE INDEX IF NOT EXISTS idx_store_coupons_student ON store_coupons(student_id, academic_year);
      CREATE INDEX IF NOT EXISTS idx_store_coupons_status ON store_coupons(status, created_at DESC);

      CREATE TABLE IF NOT EXISTS coupon_fee_transfer_requests (
        id VARCHAR(64) PRIMARY KEY,
        owner_id VARCHAR(64) NOT NULL DEFAULT 'demo-owner',
        coupon_id VARCHAR(64) NOT NULL REFERENCES store_coupons(id) ON DELETE CASCADE,
        student_id VARCHAR(64) NOT NULL,
        student_name VARCHAR(120) NOT NULL,
        branch_id VARCHAR(64) NOT NULL,
        academic_year VARCHAR(32) NOT NULL DEFAULT '2026-27',
        fee_head_id VARCHAR(64) NOT NULL,
        fee_head_name VARCHAR(100) NOT NULL,
        amount INTEGER NOT NULL DEFAULT 0,
        reason TEXT NOT NULL DEFAULT '',
        requested_by VARCHAR(120) NOT NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'Pending'
          CHECK (status IN ('Pending', 'Approved', 'Rejected')),
        reviewed_by VARCHAR(120) NOT NULL DEFAULT '',
        reviewed_by_role VARCHAR(48) NOT NULL DEFAULT '',
        review_note TEXT NOT NULL DEFAULT '',
        reviewed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_coupon_transfer_status ON coupon_fee_transfer_requests(status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_coupon_transfer_branch ON coupon_fee_transfer_requests(branch_id, status);
    `);
    schemaEnsured = true;
  }

  if (!inventoryMapped && !runner) {
    inventoryMapped = true;
    await withTransaction(async (client) => {
      await autoMapInventoryItemsToFeeHeads(client);
    });
  }
}

function generateCouponCode(academicYear: string): string {
  const yr = (/(\d{4})/.exec(academicYear)?.[1] || '2026').slice(-2);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SC${yr}-${rand}`;
}

function generateQrToken(): string {
  return `SKSCP:${crypto.randomBytes(12).toString('hex')}`;
}

function normalizeQrPayload(raw: string): string {
  return raw.trim();
}

function classifyFallbackFeeHeadName(itemName: string, category: string): string {
  const lower = `${itemName} ${category}`.toLowerCase();
  if (lower.includes('book') || lower.includes('workbook') || lower.includes('phonics') || lower.includes('literacy')) {
    return 'Books';
  }
  if (lower.includes('uniform') || lower.includes('jacket') || lower.includes('bag') || lower.includes('backpack') || lower.includes('apron')) {
    return 'School Bag and Uniform';
  }
  if (lower.includes('stationery') || lower.includes('crayon') || lower.includes('clay') || lower.includes('art') || lower.includes('craft')) {
    return 'Stationery Kits';
  }
  return category.trim() || itemName.trim();
}

/**
 * Ensures every existing inventory_items row is mapped to a coupon-enabled fee_head
 * (merging duplicate rows for the same store + fee_head while preserving movements/issues/transfers).
 */
export async function autoMapInventoryItemsToFeeHeads(client: PoolClient): Promise<void> {
  const unmappedRes = await client.query<{
    id: string;
    branch_id: string | null;
    is_common: boolean;
    item_name: string;
    category: string;
    stock_qty: number;
    reorder_level: number;
    unit_price: number;
    fee_head_id: string | null;
  }>(
    `SELECT id, branch_id, COALESCE(is_common, FALSE) AS is_common, item_name, category, stock_qty, reorder_level, unit_price, fee_head_id
     FROM inventory_items
     WHERE fee_head_id IS NULL OR TRIM(fee_head_id) = ''
        OR fee_head_id NOT IN (SELECT id FROM fee_heads)
     ORDER BY created_at ASC`,
  );

  // Also ensure existing seeded store-related fee heads are marked as store coupons if items map to them
  const headsRes = await client.query<{
    id: string;
    name: string;
    is_store_coupon: boolean;
    sort_order: number;
  }>(`SELECT id, name, COALESCE(is_store_coupon, FALSE) AS is_store_coupon, sort_order FROM fee_heads`);

  const headsById = new Map(headsRes.rows.map((h) => [h.id, h]));
  const headsByLowerName = new Map(headsRes.rows.map((h) => [h.name.trim().toLowerCase(), h]));

  if (unmappedRes.rows.length > 0) {
    let nextSort = Math.max(10, ...headsRes.rows.map((h) => Number(h.sort_order) || 0)) + 1;

    const getOrCreateFeeHead = async (preferredName: string): Promise<{id: string; name: string}> => {
      const exact = headsByLowerName.get(preferredName.trim().toLowerCase());
      if (exact) {
        if (!exact.is_store_coupon) {
          await client.query(
            `UPDATE fee_heads SET is_store_coupon = TRUE, qty_per_student = GREATEST(COALESCE(qty_per_student, 1), 1) WHERE id = $1`,
            [exact.id],
          );
          exact.is_store_coupon = true;
        }
        return {id: exact.id, name: exact.name};
      }

      const id = sanitizeId(`fh-store-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
      const ins = await client.query<{id: string; name: string}>(
        `INSERT INTO fee_heads (id, owner_id, name, frequency, is_optional, is_active, is_store_coupon, qty_per_student, sort_order, description)
         VALUES ($1,'demo-owner',$2,'Annual',TRUE,TRUE,TRUE,1,$3,$4)
         ON CONFLICT (name) DO UPDATE SET is_store_coupon = TRUE
         RETURNING id, name`,
        [id, clampStr(preferredName, 80), nextSort++, `Store item fee head auto-mapped from existing inventory`],
      );
      const created = ins.rows[0];
      headsById.set(created.id, {id: created.id, name: created.name, is_store_coupon: true, sort_order: nextSort});
      headsByLowerName.set(created.name.trim().toLowerCase(), {
        id: created.id,
        name: created.name,
        is_store_coupon: true,
        sort_order: nextSort,
      });
      return created;
    };

    for (const item of unmappedRes.rows) {
      let target = headsByLowerName.get(item.item_name.trim().toLowerCase());
      if (!target) {
        const mappedName = classifyFallbackFeeHeadName(item.item_name, item.category);
        const created = await getOrCreateFeeHead(mappedName);
        target = headsById.get(created.id);
      } else if (!target.is_store_coupon) {
        await client.query(
          `UPDATE fee_heads SET is_store_coupon = TRUE, qty_per_student = GREATEST(COALESCE(qty_per_student, 1), 1) WHERE id = $1`,
          [target.id],
        );
        target.is_store_coupon = true;
      }

      if (target) {
        await client.query(
          `UPDATE inventory_items SET fee_head_id = $1, item_name = $2 WHERE id = $3`,
          [target.id, target.name, item.id],
        );
      }
    }
  }

  // Merge duplicate rows sharing the same (store_key, fee_head_id)
  const dupGroupsRes = await client.query<{
    store_key: string;
    fee_head_id: string;
    ids: string[];
    total_qty: string;
    max_reorder: number;
    max_price: number;
  }>(
    `SELECT
       CASE WHEN COALESCE(is_common, FALSE) OR branch_id IS NULL THEN 'COMMON' ELSE branch_id END AS store_key,
       fee_head_id,
       ARRAY_AGG(id ORDER BY created_at ASC, id ASC) AS ids,
       SUM(stock_qty)::text AS total_qty,
       MAX(reorder_level)::int AS max_reorder,
       MAX(unit_price)::int AS max_price
     FROM inventory_items
     WHERE fee_head_id IS NOT NULL AND TRIM(fee_head_id) <> ''
     GROUP BY store_key, fee_head_id
     HAVING COUNT(*) > 1`,
  );

  for (const grp of dupGroupsRes.rows) {
    const [keeperId, ...dupIds] = grp.ids;
    await client.query(
      `UPDATE inventory_items SET stock_qty = $1, reorder_level = $2, unit_price = $3 WHERE id = $4`,
      [Number(grp.total_qty) || 0, grp.max_reorder || 10, grp.max_price || 0, keeperId],
    );
    await client.query(
      `UPDATE inventory_movements SET item_id = $1 WHERE item_id = ANY($2::text[])`,
      [keeperId, dupIds],
    );
    await client.query(
      `UPDATE inventory_student_issues SET item_id = $1 WHERE item_id = ANY($2::text[])`,
      [keeperId, dupIds],
    );
    await client.query(
      `UPDATE inventory_transfers SET source_item_id = $1 WHERE source_item_id = ANY($2::text[])`,
      [keeperId, dupIds],
    );
    await client.query(
      `UPDATE inventory_transfers SET target_item_id = $1 WHERE target_item_id = ANY($2::text[])`,
      [keeperId, dupIds],
    );
    await client.query(
      `UPDATE store_coupons SET delivered_item_id = $1 WHERE delivered_item_id = ANY($2::text[])`,
      [keeperId, dupIds],
    );
    await client.query(`DELETE FROM inventory_items WHERE id = ANY($1::text[])`, [dupIds]);
  }
}

export async function canActorScanStoreQr(
  runner: Pick<PoolClient, 'query'>,
  actor: ActorContext,
): Promise<{allowed: boolean; assignedBranchId: string | null}> {
  if (
    actor.role === 'super_admin' ||
    actor.role === 'admin' ||
    actor.role === 'principal' ||
    actor.role === 'vice_principal'
  ) {
    return {allowed: true, assignedBranchId: null};
  }
  if (actor.role === 'owner' || actor.role === 'parent') {
    return {allowed: false, assignedBranchId: null};
  }

  const userRes = await runner.query<{email: string; display_name: string}>(
    `SELECT COALESCE(email, '') AS email, display_name FROM demo_users WHERE id = $1 LIMIT 1`,
    [actor.userId],
  );
  const userEmail = userRes.rows[0]?.email || '';
  const displayName = userRes.rows[0]?.display_name || actor.name;
  const stRes = await runner.query<{
    id: string;
    branch_id: string;
    has_app_access: boolean;
    can_scan_store_qr: boolean;
  }>(
    `SELECT id, branch_id, COALESCE(has_app_access, TRUE) AS has_app_access, COALESCE(can_scan_store_qr, FALSE) AS can_scan_store_qr
     FROM staff_members
     WHERE (NULLIF($1, '') IS NOT NULL AND (LOWER(email) = LOWER($1) OR LOWER(login_username) = LOWER($1)))
        OR LOWER(name) = LOWER($2)
     ORDER BY CASE
       WHEN NULLIF($1, '') IS NOT NULL AND (LOWER(email) = LOWER($1) OR LOWER(login_username) = LOWER($1)) THEN 0
       ELSE 1
     END
     LIMIT 1`,
    [userEmail, displayName],
  );
  const staffRow = stRes.rows[0];
  if (!staffRow || staffRow.has_app_access === false || !staffRow.can_scan_store_qr) {
    return {allowed: false, assignedBranchId: staffRow?.branch_id || null};
  }
  return {allowed: true, assignedBranchId: staffRow.branch_id};
}

/**
 * Computes each store-coupon fee head's net payable and cumulative paid amount for a student.
 */
async function computeStoreHeadPaymentStatus(
  client: PoolClient,
  studentId: string,
  academicYear: string,
) {
  const stuRes = await client.query<{
    id: string;
    name: string;
    admission_no: string;
    branch_id: string;
    class_name: string;
    division_name: string;
    fee_structure_id: string | null;
    fee_override: boolean;
    fee_head_amounts: Record<string, number> | null;
    fee_head_discounts: Record<string, FeeHeadDiscountRule> | null;
  }>(
    `SELECT
       id, name, admission_no, branch_id, class_name,
       COALESCE(division_name, '') AS division_name,
       fee_structure_id,
       COALESCE(fee_override, FALSE) AS fee_override,
       COALESCE(fee_head_amounts, '{}'::jsonb) AS fee_head_amounts,
       COALESCE(fee_head_discounts, '{}'::jsonb) AS fee_head_discounts
     FROM students
     WHERE id = $1 AND academic_year = $2
     LIMIT 1`,
    [studentId, academicYear],
  );
  const student = stuRes.rows[0];
  if (!student) return null;

  const [headsRes, txRes, matchedFs] = await Promise.all([
    client.query<{
      id: string;
      name: string;
      qty_per_student: number;
      is_active: boolean;
      is_store_coupon: boolean;
    }>(
      `SELECT id, name, GREATEST(COALESCE(qty_per_student, 1), 1)::int AS qty_per_student, is_active, COALESCE(is_store_coupon, FALSE) AS is_store_coupon
       FROM fee_heads
       WHERE COALESCE(is_store_coupon, FALSE) = TRUE AND is_active = TRUE`,
    ),
    client.query<{
      id: string;
      receipt_no: string;
      amount: number;
      fee_head: string;
      head_allocations: Record<string, number> | null;
      status: string;
      tx_type: string;
    }>(
      `SELECT id, receipt_no, amount, fee_head, COALESCE(head_allocations, '{}'::jsonb) AS head_allocations, status, COALESCE(tx_type, 'payment') AS tx_type
       FROM fee_transactions
       WHERE student_id = $1 AND academic_year = $2 AND status <> 'Cancelled' AND COALESCE(tx_type, 'payment') <> 'coupon_transfer'
       ORDER BY created_at ASC`,
      [studentId, academicYear],
    ),
    findStructureForBranchClass(client, student.branch_id, student.class_name),
  ]);

  const useCustom =
    student.fee_override &&
    student.fee_head_amounts &&
    Object.keys(student.fee_head_amounts).length > 0;

  let structureHeadAmounts: Record<string, number> = matchedFs?.headAmounts || {};
  if (!useCustom && student.fee_structure_id && (!matchedFs || matchedFs.id !== student.fee_structure_id)) {
    const fsRes = await client.query<{head_amounts: Record<string, number> | null}>(
      'SELECT COALESCE(head_amounts, \'{}\'::jsonb) AS head_amounts FROM fee_structures WHERE id = $1 LIMIT 1',
      [student.fee_structure_id],
    );
    if (fsRes.rows[0]?.head_amounts) {
      structureHeadAmounts = fsRes.rows[0].head_amounts;
    }
  }

  const paidByHead = new Map<string, number>();
  const lastTxByHead = new Map<string, {txId: string; receiptNo: string}>();
  const headsByLowerName = new Map(headsRes.rows.map((h) => [h.name.trim().toLowerCase(), h]));

  for (const tx of txRes.rows) {
    const alloc = tx.head_allocations && typeof tx.head_allocations === 'object' ? tx.head_allocations : {};
    const allocKeys = Object.keys(alloc);
    if (allocKeys.length > 0) {
      for (const [hId, val] of Object.entries(alloc)) {
        const amt = Math.max(0, Math.round(Number(val) || 0));
        if (amt > 0) {
          paidByHead.set(hId, (paidByHead.get(hId) || 0) + amt);
          lastTxByHead.set(hId, {txId: tx.id, receiptNo: tx.receipt_no});
        }
      }
    } else {
      // Fallback for legacy single-head transactions without head_allocations
      const parts = (tx.fee_head || '')
        .split('+')
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length === 1) {
        const match = headsByLowerName.get(parts[0].toLowerCase());
        if (match && tx.amount > 0) {
          paidByHead.set(match.id, (paidByHead.get(match.id) || 0) + tx.amount);
          lastTxByHead.set(match.id, {txId: tx.id, receiptNo: tx.receipt_no});
        }
      }
    }
  }

  const statuses = headsRes.rows.map((h) => {
    const baseAmt = useCustom
      ? Math.max(0, Math.round(Number(student.fee_head_amounts?.[h.id]) || 0))
      : Math.max(0, Math.round(Number(structureHeadAmounts?.[h.id]) || 0));
    const discRupees = computeHeadDiscountRupees(baseAmt, student.fee_head_discounts?.[h.id]);
    const netPayable = Math.max(0, baseAmt - discRupees);
    const paidAmount = paidByHead.get(h.id) || 0;
    const txMeta = lastTxByHead.get(h.id) || null;
    return {
      headId: h.id,
      headName: h.name,
      qtyPerStudent: Math.max(1, h.qty_per_student || 1),
      baseAmount: baseAmt,
      netPayable,
      paidAmount,
      isFullyPaid: netPayable > 0 && paidAmount >= netPayable,
      lastTxId: txMeta?.txId || null,
      lastReceiptNo: txMeta?.receiptNo || '',
    };
  });

  return {student, statuses};
}

export async function evaluateAndIssueStoreCouponsForStudent(
  client: PoolClient,
  studentId: string,
  academicYear: string,
  fallbackTxId: string | null,
  fallbackReceiptNo: string,
) {
  const computed = await computeStoreHeadPaymentStatus(client, studentId, academicYear);
  if (!computed) return [];
  const {student, statuses} = computed;
  const issued: Record<string, unknown>[] = [];

  for (const st of statuses) {
    if (!st.isFullyPaid) continue;

    const existingRes = await client.query<{id: string; status: string}>(
      `SELECT id, status FROM store_coupons
       WHERE student_id = $1 AND fee_head_id = $2 AND academic_year = $3
         AND COALESCE(source, 'fee_head') = 'fee_head'
       LIMIT 1`,
      [student.id, st.headId, academicYear],
    );
    const existing = existingRes.rows[0];
    if (existing && existing.status !== 'Cancelled') {
      continue;
    }

    const couponCode = generateCouponCode(academicYear);
    const qrToken = generateQrToken();
    const txId = st.lastTxId || fallbackTxId;
    const receiptNo = st.lastReceiptNo || fallbackReceiptNo;

    if (existing && existing.status === 'Cancelled') {
      const upd = await client.query(
        `UPDATE store_coupons
         SET coupon_code = $1,
             qr_token = $2,
             fee_head_name = $3,
             quantity = $4,
             paid_amount = $5,
             transaction_id = $6,
             receipt_no = $7,
             status = 'Active',
             delivered_branch_id = NULL,
             delivered_item_id = NULL,
             delivered_by = '',
             delivered_by_role = '',
             delivered_note = '',
             collected_at = NULL,
             created_at = NOW()
         WHERE id = $8
         RETURNING ${COUPON_RETURN_COLS}`,
        [
          couponCode,
          qrToken,
          st.headName,
          st.qtyPerStudent,
          st.netPayable,
          txId,
          receiptNo,
          existing.id,
        ],
      );
      if (upd.rows[0]) issued.push(upd.rows[0]);
    } else {
      const id = sanitizeId(`cpn-${Date.now()}-${Math.floor(Math.random() * 10000)}`);
      const ins = await client.query(
        `INSERT INTO store_coupons (
           id, owner_id, coupon_code, qr_token, student_id, student_name,
           student_admission_no, class_name, division_name, branch_id,
           academic_year, fee_head_id, fee_head_name, quantity, paid_amount,
           transaction_id, receipt_no, status
         )
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'Active')
         RETURNING ${COUPON_RETURN_COLS}`,
        [
          id,
          couponCode,
          qrToken,
          student.id,
          clampStr(student.name, 120),
          clampStr(student.admission_no || '', 48),
          clampStr(student.class_name || '', 40),
          clampStr(student.division_name || '', 40),
          student.branch_id,
          academicYear,
          st.headId,
          clampStr(st.headName, 100),
          st.qtyPerStudent,
          st.netPayable,
          txId,
          receiptNo,
        ],
      );
      if (ins.rows[0]) issued.push(ins.rows[0]);
    }
  }

  return issued;
}

export async function revokeUnredeemedCouponsOnReceiptCancel(
  client: PoolClient,
  studentId: string,
  academicYear: string,
  actor: ActorContext,
): Promise<void> {
  const computed = await computeStoreHeadPaymentStatus(client, studentId, academicYear);
  if (!computed) return;
  const statusByHead = new Map(computed.statuses.map((s) => [s.headId, s]));

  const activeCouponsRes = await client.query<{id: string; fee_head_id: string}>(
    `SELECT id, fee_head_id FROM store_coupons
     WHERE student_id = $1 AND academic_year = $2 AND status = 'Active'
       AND COALESCE(source, 'fee_head') = 'fee_head'`,
    [studentId, academicYear],
  );

  for (const cpn of activeCouponsRes.rows) {
    const st = statusByHead.get(cpn.fee_head_id);
    if (!st || !st.isFullyPaid) {
      await client.query(`UPDATE store_coupons SET status = 'Cancelled' WHERE id = $1`, [cpn.id]);
      await client.query(
        `UPDATE coupon_fee_transfer_requests
         SET status = 'Rejected',
             reviewed_by = $1,
             reviewed_by_role = $2,
             review_note = 'Auto-rejected because the source fee receipt was cancelled.',
             reviewed_at = NOW()
         WHERE coupon_id = $3 AND status = 'Pending'`,
        [actor.name, actor.roleLabel, cpn.id],
      );
    }
  }
}

const COUPON_RETURN_COLS = `
  id, owner_id AS "ownerId",
  coupon_code AS "couponCode", qr_token AS "qrToken",
  student_id AS "studentId", student_name AS "studentName",
  student_admission_no AS "studentAdmissionNo",
  class_name AS "className", division_name AS "divisionName",
  branch_id AS "branchId", academic_year AS "academicYear",
  fee_head_id AS "feeHeadId", fee_head_name AS "feeHeadName",
  quantity, paid_amount AS "paidAmount",
  COALESCE(source, 'fee_head') AS source,
  COALESCE(payment_mode, 'Fee Head') AS "paymentMode",
  COALESCE(payment_status, 'Paid') AS "paymentStatus",
  COALESCE(cash_due_amount, 0)::int AS "cashDueAmount",
  cash_collected_at::text AS "cashCollectedAt",
  COALESCE(cash_collected_by, '') AS "cashCollectedBy",
  transaction_id AS "transactionId", receipt_no AS "receiptNo",
  status,
  delivered_branch_id AS "deliveredBranchId",
  delivered_item_id AS "deliveredItemId",
  delivered_by AS "deliveredBy",
  delivered_by_role AS "deliveredByRole",
  delivered_note AS "deliveredNote",
  collected_at::text AS "collectedAt",
  created_at::text AS "createdAt"`;

const COUPON_JOIN_SELECT = `
  c.id, c.owner_id AS "ownerId",
  c.coupon_code AS "couponCode", c.qr_token AS "qrToken",
  c.student_id AS "studentId", c.student_name AS "studentName",
  c.student_admission_no AS "studentAdmissionNo",
  c.class_name AS "className", c.division_name AS "divisionName",
  c.branch_id AS "branchId",
  COALESCE(sb.name, c.branch_id) AS "branchName",
  c.academic_year AS "academicYear",
  c.fee_head_id AS "feeHeadId", c.fee_head_name AS "feeHeadName",
  c.quantity, c.paid_amount AS "paidAmount",
  COALESCE(c.source, 'fee_head') AS source,
  COALESCE(c.payment_mode, 'Fee Head') AS "paymentMode",
  COALESCE(c.payment_status, 'Paid') AS "paymentStatus",
  COALESCE(c.cash_due_amount, 0)::int AS "cashDueAmount",
  c.cash_collected_at::text AS "cashCollectedAt",
  COALESCE(c.cash_collected_by, '') AS "cashCollectedBy",
  c.transaction_id AS "transactionId", c.receipt_no AS "receiptNo",
  c.status,
  c.delivered_branch_id AS "deliveredBranchId",
  CASE
    WHEN c.delivered_branch_id = 'COMMON' THEN 'Main Store'
    WHEN c.delivered_branch_id IS NOT NULL THEN COALESCE(db.name, c.delivered_branch_id)
    ELSE NULL
  END AS "deliveredBranchName",
  c.delivered_item_id AS "deliveredItemId",
  c.delivered_by AS "deliveredBy",
  c.delivered_by_role AS "deliveredByRole",
  c.delivered_note AS "deliveredNote",
  c.collected_at::text AS "collectedAt",
  c.created_at::text AS "createdAt",
  req.id AS "pendingTransferRequestId",
  req.status AS "latestTransferStatus",
  req.review_note AS "latestTransferNote"`;

const STORE_PURCHASE_SELECT = `
  sp.id, sp.owner_id AS "ownerId", sp.receipt_no AS "receiptNo",
  sp.student_id AS "studentId", sp.student_name AS "studentName",
  sp.branch_id AS "branchId",
  COALESCE(b.name, sp.branch_id) AS "branchName",
  sp.academic_year AS "academicYear",
  sp.payment_mode AS "paymentMode",
  COALESCE(sp.payment_status, 'Paid') AS "paymentStatus",
  sp.total_amount AS "totalAmount",
  COALESCE(sp.paid_amount, sp.total_amount)::int AS "paidAmount",
  COALESCE(sp.cash_due_amount, 0)::int AS "cashDueAmount",
  sp.items, sp.status,
  COALESCE(sp.collection_type, 'other_collection') AS "collectionType",
  COALESCE(sp.forwarded_to_parent, FALSE) AS "forwardedToParent",
  sp.forwarded_at::text AS "forwardedAt",
  sp.cash_collected_at::text AS "cashCollectedAt",
  COALESCE(sp.cash_collected_by, '') AS "cashCollectedBy",
  sp.purchased_by AS "purchasedBy",
  sp.created_at::text AS "createdAt"`;

const TRANSFER_REQ_SELECT = `
  r.id, r.owner_id AS "ownerId",
  r.coupon_id AS "couponId",
  c.coupon_code AS "couponCode",
  r.student_id AS "studentId", r.student_name AS "studentName",
  COALESCE(c.student_admission_no, '') AS "studentAdmissionNo",
  COALESCE(c.class_name, '') AS "className",
  COALESCE(c.division_name, '') AS "divisionName",
  r.branch_id AS "branchId",
  COALESCE(b.name, r.branch_id) AS "branchName",
  r.academic_year AS "academicYear",
  r.fee_head_id AS "feeHeadId", r.fee_head_name AS "feeHeadName",
  r.amount, r.reason, r.requested_by AS "requestedBy",
  r.status, r.reviewed_by AS "reviewedBy",
  r.reviewed_by_role AS "reviewedByRole",
  r.review_note AS "reviewNote",
  r.reviewed_at::text AS "reviewedAt",
  r.created_at::text AS "createdAt"`;

export const storeCouponsService = {
  async listCoupons(actor: ActorContext, studentId?: string) {
    await ensureStoreCouponSchema();
    const activeSession = await getActiveAcademicSessionName(pool, actor);

    const joinSql = `
      SELECT ${COUPON_JOIN_SELECT}
      FROM store_coupons c
      LEFT JOIN branches sb ON sb.id = c.branch_id
      LEFT JOIN branches db ON db.id = c.delivered_branch_id
      LEFT JOIN LATERAL (
        SELECT id, status, review_note
        FROM coupon_fee_transfer_requests tr
        WHERE tr.coupon_id = c.id
        ORDER BY CASE WHEN tr.status = 'Pending' THEN 0 ELSE 1 END, tr.created_at DESC
        LIMIT 1
      ) req ON TRUE`;

    if (actor.role === 'parent') {
      const parentIds = await resolveParentStudentIdsForSession(
        pool,
        actor.parentStudentId,
        activeSession,
      );
      if (parentIds.length === 0) return [];
      const res = await pool.query(
        `${joinSql}
         WHERE c.academic_year = $1 AND c.student_id = ANY($2::text[])
         ORDER BY CASE WHEN c.status = 'Active' THEN 0 WHEN c.status = 'Collected' THEN 1 ELSE 2 END, c.created_at DESC`,
        [activeSession, parentIds],
      );
      return res.rows;
    }

    if (studentId) {
      const res = await pool.query(
        `${joinSql}
         WHERE c.academic_year = $1 AND c.student_id = $2
         ORDER BY CASE WHEN c.status = 'Active' THEN 0 WHEN c.status = 'Collected' THEN 1 ELSE 2 END, c.created_at DESC`,
        [activeSession, studentId],
      );
      return res.rows;
    }

    if (actor.role === 'teacher') {
      const res = await pool.query(
        `${joinSql}
         WHERE c.academic_year = $1 AND c.branch_id = $2 AND c.class_name = $3 AND c.division_name = $4
         ORDER BY c.created_at DESC`,
        [
          activeSession,
          actor.teacherScope.branchId,
          actor.teacherScope.className,
          actor.teacherScope.divisionName,
        ],
      );
      return res.rows;
    }

    if (actor.role === 'branch_head') {
      const res = await pool.query(
        `${joinSql}
         WHERE c.academic_year = $1 AND (c.branch_id = $2 OR c.delivered_branch_id = $2)
         ORDER BY c.created_at DESC`,
        [activeSession, actor.assignedBranchId],
      );
      return res.rows;
    }

    const res = await pool.query(
      `${joinSql}
       WHERE c.academic_year = $1
       ORDER BY c.created_at DESC`,
      [activeSession],
    );
    return res.rows;
  },

  async listStorePurchases(actor: ActorContext, studentId?: string) {
    await ensureStoreCouponSchema();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const baseSql = `
      SELECT ${STORE_PURCHASE_SELECT}
      FROM store_purchases sp
      LEFT JOIN branches b ON b.id = sp.branch_id`;

    if (actor.role === 'parent') {
      const parentIds = await resolveParentStudentIdsForSession(
        pool,
        actor.parentStudentId,
        activeSession,
      );
      if (parentIds.length === 0) return [];
      const res = await pool.query(
        `${baseSql}
         WHERE sp.academic_year = $1 AND sp.student_id = ANY($2::text[])
         ORDER BY sp.created_at DESC`,
        [activeSession, parentIds],
      );
      return res.rows;
    }

    if (studentId) {
      const res = await pool.query(
        `${baseSql}
         WHERE sp.academic_year = $1 AND sp.student_id = $2
         ORDER BY sp.created_at DESC`,
        [activeSession, studentId],
      );
      return res.rows;
    }

    if (actor.role === 'branch_head') {
      const res = await pool.query(
        `${baseSql}
         WHERE sp.academic_year = $1 AND sp.branch_id = $2
         ORDER BY sp.created_at DESC`,
        [activeSession, actor.assignedBranchId],
      );
      return res.rows;
    }

    if (actor.role === 'teacher') {
      const res = await pool.query(
        `${baseSql}
         INNER JOIN students st ON st.id = sp.student_id AND st.academic_year = sp.academic_year
         WHERE sp.academic_year = $1 AND st.branch_id = $2 AND st.class_name = $3 AND st.division_name = $4
         ORDER BY sp.created_at DESC`,
        [
          activeSession,
          actor.teacherScope.branchId,
          actor.teacherScope.className,
          actor.teacherScope.divisionName,
        ],
      );
      return res.rows;
    }

    const res = await pool.query(
      `${baseSql}
       WHERE sp.academic_year = $1
       ORDER BY sp.created_at DESC`,
      [activeSession],
    );
    return res.rows;
  },

  async getStoreCatalog(actor: ActorContext) {
    await ensureStoreCouponSchema();
    const activeSession = await getActiveAcademicSessionName(pool, actor);

    let studentBranchId: string | null = null;
    if (actor.role === 'parent') {
      const parentIds = await resolveParentStudentIdsForSession(
        pool,
        actor.parentStudentId,
        activeSession,
      );
      if (parentIds.length > 0) {
        const stuRes = await pool.query<{branch_id: string}>(
          'SELECT branch_id FROM students WHERE id = ANY($1::text[]) AND academic_year = $2 LIMIT 1',
          [parentIds, activeSession],
        );
        studentBranchId = stuRes.rows[0]?.branch_id || null;
      }
    }

    const res = await pool.query<{
      feeHeadId: string;
      itemName: string;
      category: string;
      unitPrice: number;
      qtyPerStudent: number;
      totalStockQty: number;
      mainStoreStockQty: number;
      branchStockQty: number;
    }>(
      `SELECT
         fh.id AS "feeHeadId",
         fh.name AS "itemName",
         COALESCE(MIN(inv.category), 'Uniforms') AS category,
         COALESCE(
           MAX(CASE WHEN COALESCE(inv.is_common, FALSE) OR inv.branch_id IS NULL THEN inv.unit_price END),
           MAX(inv.unit_price),
           0
         )::int AS "unitPrice",
         GREATEST(1, COALESCE(fh.qty_per_student, 1))::int AS "qtyPerStudent",
         COALESCE(SUM(inv.stock_qty), 0)::int AS "totalStockQty",
         COALESCE(SUM(CASE WHEN COALESCE(inv.is_common, FALSE) OR inv.branch_id IS NULL THEN inv.stock_qty ELSE 0 END), 0)::int AS "mainStoreStockQty",
         COALESCE(SUM(CASE WHEN $1::text IS NOT NULL AND NOT COALESCE(inv.is_common, FALSE) AND inv.branch_id = $1::text THEN inv.stock_qty ELSE 0 END), 0)::int AS "branchStockQty"
       FROM fee_heads fh
       INNER JOIN inventory_items inv ON inv.fee_head_id = fh.id
       WHERE fh.is_active = TRUE
         AND COALESCE(fh.is_store_coupon, FALSE) = TRUE
       GROUP BY fh.id, fh.name, fh.qty_per_student, fh.sort_order
       ORDER BY fh.sort_order ASC, fh.name ASC`,
      [studentBranchId],
    );

    return res.rows.map((row) => ({
      ...row,
      inStock: row.totalStockQty > 0,
      hasPrice: row.unitPrice > 0,
    }));
  },

  async purchaseStoreItems(
    input: z.infer<typeof purchaseStoreItemsSchema>,
    actor: ActorContext,
  ) {
    await ensureStoreCouponSchema();
    if (actor.role !== 'parent') {
      throw new HttpError(403, 'Only parents can purchase store items here.');
    }

    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const parentIds = await resolveParentStudentIdsForSession(
      pool,
      actor.parentStudentId,
      activeSession,
    );
    if (parentIds.length === 0) {
      throw new HttpError(404, 'No active student linked to this parent account.');
    }

    const qtyByHead = new Map<string, number>();
    for (const entry of input.items) {
      const prev = qtyByHead.get(entry.feeHeadId) || 0;
      const next = prev + entry.quantity;
      if (next > 20) {
        throw new HttpError(400, 'Maximum 20 units allowed per item in a single order.');
      }
      qtyByHead.set(entry.feeHeadId, next);
    }

    return withTransaction(async (client) => {
      const stuRes = await client.query<{
        id: string;
        name: string;
        admission_no: string;
        class_name: string;
        division_name: string;
        branch_id: string;
        academic_year: string;
      }>(
        `SELECT id, name, COALESCE(admission_no, '') AS admission_no,
                COALESCE(class_name, '') AS class_name,
                COALESCE(division_name, '') AS division_name,
                branch_id,
                COALESCE(academic_year, $2) AS academic_year
         FROM students
         WHERE id = ANY($1::text[]) AND academic_year = $2
         LIMIT 1`,
        [parentIds, activeSession],
      );
      const stu = stuRes.rows[0];
      if (!stu) {
        throw new HttpError(404, 'No enrolled preschool student found for this academic session.');
      }

      const headIds = Array.from(qtyByHead.keys());
      const catalogRes = await client.query<{
        fee_head_id: string;
        item_name: string;
        category: string;
        unit_price: number;
        total_stock: number;
      }>(
        `SELECT
           fh.id AS fee_head_id,
           fh.name AS item_name,
           COALESCE(MIN(inv.category), 'Uniforms') AS category,
           COALESCE(
             MAX(CASE WHEN COALESCE(inv.is_common, FALSE) OR inv.branch_id IS NULL THEN inv.unit_price END),
             MAX(inv.unit_price),
             0
           )::int AS unit_price,
           COALESCE(SUM(inv.stock_qty), 0)::int AS total_stock
         FROM fee_heads fh
         INNER JOIN inventory_items inv ON inv.fee_head_id = fh.id
         WHERE fh.id = ANY($1::text[])
           AND fh.is_active = TRUE
           AND COALESCE(fh.is_store_coupon, FALSE) = TRUE
         GROUP BY fh.id, fh.name`,
        [headIds],
      );

      const catalogMap = new Map(catalogRes.rows.map((r) => [r.fee_head_id, r]));
      const lineItems: {
        feeHeadId: string;
        itemName: string;
        category: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
      }[] = [];
      let totalAmount = 0;

      for (const [feeHeadId, quantity] of qtyByHead.entries()) {
        const entry = catalogMap.get(feeHeadId);
        if (!entry) {
          throw new HttpError(404, 'One or more selected store items are unavailable.');
        }
        if (entry.unit_price <= 0) {
          throw new HttpError(
            400,
            `Item cost for "${entry.item_name}" is not set yet. Please contact the school office.`,
          );
        }
        if (entry.total_stock < quantity) {
          throw new HttpError(
            400,
            `Only ${entry.total_stock} unit(s) available for "${entry.item_name}".`,
          );
        }
        const lineTotal = entry.unit_price * quantity;
        totalAmount += lineTotal;
        lineItems.push({
          feeHeadId: entry.fee_head_id,
          itemName: entry.item_name,
          category: entry.category,
          unitPrice: entry.unit_price,
          quantity,
          lineTotal,
        });
      }

      const yr = (/(\d{4})/.exec(stu.academic_year)?.[1] || '2026').slice(-2);
      const randNum = crypto.randomBytes(3).toString('hex').toUpperCase();
      const isCod = input.paymentMode === 'Cash on Delivery';
      const receiptNo = `${isCod ? 'COD' : 'STR'}-${yr}-${randNum}`;
      const purchaseId = sanitizeId(`sp-${Date.now()}-${Math.floor(Math.random() * 10000)}`);
      const initialPaymentStatus = isCod ? 'Pending Cash' : 'Paid';
      const initialStatus = isCod ? 'Pending Cash' : 'Completed';
      const initialPaidAmount = isCod ? 0 : totalAmount;
      const initialCashDue = isCod ? totalAmount : 0;

      const enrichedLines = lineItems.map((line) => ({
        ...line,
        paidAmount: isCod ? 0 : line.lineTotal,
        cashDueAmount: isCod ? line.lineTotal : 0,
        paymentStatus: initialPaymentStatus,
      }));

      await client.query(
        `INSERT INTO store_purchases (
           id, owner_id, receipt_no, student_id, student_name, branch_id,
           academic_year, payment_mode, payment_status, total_amount, paid_amount,
           cash_due_amount, items, status, collection_type, forwarded_to_parent,
           forwarded_at, purchased_by
         )
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,'other_collection',$14,CASE WHEN $14 THEN NOW() ELSE NULL END,$15)`,
        [
          purchaseId,
          receiptNo,
          stu.id,
          clampStr(stu.name, 120),
          stu.branch_id,
          stu.academic_year,
          input.paymentMode,
          initialPaymentStatus,
          totalAmount,
          initialPaidAmount,
          initialCashDue,
          JSON.stringify(enrichedLines),
          initialStatus,
          !isCod,
          clampStr(actor.name, 120),
        ],
      );

      const purchaseRes = await client.query(
        `SELECT ${STORE_PURCHASE_SELECT}
         FROM store_purchases sp
         LEFT JOIN branches b ON b.id = sp.branch_id
         WHERE sp.id = $1`,
        [purchaseId],
      );

      const issuedCoupons: Record<string, unknown>[] = [];
      for (const line of lineItems) {
        const couponId = sanitizeId(`cpn-${Date.now()}-${Math.floor(Math.random() * 100000)}`);
        const couponCode = generateCouponCode(stu.academic_year);
        const qrToken = generateQrToken();
        const ins = await client.query(
          `INSERT INTO store_coupons (
             id, owner_id, coupon_code, qr_token, student_id, student_name,
             student_admission_no, class_name, division_name, branch_id,
             academic_year, fee_head_id, fee_head_name, quantity, paid_amount,
             source, payment_mode, payment_status, cash_due_amount,
             transaction_id, receipt_no, status
           )
           VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'store_purchase',$15,$16,$17,$18,$19,'Active')
           RETURNING ${COUPON_RETURN_COLS}`,
          [
            couponId,
            couponCode,
            qrToken,
            stu.id,
            clampStr(stu.name, 120),
            clampStr(stu.admission_no, 48),
            clampStr(stu.class_name, 40),
            clampStr(stu.division_name, 40),
            stu.branch_id,
            stu.academic_year,
            line.feeHeadId,
            clampStr(line.itemName, 100),
            line.quantity,
            isCod ? 0 : line.lineTotal,
            input.paymentMode,
            initialPaymentStatus,
            isCod ? line.lineTotal : 0,
            purchaseId,
            receiptNo,
          ],
        );
        if (ins.rows[0]) issuedCoupons.push(ins.rows[0]);
      }

      const itemSummary = lineItems.map((l) => `${l.quantity} × ${l.itemName}`).join(', ');
      const auditLog = await auditRepository.append(
        {
          action: isCod ? 'Parent Store COD Order' : 'Parent Store Purchase (Other Collection)',
          module: 'School Store',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: stu.branch_id,
          details: isCod
            ? `Parent placed Cash on Delivery order for ${itemSummary} (${stu.name}, ${stu.admission_no}) · Collect ₹${totalAmount.toLocaleString('en-IN')} cash on pickup · Ref ${receiptNo}.`
            : `Parent purchased ${itemSummary} for ${stu.name} (${stu.admission_no}) · Total ₹${totalAmount.toLocaleString('en-IN')} via ${input.paymentMode} · Receipt ${receiptNo} auto-sent to parent (Other Collections).`,
        },
        client,
      );

      return {purchase: purchaseRes.rows[0], coupons: issuedCoupons, auditLog};
    });
  },

  async lookupCoupon(rawCode: string, actor: ActorContext) {
    await ensureStoreCouponSchema();
    const access = await canActorScanStoreQr(pool, actor);
    if (!access.allowed) {
      throw new HttpError(
        403,
        'Store QR Scanner access is not enabled for your account. Ask Admin or Super Admin to grant access.',
      );
    }

    const code = normalizeQrPayload(rawCode);
    if (!code) throw new HttpError(400, 'Please enter or scan a coupon code.');

    const res = await pool.query(
      `SELECT ${COUPON_JOIN_SELECT}
       FROM store_coupons c
       LEFT JOIN branches sb ON sb.id = c.branch_id
       LEFT JOIN branches db ON db.id = c.delivered_branch_id
       LEFT JOIN LATERAL (
         SELECT id, status, review_note
         FROM coupon_fee_transfer_requests tr
         WHERE tr.coupon_id = c.id
         ORDER BY CASE WHEN tr.status = 'Pending' THEN 0 ELSE 1 END, tr.created_at DESC
         LIMIT 1
       ) req ON TRUE
       WHERE LOWER(c.qr_token) = LOWER($1) OR LOWER(c.coupon_code) = LOWER($1)
       LIMIT 1`,
      [code],
    );
    const coupon = res.rows[0];
    if (!coupon) throw new HttpError(404, 'Coupon not found. Please check the QR code or coupon number.');

    const stockRes = await pool.query<{
      itemId: string;
      branchId: string;
      branchName: string;
      isCommon: boolean;
      itemName: string;
      stockQty: number;
      hasSizes: boolean;
    }>(
      `SELECT
         i.id AS "itemId",
         CASE WHEN COALESCE(i.is_common, FALSE) OR i.branch_id IS NULL THEN 'COMMON' ELSE i.branch_id END AS "branchId",
         CASE WHEN COALESCE(i.is_common, FALSE) OR i.branch_id IS NULL THEN 'Main Store' ELSE COALESCE(b.name, i.branch_id) END AS "branchName",
         COALESCE(i.is_common, FALSE) OR i.branch_id IS NULL AS "isCommon",
         i.item_name AS "itemName",
         i.stock_qty AS "stockQty",
         COALESCE(i.has_sizes, FALSE) AS "hasSizes"
       FROM inventory_items i
       LEFT JOIN branches b ON b.id = i.branch_id
       WHERE i.fee_head_id = $1
       ORDER BY (COALESCE(i.is_common, FALSE) OR i.branch_id IS NULL) ASC, b.name ASC`,
      [coupon.feeHeadId],
    );
    await ensureInventorySizeTables();
    const locationsWithSizes = await attachInventorySizes(
      pool,
      stockRes.rows.map((r) => ({...r, id: r.itemId})),
    );
    const enrichedLocations = locationsWithSizes.map(({id: _id, ...rest}) => rest);

    const hasPendingTransfer = coupon.latestTransferStatus === 'Pending';

    return {
      coupon: {
        ...coupon,
        hasPendingTransfer,
      },
      defaultBranchId: access.assignedBranchId || null,
      stockLocations: enrichedLocations,
    };
  },

  async redeemCoupon(input: z.infer<typeof redeemStoreCouponSchema>, actor: ActorContext) {
    await ensureStoreCouponSchema();
    await ensureInventorySizeTables();
    const access = await canActorScanStoreQr(pool, actor);
    if (!access.allowed) {
      throw new HttpError(
        403,
        'Store QR Scanner access is not enabled for your account. Ask Admin or Super Admin to grant access.',
      );
    }

    const code = normalizeQrPayload(input.qrPayload);
    return withTransaction(async (client) => {
      const cpnRes = await client.query<{
        id: string;
        coupon_code: string;
        student_id: string;
        student_name: string;
        student_admission_no: string;
        class_name: string;
        division_name: string;
        branch_id: string;
        fee_head_id: string;
        fee_head_name: string;
        quantity: number;
        paid_amount: number;
        source: string;
        payment_mode: string;
        payment_status: string;
        cash_due_amount: number;
        transaction_id: string | null;
        receipt_no: string;
        status: string;
      }>(
        `SELECT id, coupon_code, student_id, student_name, student_admission_no, class_name, division_name,
                branch_id, fee_head_id, fee_head_name, quantity, paid_amount,
                COALESCE(source, 'fee_head') AS source,
                COALESCE(payment_mode, 'Fee Head') AS payment_mode,
                COALESCE(payment_status, 'Paid') AS payment_status,
                COALESCE(cash_due_amount, 0)::int AS cash_due_amount,
                transaction_id, receipt_no, status
         FROM store_coupons
         WHERE LOWER(qr_token) = LOWER($1) OR LOWER(coupon_code) = LOWER($1)
         LIMIT 1
         FOR UPDATE`,
        [code],
      );
      const coupon = cpnRes.rows[0];
      if (!coupon) throw new HttpError(404, 'Coupon not found.');
      if (coupon.status === 'Collected') {
        throw new HttpError(409, `Coupon ${coupon.coupon_code} has already been redeemed.`);
      }
      if (coupon.status === 'Transferred to Fee') {
        throw new HttpError(
          409,
          `Coupon ${coupon.coupon_code} was transferred to Academic Fee and cannot be redeemed at the store.`,
        );
      }
      if (coupon.status !== 'Active') {
        throw new HttpError(409, `Coupon ${coupon.coupon_code} is ${coupon.status.toLowerCase()}.`);
      }

      const isCodPending =
        coupon.payment_status === 'Pending Cash' && coupon.cash_due_amount > 0;
      if (isCodPending && !input.cashCollected) {
        throw new HttpError(
          400,
          `Please collect ₹${coupon.cash_due_amount.toLocaleString('en-IN')} in cash and confirm cash collection before delivering this item.`,
        );
      }

      const pendingTrfRes = await client.query<{id: string}>(
        `SELECT id FROM coupon_fee_transfer_requests WHERE coupon_id = $1 AND status = 'Pending' LIMIT 1`,
        [coupon.id],
      );
      if (pendingTrfRes.rows[0]) {
        throw new HttpError(
          409,
          'This coupon has a pending Transfer to Academic Fee request. Resolve that request before delivering the item.',
        );
      }

      // No restriction on student's branch vs redeeming store branch!
      const requestedStore = (input.branchId || '').trim();
      const storeBranchId = access.assignedBranchId || requestedStore || coupon.branch_id;
      const isCommonStore = storeBranchId === 'COMMON';

      const invRes = isCommonStore
        ? await client.query<{id: string; stock_qty: number; item_name: string; has_sizes: boolean}>(
            `SELECT id, stock_qty, item_name, COALESCE(has_sizes, FALSE) AS has_sizes
             FROM inventory_items
             WHERE fee_head_id = $1
               AND (COALESCE(is_common, FALSE) = TRUE OR branch_id IS NULL)
             LIMIT 1
             FOR UPDATE`,
            [coupon.fee_head_id],
          )
        : await client.query<{id: string; stock_qty: number; item_name: string; has_sizes: boolean}>(
            `SELECT id, stock_qty, item_name, COALESCE(has_sizes, FALSE) AS has_sizes
             FROM inventory_items
             WHERE fee_head_id = $1
               AND COALESCE(is_common, FALSE) = FALSE
               AND branch_id = $2
             LIMIT 1
             FOR UPDATE`,
            [coupon.fee_head_id, storeBranchId],
          );

      let storeLabel = 'Main Store';
      if (!isCommonStore) {
        const brRes = await client.query<{name: string}>('SELECT name FROM branches WHERE id = $1', [
          storeBranchId,
        ]);
        storeLabel = brRes.rows[0]?.name || storeBranchId;
      }

      const invItem = invRes.rows[0];
      if (!invItem) {
        throw new HttpError(
          400,
          `No stock record found for "${coupon.fee_head_name}" in ${storeLabel}. Transfer stock first.`,
        );
      }

      const requestedSize = clampStr((input.sizeLabel || '').trim(), 40);
      let usedSizeLabel = '';
      let nextQty = invItem.stock_qty - coupon.quantity;
      let updatedItem;

      if (invItem.has_sizes) {
        if (!requestedSize) {
          throw new HttpError(
            400,
            `Please select a size for "${coupon.fee_head_name}" before delivering.`,
          );
        }
        const {sizeRow, newItemTotal} = await upsertItemSizeDelta(client, {
          itemId: invItem.id,
          sizeLabel: requestedSize,
          delta: -coupon.quantity,
          allowCreate: false,
          itemLabel: invItem.item_name,
          storeLabel,
        });
        usedSizeLabel = sizeRow.sizeLabel;
        nextQty = newItemTotal;
        const refInvRes = await client.query(
          `SELECT id, owner_id AS "ownerId",
                  CASE WHEN COALESCE(is_common, FALSE) OR branch_id IS NULL THEN 'COMMON' ELSE branch_id END AS "branchId",
                  COALESCE(is_common, FALSE) OR branch_id IS NULL AS "isCommon",
                  fee_head_id AS "feeHeadId",
                  item_name AS "itemName", category, stock_qty AS "stockQty",
                  reorder_level AS "reorderLevel", unit_price AS "unitPrice",
                  COALESCE(has_sizes, FALSE) AS "hasSizes"
           FROM inventory_items WHERE id = $1`,
          [invItem.id],
        );
        [updatedItem] = await attachInventorySizes(client, refInvRes.rows);
      } else {
        if (invItem.stock_qty < coupon.quantity) {
          throw new HttpError(
            400,
            `Insufficient stock in ${storeLabel}. Available: ${invItem.stock_qty}, Required: ${coupon.quantity}.`,
          );
        }
        const updInvRes = await client.query(
          `UPDATE inventory_items SET stock_qty = $1 WHERE id = $2
           RETURNING id, owner_id AS "ownerId",
                     CASE WHEN COALESCE(is_common, FALSE) OR branch_id IS NULL THEN 'COMMON' ELSE branch_id END AS "branchId",
                     COALESCE(is_common, FALSE) OR branch_id IS NULL AS "isCommon",
                     fee_head_id AS "feeHeadId",
                     item_name AS "itemName", category, stock_qty AS "stockQty",
                     reorder_level AS "reorderLevel", unit_price AS "unitPrice",
                     COALESCE(has_sizes, FALSE) AS "hasSizes"`,
          [nextQty, invItem.id],
        );
        [updatedItem] = await attachInventorySizes(client, updInvRes.rows);
      }

      const cleanNote = clampStr((input.note || '').trim(), 300);
      const todayIso = new Date().toISOString().slice(0, 10);

      const movId = sanitizeId(`mov-${Date.now()}-${Math.floor(Math.random() * 10000)}`);
      await client.query(
        `INSERT INTO inventory_movements (
           id, owner_id, item_id, movement_type, quantity_delta, stock_after, size_label,
           from_branch_id, student_id, student_name, student_admission_no, note, performed_by
         )
         VALUES ($1,'demo-owner',$2,'issue_student',$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          movId,
          invItem.id,
          -coupon.quantity,
          nextQty,
          usedSizeLabel,
          storeBranchId,
          coupon.student_id,
          coupon.student_name,
          coupon.student_admission_no,
          cleanNote
            ? `Coupon ${coupon.coupon_code} redeemed${usedSizeLabel ? ` (Size ${usedSizeLabel})` : ''} · ${cleanNote}`
            : `Coupon ${coupon.coupon_code} redeemed${usedSizeLabel ? ` (Size ${usedSizeLabel})` : ''}`,
          clampStr(actor.name, 100),
        ],
      );

      const issueId = sanitizeId(`iss-${Date.now()}-${Math.floor(Math.random() * 10000)}`);
      await client.query(
        `INSERT INTO inventory_student_issues (
           id, owner_id, item_id, branch_id, student_id, student_name,
           student_admission_no, class_name, division_name, student_branch_id,
           quantity, size_label, issued_date, note, issued_by, coupon_id, coupon_code, receipt_no
         )
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [
          issueId,
          invItem.id,
          isCommonStore ? null : storeBranchId,
          coupon.student_id,
          coupon.student_name,
          coupon.student_admission_no,
          coupon.class_name,
          coupon.division_name,
          coupon.branch_id,
          coupon.quantity,
          usedSizeLabel,
          todayIso,
          cleanNote || `Delivered via Coupon ${coupon.coupon_code}${usedSizeLabel ? ` (Size ${usedSizeLabel})` : ''}`,
          clampStr(actor.name, 100),
          coupon.id,
          coupon.coupon_code,
          coupon.receipt_no,
        ],
      );

      const cashAmount = isCodPending ? coupon.cash_due_amount : 0;
      const finalNote = isCodPending
        ? cleanNote
          ? `COD cash collected (₹${cashAmount.toLocaleString('en-IN')}) · ${cleanNote}`
          : `COD cash collected (₹${cashAmount.toLocaleString('en-IN')})`
        : cleanNote;

      await client.query(
        `UPDATE store_coupons
         SET status = 'Collected',
             delivered_branch_id = $1,
             delivered_item_id = $2,
             delivered_by = $3,
             delivered_by_role = $4,
             delivered_note = $5,
             collected_at = NOW(),
             paid_amount = CASE WHEN $7 THEN $8 ELSE paid_amount END,
             payment_status = CASE WHEN $7 THEN 'Paid' ELSE payment_status END,
             cash_due_amount = CASE WHEN $7 THEN 0 ELSE cash_due_amount END,
             cash_collected_at = CASE WHEN $7 THEN NOW() ELSE cash_collected_at END,
             cash_collected_by = CASE WHEN $7 THEN $3 ELSE cash_collected_by END
         WHERE id = $6`,
        [
          storeBranchId,
          invItem.id,
          clampStr(actor.name, 100),
          clampStr(actor.roleLabel, 48),
          finalNote,
          coupon.id,
          isCodPending,
          cashAmount,
        ],
      );

      let updatedPurchase = null;
      if (isCodPending && coupon.source === 'store_purchase' && coupon.transaction_id) {
        const purRes = await client.query<{
          id: string;
          total_amount: number;
          paid_amount: number;
          cash_due_amount: number;
          items: Array<Record<string, unknown>>;
        }>(
          `SELECT id, total_amount, COALESCE(paid_amount, 0)::int AS paid_amount,
                  COALESCE(cash_due_amount, 0)::int AS cash_due_amount, items
           FROM store_purchases
           WHERE id = $1
           LIMIT 1
           FOR UPDATE`,
          [coupon.transaction_id],
        );
        const pur = purRes.rows[0];
        if (pur) {
          const nextPaid = Math.min(pur.total_amount, pur.paid_amount + cashAmount);
          const nextDue = Math.max(0, pur.total_amount - nextPaid);
          const nextPaymentStatus = nextDue === 0 ? 'Paid' : 'Partial Cash';
          const nextStatus = nextDue === 0 ? 'Completed' : 'Partial Cash';
          const nowIso = new Date().toISOString();
          const nextItems = Array.isArray(pur.items)
            ? pur.items.map((line) =>
                String(line.feeHeadId || '') === coupon.fee_head_id
                  ? {
                      ...line,
                      paidAmount: Number(line.lineTotal) || cashAmount,
                      cashDueAmount: 0,
                      paymentStatus: 'Paid',
                      cashCollectedAt: nowIso,
                      cashCollectedBy: actor.name,
                    }
                  : line,
              )
            : pur.items;

          await client.query(
            `UPDATE store_purchases
             SET paid_amount = $1,
                 cash_due_amount = $2,
                 payment_status = $3,
                 status = $4,
                 items = $5::jsonb,
                 forwarded_to_parent = TRUE,
                 forwarded_at = NOW(),
                 cash_collected_at = NOW(),
                 cash_collected_by = $6
             WHERE id = $7`,
            [
              nextPaid,
              nextDue,
              nextPaymentStatus,
              nextStatus,
              JSON.stringify(nextItems),
              clampStr(actor.name, 120),
              pur.id,
            ],
          );

          const reloadedPur = await client.query(
            `SELECT ${STORE_PURCHASE_SELECT}
             FROM store_purchases sp
             LEFT JOIN branches b ON b.id = sp.branch_id
             WHERE sp.id = $1`,
            [pur.id],
          );
          updatedPurchase = reloadedPur.rows[0] || null;
        }
      }

      const fullCpnRes = await client.query(
        `SELECT ${COUPON_JOIN_SELECT}
         FROM store_coupons c
         LEFT JOIN branches sb ON sb.id = c.branch_id
         LEFT JOIN branches db ON db.id = c.delivered_branch_id
         LEFT JOIN LATERAL (
           SELECT id, status, review_note
           FROM coupon_fee_transfer_requests tr
           WHERE tr.coupon_id = c.id
           ORDER BY tr.created_at DESC
           LIMIT 1
         ) req ON TRUE
         WHERE c.id = $1`,
        [coupon.id],
      );

      const auditLog = await auditRepository.append(
        {
          action: isCodPending ? 'COD Cash Collected & Item Delivered' : 'Store Coupon Redeemed',
          module: 'School Store',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: isCommonStore ? 'ALL' : storeBranchId,
          details: isCodPending
            ? `Collected ₹${cashAmount.toLocaleString('en-IN')} cash on delivery and delivered ${coupon.quantity} × ${coupon.fee_head_name} to ${coupon.student_name} (${coupon.student_admission_no}) using coupon ${coupon.coupon_code} from ${storeLabel}. Receipt auto-sent to parent (Other Collections). Remaining stock: ${nextQty}.`
            : `Delivered ${coupon.quantity} × ${coupon.fee_head_name} to ${coupon.student_name} (${coupon.student_admission_no}) using coupon ${coupon.coupon_code} from ${storeLabel}. Remaining stock: ${nextQty}.`,
        },
        client,
      );

      return {coupon: fullCpnRes.rows[0], item: updatedItem, purchase: updatedPurchase, auditLog};
    });
  },

  async requestTransferToAcademicFee(
    couponId: string,
    input: z.infer<typeof requestCouponFeeTransferSchema>,
    actor: ActorContext,
  ) {
    await ensureStoreCouponSchema();
    if (actor.role !== 'parent') {
      throw new HttpError(403, 'Only parents can request transferring a coupon to Academic Fee.');
    }

    return withTransaction(async (client) => {
      const activeSession = await getActiveAcademicSessionName(client, actor);
      const parentIds = await resolveParentStudentIdsForSession(
        client,
        actor.parentStudentId,
        activeSession,
      );
      const cpnRes = await client.query<{
        id: string;
        coupon_code: string;
        student_id: string;
        student_name: string;
        branch_id: string;
        academic_year: string;
        fee_head_id: string;
        fee_head_name: string;
        paid_amount: number;
        payment_status: string;
        status: string;
      }>(
        `SELECT id, coupon_code, student_id, student_name, branch_id, academic_year, fee_head_id, fee_head_name,
                paid_amount, COALESCE(payment_status, 'Paid') AS payment_status, status
         FROM store_coupons WHERE id = $1 LIMIT 1 FOR UPDATE`,
        [couponId],
      );
      const coupon = cpnRes.rows[0];
      if (!coupon) throw new HttpError(404, 'Store coupon not found.');
      if (!parentIds.includes(coupon.student_id)) {
        throw new HttpError(403, 'You can only request transfers for your own child.');
      }
      if (coupon.payment_status === 'Pending Cash') {
        throw new HttpError(
          400,
          'Cash on Delivery coupons cannot be transferred to Academic Fee because cash has not been paid yet.',
        );
      }
      if (coupon.status !== 'Active') {
        throw new HttpError(
          400,
          `Only active unredeemed coupons can be transferred to Academic Fee (current status: ${coupon.status}).`,
        );
      }

      const existingReq = await client.query<{id: string}>(
        `SELECT id FROM coupon_fee_transfer_requests WHERE coupon_id = $1 AND status = 'Pending' LIMIT 1`,
        [coupon.id],
      );
      if (existingReq.rows[0]) {
        throw new HttpError(409, 'A transfer request is already pending for this coupon.');
      }

      const reqId = sanitizeId(`ctrf-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
      const cleanReason = clampStr((input.reason || '').trim(), 300);
      await client.query(
        `INSERT INTO coupon_fee_transfer_requests (
           id, owner_id, coupon_id, student_id, student_name, branch_id,
           academic_year, fee_head_id, fee_head_name, amount, reason, requested_by, status
         )
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'Pending')`,
        [
          reqId,
          coupon.id,
          coupon.student_id,
          coupon.student_name,
          coupon.branch_id,
          coupon.academic_year,
          coupon.fee_head_id,
          coupon.fee_head_name,
          coupon.paid_amount,
          cleanReason,
          clampStr(actor.name, 120),
        ],
      );

      const fullReqRes = await client.query(
        `SELECT ${TRANSFER_REQ_SELECT}
         FROM coupon_fee_transfer_requests r
         LEFT JOIN store_coupons c ON c.id = r.coupon_id
         LEFT JOIN branches b ON b.id = r.branch_id
         WHERE r.id = $1`,
        [reqId],
      );

      const auditLog = await auditRepository.append(
        {
          action: 'Coupon to Academic Fee Requested',
          module: 'Fees',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: coupon.branch_id,
          details: `Parent requested transferring coupon ${coupon.coupon_code} (${coupon.fee_head_name}, ₹${coupon.paid_amount.toLocaleString('en-IN')}) for ${coupon.student_name} to Academic Fee.${cleanReason ? ` Reason: ${cleanReason}` : ''}`,
        },
        client,
      );

      return {transferRequest: fullReqRes.rows[0], auditLog};
    });
  },

  async listTransferRequests(actor: ActorContext) {
    await ensureStoreCouponSchema();
    const activeSession = await getActiveAcademicSessionName(pool, actor);

    if (actor.role === 'parent') {
      const parentIds = await resolveParentStudentIdsForSession(
        pool,
        actor.parentStudentId,
        activeSession,
      );
      if (parentIds.length === 0) return [];
      const res = await pool.query(
        `SELECT ${TRANSFER_REQ_SELECT}
         FROM coupon_fee_transfer_requests r
         LEFT JOIN store_coupons c ON c.id = r.coupon_id
         LEFT JOIN branches b ON b.id = r.branch_id
         WHERE r.academic_year = $1 AND r.student_id = ANY($2::text[])
         ORDER BY CASE WHEN r.status = 'Pending' THEN 0 ELSE 1 END, r.created_at DESC`,
        [activeSession, parentIds],
      );
      return res.rows;
    }

    if (actor.role === 'branch_head') {
      const res = await pool.query(
        `SELECT ${TRANSFER_REQ_SELECT}
         FROM coupon_fee_transfer_requests r
         LEFT JOIN store_coupons c ON c.id = r.coupon_id
         LEFT JOIN branches b ON b.id = r.branch_id
         WHERE r.academic_year = $1 AND r.branch_id = $2
         ORDER BY CASE WHEN r.status = 'Pending' THEN 0 ELSE 1 END, r.created_at DESC`,
        [activeSession, actor.assignedBranchId],
      );
      return res.rows;
    }

    const res = await pool.query(
      `SELECT ${TRANSFER_REQ_SELECT}
       FROM coupon_fee_transfer_requests r
       LEFT JOIN store_coupons c ON c.id = r.coupon_id
       LEFT JOIN branches b ON b.id = r.branch_id
       WHERE r.academic_year = $1
       ORDER BY CASE WHEN r.status = 'Pending' THEN 0 ELSE 1 END, r.created_at DESC`,
      [activeSession],
    );
    return res.rows;
  },

  async decideTransferRequest(
    requestId: string,
    input: z.infer<typeof decideCouponFeeTransferSchema>,
    actor: ActorContext,
  ) {
    await ensureStoreCouponSchema();
    if (
      actor.role !== 'super_admin' &&
      actor.role !== 'admin' &&
      actor.role !== 'principal' &&
      actor.role !== 'vice_principal' &&
      actor.role !== 'branch_head'
    ) {
      throw new HttpError(403, 'You are not permitted to review coupon transfer requests.');
    }

    return withTransaction(async (client) => {
      const reqRes = await client.query<{
        id: string;
        coupon_id: string;
        student_id: string;
        student_name: string;
        branch_id: string;
        academic_year: string;
        fee_head_id: string;
        fee_head_name: string;
        amount: number;
        status: string;
      }>(
        `SELECT id, coupon_id, student_id, student_name, branch_id, academic_year, fee_head_id, fee_head_name, amount, status
         FROM coupon_fee_transfer_requests
         WHERE id = $1 LIMIT 1 FOR UPDATE`,
        [requestId],
      );
      const reqRow = reqRes.rows[0];
      if (!reqRow) throw new HttpError(404, 'Coupon transfer request not found.');
      if (actor.role === 'branch_head' && reqRow.branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head can only review requests for their assigned branch.');
      }
      if (reqRow.status !== 'Pending') {
        throw new HttpError(409, `This request is already ${reqRow.status.toLowerCase()}.`);
      }

      const cpnRes = await client.query<{
        id: string;
        coupon_code: string;
        status: string;
        paid_amount: number;
        source: string;
      }>(
        `SELECT id, coupon_code, status, paid_amount, COALESCE(source, 'fee_head') AS source FROM store_coupons WHERE id = $1 FOR UPDATE`,
        [reqRow.coupon_id],
      );
      const coupon = cpnRes.rows[0];
      if (!coupon) throw new HttpError(404, 'Linked store coupon not found.');

      const cleanNote = clampStr((input.reviewNote || '').trim(), 300);
      await client.query(
        `UPDATE coupon_fee_transfer_requests
         SET status = $1,
             reviewed_by = $2,
             reviewed_by_role = $3,
             review_note = $4,
             reviewed_at = NOW()
         WHERE id = $5`,
        [input.decision, clampStr(actor.name, 120), clampStr(actor.roleLabel, 48), cleanNote, reqRow.id],
      );

      let transaction = null;
      let studentUpdate = null;

      if (input.decision === 'Approved') {
        if (coupon.status !== 'Active') {
          throw new HttpError(
            409,
            `Cannot approve transfer because coupon ${coupon.coupon_code} is already ${coupon.status.toLowerCase()}.`,
          );
        }
        await client.query(
          `UPDATE store_coupons SET status = 'Transferred to Fee' WHERE id = $1`,
          [coupon.id],
        );

        const stuRes = await client.query<{
          id: string;
          branch_id: string;
          class_name: string;
          discount_amount: number;
          paid_amount: number;
          fee_override: boolean;
          fee_structure_id: string | null;
          fee_head_amounts: Record<string, number> | null;
          fee_head_discounts: Record<string, FeeHeadDiscountRule> | null;
        }>(
          `SELECT id, branch_id, class_name, discount_amount, paid_amount,
                  COALESCE(fee_override, FALSE) AS fee_override,
                  fee_structure_id,
                  COALESCE(fee_head_amounts, '{}'::jsonb) AS fee_head_amounts,
                  COALESCE(fee_head_discounts, '{}'::jsonb) AS fee_head_discounts
           FROM students WHERE id = $1 AND academic_year = $2 FOR UPDATE`,
          [reqRow.student_id, reqRow.academic_year],
        );
        const stu = stuRes.rows[0];
        if (!stu) throw new HttpError(404, 'Student not found.');

        const creditAmount = Math.max(0, Math.round(reqRow.amount || coupon.paid_amount));
        const nextDiscountAmount = Math.max(0, stu.discount_amount + creditAmount);
        const currentDiscounts = stu.fee_head_discounts || {};
        const hasHeadDiscounts = Object.values(currentDiscounts).some(
          (d) => Number(d?.value) > 0,
        );
        let nextHeadDiscounts = currentDiscounts;

        // Find Academic Fee head for head_allocations credit record
        const acadRes = await client.query<{id: string}>(
          `SELECT id FROM fee_heads WHERE LOWER(name) LIKE '%academic%' OR LOWER(name) LIKE '%tuition%' ORDER BY sort_order ASC LIMIT 1`,
        );
        const acadHeadId = acadRes.rows[0]?.id || 'fh-academic';
        const targetDiscountHeadId =
          coupon.source === 'store_purchase' ? acadHeadId : reqRow.fee_head_id;

        if (hasHeadDiscounts) {
          const matchedFs = await findStructureForBranchClass(client, stu.branch_id, stu.class_name);
          const useCustom =
            stu.fee_override &&
            stu.fee_head_amounts &&
            Object.keys(stu.fee_head_amounts).length > 0;
          const baseHeadAmt = useCustom
            ? Math.max(0, Math.round(Number(stu.fee_head_amounts?.[targetDiscountHeadId]) || 0))
            : Math.max(0, Math.round(Number(matchedFs?.headAmounts?.[targetDiscountHeadId]) || 0));
          const prevDisc = computeHeadDiscountRupees(
            baseHeadAmt,
            currentDiscounts[targetDiscountHeadId],
          );
          nextHeadDiscounts = {
            ...currentDiscounts,
            [targetDiscountHeadId]: {
              type: 'fixed',
              value: Math.min(baseHeadAmt || prevDisc + creditAmount, prevDisc + creditAmount),
            },
          };
          await client.query(
            `UPDATE students SET discount_amount = $1, fee_head_discounts = $2::jsonb WHERE id = $3 AND academic_year = $4`,
            [nextDiscountAmount, JSON.stringify(nextHeadDiscounts), stu.id, reqRow.academic_year],
          );
        } else {
          await client.query(
            `UPDATE students SET discount_amount = $1 WHERE id = $2 AND academic_year = $3`,
            [nextDiscountAmount, stu.id, reqRow.academic_year],
          );
        }

        const brRes = await client.query<{receipt_prefix: string}>(
          'SELECT receipt_prefix FROM branches WHERE id = $1',
          [stu.branch_id],
        );
        const prefix = brRes.rows[0]?.receipt_prefix || 'SK-26';
        const cntRes = await client.query<{cnt: string}>(
          'SELECT COUNT(*)::text AS cnt FROM fee_transactions WHERE academic_year = $1',
          [reqRow.academic_year],
        );
        const seq = Number(cntRes.rows[0]?.cnt || 0) + 151;
        const receiptNo = `${prefix}-CT-${String(seq).padStart(3, '0')}`;
        const txId = sanitizeId(`tx-ct-${Date.now()}`);
        const todayIso = new Date().toISOString().slice(0, 10);

        const txRes = await client.query(
          `INSERT INTO fee_transactions (
             id, owner_id, receipt_no, student_id, branch_id, academic_year,
             amount, discount, payment_mode, fee_head, date, status, remarks,
             forwarded_to_parent, forwarded_at, head_allocations, tx_type
           )
           VALUES ($1,'demo-owner',$2,$3,$4,$5,0,$6,'Coupon Transfer',$7,$8,'Completed',$9,TRUE,NOW(),$10::jsonb,'coupon_transfer')
           RETURNING id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId",
                     branch_id AS "branchId", COALESCE(academic_year, '') AS "academicYear",
                     amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead",
                     date, status, remarks, screenshot_url AS "screenshotUrl",
                     COALESCE(forwarded_to_parent, TRUE) AS "forwardedToParent",
                     forwarded_at::text AS "forwardedAt",
                     COALESCE(head_allocations, '{}'::jsonb) AS "headAllocations",
                     COALESCE(tx_type, 'payment') AS "txType"`,
          [
            txId,
            receiptNo,
            stu.id,
            stu.branch_id,
            reqRow.academic_year,
            creditAmount,
            clampStr(`Academic Fee (From ${reqRow.fee_head_name})`, 300),
            todayIso,
            clampStr(
              `Store coupon ${coupon.coupon_code} (${reqRow.fee_head_name}) transferred to Academic Fee.${cleanNote ? ` Note: ${cleanNote}` : ''}`,
              240,
            ),
            JSON.stringify({[acadHeadId]: creditAmount}),
          ],
        );
        transaction = txRes.rows[0];
        studentUpdate = {
          id: stu.id,
          discountAmount: nextDiscountAmount,
          feeHeadDiscounts: nextHeadDiscounts,
        };
      }

      const [fullReqRes, fullCpnRes] = await Promise.all([
        client.query(
          `SELECT ${TRANSFER_REQ_SELECT}
           FROM coupon_fee_transfer_requests r
           LEFT JOIN store_coupons c ON c.id = r.coupon_id
           LEFT JOIN branches b ON b.id = r.branch_id
           WHERE r.id = $1`,
          [reqRow.id],
        ),
        client.query(
          `SELECT ${COUPON_JOIN_SELECT}
           FROM store_coupons c
           LEFT JOIN branches sb ON sb.id = c.branch_id
           LEFT JOIN branches db ON db.id = c.delivered_branch_id
           LEFT JOIN LATERAL (
             SELECT id, status, review_note
             FROM coupon_fee_transfer_requests tr
             WHERE tr.coupon_id = c.id
             ORDER BY tr.created_at DESC
             LIMIT 1
           ) req ON TRUE
           WHERE c.id = $1`,
          [coupon.id],
        ),
      ]);

      const auditLog = await auditRepository.append(
        {
          action:
            input.decision === 'Approved'
              ? 'Coupon Transferred to Academic Fee'
              : 'Coupon Fee Transfer Rejected',
          module: 'Fees',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: reqRow.branch_id,
          details: `${actor.roleLabel} ${input.decision.toLowerCase()} transfer of coupon ${coupon.coupon_code} (${reqRow.fee_head_name}, ₹${reqRow.amount.toLocaleString('en-IN')}) for ${reqRow.student_name}.${cleanNote ? ` Note: ${cleanNote}` : ''}`,
        },
        client,
      );

      // Keep getActiveHeadIds imported/used for future fee recalculations if needed
      void getActiveHeadIds;

      return {
        transferRequest: fullReqRes.rows[0],
        coupon: fullCpnRes.rows[0],
        transaction,
        studentUpdate,
        auditLog,
      };
    });
  },
};
