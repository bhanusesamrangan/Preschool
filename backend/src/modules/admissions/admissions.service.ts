import crypto from 'crypto';
import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {HttpError} from '../../middleware/requireRole.js';
import {auditRepository} from '../audit/audit.repository.js';
import {
  getActiveAcademicSessionName,
  getGlobalActiveSessionName,
} from '../../db/sessionPartitions.js';

export const enquiryStatusEnum = z.enum([
  'New',
  'Tour Scheduled',
  'Follow-Up',
  'Converted',
  'Lost',
]);

export const parentDecisionEnum = z.enum([
  'Interested',
  'Tour Scheduled',
  'Needs Time',
  'Fee / Budget Concern',
  'Joined Elsewhere',
  'Not Interested',
  'Admission Confirmed',
]);

export const enquirySourceEnum = z.enum([
  'QR Scan',
  'Walk-in',
  'Website',
  'Referral',
  'Instagram',
  'Google Maps',
]);

const DEFAULT_PUBLIC_CLASSES = ['Playgroup', 'Nursery', 'Jr. KG', 'Sr. KG'] as const;

export const createEnquirySchema = z.object({
  childName: z.string().min(2).max(80),
  dob: z.string().min(4).max(20),
  targetClass: z.string().min(1).max(32),
  branchId: z.string().min(1),
  parentName: z.string().min(2).max(80),
  parentPhone: z.string().min(5).max(24),
  parentOccupation: z.string().max(120).optional().default(''),
  source: enquirySourceEnum,
  status: enquiryStatusEnum.default('New'),
  followUpDate: z.string().min(4).max(20),
  notes: z.string().max(400).default(''),
});

export const publicEnquiryChildSchema = z.object({
  childName: z.string().trim().min(2, 'Please enter the 2nd child’s full name.').max(80),
  dob: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please select a valid date of birth for the 2nd child.'),
  targetClass: z.string().trim().min(1, 'Please select a class for the 2nd child.').max(32),
});

export const publicCreateEnquirySchema = z.object({
  childName: z.string().trim().min(2, 'Please enter your child’s full name.').max(80),
  dob: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please select a valid date of birth.'),
  targetClass: z.string().trim().min(1, 'Please select a class.').max(32),
  branchId: z.string().trim().min(1, 'Please select a campus branch.').max(64),
  parentName: z.string().trim().min(2, 'Please enter parent or guardian name.').max(80),
  parentPhone: z.string().trim().min(7, 'Please enter a valid phone number.').max(24),
  parentOccupation: z.string().trim().max(120).optional().default(''),
  source: enquirySourceEnum.optional().default('QR Scan'),
  notes: z.string().trim().max(400).optional().default(''),
  secondChild: publicEnquiryChildSchema.optional(),
});

export const updateEnquiryStatusSchema = z.object({
  status: enquiryStatusEnum,
});

export const addEnquiryFollowUpSchema = z.object({
  date: z.string().min(4).max(20),
  nextFollowUpDate: z.string().max(20).optional().nullable(),
  callDone: z.boolean(),
  parentDecision: parentDecisionEnum,
  statusAfter: enquiryStatusEnum,
  reason: z.string().min(2).max(240),
  notes: z.string().max(600).default(''),
});

const ENQUIRY_SELECT = `id, owner_id AS "ownerId", child_name AS "childName", dob, target_class AS "targetClass", branch_id AS "branchId", parent_name AS "parentName", parent_phone AS "parentPhone", COALESCE(parent_occupation, '') AS "parentOccupation", source, status, follow_up_date AS "followUpDate", notes, COALESCE(follow_ups, '[]'::jsonb) AS "followUps"`;

let enquiryColumnsEnsured = false;
async function ensureEnquiryColumns(): Promise<void> {
  if (enquiryColumnsEnsured) return;
  await pool.query(
    `ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS parent_occupation VARCHAR(120) NOT NULL DEFAULT ''`,
  );
  enquiryColumnsEnsured = true;
}

export const admissionsService = {
  async getPublicEnquiryFormConfig(requestedBranchId?: string) {
    const [branchesRes, divisionsRes, academicSessionYear] = await Promise.all([
      pool.query<{
        id: string;
        name: string;
        code: string;
        address: string;
        phone: string;
        academicYear: string;
        daycareAvailable: boolean;
      }>(
        `SELECT id,
                name,
                code,
                address,
                phone,
                academic_year AS "academicYear",
                daycare_available AS "daycareAvailable"
         FROM branches
         WHERE status = 'Active'
         ORDER BY created_at ASC`,
      ),
      pool.query<{branchId: string; className: string}>(
        `SELECT branch_id AS "branchId", class_name AS "className"
         FROM class_divisions
         ORDER BY created_at ASC`,
      ),
      getGlobalActiveSessionName(pool),
    ]);

    const branches = branchesRes.rows;
    const classesByBranch: Record<string, string[]> = {};
    const defaultOrder = [...DEFAULT_PUBLIC_CLASSES];
    const sortClasses = (names: string[]) =>
      Array.from(new Set(names.map((n) => n.trim()).filter(Boolean))).sort((a, b) => {
        const ia = defaultOrder.indexOf(a as (typeof DEFAULT_PUBLIC_CLASSES)[number]);
        const ib = defaultOrder.indexOf(b as (typeof DEFAULT_PUBLIC_CLASSES)[number]);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b);
      });

    for (const branch of branches) {
      const configured = divisionsRes.rows
        .filter((d) => d.branchId === branch.id)
        .map((d) => d.className);
      classesByBranch[branch.id] =
        configured.length > 0 ? sortClasses(configured) : [...DEFAULT_PUBLIC_CLASSES];
    }

    const cleanRequested = String(requestedBranchId || '').trim();
    const matchedBranch = cleanRequested
      ? branches.find((b) => b.id === cleanRequested) || null
      : null;

    return {
      branches,
      classesByBranch,
      defaultBranchId: matchedBranch?.id || null,
      requestedBranchUnavailable: Boolean(cleanRequested && !matchedBranch),
      academicSessionYear,
    };
  },

  async createPublicEnquiry(input: z.infer<typeof publicCreateEnquirySchema>) {
    await ensureEnquiryColumns();

    const phoneDigits = input.parentPhone.replace(/\D/g, '');
    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      throw new HttpError(400, 'Please enter a valid mobile number.');
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const validateDob = (dobValue: string, label: string) => {
      const parsed = new Date(`${dobValue}T00:00:00Z`);
      if (
        Number.isNaN(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== dobValue ||
        dobValue > todayIso
      ) {
        throw new HttpError(400, `Please enter a valid date of birth${label}.`);
      }
    };
    validateDob(input.dob, input.secondChild ? ' for Child 1' : '');
    if (input.secondChild) {
      validateDob(input.secondChild.dob, ' for Child 2');
    }

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const followUpDate = tomorrow.toISOString().slice(0, 10);

    return withTransaction(async (client) => {
      const branchRes = await client.query<{
        id: string;
        name: string;
        code: string;
        address: string;
        phone: string;
        status: string;
      }>(
        `SELECT id, name, code, address, phone, status
         FROM branches
         WHERE id = $1
         LIMIT 1`,
        [input.branchId],
      );
      const branch = branchRes.rows[0];
      if (!branch || branch.status !== 'Active') {
        throw new HttpError(400, 'Please select an active campus branch.');
      }

      const divRes = await client.query<{className: string}>(
        `SELECT DISTINCT class_name AS "className" FROM class_divisions WHERE branch_id = $1`,
        [branch.id],
      );
      const allowedClasses =
        divRes.rows.length > 0
          ? divRes.rows.map((r) => r.className.trim()).filter(Boolean)
          : [...DEFAULT_PUBLIC_CLASSES];
      const matchClass = (rawClass: string, label: string) => {
        const matched = allowedClasses.find(
          (c) => c.toLowerCase() === rawClass.trim().toLowerCase(),
        );
        if (!matched) {
          throw new HttpError(400, `Please select a valid class${label} for the chosen branch.`);
        }
        return matched;
      };

      const childrenInput: Array<{
        childName: string;
        dob: string;
        targetClass: string;
      }> = [
        {
          childName: clampStr(input.childName, 80),
          dob: input.dob,
          targetClass: matchClass(input.targetClass, input.secondChild ? ' for Child 1' : ''),
        },
      ];
      if (input.secondChild) {
        childrenInput.push({
          childName: clampStr(input.secondChild.childName, 80),
          dob: input.secondChild.dob,
          targetClass: matchClass(input.secondChild.targetClass, ' for Child 2'),
        });
      }

      const activeSession = await getGlobalActiveSessionName(client);
      const submittedAt = new Date().toISOString();
      const baseNoteText = clampStr(input.notes || '', 400);
      const sourceLabel = input.source || 'QR Scan';
      const nowMs = Date.now();
      const createdChildren: Array<{
        id: string;
        referenceNo: string;
        childName: string;
        targetClass: string;
      }> = [];

      for (let i = 0; i < childrenInput.length; i += 1) {
        const child = childrenInput[i];
        const siblingNames = childrenInput
          .filter((_, idx) => idx !== i)
          .map((c) => c.childName)
          .join(', ');
        const suffix = crypto.randomBytes(3).toString('hex');
        const id = sanitizeId(`enq-${nowMs}-${i + 1}-${suffix}`);
        const referenceNo = `ENQ-${suffix.toUpperCase()}`;
        const siblingHint = siblingNames ? ` (Sibling enquiry with ${siblingNames})` : '';
        const childNotes = clampStr(
          baseNoteText ? `${baseNoteText}${siblingHint}` : siblingNames ? `Sibling enquiry with ${siblingNames}.` : '',
          400,
        );
        const initialFollowUps = [
          {
            id: sanitizeId(`fu-${nowMs}-${i + 1}-${suffix}`),
            date: todayIso,
            nextFollowUpDate: followUpDate,
            callDone: false,
            parentDecision: 'Interested',
            statusAfter: 'New',
            reason:
              sourceLabel === 'QR Scan'
                ? 'Walk-in enquiry submitted via reception QR'
                : `Walk-in enquiry submitted via reception QR (${sourceLabel})`,
            notes:
              childNotes ||
              `Submitted by parent at reception desk for ${child.targetClass}.`,
            loggedBy: 'Parent (QR Form)',
            createdAt: submittedAt,
          },
        ];

        await client.query(
          `INSERT INTO enquiries (id, owner_id, child_name, dob, target_class, branch_id, parent_name, parent_phone, parent_occupation, source, status, follow_up_date, notes, follow_ups, academic_year)
           VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,'New',$10,$11,$12::jsonb,$13)`,
          [
            id,
            child.childName,
            child.dob,
            child.targetClass,
            branch.id,
            clampStr(input.parentName, 80),
            clampStr(input.parentPhone, 24),
            clampStr(input.parentOccupation || '', 120),
            sourceLabel,
            followUpDate,
            childNotes,
            JSON.stringify(initialFollowUps),
            activeSession,
          ],
        );

        await auditRepository.append(
          {
            action: 'QR Enquiry Submitted',
            module: 'Admissions',
            actorName: clampStr(input.parentName, 80),
            actorRole: 'Parent',
            branchId: branch.id,
            details: `${child.childName} (${child.targetClass}) submitted via reception QR enquiry form (Ref: ${referenceNo})${siblingHint}.`,
          },
          client,
        );

        createdChildren.push({
          id,
          referenceNo,
          childName: child.childName,
          targetClass: child.targetClass,
        });
      }

      const primary = createdChildren[0];
      return {
        id: primary.id,
        referenceNo: primary.referenceNo,
        childName: primary.childName,
        targetClass: primary.targetClass,
        children: createdChildren,
        branch: {
          id: branch.id,
          name: branch.name,
          code: branch.code,
          address: branch.address,
          phone: branch.phone,
        },
        academicSessionYear: activeSession,
        status: 'New' as const,
        submittedAt,
      };
    });
  },

  async list(actor: ActorContext) {
    await ensureEnquiryColumns();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const isBranchScoped = actor.role === 'branch_head';
    const res = await pool.query(
      `SELECT ${ENQUIRY_SELECT}
       FROM enquiries
       WHERE academic_year = $1 ${isBranchScoped ? 'AND branch_id = $2' : ''}
       ORDER BY created_at DESC`,
      isBranchScoped ? [activeSession, actor.assignedBranchId] : [activeSession],
    );
    return res.rows;
  },

  async create(input: z.infer<typeof createEnquirySchema>, actor: ActorContext) {
    await ensureEnquiryColumns();
    const activeSession = await getActiveAcademicSessionName(pool, actor);
    const id = sanitizeId(`enq-${Date.now()}`);
    const today = new Date().toISOString().slice(0, 10);
    const initialFollowUps = [
      {
        id: sanitizeId(`fu-${Date.now()}`),
        date: today,
        nextFollowUpDate: clampStr(input.followUpDate, 20),
        callDone: input.source === 'Walk-in',
        parentDecision: 'Interested',
        statusAfter: input.status,
        reason: `${input.source} enquiry received`,
        notes:
          clampStr(input.notes, 400) ||
          `New enquiry logged for ${input.targetClass}.`,
        loggedBy: actor.name,
        createdAt: new Date().toISOString(),
      },
    ];

    const res = await pool.query(
      `INSERT INTO enquiries (id, owner_id, child_name, dob, target_class, branch_id, parent_name, parent_phone, parent_occupation, source, status, follow_up_date, notes, follow_ups, academic_year)
       VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14)
       RETURNING ${ENQUIRY_SELECT}`,
      [
        id,
        clampStr(input.childName, 80),
        clampStr(input.dob, 20),
        input.targetClass,
        input.branchId,
        clampStr(input.parentName, 80),
        clampStr(input.parentPhone, 24),
        clampStr(input.parentOccupation || '', 120),
        input.source,
        input.status,
        clampStr(input.followUpDate, 20),
        clampStr(input.notes, 400),
        JSON.stringify(initialFollowUps),
        activeSession,
      ],
    );
    return res.rows[0];
  },

  async updateStatus(id: string, status: string, actor: ActorContext) {
    const existing = await pool.query<{branch_id: string}>(
      'SELECT branch_id FROM enquiries WHERE id = $1',
      [id],
    );
    if (!existing.rows[0]) throw new HttpError(404, 'Enquiry not found');
    if (actor.role === 'branch_head' && existing.rows[0].branch_id !== actor.assignedBranchId) {
      throw new HttpError(403, 'Branch Head can only update enquiries in their branch.');
    }
    const res = await pool.query(
      `UPDATE enquiries SET status = $1 WHERE id = $2
       RETURNING ${ENQUIRY_SELECT}`,
      [status, id],
    );
    return res.rows[0];
  },

  async addFollowUp(
    id: string,
    input: z.infer<typeof addEnquiryFollowUpSchema>,
    actor: ActorContext,
  ) {
    return withTransaction(async (client) => {
      const existing = await client.query<{
        branch_id: string;
        child_name: string;
        follow_up_date: string;
        notes: string;
        follow_ups: unknown[];
      }>(
        `SELECT branch_id, child_name, follow_up_date, notes, COALESCE(follow_ups, '[]'::jsonb) AS follow_ups
         FROM enquiries WHERE id = $1 FOR UPDATE`,
        [id],
      );
      const row = existing.rows[0];
      if (!row) throw new HttpError(404, 'Enquiry not found');
      if (actor.role === 'branch_head' && row.branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head can only update enquiries in their branch.');
      }

      const prevTimeline = Array.isArray(row.follow_ups) ? row.follow_ups : [];
      const nextFollowUpDate = input.nextFollowUpDate
        ? clampStr(input.nextFollowUpDate, 20)
        : row.follow_up_date;
      const newEntry = {
        id: sanitizeId(`fu-${Date.now()}`),
        date: clampStr(input.date, 20),
        nextFollowUpDate: input.nextFollowUpDate ? clampStr(input.nextFollowUpDate, 20) : null,
        callDone: input.callDone,
        parentDecision: input.parentDecision,
        statusAfter: input.statusAfter,
        reason: clampStr(input.reason, 240),
        notes: clampStr(input.notes, 600),
        loggedBy: actor.name,
        createdAt: new Date().toISOString(),
      };
      const updatedTimeline = [...prevTimeline, newEntry];
      const latestNoteSummary = clampStr(
        input.notes.trim() || input.reason.trim(),
        400,
      );

      const res = await client.query(
        `UPDATE enquiries
         SET status = $1,
             follow_up_date = $2,
             notes = $3,
             follow_ups = $4::jsonb
         WHERE id = $5
         RETURNING ${ENQUIRY_SELECT}`,
        [
          input.statusAfter,
          nextFollowUpDate,
          latestNoteSummary || row.notes,
          JSON.stringify(updatedTimeline),
          id,
        ],
      );
      const enquiry = res.rows[0];

      const auditLog = await auditRepository.append(
        {
          action: 'Enquiry Follow-Up Logged',
          module: 'Admissions',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: row.branch_id,
          details: `${row.child_name}: ${input.callDone ? 'Call Done' : 'Call Pending'} · Parent Decision: ${input.parentDecision} · Stage: ${input.statusAfter} (${input.reason}).`,
        },
        client,
      );

      return {enquiry, auditLog};
    });
  },

  async removeFollowUp(id: string, followUpId: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{
        branch_id: string;
        child_name: string;
        status: string;
        follow_up_date: string;
        notes: string;
        follow_ups: Array<{
          id?: string;
          date?: string;
          createdAt?: string;
          nextFollowUpDate?: string | null;
          statusAfter?: string;
          reason?: string;
          notes?: string;
        }>;
      }>(
        `SELECT branch_id, child_name, status, follow_up_date, notes, COALESCE(follow_ups, '[]'::jsonb) AS follow_ups
         FROM enquiries WHERE id = $1 FOR UPDATE`,
        [id],
      );
      const row = existing.rows[0];
      if (!row) throw new HttpError(404, 'Enquiry not found');
      if (actor.role === 'branch_head' && row.branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head can only update enquiries in their branch.');
      }

      const prevTimeline = Array.isArray(row.follow_ups) ? row.follow_ups : [];
      const target = prevTimeline.find((entry) => entry?.id === followUpId);
      if (!target) {
        throw new HttpError(404, 'Follow-up update not found');
      }

      const remaining = prevTimeline.filter((entry) => entry?.id !== followUpId);
      const sortedRemaining = [...remaining].sort((a, b) => {
        const cmp = (b.date || '').localeCompare(a.date || '');
        if (cmp !== 0) return cmp;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
      const latest = sortedRemaining[0];
      const nextStatus = latest?.statusAfter || (row.status === 'Converted' ? 'Converted' : 'New');
      const nextFollowUpDate = latest?.nextFollowUpDate || row.follow_up_date;
      const nextNotes = latest ? clampStr(latest.notes || latest.reason || row.notes, 400) : '';

      const res = await client.query(
        `UPDATE enquiries
         SET status = $1,
             follow_up_date = $2,
             notes = $3,
             follow_ups = $4::jsonb
         WHERE id = $5
         RETURNING ${ENQUIRY_SELECT}`,
        [nextStatus, nextFollowUpDate, nextNotes, JSON.stringify(remaining), id],
      );
      const enquiry = res.rows[0];

      const auditLog = await auditRepository.append(
        {
          action: 'Enquiry Follow-Up Deleted',
          module: 'Admissions',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: row.branch_id,
          details: `Removed follow-up update (${target.date || 'undated'}: ${target.reason || 'entry'}) from ${row.child_name}.`,
        },
        client,
      );

      return {enquiry, auditLog};
    });
  },

  async remove(id: string, actor: ActorContext) {
    return withTransaction(async (client) => {
      const existing = await client.query<{branch_id: string; child_name: string}>(
        'SELECT branch_id, child_name FROM enquiries WHERE id = $1',
        [id],
      );
      const target = existing.rows[0];
      if (!target) throw new HttpError(404, 'Enquiry not found');
      if (actor.role === 'branch_head' && target.branch_id !== actor.assignedBranchId) {
        throw new HttpError(403, 'Branch Head can only delete enquiries in their branch.');
      }
      await client.query('DELETE FROM enquiries WHERE id = $1', [id]);
      const auditLog = await auditRepository.append(
        {
          action: 'Enquiry Deleted',
          module: 'Admissions',
          actorName: actor.name,
          actorRole: actor.roleLabel,
          branchId: target.branch_id,
          details: `Deleted enquiry for ${target.child_name}.`,
        },
        client,
      );
      return {id, auditLog};
    });
  },
};
