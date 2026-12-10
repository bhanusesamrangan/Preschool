import {fileURLToPath} from 'url';
import {ensureSchema, pool, withTransaction} from '../config/db.js';
import {
  SEED_ACADEMIC_SESSIONS,
  SEED_ATTENDANCE,
  SEED_AUDIT_LOGS,
  SEED_BRANCHES,
  SEED_CIRCULARS,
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
          daycare_payments,
          daycare_children,
          inventory_items,
          expenses,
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
        `INSERT INTO enquiries (id, owner_id, child_name, dob, target_class, branch_id, parent_name, parent_phone, source, status, follow_up_date, notes, follow_ups)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [e.id, e.ownerId, e.childName, e.dob, e.targetClass, e.branchId, e.parentName, e.parentPhone, e.source, e.status, e.followUpDate, e.notes, JSON.stringify(e.followUps || [])],
      );
    }

    for (const s of SEED_STUDENTS) {
      await client.query(
        `INSERT INTO students (id, owner_id, admission_no, name, dob, gender, branch_id, class_name, division_name, parent_name, parent_phone, parent_email, address, blood_group, medical_notes, authorized_pickups, annual_fee, discount_amount, paid_amount, due_date, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17,$18,$19,$20,$21)
         ON CONFLICT (id) DO NOTHING`,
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
          JSON.stringify(s.authorizedPickups),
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
        `INSERT INTO attendance_records (id, owner_id, student_id, branch_id, class_name, division_name, date, status, check_in_time, check_out_time, marked_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (id) DO NOTHING`,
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
      const headAmounts = {
        'fh-admission': f.admissionFee,
        'fh-tuition': f.tuitionFee,
        'fh-term': f.termFee,
        'fh-kit': f.kitActivityFee,
        'fh-transport': f.transportFee,
      };
      await client.query(
        `INSERT INTO fee_structures (id, owner_id, branch_id, class_name, admission_fee, tuition_fee, term_fee, daycare_fee, kit_activity_fee, transport_fee, head_amounts)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [f.id, f.ownerId, f.branchId, f.className, f.admissionFee, f.tuitionFee, f.termFee, f.daycareFee, f.kitActivityFee, f.transportFee, JSON.stringify(headAmounts)],
      );
    }

    for (const t of SEED_TRANSACTIONS) {
      await client.query(
        `INSERT INTO fee_transactions (id, owner_id, receipt_no, student_id, branch_id, amount, discount, payment_mode, fee_head, date, status, remarks)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (id) DO NOTHING`,
        [t.id, t.ownerId, t.receiptNo, t.studentId, t.branchId, t.amount, t.discount, t.paymentMode, t.feeHead, t.date, t.status, t.remarks],
      );
    }

    for (const d of SEED_DIARY) {
      await client.query(
        `INSERT INTO diary_entries (id, owner_id, branch_id, class_name, division_name, student_id, date, meals, nap_time, mood, activity_note, photo_url, teacher_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (id) DO NOTHING`,
        [d.id, d.ownerId, d.branchId, d.className, d.divisionName, d.studentId || null, d.date, d.meals, d.napTime, d.mood, d.activityNote, d.photoUrl || null, d.teacherName],
      );
    }

    for (const syl of SEED_SYLLABUS) {
      await client.query(
        `INSERT INTO syllabus_items (id, owner_id, class_name, month, domain, topic, completed)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO NOTHING`,
        [syl.id, syl.ownerId, syl.className, syl.month, syl.domain, syl.topic, syl.completed],
      );
    }

    for (const c of SEED_CIRCULARS) {
      await client.query(
        `INSERT INTO circulars (id, owner_id, title, body, target_branch_id, target_class, target_division, published_by, published_date, priority)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (id) DO NOTHING`,
        [c.id, c.ownerId, c.title, c.body, c.targetBranchId, c.targetClass, c.targetDivision, c.publishedBy, c.publishedDate, c.priority],
      );
    }

    for (const stf of SEED_STAFF) {
      await client.query(
        `INSERT INTO staff_members (id, owner_id, employee_code, name, email, designation, branch_id, phone, roles, assigned_class, assigned_division, login_username, temp_password, credentials_sent_at, today_status, basic_salary, allowances, deductions, leave_status, leave_reason)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
         ON CONFLICT (id) DO NOTHING`,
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
          stf.todayStatus,
          stf.basicSalary,
          stf.allowances,
          stf.deductions,
          stf.leaveStatus,
          stf.leaveReason,
        ],
      );
    }

    for (const ex of SEED_EXPENSES) {
      await client.query(
        `INSERT INTO expenses (id, owner_id, branch_id, category, description, amount, date, payment_mode, approval_status, logged_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (id) DO NOTHING`,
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
        `INSERT INTO daycare_children (id, owner_id, enrollment_no, child_name, dob, branch_id, parent_name, parent_phone, emergency_contact, medical_notes, scheduled_in_time, scheduled_out_time, billing_type, hourly_rate, monthly_fee, billing_month, due_date, total_billed, paid_amount, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
         ON CONFLICT (id) DO NOTHING`,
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
        `INSERT INTO daycare_payments (id, owner_id, receipt_no, child_id, branch_id, billing_type, hours_billed, amount, payment_mode, period_label, date, remarks)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (id) DO NOTHING`,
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

  // Ensure academic_sessions and fee_heads are populated on upgraded databases
  for (const fh of SEED_FEE_HEADS) {
    await pool.query(
      `INSERT INTO fee_heads (id, owner_id, name, frequency, is_optional, is_active, sort_order, description)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (id) DO NOTHING`,
      [fh.id, fh.ownerId, fh.name, fh.frequency, fh.isOptional, fh.isActive, fh.sortOrder, fh.description],
    );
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
    'SELECT COUNT(*)::text AS count FROM daycare_children',
  );
  if (Number(dcCheck.rows[0]?.count || 0) === 0) {
    for (const dc of SEED_DAYCARE_CHILDREN) {
      await pool.query(
        `INSERT INTO daycare_children (id, owner_id, enrollment_no, child_name, dob, branch_id, parent_name, parent_phone, emergency_contact, medical_notes, scheduled_in_time, scheduled_out_time, billing_type, hourly_rate, monthly_fee, billing_month, due_date, total_billed, paid_amount, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
         ON CONFLICT (id) DO NOTHING`,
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
        `INSERT INTO daycare_payments (id, owner_id, receipt_no, child_id, branch_id, billing_type, hours_billed, amount, payment_mode, period_label, date, remarks)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (id) DO NOTHING`,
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
