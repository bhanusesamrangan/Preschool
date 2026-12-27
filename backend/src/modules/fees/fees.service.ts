import {z} from 'zod';
import {PoolClient} from 'pg';
import {pool, withTransaction} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {auditRepository} from '../audit/audit.repository.js';
import {HttpError} from '../../middleware/requireRole.js';
import {
  getActiveAcademicSessionName,
  resolveParentStudentIdsForSession,
} from '../../db/sessionPartitions.js';
import {
  computeHeadDiscountTotal,
  computeStructureTotal,
  FeeHeadDiscountRule,
  FeeStructureRow,
  getActiveHeadIds,
  STUDENT_RETURNING_COLS,
  syncStudentsForStructure,
} from './feeStructureSync.js';
import {
  ensureStoreCouponSchema,
  evaluateAndIssueStoreCouponsForStudent,
  revokeUnredeemedCouponsOnReceiptCancel,
} from './storeCoupons.service.js';

export const createFeeHeadSchema = z.object({
  name: z.string().min(2).max(80),
  frequency: z.enum(['One-Time', 'Annual', 'Term', 'Monthly']).default('Annual'),
  isOptional: z.boolean().default(false),
  isActive: z.boolean().default(true),
  isStoreCoupon: z.boolean().optional().default(false),
  qtyPerStudent: z.number().int().min(1, 'Qty per student must be at least 1').max(50).optional().default(1),
  description: z.string().max(240).default(''),
});

export const updateFeeHeadSchema = z.object({
  name: z.string().min(2).max(80),
  frequency: z.enum(['One-Time', 'Annual', 'Term', 'Monthly']),
  isOptional: z.boolean(),
  isActive: z.boolean(),
  isStoreCoupon: z.boolean().optional().default(false),
  qtyPerStudent: z.number().int().min(1, 'Qty per student must be at least 1').max(50).optional().default(1),
  description: z.string().max(240).default(''),
});

export const updateFeeStructureSchema = z.object({
  id: z.string().optional(),
  branchId: z.string().min(1),
  className: z.string().min(1, 'Class name is required').max(32),
  headAmounts: z.record(z.string(), z.number().min(0)).optional(),
  admissionFee: z.number().min(0).default(0),
  tuitionFee: z.number().min(0).default(0),
  termFee: z.number().min(0).default(0),
  daycareFee: z.number().min(0).default(0),
  kitActivityFee: z.number().min(0).default(0),
  transportFee: z.number().min(0).default(0),
});

export const collectPaymentSchema = z.object({
  studentId: z.string().min(1),
  amount: z.number().min(0),
  discount: z.number().min(0).default(0),
  paymentMode: z.enum(['Cash', 'Cheque']),
  feeHead: z.string().min(2).max(300),
  feeHeads: z.array(z.string().min(1).max(80)).optional(),
  headAllocations: z.record(z.string(), z.number().min(0)).optional(),
  remarks: z.string().max(240).default('Fee payment recorded'),
  screenshotUrl: z.string().max(500).nullable().optional(),
});

export const parentOnlinePaymentSchema = z.object({
  studentId: z.string().min(1),
  amount: z.number().min(1, 'Payment amount must be greater than zero'),
  feeHead: z.string().min(2).max(300),
  feeHeads: z.array(z.string().min(1).max(80)).optional(),
  headAllocations: z.record(z.string(), z.number().min(0)).optional(),
  gatewayChannel: z.enum(['UPI', 'Card', 'Net Banking']).default('UPI'),
  gatewayReference: z.string().max(120).optional(),
});

const TX_RETURNING_COLS = `id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", COALESCE(academic_year, '') AS "academicYear", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks, screenshot_url AS "screenshotUrl", COALESCE(forwarded_to_parent, TRUE) AS "forwardedToParent", forwarded_at::text AS "forwardedAt", COALESCE(head_allocations, '{}'::jsonb) AS "headAllocations", COALESCE(tx_type, 'payment') AS "txType"`;

let txColumnsEnsured = false;
async function ensureTransactionColumns(): Promise<void> {
  if (txColumnsEnsured) return;
  await pool.query(`
    ALTER TABLE fee_transactions ALTER COLUMN fee_head TYPE TEXT;
    ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS screenshot_url TEXT;
    ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS forwarded_to_parent BOOLEAN NOT NULL DEFAULT TRUE;
    ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS forwarded_at TIMESTAMPTZ;
    ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS head_allocations JSONB NOT NULL DEFAULT '{}'::jsonb;
    ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS tx_type VARCHAR(32) NOT NULL DEFAULT 'payment';
    ALTER TABLE fee_transactions ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32) NOT NULL DEFAULT '';
  `);
  txColumnsEnsured = true;
}

const STRUCTURE_SELECT = `id, owner_id AS "ownerId", branch_id AS "branchId", class_name AS "className", admission_fee AS "admissionFee", tuition_fee AS "tuitionFee", term_fee AS "termFee", daycare_fee AS "daycareFee", kit_activity_fee AS "kitActivityFee", transport_fee AS "transportFee", COALESCE(head_amounts, '{}'::jsonb) AS "headAmounts"`;

function normalizeHeadAmounts<
  T extends {
    admissionFee: number;
    tuitionFee: number;
    termFee: number;
    kitActivityFee: number;
    transportFee: number;
    headAmounts?: Record<string, number> | null;
  },
>(row: T): T & {headAmounts: Record<string, number>} {
  const existing = row.headAmounts && typeof row.headAmounts === 'object' ? row.headAmounts : {};
  return {
    ...row,
    headAmounts: existing,
  };
}

async function syncAllStructuresTaggedStudents(client: PoolClient) {
  const [activeHeadIds, structRes, customHeadStuRes] = await Promise.all([
    getActiveHeadIds(client),
    client.query<FeeStructureRow>(`SELECT ${STRUCTURE_SELECT} FROM fee_structures`),
    client.query<{
      id: string;
      fee_head_amounts: Record<string, number>;
      fee_head_discounts: Record<string, FeeHeadDiscountRule>;
    }>(
      `SELECT id, fee_head_amounts, COALESCE(fee_head_discounts, '{}'::jsonb) AS fee_head_discounts
       FROM students
       WHERE COALESCE(fee_override, FALSE) = TRUE
         AND COALESCE(fee_head_amounts, '{}'::jsonb) <> '{}'::jsonb`,
    ),
  ]);
  const updatedById = new Map<string, Record<string, unknown>>();
  for (const row of structRes.rows) {
    const normalized = normalizeHeadAmounts(row);
    const updated = await syncStudentsForStructure(client, normalized, activeHeadIds);
    for (const stu of updated) {
      updatedById.set(String(stu.id), stu);
    }
  }
  for (const customStu of customHeadStuRes.rows) {
    const amounts = customStu.fee_head_amounts || {};
    const total =
      activeHeadIds.length > 0
        ? activeHeadIds.reduce((sum, hId) => sum + (Number(amounts[hId]) || 0), 0)
        : Object.values(amounts).reduce((sum, v) => sum + (Number(v) || 0), 0);
    const hasHeadDiscounts =
      customStu.fee_head_discounts && Object.keys(customStu.fee_head_discounts).length > 0;
    const updRes = hasHeadDiscounts
      ? await client.query(
          `UPDATE students SET annual_fee = $1, discount_amount = $2 WHERE id = $3 RETURNING ${STUDENT_RETURNING_COLS}`,
          [
            Math.round(total),
            computeHeadDiscountTotal(amounts, customStu.fee_head_discounts, activeHeadIds),
            customStu.id,
          ],
        )
      : await client.query(
          `UPDATE students SET annual_fee = $1 WHERE id = $2 RETURNING ${STUDENT_RETURNING_COLS}`,
          [Math.round(total), customStu.id],
        );
    if (updRes.rows[0]) {
      updatedById.set(String(customStu.id), updRes.rows[0]);
    }
  }
  return Array.from(updatedById.values());
}

async function insertFeePaymentRecord(params: {
  studentId: string;
  amount: number;
  discount: number;
  paymentMode: string;
  feeHead: string;
  feeHeads?: string[];
  headAllocations?: Record<string, number>;
  remarks: string;
  screenshotUrl?: string | null;
  auditAction: string;
  actor: ActorContext;
}) {
  await ensureTransactionColumns();
  await ensureStoreCouponSchema();
  return withTransaction(async (client) => {
    const stuRes = await client.query<{
      id: string;
      name: string;
      branch_id: string;
      academic_year: string | null;
      parent_name: string;
      parent_phone: string;
      parent_email: string;
      paid_amount: number;
      discount_amount: number;
    }>(
      'SELECT id, name, branch_id, academic_year, parent_name, parent_phone, parent_email, paid_amount, discount_amount FROM students WHERE id = $1',
      [params.studentId],
    );
    const student = stuRes.rows[0];
    if (!student) throw new HttpError(404, 'Student not found');
    if (params.actor.role === 'branch_head' && student.branch_id !== params.actor.assignedBranchId) {
      throw new HttpError(403, 'Branch Head can only collect fees for their assigned branch.');
    }
    if (params.actor.role === 'parent' && params.actor.parentStudentId !== student.id) {
      throw new HttpError(403, 'Parents can only pay fees for their own enrolled child.');
    }

    const brRes = await client.query<{receipt_prefix: string; academic_year: string}>(
      'SELECT receipt_prefix, academic_year FROM branches WHERE id = $1',
      [student.branch_id],
    );
    const prefix = brRes.rows[0]?.receipt_prefix || 'SK-26';
    const studentAcademicYear =
      student.academic_year?.trim() || brRes.rows[0]?.academic_year || '2026-27';
    const cntRes = await client.query<{cnt: string}>(
      'SELECT COUNT(*)::text AS cnt FROM fee_transactions WHERE academic_year = $1',
      [studentAcademicYear],
    );
    const seq = Number(cntRes.rows[0]?.cnt || 0) + 151;
    const receiptNo = `${prefix}-${String(seq).padStart(4, '0')}`;
    const id = sanitizeId(`tx-${Date.now()}`);
    const todayIso = '2026-12-08';

    const resolvedFeeHead =
      params.feeHeads && params.feeHeads.length > 0
        ? params.feeHeads.map((h) => h.trim()).filter(Boolean).join(' + ')
        : params.feeHead;
    const resolvedScreenshotUrl =
      params.paymentMode === 'Cheque' && params.screenshotUrl
        ? clampStr(params.screenshotUrl, 500)
        : null;

    const cleanAmount = Math.max(0, Math.round(params.amount));
    const cleanDiscount = Math.max(0, Math.round(params.discount));

    const sanitizedAlloc: Record<string, number> = {};
    if (params.headAllocations && typeof params.headAllocations === 'object') {
      for (const [k, v] of Object.entries(params.headAllocations)) {
        const amt = Math.max(0, Math.round(Number(v) || 0));
        if (amt > 0) sanitizedAlloc[k] = amt;
      }
    }
    if (Object.keys(sanitizedAlloc).length === 0 && cleanAmount > 0) {
      const singleNames = (params.feeHeads && params.feeHeads.length > 0
        ? params.feeHeads
        : params.feeHead.split('+')
      )
        .map((s) => s.trim())
        .filter(Boolean);
      if (singleNames.length === 1) {
        const hMatch = await client.query<{id: string}>(
          'SELECT id FROM fee_heads WHERE LOWER(name) = LOWER($1) LIMIT 1',
          [singleNames[0]],
        );
        if (hMatch.rows[0]) {
          sanitizedAlloc[hMatch.rows[0].id] = cleanAmount;
        }
      }
    }

    const txRes = await client.query(
      `INSERT INTO fee_transactions (id, owner_id, receipt_no, student_id, branch_id, academic_year, amount, discount, payment_mode, fee_head, date, status, remarks, screenshot_url, forwarded_to_parent, forwarded_at, head_allocations, tx_type)
       VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,'Completed',$11,$12,TRUE,NOW(),$13::jsonb,'payment')
       RETURNING ${TX_RETURNING_COLS}`,
      [
        id,
        receiptNo,
        student.id,
        student.branch_id,
        studentAcademicYear,
        cleanAmount,
        cleanDiscount,
        params.paymentMode,
        clampStr(resolvedFeeHead, 300),
        todayIso,
        clampStr(params.remarks || 'Fee payment recorded', 240),
        resolvedScreenshotUrl,
        JSON.stringify(sanitizedAlloc),
      ],
    );

    const nextPaid = student.paid_amount + cleanAmount;
    const nextDiscount = student.discount_amount + cleanDiscount;

    await client.query(
      'UPDATE students SET paid_amount = $1, discount_amount = $2 WHERE id = $3',
      [nextPaid, nextDiscount, student.id],
    );

    const issuedCoupons = await evaluateAndIssueStoreCouponsForStudent(
      client,
      student.id,
      studentAcademicYear,
      id,
      receiptNo,
    );

    const parentContact = student.parent_email || student.parent_phone || student.parent_name;
    const couponSummary =
      issuedCoupons.length > 0
        ? ` Issued ${issuedCoupons.length} store coupon(s).`
        : '';
    const auditLog = await auditRepository.append(
      {
        action: params.auditAction,
        module: 'Fees',
        actorName: params.actor.name,
        actorRole: params.actor.roleLabel,
        branchId: student.branch_id,
        details: `Collected ₹${cleanAmount.toLocaleString('en-IN')} (${params.paymentMode}) for ${student.name} (${resolvedFeeHead}). Receipt ${receiptNo} auto-generated and forwarded to parent ${student.parent_name} (${parentContact}).${couponSummary}`,
      },
      client,
    );

    return {
      transaction: txRes.rows[0],
      studentUpdate: {id: student.id, paidAmount: nextPaid, discountAmount: nextDiscount},
      issuedCoupons,
      auditLog,
    };
  });
}

export const feesService = {
  async listHeads() {
    await ensureStoreCouponSchema();
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", name, frequency, is_optional AS "isOptional", is_active AS "isActive", COALESCE(is_store_coupon, FALSE) AS "isStoreCoupon", GREATEST(COALESCE(qty_per_student, 1), 1)::int AS "qtyPerStudent", sort_order AS "sortOrder", description
       FROM fee_heads
       ORDER BY sort_order ASC, created_at ASC, name ASC`,
    );
    return res.rows;
  },

  async createHead(input: z.infer<typeof createFeeHeadSchema>, actor: ActorContext) {
    await ensureStoreCouponSchema();
    const cleanName = clampStr(input.name, 80);
    const isStoreCoupon = Boolean(input.isStoreCoupon);
    const qtyPerStudent = isStoreCoupon ? Math.max(1, Math.round(input.qtyPerStudent || 1)) : 1;
    return withTransaction(async (client) => {
      const dup = await client.query<{id: string}>(
        'SELECT id FROM fee_heads WHERE LOWER(name) = LOWER($1)',
        [cleanName],
      );
      if (dup.rows[0]) {
        throw new HttpError(400, `Fee head "${cleanName}" already exists.`);
      }
      const orderRes = await client.query<{next_order: number}>(
        'SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM fee_heads',
      );
      const id = sanitizeId(`fh-${Date.now()}`);
      const res = await client.query(
        `INSERT INTO fee_heads (id, owner_id, name, frequency, is_optional, is_active, is_store_coupon, qty_per_student, sort_order, description)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9)
         RETURNING id, owner_id AS "ownerId", name, frequency, is_optional AS "isOptional", is_active AS "isActive", COALESCE(is_store_coupon, FALSE) AS "isStoreCoupon", GREATEST(COALESCE(qty_per_student, 1), 1)::int AS "qtyPerStudent", sort_order AS "sortOrder", description`,
        [
          id,
          cleanName,
          input.frequency,
          input.isOptional,
          input.isActive,
          isStoreCoupon,
          qtyPerStudent,
          orderRes.rows[0]?.next_order ?? 10,
          clampStr(input.description, 240),
        ],
      );
      const feeHead = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Fee Head Created',
          module: 'School Setup',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Added fee head "${feeHead.name}" (${feeHead.frequency}${feeHead.isOptional ? ', Optional' : ''}${isStoreCoupon ? `, Store Coupon · Qty ${qtyPerStudent}/student` : ''}).`,
        },
        client,
      );
      return {feeHead, auditLog};
    });
  },

  async updateHead(id: string, input: z.infer<typeof updateFeeHeadSchema>, actor: ActorContext) {
    await ensureStoreCouponSchema();
    const cleanName = clampStr(input.name, 80);
    const isStoreCoupon = Boolean(input.isStoreCoupon);
    const qtyPerStudent = isStoreCoupon ? Math.max(1, Math.round(input.qtyPerStudent || 1)) : 1;
    return withTransaction(async (client) => {
      const dup = await client.query<{id: string}>(
        'SELECT id FROM fee_heads WHERE LOWER(name) = LOWER($1) AND id <> $2',
        [cleanName, id],
      );
      if (dup.rows[0]) {
        throw new HttpError(400, `Fee head "${cleanName}" already exists.`);
      }
      const res = await client.query(
        `UPDATE fee_heads
         SET name = $1, frequency = $2, is_optional = $3, is_active = $4, is_store_coupon = $5, qty_per_student = $6, description = $7
         WHERE id = $8
         RETURNING id, owner_id AS "ownerId", name, frequency, is_optional AS "isOptional", is_active AS "isActive", COALESCE(is_store_coupon, FALSE) AS "isStoreCoupon", GREATEST(COALESCE(qty_per_student, 1), 1)::int AS "qtyPerStudent", sort_order AS "sortOrder", description`,
        [
          cleanName,
          input.frequency,
          input.isOptional,
          input.isActive,
          isStoreCoupon,
          qtyPerStudent,
          clampStr(input.description, 240),
          id,
        ],
      );
      if (!res.rows[0]) throw new HttpError(404, 'Fee head not found');
      const feeHead = res.rows[0];
      await client.query(
        `UPDATE inventory_items SET item_name = $1 WHERE fee_head_id = $2`,
        [feeHead.name, feeHead.id],
      );
      const updatedStudents = await syncAllStructuresTaggedStudents(client);
      const auditLog = await auditRepository.append(
        {
          action: 'Fee Head Updated',
          module: 'School Setup',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Updated fee head "${feeHead.name}" (${feeHead.isActive ? 'Active' : 'Inactive'}${isStoreCoupon ? `, Store Coupon · Qty ${qtyPerStudent}/student` : ''})${
            updatedStudents.length > 0
              ? ` · synced ${updatedStudents.length} tagged student(s)`
              : ''
          }.`,
        },
        client,
      );
      return {feeHead, updatedStudents, auditLog};
    });
  },

  async deleteHead(id: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const cntRes = await client.query<{cnt: string}>('SELECT COUNT(*)::text AS cnt FROM fee_heads');
      if (Number(cntRes.rows[0]?.cnt || 0) <= 1) {
        throw new HttpError(400, 'At least one fee head must remain.');
      }
      const res = await client.query<{id: string; name: string}>(
        'DELETE FROM fee_heads WHERE id = $1 RETURNING id, name',
        [id],
      );
      if (!res.rows[0]) throw new HttpError(404, 'Fee head not found');
      await client.query(`UPDATE fee_structures SET head_amounts = head_amounts - $1`, [id]);
      await client.query(
        `UPDATE students SET fee_head_amounts = fee_head_amounts - $1, fee_head_discounts = fee_head_discounts - $1`,
        [id],
      );
      const updatedStudents = await syncAllStructuresTaggedStudents(client);
      const auditLog = await auditRepository.append(
        {
          action: 'Fee Head Deleted',
          module: 'School Setup',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Deleted fee head "${res.rows[0].name}"${
            updatedStudents.length > 0
              ? ` · synced ${updatedStudents.length} tagged student(s)`
              : ''
          }.`,
        },
        client,
      );
      return {id: res.rows[0].id, updatedStudents, auditLog};
    });
  },

  async listStructures(actor: ActorContext) {
    const isBranchScoped = actor.role === 'branch_head';
    const res = await pool.query(
      `SELECT ${STRUCTURE_SELECT}
       FROM fee_structures ${isBranchScoped ? 'WHERE branch_id = $1' : ''}`,
      isBranchScoped ? [actor.assignedBranchId] : [],
    );
    return res.rows.map(normalizeHeadAmounts);
  },

  async listTransactions(actor: ActorContext) {
    await ensureTransactionColumns();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    if (actor.role === 'parent') {
      const parentIds = await resolveParentStudentIdsForSession(
        pool,
        actor.parentStudentId,
        activeSession,
      );
      if (parentIds.length === 0) return [];
      const res = await pool.query(
        `SELECT ${TX_RETURNING_COLS}
         FROM fee_transactions WHERE student_id = ANY($1::text[]) AND academic_year = $2 ORDER BY date DESC, created_at DESC`,
        [parentIds, activeSession],
      );
      return res.rows;
    }
    if (actor.role === 'branch_head') {
      const res = await pool.query(
        `SELECT ${TX_RETURNING_COLS}
         FROM fee_transactions WHERE branch_id = $1 AND academic_year = $2 ORDER BY date DESC, created_at DESC`,
        [actor.assignedBranchId, activeSession],
      );
      return res.rows;
    }
    const res = await pool.query(
      `SELECT ${TX_RETURNING_COLS}
       FROM fee_transactions WHERE academic_year = $1 ORDER BY date DESC, created_at DESC`,
      [activeSession],
    );
    return res.rows;
  },

  async upsertStructure(input: z.infer<typeof updateFeeStructureSchema>, actor: ActorContext) {
    return withTransaction(async (client) => {
      const classCheck = await client.query<{cnt: string}>(
        'SELECT COUNT(*)::text AS cnt FROM class_divisions WHERE branch_id = $1 AND class_name = $2',
        [input.branchId, input.className],
      );
      if (Number(classCheck.rows[0]?.cnt || 0) === 0) {
        throw new HttpError(
          400,
          `Please create "${input.className}" under Classes & Divisions for this branch before saving a fee structure.`,
        );
      }

      const rawHeads =
        input.headAmounts && Object.keys(input.headAmounts).length > 0
          ? Object.fromEntries(
              Object.entries(input.headAmounts).map(([k, v]) => [k, Math.max(0, Math.round(v))]),
            )
          : {
              'fh-academic': Math.round(input.tuitionFee),
              'fh-books': Math.round(input.kitActivityFee),
              'fh-bag-uniform': Math.round(input.termFee),
              'fh-fitkids': Math.round(input.transportFee),
            };

      const admissionFee = Math.round(input.admissionFee || 0);
      const tuitionFee = rawHeads['fh-academic'] ?? Math.round(input.tuitionFee || 0);
      const termFee = Math.round(input.termFee || 0);
      const kitActivityFee =
        (rawHeads['fh-books'] ?? 0) + (rawHeads['fh-bag-uniform'] ?? 0) ||
        Math.round(input.kitActivityFee || 0);
      const transportFee = rawHeads['fh-fitkids'] ?? Math.round(input.transportFee || 0);
      const id = input.id?.trim() || sanitizeId(`fs-${input.branchId}-${input.className}`);

      const res = await client.query(
        `INSERT INTO fee_structures (id, owner_id, branch_id, class_name, admission_fee, tuition_fee, term_fee, daycare_fee, kit_activity_fee, transport_fee, head_amounts)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)
         ON CONFLICT (branch_id, class_name) DO UPDATE
         SET admission_fee = EXCLUDED.admission_fee,
             tuition_fee = EXCLUDED.tuition_fee,
             term_fee = EXCLUDED.term_fee,
             daycare_fee = EXCLUDED.daycare_fee,
             kit_activity_fee = EXCLUDED.kit_activity_fee,
             transport_fee = EXCLUDED.transport_fee,
             head_amounts = EXCLUDED.head_amounts
         RETURNING ${STRUCTURE_SELECT}`,
        [
          id,
          input.branchId,
          input.className,
          admissionFee,
          tuitionFee,
          termFee,
          Math.round(input.daycareFee),
          kitActivityFee,
          transportFee,
          JSON.stringify(rawHeads),
        ],
      );
      const structure = normalizeHeadAmounts(res.rows[0]);
      const activeHeadIds = await getActiveHeadIds(client);
      const totalAmt = computeStructureTotal(structure, activeHeadIds);
      const updatedStudents = await syncStudentsForStructure(client, structure, activeHeadIds);
      const auditLog = await auditRepository.append(
        {
          action: 'Class-Wise Fee Structure Saved',
          module: 'School Setup',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: structure.branchId,
          details: `Saved Fee Structure for ${structure.className} (Total ₹${totalAmt.toLocaleString('en-IN')})${
            updatedStudents.length > 0
              ? ` · updated ${updatedStudents.length} tagged student(s)`
              : ''
          }.`,
        },
        client,
      );
      return {structure, updatedStudents, auditLog};
    });
  },

  async deleteStructure(id: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const res = await client.query<{id: string; branch_id: string; class_name: string}>(
        'DELETE FROM fee_structures WHERE id = $1 RETURNING id, branch_id, class_name',
        [id],
      );
      if (!res.rows[0]) throw new HttpError(404, 'Fee structure not found');
      const deleted = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Fee Structure Removed',
          module: 'School Setup',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: deleted.branch_id,
          details: `Removed fee structure for ${deleted.class_name}.`,
        },
        client,
      );
      return {id: deleted.id, auditLog};
    });
  },

  async collectPayment(input: z.infer<typeof collectPaymentSchema>, actor: ActorContext) {
    return insertFeePaymentRecord({
      studentId: input.studentId,
      amount: input.amount,
      discount: input.discount,
      paymentMode: input.paymentMode,
      feeHead: input.feeHead,
      feeHeads: input.feeHeads,
      headAllocations: input.headAllocations,
      remarks: input.remarks || 'Fee payment recorded',
      screenshotUrl: input.screenshotUrl,
      auditAction: 'Fee Receipt Generated & Forwarded',
      actor,
    });
  },

  async payOnlineViaGateway(input: z.infer<typeof parentOnlinePaymentSchema>, actor: ActorContext) {
    const gatewayRef =
      input.gatewayReference?.trim() || `DUMMY-GW-${Date.now().toString().slice(-6)}`;
    return insertFeePaymentRecord({
      studentId: input.studentId,
      amount: input.amount,
      discount: 0,
      paymentMode: input.gatewayChannel,
      feeHead: input.feeHead,
      feeHeads: input.feeHeads,
      headAllocations: input.headAllocations,
      remarks: `Online payment via Dummy Gateway (${input.gatewayChannel}) · Ref ${gatewayRef}`,
      screenshotUrl: null,
      auditAction: 'Parent Online Fee Payment (Dummy Gateway)',
      actor,
    });
  },

  async cancelOrRequestReceipt(txId: string, actor: ActorContext, reason?: string) {
    return withTransaction(async (client) => {
      const txRes = await client.query<{
        id: string;
        receipt_no: string;
        student_id: string;
        branch_id: string;
        academic_year: string;
        amount: number;
        discount: number;
        status: string;
        remarks: string;
      }>(
        `SELECT id, receipt_no, student_id, branch_id, COALESCE(NULLIF(TRIM(academic_year), ''), '2026-27') AS academic_year, amount, discount, status, COALESCE(remarks, '') AS remarks
         FROM fee_transactions WHERE id = $1`,
        [txId],
      );
      const tx = txRes.rows[0];
      if (!tx) throw new HttpError(404, 'Receipt not found');
      if (actor.role === 'branch_head' && tx.branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head cannot modify receipts of another branch.');
      }

      const cleanReason = reason ? clampStr(reason.trim(), 300) : '';
      const nextRemarks = cleanReason
        ? tx.remarks.trim()
          ? clampStr(`${tx.remarks.trim()} | Cancel Reason: ${cleanReason}`, 400)
          : clampStr(`Cancel Reason: ${cleanReason}`, 400)
        : tx.remarks;

      if (actor.role === 'super_admin') {
        const updatedTx = await client.query(
          `UPDATE fee_transactions
           SET status = 'Cancelled', remarks = $2
           WHERE id = $1
           RETURNING ${TX_RETURNING_COLS}`,
          [txId, nextRemarks],
        );
        const stuRes = await client.query<{paid_amount: number; discount_amount: number}>(
          'SELECT paid_amount, discount_amount FROM students WHERE id = $1',
          [tx.student_id],
        );
        let studentUpdate = null;
        if (stuRes.rows[0]) {
          const nextPaid = Math.max(0, stuRes.rows[0].paid_amount - tx.amount);
          const nextDiscount = Math.max(0, stuRes.rows[0].discount_amount - tx.discount);
          await client.query('UPDATE students SET paid_amount = $1, discount_amount = $2 WHERE id = $3', [
            nextPaid,
            nextDiscount,
            tx.student_id,
          ]);
          studentUpdate = {id: tx.student_id, paidAmount: nextPaid, discountAmount: nextDiscount};
        }
        await revokeUnredeemedCouponsOnReceiptCancel(
          client,
          tx.student_id,
          tx.academic_year || '2026-27',
          actor,
        );
        const auditLog = await auditRepository.append(
          {
            action: 'Receipt Cancelled',
            module: 'Fees',
            actorName: actor.name,
            actorRole: actor.roleLabel,
            branchId: tx.branch_id,
            details: `Super Admin approved cancellation of receipt ${tx.receipt_no} (₹${tx.amount.toLocaleString('en-IN')}).${cleanReason ? ` Reason: ${cleanReason}` : ''}`,
          },
          client,
        );
        return {transaction: updatedTx.rows[0], studentUpdate, auditLog};
      } else {
        const updatedTx = await client.query(
          `UPDATE fee_transactions
           SET status = 'Pending Cancellation', remarks = $2
           WHERE id = $1
           RETURNING ${TX_RETURNING_COLS}`,
          [txId, nextRemarks],
        );
        const auditLog = await auditRepository.append(
          {
            action: 'Receipt Cancellation Requested',
            module: 'Fees',
            actorName: actor.name,
            actorRole: actor.roleLabel,
            branchId: tx.branch_id,
            details: `${actor.roleLabel} requested Super Admin approval to cancel receipt ${tx.receipt_no}.${cleanReason ? ` Reason: ${cleanReason}` : ''}`,
          },
          client,
        );
        return {transaction: updatedTx.rows[0], studentUpdate: null, auditLog};
      }
    });
  },

  async rejectCancelRequest(txId: string, actor: ActorContext, reason?: string) {
    return withTransaction(async (client) => {
      const txRes = await client.query<{
        id: string;
        receipt_no: string;
        branch_id: string;
        amount: number;
        status: string;
      }>('SELECT id, receipt_no, branch_id, amount, status FROM fee_transactions WHERE id = $1', [
        txId,
      ]);
      const tx = txRes.rows[0];
      if (!tx) throw new HttpError(404, 'Receipt not found');
      if (tx.status !== 'Pending Cancellation') {
        throw new HttpError(400, 'Receipt is not pending cancellation.');
      }

      const updatedTx = await client.query(
        `UPDATE fee_transactions SET status = 'Paid' WHERE id = $1
         RETURNING ${TX_RETURNING_COLS}`,
        [txId],
      );
      const cleanReason = reason ? clampStr(reason, 300) : '';
      const auditLog = await auditRepository.append(
        {
          action: 'Receipt Cancellation Rejected',
          module: 'Fees',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: tx.branch_id,
          details: `Super Admin rejected cancellation request for receipt ${tx.receipt_no} (₹${tx.amount.toLocaleString('en-IN')}).${cleanReason ? ` Reason: ${cleanReason}` : ''}`,
        },
        client,
      );
      return {transaction: updatedTx.rows[0], auditLog};
    });
  },
};
