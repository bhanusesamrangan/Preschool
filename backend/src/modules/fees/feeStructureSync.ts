import {PoolClient} from 'pg';
import {pool} from '../../config/db.js';

export interface FeeStructureRow {
  id: string;
  ownerId?: string;
  branchId: string;
  className: string;
  admissionFee: number;
  tuitionFee: number;
  termFee: number;
  daycareFee?: number;
  kitActivityFee: number;
  transportFee: number;
  headAmounts?: Record<string, number> | null;
}

export interface FeeHeadDiscountRule {
  type: 'percent' | 'fixed';
  value: number;
}

export const STUDENT_RETURNING_COLS = `id, owner_id AS "ownerId", admission_no AS "admissionNo", name, dob, gender, branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", parent_name AS "parentName", COALESCE(parent_relation, '') AS "parentRelation", parent_phone AS "parentPhone", parent_email AS "parentEmail", COALESCE(parent_occupation, '') AS "parentOccupation", COALESCE(parent_photo_url, '') AS "parentPhotoUrl", COALESCE(secondary_parent_name, '') AS "secondaryParentName", COALESCE(secondary_parent_relation, '') AS "secondaryParentRelation", COALESCE(secondary_parent_phone, '') AS "secondaryParentPhone", COALESCE(secondary_parent_email, '') AS "secondaryParentEmail", COALESCE(secondary_parent_occupation, '') AS "secondaryParentOccupation", COALESCE(secondary_parent_photo_url, '') AS "secondaryParentPhotoUrl", address, blood_group AS "bloodGroup", medical_notes AS "medicalNotes", COALESCE(photo_url, '') AS "photoUrl", COALESCE(academic_year, '') AS "academicYear", COALESCE(promotion_history, '[]'::jsonb) AS "promotionHistory", COALESCE(promoted_from_student_id, '') AS "promotedFromStudentId", COALESCE(promoted_to_session, '') AS "promotedToSession", fee_structure_id AS "feeStructureId", COALESCE(fee_override, FALSE) AS "feeOverride", COALESCE(fee_head_amounts, '{}'::jsonb) AS "feeHeadAmounts", COALESCE(fee_head_discounts, '{}'::jsonb) AS "feeHeadDiscounts", annual_fee AS "annualFee", discount_amount AS "discountAmount", paid_amount AS "paidAmount", due_date AS "dueDate", status`;

export function getStructureHeadAmountsMap(
  fs: Pick<
    FeeStructureRow,
    | 'admissionFee'
    | 'tuitionFee'
    | 'termFee'
    | 'kitActivityFee'
    | 'transportFee'
    | 'headAmounts'
  >,
): Record<string, number> {
  const existing = fs.headAmounts && typeof fs.headAmounts === 'object' ? fs.headAmounts : {};
  return {...existing};
}

export function computeHeadDiscountRupees(
  headAmount: number,
  rule?: FeeHeadDiscountRule | null,
): number {
  const safeAmt = Math.max(0, Math.round(Number(headAmount) || 0));
  if (!rule || safeAmt <= 0) return 0;
  const rawVal = Math.max(0, Number(rule.value) || 0);
  if (rawVal <= 0) return 0;
  if (rule.type === 'percent') {
    const pct = Math.min(100, rawVal);
    return Math.min(safeAmt, Math.round((safeAmt * pct) / 100));
  }
  return Math.min(safeAmt, Math.round(rawVal));
}

export function computeHeadDiscountTotal(
  headAmounts: Record<string, number>,
  headDiscounts: Record<string, FeeHeadDiscountRule> | null | undefined,
  activeHeadIds?: string[],
): number {
  if (!headDiscounts || typeof headDiscounts !== 'object') return 0;
  const keys =
    activeHeadIds && activeHeadIds.length > 0
      ? activeHeadIds
      : Array.from(new Set([...Object.keys(headAmounts), ...Object.keys(headDiscounts)]));
  return keys.reduce((sum, hId) => {
    const amt = Number(headAmounts[hId]) || 0;
    return sum + computeHeadDiscountRupees(amt, headDiscounts[hId]);
  }, 0);
}

export function computeStructureTotal(
  fs: Pick<
    FeeStructureRow,
    | 'admissionFee'
    | 'tuitionFee'
    | 'termFee'
    | 'kitActivityFee'
    | 'transportFee'
    | 'headAmounts'
  >,
  activeHeadIds?: string[],
): number {
  const amounts = fs.headAmounts && typeof fs.headAmounts === 'object' ? fs.headAmounts : {};
  const hasDynamic = Object.keys(amounts).length > 0;
  if (hasDynamic && activeHeadIds && activeHeadIds.length > 0) {
    let total = 0;
    for (const hId of activeHeadIds) {
      total += Number(amounts[hId]) || 0;
    }
    return Math.round(total);
  }
  if (hasDynamic) {
    return Math.round(
      Object.values(amounts).reduce((acc, v) => acc + (Number(v) || 0), 0),
    );
  }
  return Math.round(
    (Number(fs.admissionFee) || 0) +
      (Number(fs.tuitionFee) || 0) +
      (Number(fs.termFee) || 0) +
      (Number(fs.kitActivityFee) || 0) +
      (Number(fs.transportFee) || 0),
  );
}

let studentColumnsEnsured = false;

export async function ensureStudentAllColumns(clientOrPool?: PoolClient): Promise<void> {
  const runner = clientOrPool ?? pool;
  if (!studentColumnsEnsured) {
    await runner.query(`
      ALTER TABLE students ADD COLUMN IF NOT EXISTS parent_relation VARCHAR(24) NOT NULL DEFAULT '';
      ALTER TABLE students ADD COLUMN IF NOT EXISTS parent_occupation VARCHAR(120) NOT NULL DEFAULT '';
      ALTER TABLE students ADD COLUMN IF NOT EXISTS parent_photo_url TEXT;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS secondary_parent_name VARCHAR(80) NOT NULL DEFAULT '';
      ALTER TABLE students ADD COLUMN IF NOT EXISTS secondary_parent_relation VARCHAR(24) NOT NULL DEFAULT '';
      ALTER TABLE students ADD COLUMN IF NOT EXISTS secondary_parent_phone VARCHAR(24) NOT NULL DEFAULT '';
      ALTER TABLE students ADD COLUMN IF NOT EXISTS secondary_parent_email VARCHAR(160) NOT NULL DEFAULT '';
      ALTER TABLE students ADD COLUMN IF NOT EXISTS secondary_parent_occupation VARCHAR(120) NOT NULL DEFAULT '';
      ALTER TABLE students ADD COLUMN IF NOT EXISTS secondary_parent_photo_url TEXT;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS fee_structure_id VARCHAR(64) REFERENCES fee_structures(id) ON DELETE SET NULL;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS fee_override BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS fee_head_amounts JSONB NOT NULL DEFAULT '{}'::jsonb;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS fee_head_discounts JSONB NOT NULL DEFAULT '{}'::jsonb;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS photo_url TEXT;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32) NOT NULL DEFAULT '';
      ALTER TABLE students ADD COLUMN IF NOT EXISTS promotion_history JSONB NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS promoted_from_student_id VARCHAR(64) NOT NULL DEFAULT '';
      ALTER TABLE students ADD COLUMN IF NOT EXISTS promoted_to_session VARCHAR(32) NOT NULL DEFAULT '';
    `);
    studentColumnsEnsured = true;
  }
}

export async function backfillStudentFeeStructureLinks(client: PoolClient): Promise<void> {
  await ensureStudentAllColumns(client);
  const [headsRes, structsRes, allStudentsRes] = await Promise.all([
    client.query<{id: string}>(
      'SELECT id FROM fee_heads WHERE is_active = true ORDER BY sort_order ASC, created_at ASC',
    ),
    client.query<FeeStructureRow>(
      `SELECT id, branch_id AS "branchId", class_name AS "className", admission_fee AS "admissionFee", tuition_fee AS "tuitionFee", term_fee AS "termFee", kit_activity_fee AS "kitActivityFee", transport_fee AS "transportFee", COALESCE(head_amounts, '{}'::jsonb) AS "headAmounts"
       FROM fee_structures`,
    ),
    client.query<{
      id: string;
      branch_id: string;
      class_name: string;
      annual_fee: number;
      discount_amount: number;
      fee_structure_id: string | null;
      fee_override: boolean;
      fee_head_amounts: Record<string, number> | null;
      fee_head_discounts: Record<string, FeeHeadDiscountRule> | null;
    }>(
      `SELECT id, branch_id, class_name, annual_fee, discount_amount, fee_structure_id, COALESCE(fee_override, FALSE) AS fee_override, COALESCE(fee_head_amounts, '{}'::jsonb) AS fee_head_amounts, COALESCE(fee_head_discounts, '{}'::jsonb) AS fee_head_discounts
       FROM students`,
    ),
  ]);

  if (allStudentsRes.rows.length === 0) return;

  const activeHeadIds = headsRes.rows.map((h) => h.id);
  const fsMap = new Map<
    string,
    {id: string; total: number; headAmounts: Record<string, number>}
  >();
  for (const fs of structsRes.rows) {
    const key = `${fs.branchId}::${fs.className.trim().toLowerCase()}`;
    fsMap.set(key, {
      id: fs.id,
      total: computeStructureTotal(fs, activeHeadIds),
      headAmounts: getStructureHeadAmountsMap(fs),
    });
  }

  for (const stu of allStudentsRes.rows) {
    const match = fsMap.get(`${stu.branch_id}::${stu.class_name.trim().toLowerCase()}`);
    if (!match && activeHeadIds.length === 0) continue;

    const currentAnnual = Math.round(Number(stu.annual_fee || 0));
    const currentDiscount = Math.round(Number(stu.discount_amount || 0));
    const hasFeeHeads = Boolean(
      stu.fee_head_amounts && Object.keys(stu.fee_head_amounts).length > 0,
    );
    const hasHeadDiscounts = Boolean(
      stu.fee_head_discounts && Object.keys(stu.fee_head_discounts).length > 0,
    );

    const isZeroFee = currentAnnual <= 0 && (match?.total ?? 0) > 0;
    const targetStructureId = match?.id ?? stu.fee_structure_id ?? null;

    let isOverride = stu.fee_structure_id
      ? Boolean(stu.fee_override)
      : !isZeroFee && (match ? currentAnnual !== match.total : true);

    if (isOverride && match && currentAnnual === match.total) {
      const headsMatchStructure =
        !hasFeeHeads ||
        activeHeadIds.every(
          (hId) =>
            Math.round(Number(stu.fee_head_amounts?.[hId]) || 0) ===
            Math.round(Number(match.headAmounts[hId]) || 0),
        );
      if (headsMatchStructure) {
        isOverride = false;
      }
    }

    let resolvedAnnualFee = isZeroFee ? match!.total : currentAnnual;
    if (!isOverride && match) {
      resolvedAnnualFee = match.total;
    }

    let resolvedHeadAmounts: Record<string, number> = hasFeeHeads ? stu.fee_head_amounts! : {};
    if (isOverride && !hasFeeHeads && activeHeadIds.length > 0) {
      const primaryHeadId = activeHeadIds.includes('fh-academic')
        ? 'fh-academic'
        : activeHeadIds[0];
      if (match) {
        const base: Record<string, number> = {};
        let nonPrimarySum = 0;
        for (const hId of activeHeadIds) {
          const val = Math.max(0, Math.round(Number(match.headAmounts[hId]) || 0));
          base[hId] = val;
          if (hId !== primaryHeadId) nonPrimarySum += val;
        }
        if (resolvedAnnualFee >= nonPrimarySum) {
          base[primaryHeadId] = resolvedAnnualFee - nonPrimarySum;
          resolvedHeadAmounts = base;
        } else {
          resolvedHeadAmounts = Object.fromEntries(
            activeHeadIds.map((hId) => [hId, hId === primaryHeadId ? resolvedAnnualFee : 0]),
          );
        }
      } else {
        resolvedHeadAmounts = Object.fromEntries(
          activeHeadIds.map((hId) => [hId, hId === primaryHeadId ? resolvedAnnualFee : 0]),
        );
      }
    } else if (!isOverride) {
      resolvedHeadAmounts = {};
    }

    const effectiveHeadsForDiscount: Record<string, number> =
      isOverride && Object.keys(resolvedHeadAmounts).length > 0
        ? resolvedHeadAmounts
        : match?.headAmounts || {};

    let resolvedHeadDiscounts: Record<string, FeeHeadDiscountRule> = hasHeadDiscounts
      ? stu.fee_head_discounts!
      : {};
    let resolvedDiscountAmount = currentDiscount;

    if (currentDiscount > 0 && !hasHeadDiscounts && activeHeadIds.length > 0) {
      let remaining = currentDiscount;
      const preferredOrder = [
        ...(activeHeadIds.includes('fh-academic') ? ['fh-academic'] : []),
        ...activeHeadIds.filter((h) => h !== 'fh-academic'),
      ];
      const nextDiscounts: Record<string, FeeHeadDiscountRule> = {};
      for (const hId of preferredOrder) {
        if (remaining <= 0) break;
        const cap = Math.max(0, Math.round(Number(effectiveHeadsForDiscount[hId]) || 0));
        if (cap <= 0) continue;
        const applyAmt = Math.min(cap, remaining);
        nextDiscounts[hId] = {type: 'fixed', value: applyAmt};
        remaining -= applyAmt;
      }
      resolvedHeadDiscounts = nextDiscounts;
    } else if (hasHeadDiscounts) {
      resolvedDiscountAmount = computeHeadDiscountTotal(
        effectiveHeadsForDiscount,
        resolvedHeadDiscounts,
        activeHeadIds,
      );
    }

    const changed =
      stu.fee_structure_id !== targetStructureId ||
      Boolean(stu.fee_override) !== isOverride ||
      currentAnnual !== resolvedAnnualFee ||
      currentDiscount !== resolvedDiscountAmount ||
      JSON.stringify(stu.fee_head_amounts || {}) !== JSON.stringify(resolvedHeadAmounts) ||
      JSON.stringify(stu.fee_head_discounts || {}) !== JSON.stringify(resolvedHeadDiscounts);

    if (!changed) continue;

    await client.query(
      `UPDATE students
       SET fee_structure_id = $1,
           fee_override = $2,
           annual_fee = $3,
           discount_amount = $4,
           fee_head_amounts = $5::jsonb,
           fee_head_discounts = $6::jsonb
       WHERE id = $7`,
      [
        targetStructureId,
        isOverride,
        resolvedAnnualFee,
        resolvedDiscountAmount,
        JSON.stringify(resolvedHeadAmounts),
        JSON.stringify(resolvedHeadDiscounts),
        stu.id,
      ],
    );
  }
}

export async function getActiveHeadIds(client: PoolClient): Promise<string[]> {
  const res = await client.query<{id: string}>('SELECT id FROM fee_heads WHERE is_active = true');
  return res.rows.map((r) => r.id);
}

export async function findStructureForBranchClass(
  client: PoolClient,
  branchId: string,
  className: string,
): Promise<{id: string; total: number; headAmounts: Record<string, number>} | null> {
  const [fsRes, activeHeadIds] = await Promise.all([
    client.query<FeeStructureRow>(
      `SELECT id, branch_id AS "branchId", class_name AS "className", admission_fee AS "admissionFee", tuition_fee AS "tuitionFee", term_fee AS "termFee", kit_activity_fee AS "kitActivityFee", transport_fee AS "transportFee", COALESCE(head_amounts, '{}'::jsonb) AS "headAmounts"
       FROM fee_structures
       WHERE branch_id = $1 AND LOWER(TRIM(class_name)) = LOWER(TRIM($2))
       LIMIT 1`,
      [branchId, className],
    ),
    getActiveHeadIds(client),
  ]);
  const row = fsRes.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    total: computeStructureTotal(row, activeHeadIds),
    headAmounts: getStructureHeadAmountsMap(row),
  };
}

export async function syncStudentsForStructure(
  client: PoolClient,
  structure: FeeStructureRow,
  activeHeadIds: string[],
) {
  await ensureStudentAllColumns(client);
  const newTotal = computeStructureTotal(structure, activeHeadIds);
  const structHeadMap = getStructureHeadAmountsMap(structure);

  const plainRes = await client.query(
    `UPDATE students
     SET annual_fee = $1,
         fee_structure_id = $2,
         fee_head_amounts = '{}'::jsonb
     WHERE COALESCE(fee_override, FALSE) = FALSE
       AND COALESCE(fee_head_discounts, '{}'::jsonb) = '{}'::jsonb
       AND (
         fee_structure_id = $2
         OR (
           fee_structure_id IS NULL
           AND branch_id = $3
           AND LOWER(TRIM(class_name)) = LOWER(TRIM($4))
         )
       )
     RETURNING ${STUDENT_RETURNING_COLS}`,
    [newTotal, structure.id, structure.branchId, structure.className],
  );

  const discTargets = await client.query<{
    id: string;
    fee_head_discounts: Record<string, FeeHeadDiscountRule>;
  }>(
    `SELECT id, fee_head_discounts
     FROM students
     WHERE COALESCE(fee_override, FALSE) = FALSE
       AND COALESCE(fee_head_discounts, '{}'::jsonb) <> '{}'::jsonb
       AND (
         fee_structure_id = $1
         OR (
           fee_structure_id IS NULL
           AND branch_id = $2
           AND LOWER(TRIM(class_name)) = LOWER(TRIM($3))
         )
       )`,
    [structure.id, structure.branchId, structure.className],
  );

  const discRows: Record<string, unknown>[] = [];
  for (const stu of discTargets.rows) {
    const discountTotal = computeHeadDiscountTotal(
      structHeadMap,
      stu.fee_head_discounts,
      activeHeadIds,
    );
    const updRes = await client.query(
      `UPDATE students
       SET annual_fee = $1,
           discount_amount = $2,
           fee_structure_id = $3,
           fee_head_amounts = '{}'::jsonb
       WHERE id = $4
       RETURNING ${STUDENT_RETURNING_COLS}`,
      [newTotal, discountTotal, structure.id, stu.id],
    );
    if (updRes.rows[0]) {
      discRows.push(updRes.rows[0]);
    }
  }

  return [...plainRes.rows, ...discRows];
}
