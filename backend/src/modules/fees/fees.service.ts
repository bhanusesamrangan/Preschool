import {z} from 'zod';
import {PoolClient} from 'pg';
import {pool, withTransaction} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {auditRepository} from '../audit/audit.repository.js';
import {HttpError} from '../../middleware/requireRole.js';
import {
  computeHeadDiscountTotal,
  computeStructureTotal,
  FeeHeadDiscountRule,
  FeeStructureRow,
  getActiveHeadIds,
  STUDENT_RETURNING_COLS,
  syncStudentsForStructure,
} from './feeStructureSync.js';

export const createFeeHeadSchema = z.object({
  name: z.string().min(2).max(80),
  frequency: z.enum(['One-Time', 'Annual', 'Term', 'Monthly']).default('Annual'),
  isOptional: z.boolean().default(false),
  isActive: z.boolean().default(true),
  description: z.string().max(240).default(''),
});

export const updateFeeHeadSchema = z.object({
  name: z.string().min(2).max(80),
  frequency: z.enum(['One-Time', 'Annual', 'Term', 'Monthly']),
  isOptional: z.boolean(),
  isActive: z.boolean(),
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
  paymentMode: z.enum(['Cash', 'UPI', 'Bank Transfer', 'Cheque']),
  feeHead: z.string().min(2).max(64),
  remarks: z.string().max(240).default('Fee payment recorded'),
  screenshotUrl: z.string().max(500).nullable().optional(),
});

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

export const feesService = {
  async listHeads() {
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", name, frequency, is_optional AS "isOptional", is_active AS "isActive", sort_order AS "sortOrder", description
       FROM fee_heads
       ORDER BY sort_order ASC, created_at ASC, name ASC`,
    );
    return res.rows;
  },

  async createHead(input: z.infer<typeof createFeeHeadSchema>, actor: ActorContext) {
    const cleanName = clampStr(input.name, 80);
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
        `INSERT INTO fee_heads (id, owner_id, name, frequency, is_optional, is_active, sort_order, description)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7)
         RETURNING id, owner_id AS "ownerId", name, frequency, is_optional AS "isOptional", is_active AS "isActive", sort_order AS "sortOrder", description`,
        [
          id,
          cleanName,
          input.frequency,
          input.isOptional,
          input.isActive,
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
          details: `Added fee head "${feeHead.name}" (${feeHead.frequency}${feeHead.isOptional ? ', Optional' : ''}).`,
        },
        client,
      );
      return {feeHead, auditLog};
    });
  },

  async updateHead(id: string, input: z.infer<typeof updateFeeHeadSchema>, actor: ActorContext) {
    const cleanName = clampStr(input.name, 80);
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
         SET name = $1, frequency = $2, is_optional = $3, is_active = $4, description = $5
         WHERE id = $6
         RETURNING id, owner_id AS "ownerId", name, frequency, is_optional AS "isOptional", is_active AS "isActive", sort_order AS "sortOrder", description`,
        [
          cleanName,
          input.frequency,
          input.isOptional,
          input.isActive,
          clampStr(input.description, 240),
          id,
        ],
      );
      if (!res.rows[0]) throw new HttpError(404, 'Fee head not found');
      const feeHead = res.rows[0];
      const updatedStudents = await syncAllStructuresTaggedStudents(client);
      const auditLog = await auditRepository.append(
        {
          action: 'Fee Head Updated',
          module: 'School Setup',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: 'ALL',
          details: `Updated fee head "${feeHead.name}" (${feeHead.isActive ? 'Active' : 'Inactive'})${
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
    if (actor.role === 'parent') {
      const res = await pool.query(
        `SELECT id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks, screenshot_url AS "screenshotUrl"
         FROM fee_transactions WHERE student_id = $1 ORDER BY date DESC, created_at DESC`,
        [actor.parentStudentId],
      );
      return res.rows;
    }
    if (actor.role === 'branch_head') {
      const res = await pool.query(
        `SELECT id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks, screenshot_url AS "screenshotUrl"
         FROM fee_transactions WHERE branch_id = $1 ORDER BY date DESC, created_at DESC`,
        [actor.assignedBranchId],
      );
      return res.rows;
    }
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks, screenshot_url AS "screenshotUrl"
       FROM fee_transactions ORDER BY date DESC, created_at DESC`,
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
    return withTransaction(async (client) => {
      const stuRes = await client.query<{
        id: string;
        name: string;
        branch_id: string;
        paid_amount: number;
        discount_amount: number;
      }>(
        'SELECT id, name, branch_id, paid_amount, discount_amount FROM students WHERE id = $1',
        [input.studentId],
      );
      const student = stuRes.rows[0];
      if (!student) throw new HttpError(404, 'Student not found');
      if (actor.role === 'branch_head' && student.branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head can only collect fees for their assigned branch.');
      }

      const brRes = await client.query<{receipt_prefix: string}>(
        'SELECT receipt_prefix FROM branches WHERE id = $1',
        [student.branch_id],
      );
      const prefix = brRes.rows[0]?.receipt_prefix || 'SK-26';
      const cntRes = await client.query<{cnt: string}>('SELECT COUNT(*)::text AS cnt FROM fee_transactions');
      const seq = Number(cntRes.rows[0]?.cnt || 0) + 151;
      const receiptNo = `${prefix}-${String(seq).padStart(4, '0')}`;
      const id = sanitizeId(`tx-${Date.now()}`);
      const todayIso = '2026-12-08';

      const txRes = await client.query(
        `INSERT INTO fee_transactions (id, owner_id, receipt_no, student_id, branch_id, amount, discount, payment_mode, fee_head, date, status, remarks, screenshot_url)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,'Completed',$10,$11)
         RETURNING id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks, screenshot_url AS "screenshotUrl"`,
        [
          id,
          receiptNo,
          student.id,
          student.branch_id,
          Math.max(0, Math.round(input.amount)),
          Math.max(0, Math.round(input.discount)),
          input.paymentMode,
          clampStr(input.feeHead, 64),
          todayIso,
          clampStr(input.remarks || 'Fee payment recorded', 240),
          input.screenshotUrl ? clampStr(input.screenshotUrl, 500) : null,
        ],
      );

      const nextPaid = student.paid_amount + Math.max(0, Math.round(input.amount));
      const nextDiscount = student.discount_amount + Math.max(0, Math.round(input.discount));

      await client.query(
        'UPDATE students SET paid_amount = $1, discount_amount = $2 WHERE id = $3',
        [nextPaid, nextDiscount, student.id],
      );

      let auditLog = null;
      if (input.discount > 0) {
        auditLog = await auditRepository.append(
          {
            action: 'Fee Discount Applied',
            module: 'Fees',
            actorName: actor.name,
            actorRole: actor.roleLabel,
            branchId: student.branch_id,
            details: `Applied ₹${Math.round(input.discount).toLocaleString('en-IN')} discount on ${student.name} (${receiptNo}).`,
          },
          client,
        );
      }

      return {transaction: txRes.rows[0], studentUpdate: {id: student.id, paidAmount: nextPaid, discountAmount: nextDiscount}, auditLog};
    });
  },

  async cancelOrRequestReceipt(txId: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const txRes = await client.query<{
        id: string;
        receipt_no: string;
        student_id: string;
        branch_id: string;
        amount: number;
        discount: number;
        status: string;
      }>('SELECT id, receipt_no, student_id, branch_id, amount, discount, status FROM fee_transactions WHERE id = $1', [txId]);
      const tx = txRes.rows[0];
      if (!tx) throw new HttpError(404, 'Receipt not found');
      if (actor.role === 'branch_head' && tx.branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head cannot modify receipts of another branch.');
      }

      if (actor.role === 'super_admin') {
        const updatedTx = await client.query(
          `UPDATE fee_transactions SET status = 'Cancelled' WHERE id = $1
           RETURNING id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks, screenshot_url AS "screenshotUrl"`,
          [txId],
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
        const auditLog = await auditRepository.append(
          {
            action: 'Receipt Cancelled',
            module: 'Fees',
            actorName: actor.name,
            actorRole: actor.roleLabel,
            branchId: tx.branch_id,
            details: `Super Admin approved cancellation of receipt ${tx.receipt_no} (₹${tx.amount.toLocaleString('en-IN')}).`,
          },
          client,
        );
        return {transaction: updatedTx.rows[0], studentUpdate, auditLog};
      } else {
        const updatedTx = await client.query(
          `UPDATE fee_transactions SET status = 'Pending Cancellation' WHERE id = $1
           RETURNING id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks, screenshot_url AS "screenshotUrl"`,
          [txId],
        );
        const auditLog = await auditRepository.append(
          {
            action: 'Receipt Cancellation Requested',
            module: 'Fees',
            actorName: actor.name,
            actorRole: actor.roleLabel,
            branchId: tx.branch_id,
            details: `${actor.roleLabel} requested Super Admin approval to cancel receipt ${tx.receipt_no}.`,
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
         RETURNING id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks, screenshot_url AS "screenshotUrl"`,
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
