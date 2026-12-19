import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {HttpError} from '../../middleware/requireRole.js';
import {auditRepository} from '../audit/audit.repository.js';
import {getActiveAcademicSessionName} from '../../db/sessionPartitions.js';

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

export const createEnquirySchema = z.object({
  childName: z.string().min(2).max(80),
  dob: z.string().min(4).max(20),
  targetClass: z.string().min(1).max(32),
  branchId: z.string().min(1),
  parentName: z.string().min(2).max(80),
  parentPhone: z.string().min(5).max(24),
  parentOccupation: z.string().max(120).optional().default(''),
  source: z.enum(['Walk-in', 'Website', 'Referral', 'Instagram', 'Google Maps']),
  status: enquiryStatusEnum.default('New'),
  followUpDate: z.string().min(4).max(20),
  notes: z.string().max(400).default(''),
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
