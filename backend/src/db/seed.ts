import {fileURLToPath} from 'url';
import {ensureSchema, pool, withTransaction} from '../config/db.js';
import {ensurePartitionsForSession} from './sessionPartitions.js';
import {backfillStudentFeeStructureLinks} from '../modules/fees/feeStructureSync.js';
import {
  SEED_ACADEMIC_SESSIONS,
  SEED_ATTENDANCE,
  SEED_AUDIT_LOGS,
  SEED_BRANCHES,
  SEED_CIRCULARS,
  SEED_DAYCARE_ATTENDANCE,
  SEED_DAYCARE_CHILDREN,
  SEED_DAYCARE_PAYMENTS,
  SEED_DEMO_USERS,
  SEED_DIARY,
  SEED_DIVISIONS,
  SEED_ENQUIRIES,
  SEED_EXPENSES,
  SEED_FEE_HEADS,
  SEED_FEE_STRUCTURES,
  SEED_INVENTORY,
  SEED_STAFF,
  SEED_STUDENTS,
  SEED_SYLLABUS,
  SEED_TRANSACTIONS,
} from './seedData.js';

export async function seedDatabase(forceReset = false): Promise<void> {
  await ensureSchema();

  await withTransaction(async (client) => {
    if (forceReset) {
      await client.query(`
        TRUNCATE TABLE
          audit_logs,
          daycare_attendance_logs,
          daycare_payments,
          daycare_children,
          inventory_items,
          expenses,
          staff_session_status,
          staff_members,
          circulars,
          syllabus_items,
          diary_entries,
          fee_transactions,
          fee_structures,
          fee_heads,
          attendance_records,
          students,
          enquiries,
          class_divisions,
          branches,
          academic_sessions,
          demo_users
        CASCADE
      `);
    }

    for (const ses of SEED_ACADEMIC_SESSIONS) {
      await client.query(
        `INSERT INTO academic_sessions (id, owner_id, name, start_date, end_date, is_active)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (id) DO NOTHING`,
        [ses.id, ses.ownerId, ses.name, ses.startDate, ses.endDate, ses.isActive],
      );
      await ensurePartitionsForSession(client, ses.name);
    }

    for (const b of SEED_BRANCHES) {
      await client.query(
        `INSERT INTO branches (id, owner_id, name, code, address, phone, receipt_prefix, academic_year, status, daycare_available)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (id) DO NOTHING`,
        [b.id, b.ownerId, b.name, b.code, b.address, b.phone, b.receiptPrefix, b.academicYear, b.status, b.daycareAvailable],
      );
    }

    for (const d of SEED_DIVISIONS) {
      await client.query(
        `INSERT INTO class_divisions (id, owner_id, branch_id, class_name, division_name, shift, capacity, teacher_name, room_number)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (id) DO NOTHING`,
        [d.id, d.ownerId, d.branchId, d.className, d.divisionName, d.shift, d.capacity, d.teacherName, d.roomNumber],
      );
    }

    for (const e of SEED_ENQUIRIES) {
      await client.query(
        `INSERT INTO enquiries (id, owner_id, child_name, dob, target_class, branch_id, parent_name, parent_phone, source, status, follow_up_date, notes, follow_ups, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,'2026-27')
         ON CONFLICT (id, academic_year) DO NOTHING`,
        [e.id, e.ownerId, e.childName, e.dob, e.targetClass, e.branchId, e.parentName, e.parentPhone, e.source, e.status, e.followUpDate, e.notes, JSON.stringify(e.followUps || [])],
      );
    }

    for (const s of SEED_STUDENTS) {
      await client.query(
        `INSERT INTO students (id, owner_id, admission_no, name, dob, gender, branch_id, class_name, division_name, parent_name, parent_phone, parent_email, address, blood_group, medical_notes, annual_fee, discount_amount, paid_amount, due_date, status, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,'2026-27')
         ON CONFLICT (id, academic_year) DO NOTHING`,
        [
          s.id,
          s.ownerId,
          s.admissionNo,
          s.name,
          s.dob,
          s.gender,
          s.branchId,
          s.className,
          s.divisionName,
          s.parentName,
          s.parentPhone,
          s.parentEmail,
          s.address,
          s.bloodGroup,
          s.medicalNotes,
          s.annualFee,
          s.discountAmount,
          s.paidAmount,
          s.dueDate,
          s.status,
        ],
      );
    }

    for (const a of SEED_ATTENDANCE) {
      await client.query(
        `INSERT INTO attendance_records (id, owner_id, student_id, branch_id, class_name, division_name, date, status, check_in_time, check_out_time, marked_by, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'2026-27')
         ON CONFLICT (id, academic_year) DO NOTHING`,
        [
          a.id,
          a.ownerId,
          a.studentId,
          a.branchId,
          a.className,
          a.divisionName,
          a.date,
          a.status,
          (a as {checkInTime?: string}).checkInTime || null,
          (a as {checkOutTime?: string}).checkOutTime || null,
          a.markedBy,
        ],
      );
    }

    for (const fh of SEED_FEE_HEADS) {
      await client.query(
        `INSERT INTO fee_heads (id, owner_id, name, frequency, is_optional, is_active, sort_order, description)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO NOTHING`,
        [fh.id, fh.ownerId, fh.name, fh.frequency, fh.isOptional, fh.isActive, fh.sortOrder, fh.description],
      );
    }

    for (const f of SEED_FEE_STRUCTURES) {
      await client.query(
        `INSERT INTO fee_structures (id, owner_id, branch_id, class_name, admission_fee, tuition_fee, term_fee, daycare_fee, kit_activity_fee, transport_fee, head_amounts)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [
          f.id,
          f.ownerId,
          f.branchId,
          f.className,
          f.admissionFee,
          f.tuitionFee,
          f.termFee,
          f.daycareFee,
          f.kitActivityFee,
          f.transportFee,
          JSON.stringify(f.headAmounts),
        ],
      );
    }

    await backfillStudentFeeStructureLinks(client);

    for (const t of SEED_TRANSACTIONS) {
      await client.query(
        `INSERT INTO fee_transactions (id, owner_id, receipt_no, student_id, branch_id, amount, discount, payment_mode, fee_head, date, status, remarks, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'2026-27')
         ON CONFLICT (id, academic_year) DO NOTHING`,
        [t.id, t.ownerId, t.receiptNo, t.studentId, t.branchId, t.amount, t.discount, t.paymentMode, t.feeHead, t.date, t.status, t.remarks],
      );
    }

    for (const d of SEED_DIARY) {
      await client.query(
        `INSERT INTO diary_entries (id, owner_id, branch_id, class_name, division_name, student_id, date, meals, nap_time, mood, activity_note, photo_url, teacher_name, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'2026-27')
         ON CONFLICT (id, academic_year) DO NOTHING`,
        [d.id, d.ownerId, d.branchId, d.className, d.divisionName, d.studentId || null, d.date, d.meals, d.napTime, d.mood, d.activityNote, d.photoUrl || null, d.teacherName],
      );
    }

    for (const syl of SEED_SYLLABUS) {
      await client.query(
        `INSERT INTO syllabus_items (id, owner_id, class_name, month, domain, topic, completed, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'2026-27')
         ON CONFLICT (id, academic_year) DO NOTHING`,
        [syl.id, syl.ownerId, syl.className, syl.month, syl.domain, syl.topic, syl.completed],
      );
    }

    for (const c of SEED_CIRCULARS) {
      await client.query(
        `INSERT INTO circulars (id, owner_id, title, body, target_branch_id, target_class, target_division, published_by, published_date, priority, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'2026-27')
         ON CONFLICT (id, academic_year) DO NOTHING`,
        [c.id, c.ownerId, c.title, c.body, c.targetBranchId, c.targetClass, c.targetDivision, c.publishedBy, c.publishedDate, c.priority],
      );
    }

    for (const stf of SEED_STAFF) {
      await client.query(
        `INSERT INTO staff_members (id, owner_id, employee_code, name, email, designation, branch_id, phone, roles, assigned_class, assigned_division, login_username, temp_password, credentials_sent_at, photo_url, today_status, leave_status, leave_reason, joined_session)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15,$16,$17,$18,'2026-27')
         ON CONFLICT (id) DO UPDATE SET
           designation = COALESCE(NULLIF(staff_members.designation, ''), EXCLUDED.designation),
           photo_url = COALESCE(NULLIF(staff_members.photo_url, ''), EXCLUDED.photo_url)`,
        [
          stf.id,
          stf.ownerId,
          stf.employeeCode,
          stf.name,
          stf.email,
          stf.designation,
          stf.branchId,
          stf.phone,
          JSON.stringify(stf.roles),
          stf.assignedClass || null,
          stf.assignedDivision || null,
          stf.loginUsername,
          stf.tempPassword,
          stf.credentialsSentAt || null,
          stf.photoUrl || null,
          stf.todayStatus,
          stf.leaveStatus,
          stf.leaveReason,
        ],
      );
      await client.query(
        `INSERT INTO staff_session_status (id, owner_id, staff_id, today_status, leave_status, leave_reason, academic_year)
         VALUES ($1,$2,$1,$3,$4,$5,'2026-27')
         ON CONFLICT (id, academic_year) DO NOTHING`,
        [stf.id, stf.ownerId, stf.todayStatus, stf.leaveStatus, stf.leaveReason],
      );
    }

    for (const ex of SEED_EXPENSES) {
      await client.query(
        `INSERT INTO expenses (id, owner_id, branch_id, category, description, amount, date, payment_mode, approval_status, logged_by, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'2026-27')
         ON CONFLICT (id, academic_year) DO NOTHING`,
        [ex.id, ex.ownerId, ex.branchId, ex.category, ex.description, ex.amount, ex.date, ex.paymentMode, ex.approvalStatus, ex.loggedBy],
      );
    }

    for (const inv of SEED_INVENTORY) {
      await client.query(
        `INSERT INTO inventory_items (id, owner_id, branch_id, item_name, category, stock_qty, reorder_level, unit_price)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO NOTHING`,
        [inv.id, inv.ownerId, inv.branchId, inv.itemName, inv.category, inv.stockQty, inv.reorderLevel, inv.unitPrice],
      );
    }

    for (const aud of SEED_AUDIT_LOGS) {
      await client.query(
        `INSERT INTO audit_logs (id, owner_id, action, module, actor_name, actor_role, branch_id, branch_name, details, timestamp)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (id) DO NOTHING`,
        [aud.id, aud.ownerId, aud.action, aud.module, aud.actorName, aud.actorRole, aud.branchId, aud.branchName, aud.details, aud.timestamp],
      );
    }

    for (const u of SEED_DEMO_USERS) {
      await client.query(
        `INSERT INTO demo_users (id, display_name, role, branch_id, class_name, division_name, student_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO NOTHING`,
        [u.id, u.displayName, u.role, u.branchId, u.className, u.divisionName, u.studentId],
      );
    }

    for (const dc of SEED_DAYCARE_CHILDREN) {
      await client.query(
        `INSERT INTO daycare_children (id, owner_id, enrollment_no, child_name, dob, branch_id, parent_name, parent_phone, emergency_contact, medical_notes, scheduled_in_time, scheduled_out_time, billing_type, hourly_rate, monthly_fee, billing_month, due_date, total_billed, paid_amount, status, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,'2026-27')
         ON CONFLICT (id, academic_year) DO NOTHING`,
        [
          dc.id,
          dc.ownerId,
          dc.enrollmentNo,
          dc.childName,
          dc.dob,
          dc.branchId,
          dc.parentName,
          dc.parentPhone,
          dc.emergencyContact,
          dc.medicalNotes,
          dc.scheduledInTime,
          dc.scheduledOutTime,
          dc.billingType,
          dc.hourlyRate ?? 0,
          dc.monthlyFee ?? 0,
          dc.billingMonth,
          dc.dueDate,
          dc.totalBilled,
          dc.paidAmount,
          dc.status,
        ],
      );
    }

    for (const dp of SEED_DAYCARE_PAYMENTS) {
      await client.query(
        `INSERT INTO daycare_payments (id, owner_id, receipt_no, child_id, branch_id, billing_type, hours_billed, amount, payment_mode, period_label, date, remarks, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'2026-27')
         ON CONFLICT (id, academic_year) DO NOTHING`,
        [
          dp.id,
          dp.ownerId,
          dp.receiptNo,
          dp.childId,
          dp.branchId,
          dp.billingType,
          dp.hoursBilled,
          dp.amount,
          dp.paymentMode,
          dp.periodLabel,
          dp.date,
          dp.remarks,
        ],
      );
    }

    for (const dca of SEED_DAYCARE_ATTENDANCE) {
      await client.query(
        `INSERT INTO daycare_attendance_logs (id, owner_id, child_id, branch_id, date, status, in_time, out_time, duration_hours, hourly_fee, notes, marked_by, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'2026-27')
         ON CONFLICT (id, academic_year) DO NOTHING`,
        [
          dca.id,
          dca.ownerId,
          dca.childId,
          dca.branchId,
          dca.date,
          dca.status,
          dca.inTime,
          dca.outTime,
          dca.durationHours,
          dca.hourlyFee,
          dca.notes,
          dca.markedBy,
        ],
      );
    }
  });
}

export async function seedIfEmpty(): Promise<void> {
  await ensureSchema();
  const res = await pool.query<{count: string}>('SELECT COUNT(*)::text AS count FROM branches');
  if (Number(res.rows[0]?.count || 0) === 0) {
    await seedDatabase(false);
    console.log('Seeded Sanskar ERP PostgreSQL database with initial dummy data.');
    return;
  }

  // Ensure academic_sessions and current fee_heads are populated / migrated on upgraded databases
  const legacyCheck = await pool.query<{has_legacy: boolean; has_new: boolean}>(
    `SELECT
       EXISTS(SELECT 1 FROM fee_heads WHERE id IN ('fh-admission', 'fh-tuition', 'fh-term', 'fh-kit', 'fh-transport')) AS has_legacy,
       EXISTS(SELECT 1 FROM fee_heads WHERE id = 'fh-academic') AS has_new`,
  );
  if (legacyCheck.rows[0]?.has_legacy && !legacyCheck.rows[0]?.has_new) {
    await withTransaction(async (client) => {
      await client.query(
        `DELETE FROM fee_heads WHERE id IN ('fh-admission', 'fh-tuition', 'fh-term', 'fh-kit', 'fh-transport')`,
      );
      for (const fh of SEED_FEE_HEADS) {
        await client.query(
          `INSERT INTO fee_heads (id, owner_id, name, frequency, is_optional, is_active, sort_order, description)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (id) DO UPDATE
           SET name = EXCLUDED.name, frequency = EXCLUDED.frequency, is_optional = EXCLUDED.is_optional, is_active = EXCLUDED.is_active, sort_order = EXCLUDED.sort_order, description = EXCLUDED.description`,
          [fh.id, fh.ownerId, fh.name, fh.frequency, fh.isOptional, fh.isActive, fh.sortOrder, fh.description],
        );
      }

      const seedMap = new Map(SEED_FEE_STRUCTURES.map((s) => [s.id, s]));
      const structRes = await client.query<{
        id: string;
        admission_fee: number;
        tuition_fee: number;
        term_fee: number;
        kit_activity_fee: number;
        transport_fee: number;
        head_amounts: Record<string, number> | null;
      }>(
        `SELECT id, admission_fee, tuition_fee, term_fee, kit_activity_fee, transport_fee, COALESCE(head_amounts, '{}'::jsonb) AS head_amounts
         FROM fee_structures`,
      );
      for (const row of structRes.rows) {
        const seedMatch = seedMap.get(row.id);
        if (seedMatch) {
          await client.query(
            `UPDATE fee_structures
             SET admission_fee = $1, tuition_fee = $2, term_fee = $3, kit_activity_fee = $4, transport_fee = $5, head_amounts = $6::jsonb
             WHERE id = $7`,
            [
              seedMatch.admissionFee,
              seedMatch.tuitionFee,
              seedMatch.termFee,
              seedMatch.kitActivityFee,
              seedMatch.transportFee,
              JSON.stringify(seedMatch.headAmounts),
              row.id,
            ],
          );
        } else {
          const old = row.head_amounts || {};
          const academic =
            (Number(old['fh-academic']) || 0) ||
            (Number(old['fh-admission'] ?? row.admission_fee) || 0) +
              (Number(old['fh-tuition'] ?? row.tuition_fee) || 0) +
              (Number(old['fh-term'] ?? row.term_fee) || 0);
          const books =
            Number(old['fh-books'] ?? old['fh-kit'] ?? row.kit_activity_fee) || 0;
          const bagUniform = Number(old['fh-bag-uniform']) || 0;
          const fitkids =
            Number(old['fh-fitkids'] ?? old['fh-transport'] ?? row.transport_fee) || 0;
          const migratedHeads = {
            'fh-academic': Math.round(academic),
            'fh-books': Math.round(books),
            'fh-bag-uniform': Math.round(bagUniform),
            'fh-fitkids': Math.round(fitkids),
          };
          await client.query(
            `UPDATE fee_structures
             SET admission_fee = 0, tuition_fee = $1, term_fee = 0, kit_activity_fee = $2, transport_fee = $3, head_amounts = $4::jsonb
             WHERE id = $5`,
            [
              migratedHeads['fh-academic'],
              migratedHeads['fh-books'] + migratedHeads['fh-bag-uniform'],
              migratedHeads['fh-fitkids'],
              JSON.stringify(migratedHeads),
              row.id,
            ],
          );
        }
      }

      for (const tx of SEED_TRANSACTIONS) {
        await client.query(
          `UPDATE fee_transactions SET fee_head = $1 WHERE id = $2`,
          [tx.feeHead, tx.id],
        );
      }

      // Align legacy daycare-bundled Playgroup dummy students to Playgroup class fee structure
      await client.query(
        `UPDATE students SET annual_fee = 46000, paid_amount = LEAST(paid_amount, 30000), fee_override = FALSE, fee_head_amounts = '{}'::jsonb WHERE id = 'stu-06' AND annual_fee = 78000`,
      );
      await client.query(
        `UPDATE students SET annual_fee = 45000, paid_amount = LEAST(paid_amount, 25000), fee_override = FALSE, fee_head_amounts = '{}'::jsonb WHERE id = 'stu-11' AND annual_fee = 76000`,
      );
      await client.query(
        `UPDATE students SET annual_fee = 44000, paid_amount = LEAST(paid_amount, 44000), fee_override = FALSE, fee_head_amounts = '{}'::jsonb WHERE id = 'stu-16' AND annual_fee = 74000`,
      );

      await backfillStudentFeeStructureLinks(client);
    });
  } else {
    for (const fh of SEED_FEE_HEADS) {
      await pool.query(
        `INSERT INTO fee_heads (id, owner_id, name, frequency, is_optional, is_active, sort_order, description)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO NOTHING`,
        [fh.id, fh.ownerId, fh.name, fh.frequency, fh.isOptional, fh.isActive, fh.sortOrder, fh.description],
      );
    }
    await pool.query(
      `UPDATE students SET annual_fee = 46000, paid_amount = 30000, fee_override = FALSE, fee_head_amounts = '{}'::jsonb WHERE id = 'stu-06' AND annual_fee = 78000 AND paid_amount = 48000`,
    );
    await pool.query(
      `UPDATE students SET annual_fee = 45000, paid_amount = 25000, fee_override = FALSE, fee_head_amounts = '{}'::jsonb WHERE id = 'stu-11' AND annual_fee = 76000 AND paid_amount = 50000`,
    );
    await pool.query(
      `UPDATE students SET annual_fee = 44000, paid_amount = 44000, fee_override = FALSE, fee_head_amounts = '{}'::jsonb WHERE id = 'stu-16' AND annual_fee = 74000 AND paid_amount = 74000`,
    );
    await withTransaction(backfillStudentFeeStructureLinks);
  }

  for (const ses of SEED_ACADEMIC_SESSIONS) {
    await pool.query(
      `INSERT INTO academic_sessions (id, owner_id, name, start_date, end_date, is_active)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (id) DO NOTHING`,
      [ses.id, ses.ownerId, ses.name, ses.startDate, ses.endDate, ses.isActive],
    );
  }
  for (const stf of SEED_STAFF) {
    await pool.query(
      `UPDATE staff_members
       SET email = CASE WHEN email = '' THEN $2 ELSE email END,
           roles = CASE WHEN roles = '[]'::jsonb THEN $3::jsonb ELSE roles END,
           assigned_class = COALESCE(assigned_class, $4),
           assigned_division = COALESCE(assigned_division, $5),
           login_username = CASE WHEN login_username = '' THEN $6 ELSE login_username END,
           temp_password = CASE WHEN temp_password = '' THEN $7 ELSE temp_password END,
           credentials_sent_at = COALESCE(credentials_sent_at, $8)
       WHERE id = $1`,
      [
        stf.id,
        stf.email,
        JSON.stringify(stf.roles),
        stf.assignedClass || null,
        stf.assignedDivision || null,
        stf.loginUsername,
        stf.tempPassword,
        stf.credentialsSentAt || null,
      ],
    );
  }

  const dcCheck = await pool.query<{count: string}>(
    `SELECT COUNT(*)::text AS count FROM daycare_children WHERE academic_year = '2026-27'`,
  );
  if (Number(dcCheck.rows[0]?.count || 0) === 0) {
    for (const dc of SEED_DAYCARE_CHILDREN) {
      await pool.query(
        `INSERT INTO daycare_children (id, owner_id, enrollment_no, child_name, dob, branch_id, parent_name, parent_phone, emergency_contact, medical_notes, scheduled_in_time, scheduled_out_time, billing_type, hourly_rate, monthly_fee, billing_month, due_date, total_billed, paid_amount, status, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,'2026-27')
         ON CONFLICT (id, academic_year) DO NOTHING`,
        [
          dc.id,
          dc.ownerId,
          dc.enrollmentNo,
          dc.childName,
          dc.dob,
          dc.branchId,
          dc.parentName,
          dc.parentPhone,
          dc.emergencyContact,
          dc.medicalNotes,
          dc.scheduledInTime,
          dc.scheduledOutTime,
          dc.billingType,
          dc.hourlyRate ?? 0,
          dc.monthlyFee ?? 0,
          dc.billingMonth,
          dc.dueDate,
          dc.totalBilled,
          dc.paidAmount,
          dc.status,
        ],
      );
    }
    for (const dp of SEED_DAYCARE_PAYMENTS) {
      await pool.query(
        `INSERT INTO daycare_payments (id, owner_id, receipt_no, child_id, branch_id, billing_type, hours_billed, amount, payment_mode, period_label, date, remarks, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'2026-27')
         ON CONFLICT (id, academic_year) DO NOTHING`,
        [
          dp.id,
          dp.ownerId,
          dp.receiptNo,
          dp.childId,
          dp.branchId,
          dp.billingType,
          dp.hoursBilled,
          dp.amount,
          dp.paymentMode,
          dp.periodLabel,
          dp.date,
          dp.remarks,
        ],
      );
    }
  }

  const dcaCheck = await pool.query<{count: string}>(
    `SELECT COUNT(*)::text AS count FROM daycare_attendance_logs WHERE academic_year = '2026-27'`,
  );
  if (Number(dcaCheck.rows[0]?.count || 0) === 0) {
    for (const dca of SEED_DAYCARE_ATTENDANCE) {
      await pool.query(
        `INSERT INTO daycare_attendance_logs (id, owner_id, child_id, branch_id, date, status, in_time, out_time, duration_hours, hourly_fee, notes, marked_by, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'2026-27')
         ON CONFLICT (child_id, date, academic_year) DO NOTHING`,
        [
          dca.id,
          dca.ownerId,
          dca.childId,
          dca.branchId,
          dca.date,
          dca.status,
          dca.inTime,
          dca.outTime,
          dca.durationHours,
          dca.hourlyFee,
          dca.notes,
          dca.markedBy,
        ],
      );
    }
  }

  // Ensure demo parent student (stu-01 / Aarav Kulkarni) daycare enrollment exists in 2026-27 on existing DBs
  const dc05 = SEED_DAYCARE_CHILDREN.find((c) => c.id === 'dc-05');
  if (dc05) {
    await pool.query(
      `INSERT INTO daycare_children (id, owner_id, enrollment_no, child_name, dob, branch_id, parent_name, parent_phone, emergency_contact, medical_notes, scheduled_in_time, scheduled_out_time, billing_type, hourly_rate, monthly_fee, billing_month, due_date, total_billed, paid_amount, status, academic_year)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,'2026-27')
       ON CONFLICT (id, academic_year) DO NOTHING`,
      [
        dc05.id,
        dc05.ownerId,
        dc05.enrollmentNo,
        dc05.childName,
        dc05.dob,
        dc05.branchId,
        dc05.parentName,
        dc05.parentPhone,
        dc05.emergencyContact,
        dc05.medicalNotes,
        dc05.scheduledInTime,
        dc05.scheduledOutTime,
        dc05.billingType,
        dc05.hourlyRate ?? 0,
        dc05.monthlyFee ?? 0,
        dc05.billingMonth,
        dc05.dueDate,
        dc05.totalBilled,
        dc05.paidAmount,
        dc05.status,
      ],
    );
    for (const dca of SEED_DAYCARE_ATTENDANCE.filter((a) => a.childId === 'dc-05')) {
      await pool.query(
        `INSERT INTO daycare_attendance_logs (id, owner_id, child_id, branch_id, date, status, in_time, out_time, duration_hours, hourly_fee, notes, marked_by, academic_year)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'2026-27')
         ON CONFLICT (child_id, date, academic_year) DO NOTHING`,
        [
          dca.id,
          dca.ownerId,
          dca.childId,
          dca.branchId,
          dca.date,
          dca.status,
          dca.inTime,
          dca.outTime,
          dca.durationHours,
          dca.hourlyFee,
          dca.notes,
          dca.markedBy,
        ],
      );
    }
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const force = process.argv.includes('--reset');
  seedDatabase(force)
    .then(() => {
      console.log(`Database seeded successfully${force ? ' (reset)' : ''}.`);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
