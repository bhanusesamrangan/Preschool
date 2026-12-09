import {z} from 'zod';
import {pool} from '../../config/db.js';
import {clampStr, sanitizeId} from '../../shared/utils.js';
import {ActorContext} from '../../shared/types.js';
import {HttpError} from '../../middleware/requireRole.js';

export const createEnquirySchema = z.object({
  childName: z.string().min(2).max(80),
  dob: z.string().min(4).max(20),
  targetClass: z.enum(['Playgroup', 'Nursery', 'Jr. KG', 'Sr. KG']),
  branchId: z.string().min(1),
  parentName: z.string().min(2).max(80),
  parentPhone: z.string().min(5).max(24),
  source: z.enum(['Walk-in', 'Website', 'Referral', 'Instagram', 'Google Maps']),
  status: z.enum(['New', 'Tour Scheduled', 'Follow-Up', 'Converted', 'Lost']).default('New'),
  followUpDate: z.string().min(4).max(20),
  notes: z.string().max(400).default(''),
});

export const updateEnquiryStatusSchema = z.object({
  status: z.enum(['New', 'Tour Scheduled', 'Follow-Up', 'Converted', 'Lost']),
});

export const admissionsService = {
  async list(actor: ActorContext) {
    const isBranchScoped = actor.role === 'branch_head';
    const res = await pool.query(
      `SELECT id, owner_id AS "ownerId", child_name AS "childName", dob, target_class AS "targetClass", branch_id AS "branchId", parent_name AS "parentName", parent_phone AS "parentPhone", source, status, follow_up_date AS "followUpDate", notes
       FROM enquiries ${isBranchScoped ? 'WHERE branch_id = $1' : ''}
       ORDER BY created_at DESC`,
      isBranchScoped ? [actor.assignedBranchId] : [],
    );
    return res.rows;
  },

  async create(input: z.infer<typeof createEnquirySchema>) {
    const id = sanitizeId(`enq-${Date.now()}`);
    const res = await pool.query(
      `INSERT INTO enquiries (id, owner_id, child_name, dob, target_class, branch_id, parent_name, parent_phone, source, status, follow_up_date, notes)
       VALUES ($1,'demo-owner',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING id, owner_id AS "ownerId", child_name AS "childName", dob, target_class AS "targetClass", branch_id AS "branchId", parent_name AS "parentName", parent_phone AS "parentPhone", source, status, follow_up_date AS "followUpDate", notes`,
      [
        id,
        clampStr(input.childName, 80),
        clampStr(input.dob, 20),
        input.targetClass,
        input.branchId,
        clampStr(input.parentName, 80),
        clampStr(input.parentPhone, 24),
        input.source,
        input.status,
        clampStr(input.followUpDate, 20),
        clampStr(input.notes, 400),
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
       RETURNING id, owner_id AS "ownerId", child_name AS "childName", dob, target_class AS "targetClass", branch_id AS "branchId", parent_name AS "parentName", parent_phone AS "parentPhone", source, status, follow_up_date AS "followUpDate", notes`,
      [status, id],
    );
    return res.rows[0];
  },
};
