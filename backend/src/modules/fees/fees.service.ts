import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {auditRepository} from '../audit/audit.repository.js';
import {HttpError} from '../../middleware/requireRole.js';

export const updateFeeStructureSchema = z.object({
  id: z.string().min(1),
  branchId: z.string().min(1),
  className: z.enum(['Playgroup', 'Nursery', 'Jr. KG', 'Sr. KG']),
  admissionFee: z.number().min(0),
  tuitionFee: z.number().min(0),
  termFee: z.number().min(0),
  daycareFee: z.number().min(0),
  kitActivityFee: z.number().min(0),
  transportFee: z.number().min(0),
});

export const collectPaymentSchema = z.object({
  studentId: z.string().min(1),
  amount: z.number().min(0),
  discount: z.number().min(0).default(0),
  paymentMode: z.enum(['Cash', 'UPI', 'Bank Transfer', 'Cheque']),
  feeHead: z.string().min(2).max(64),
  remarks: z.string().max(240).default('Fee payment recorded'),
});

export const feesService = {
  async listStructures(actor: ActorContext) {
    const isBranchScoped = actor.role === 'branch_head';
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", branch_id AS "branchId", class_name AS "className", admission_fee AS "admissionFee", tuition_fee AS "tuitionFee", term_fee AS "termFee", daycare_fee AS "daycareFee", kit_activity_fee AS "kitActivityFee", transport_fee AS "transportFee"
       FROM fee_structures ${isBranchScoped ? 'WHERE branch_id = $1' : ''}`,
      isBranchScoped ? [actor.assignedBranchId] : [],
    );
    return res.rows;
  },

  async listTransactions(actor: ActorContext) {
    if (actor.role === 'parent') {
      const res = await pool.query(
        `SELECT id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks
         FROM fee_transactions WHERE student_id = $1 ORDER BY date DESC, created_at DESC`,
        [actor.parentStudentId],
      );
      return res.rows;
    }
    if (actor.role === 'branch_head') {
      const res = await pool.query(
        `SELECT id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks
         FROM fee_transactions WHERE branch_id = $1 ORDER BY date DESC, created_at DESC`,
        [actor.assignedBranchId],
      );
      return res.rows;
    }
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks
       FROM fee_transactions ORDER BY date DESC, created_at DESC`,
    );
    return res.rows;
  },

  async upsertStructure(input: z.infer<typeof updateFeeStructureSchema>, actor: ActorContext) {
    return withTransaction(async (client) => {
      const res = await client.query(
        `INSERT INTO fee_structures (id, owner_id, branch_id, class_name, admission_fee, tuition_fee, term_fee, daycare_fee, kit_activity_fee, transport_fee)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (branch_id, class_name) DO UPDATE
         SET admission_fee = EXCLUDED.admission_fee,
             tuition_fee = EXCLUDED.tuition_fee,
             term_fee = EXCLUDED.term_fee,
             daycare_fee = EXCLUDED.daycare_fee,
             kit_activity_fee = EXCLUDED.kit_activity_fee,
             transport_fee = EXCLUDED.transport_fee
         RETURNING id, owner_id AS "ownerId", branch_id AS "branchId", class_name AS "className", admission_fee AS "admissionFee", tuition_fee AS "tuitionFee", term_fee AS "termFee", daycare_fee AS "daycareFee", kit_activity_fee AS "kitActivityFee", transport_fee AS "transportFee"`,
        [
          input.id,
          input.branchId,
          input.className,
          input.admissionFee,
          input.tuitionFee,
          input.termFee,
          input.daycareFee,
          input.kitActivityFee,
          input.transportFee,
        ],
      );
      const structure = res.rows[0];
      const auditLog = await auditRepository.append(
        {
          action: 'Class-Wise Fee Structure Updated',
          module: 'Fees',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: structure.branchId,
          details: `Updated Class-Wise Fee Structure for ${structure.className} (Tuition ₹${Number(structure.tuitionFee).toLocaleString('en-IN')}).`,
        },
        client,
      );
      return {structure, auditLog};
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
        `INSERT INTO fee_transactions (id, owner_id, receipt_no, student_id, branch_id, amount, discount, payment_mode, fee_head, date, status, remarks)
         VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,'Completed',$10)
         RETURNING id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks`,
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
           RETURNING id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks`,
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
           RETURNING id, owner_id AS "ownerId", receipt_no AS "receiptNo", student_id AS "studentId", branch_id AS "branchId", amount, discount, payment_mode AS "paymentMode", fee_head AS "feeHead", date, status, remarks`,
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
};
