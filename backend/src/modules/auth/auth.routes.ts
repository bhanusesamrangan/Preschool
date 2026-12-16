import crypto from 'crypto';
import {NextFunction, Request, Response, Router} from 'express';
import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {env} from '../../config/env.js';
import {HttpError} from '../../middleware/requireRole.js';
import {ActorContext, isAdminEquivalentRole, ROLE_LABELS, UserRole} from '../../shared/types.js';
import {clampStr} from '../../shared/utils.js';
import {auditRepository} from '../audit/audit.repository.js';
import {storageService} from '../storage/storage.service.js';

export const authRouter = Router();

let profileColumnsEnsured = false;
async function ensureProfileColumns() {
  if (profileColumnsEnsured) return;
  await pool.query(`
    ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS email VARCHAR(160) NOT NULL DEFAULT '';
    ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS phone VARCHAR(32) NOT NULL DEFAULT '';
    ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255) NOT NULL DEFAULT '';
    ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS photo_url TEXT NOT NULL DEFAULT '';
    UPDATE demo_users
    SET display_name = 'Meera Kulkarni'
    WHERE id = 'demo-branch_head'
      AND display_name IN ('Meera Kulkarni (Branch Head & Class Teacher)', 'Meera Kulkarni (Branch Head)');
  `);
  profileColumnsEnsured = true;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(key, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function defaultEmailForRole(role: UserRole): string {
  switch (role) {
    case 'super_admin':
      return 'radhika.deshmukh@sanskarpreschool.in';
    case 'admin':
      return 'suresh.nair@sanskarpreschool.in';
    case 'principal':
      return 'kavita.joshi@sanskarpreschool.in';
    case 'vice_principal':
      return 'vice.principal@sanskarpreschool.in';
    case 'branch_head':
      return 'meera.kulkarni@sanskarpreschool.in';
    case 'teacher':
      return 'ananya.deshmukh@sanskarpreschool.in';
    case 'parent':
      return 'rohan.kulkarni@example.com';
  }
}

export async function getActorProfile(actor: ActorContext) {
  await ensureProfileColumns();
  const res = await pool.query<{
    id: string;
    display_name: string;
    email: string;
    phone: string;
    password_hash: string;
    photo_url: string;
  }>(
    `SELECT id, display_name, COALESCE(email, '') AS email, COALESCE(phone, '') AS phone, COALESCE(password_hash, '') AS password_hash, COALESCE(photo_url, '') AS photo_url
     FROM demo_users WHERE id = $1`,
    [actor.userId],
  );
  const row = res.rows[0];
  return {
    id: row?.id || actor.userId,
    displayName: row?.display_name || actor.name,
    email: row?.email || defaultEmailForRole(actor.role),
    phone: row?.phone || '+91 98220 41200',
    photoUrl: row?.photo_url ? row.photo_url : null,
    role: actor.role,
    roleLabel: actor.roleLabel,
    hasCustomPassword: Boolean(row?.password_hash),
  };
}

const photoUrlSchema = z
  .string()
  .max(10_500_000)
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('data:image/') ||
      val.startsWith('/api/storage/') ||
      val.startsWith('http://') ||
      val.startsWith('https://'),
    { message: 'Profile photo must be a valid uploaded or hosted image.' },
  )
  .nullable()
  .optional();

const updateProfileSchema = z.object({
  displayName: z.string().min(2).max(100),
  email: z.string().email().max(160).optional().or(z.literal('')),
  phone: z.string().max(32).optional(),
  photoUrl: photoUrlSchema,
  currentPassword: z.string().max(100).optional().default(''),
  newPassword: z.string().max(100).optional().default(''),
});

const verifyLoginSchema = z.object({
  role: z
    .enum(['super_admin', 'admin', 'principal', 'vice_principal', 'branch_head', 'teacher', 'parent'])
    .optional(),
  password: z.string().max(100).optional().default(''),
});

authRouter.get('/session', (req: Request, res: Response) => {
  res.json({
    actor: req.actor,
    tempRoleSwitcherEnabled: env.allowTempRoleSwitch,
  });
});

authRouter.get('/profile', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await getActorProfile(req.actor));
  } catch (err) {
    next(err);
  }
});

authRouter.patch('/profile', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await ensureProfileColumns();
    const parsed = updateProfileSchema.parse(req.body);
    const cleanName = clampStr(parsed.displayName, 100);
    const canChangeContact = req.actor.role === 'super_admin' || isAdminEquivalentRole(req.actor.role);
    const wantsPasswordChange = parsed.newPassword.trim().length > 0;

    if (wantsPasswordChange && parsed.newPassword.trim().length < 6) {
      throw new HttpError(400, 'New password must be at least 6 characters.');
    }

    let previousPhotoToDelete: string | null = null;

    const result = await withTransaction(async (client) => {
      const existingRes = await client.query<{
        email: string;
        phone: string;
        password_hash: string;
        photo_url: string;
      }>(
        `SELECT COALESCE(email, '') AS email, COALESCE(phone, '') AS phone, COALESCE(password_hash, '') AS password_hash, COALESCE(photo_url, '') AS photo_url
         FROM demo_users WHERE id = $1`,
        [req.actor.userId],
      );
      const existingRow = existingRes.rows[0];
      const currentHash = existingRow?.password_hash || '';
      const currentEmail = existingRow?.email || defaultEmailForRole(req.actor.role);
      const currentPhone = existingRow?.phone || '+91 98220 41200';
      const currentPhotoUrl = existingRow?.photo_url || '';

      if (!canChangeContact) {
        const requestedEmail = parsed.email !== undefined ? clampStr(parsed.email, 160) : currentEmail;
        const requestedPhone = parsed.phone !== undefined ? clampStr(parsed.phone, 32) : currentPhone;
        if (
          requestedEmail.toLowerCase() !== currentEmail.toLowerCase() ||
          requestedPhone !== currentPhone
        ) {
          throw new HttpError(
            403,
            'Only Super Admin, Admin, Principal, and Vice Principal have permission to change email ID and mobile number.',
          );
        }
      }

      const cleanEmail = canChangeContact
        ? clampStr(parsed.email || currentEmail, 160)
        : currentEmail;
      const cleanPhone = canChangeContact
        ? parsed.phone !== undefined
          ? clampStr(parsed.phone, 32)
          : currentPhone
        : currentPhone;

      if (wantsPasswordChange && currentHash) {
        if (!parsed.currentPassword || !verifyPassword(parsed.currentPassword, currentHash)) {
          throw new HttpError(400, 'Current password is incorrect.');
        }
      }

      const nextHash = wantsPasswordChange ? hashPassword(parsed.newPassword.trim()) : currentHash;

      let nextPhotoUrl = currentPhotoUrl;
      if (parsed.photoUrl !== undefined) {
        const trimmedPhoto = parsed.photoUrl?.trim() || '';
        if (!trimmedPhoto) {
          nextPhotoUrl = '';
        } else if (trimmedPhoto.startsWith('data:image/')) {
          nextPhotoUrl = storageService.saveBase64File({
            category: 'images',
            folder: 'profiles',
            fileName: cleanName,
            dataUrl: trimmedPhoto,
          }).url;
        } else {
          nextPhotoUrl = trimmedPhoto;
        }
        if (currentPhotoUrl && currentPhotoUrl !== nextPhotoUrl && currentPhotoUrl.startsWith('/api/storage/')) {
          previousPhotoToDelete = currentPhotoUrl;
        }
      }

      await client.query(
        `INSERT INTO demo_users (id, display_name, role, branch_id, email, phone, password_hash, photo_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO UPDATE SET
           display_name = EXCLUDED.display_name,
           email = EXCLUDED.email,
           phone = EXCLUDED.phone,
           password_hash = EXCLUDED.password_hash,
           photo_url = EXCLUDED.photo_url`,
        [
          req.actor.userId,
          cleanName,
          req.actor.role,
          req.actor.assignedBranchId,
          cleanEmail,
          cleanPhone,
          nextHash,
          nextPhotoUrl,
        ],
      );

      const auditLog = await auditRepository.append(
        {
          action: wantsPasswordChange ? 'Profile & Password Updated' : 'Profile Updated',
          module: 'Auth',
          actorName: cleanName,
          actorRole: req.actor.roleLabel,
          branchId: req.actor.assignedBranchId,
          details: wantsPasswordChange
            ? `Updated profile details and changed password for ${cleanName}.`
            : `Updated profile details for ${cleanName} (${cleanEmail}).`,
        },
        client,
      );

      return {
        profile: {
          id: req.actor.userId,
          displayName: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          photoUrl: nextPhotoUrl || null,
          role: req.actor.role,
          roleLabel: req.actor.roleLabel,
          hasCustomPassword: Boolean(nextHash),
        },
        auditLog,
      };
    });

    if (previousPhotoToDelete) {
      storageService.deleteByUrl(previousPhotoToDelete);
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/verify-login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await ensureProfileColumns();
    const parsed = verifyLoginSchema.parse(req.body);
    const targetRole = (parsed.role || req.actor.role) as UserRole;
    const targetId = `demo-${targetRole}`;
    const existingRes = await pool.query<{password_hash: string; display_name: string}>(
      `SELECT COALESCE(password_hash, '') AS password_hash, display_name FROM demo_users WHERE id = $1`,
      [targetId],
    );
    const row = existingRes.rows[0];
    if (row?.password_hash) {
      if (!parsed.password || !verifyPassword(parsed.password, row.password_hash)) {
        throw new HttpError(401, 'Invalid password. Please try again.');
      }
    }
    res.json({
      ok: true,
      role: targetRole,
      roleLabel: ROLE_LABELS[targetRole],
      displayName: row?.display_name || req.actor.name,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/demo-roles', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    await ensureProfileColumns();
    const result = await pool.query(
      `SELECT id, display_name AS "displayName", role, branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", student_id AS "studentId", NULLIF(photo_url, '') AS "photoUrl"
       FROM demo_users
       ORDER BY CASE role
         WHEN 'super_admin' THEN 1
         WHEN 'admin' THEN 2
         WHEN 'principal' THEN 3
         WHEN 'vice_principal' THEN 4
         WHEN 'branch_head' THEN 5
         WHEN 'teacher' THEN 6
         WHEN 'parent' THEN 7
         ELSE 8
       END`,
    );
    res.json({
      tempRoleSwitcherEnabled: env.allowTempRoleSwitch,
      users: result.rows,
    });
  } catch (err) {
    next(err);
  }
});
