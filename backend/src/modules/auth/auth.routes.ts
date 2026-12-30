import crypto from 'crypto';
import {NextFunction, Request, Response, Router} from 'express';
import {z} from 'zod';
import {pool, withTransaction} from '../../config/db.js';
import {env} from '../../config/env.js';
import {HttpError, requireRoles} from '../../middleware/requireRole.js';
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
    ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS bank_account_holder VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS bank_name VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(48) NOT NULL DEFAULT '';
    ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS bank_ifsc VARCHAR(24) NOT NULL DEFAULT '';
    ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS bank_branch_name VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE demo_users ADD COLUMN IF NOT EXISTS upi_id VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE demo_users DROP CONSTRAINT IF EXISTS demo_users_role_check;
    ALTER TABLE demo_users ADD CONSTRAINT demo_users_role_check CHECK (role IN ('super_admin', 'owner', 'admin', 'principal', 'vice_principal', 'branch_head', 'teacher', 'parent'));
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS bank_account_holder VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS bank_name VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(48) NOT NULL DEFAULT '';
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS bank_ifsc VARCHAR(24) NOT NULL DEFAULT '';
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS bank_branch_name VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE staff_members ADD COLUMN IF NOT EXISTS upi_id VARCHAR(120) NOT NULL DEFAULT '';
    INSERT INTO demo_users (id, display_name, role, branch_id, class_name, division_name, student_id)
    VALUES ('demo-owner', 'Rajendra Deshmukh', 'owner', 'ALL', NULL, NULL, NULL)
    ON CONFLICT (id) DO NOTHING;
    UPDATE demo_users
    SET display_name = 'Meera Kulkarni'
    WHERE id = 'demo-branch_head'
      AND display_name IN ('Meera Kulkarni (Branch Head & Class Teacher)', 'Meera Kulkarni (Branch Head)');
  `);
  profileColumnsEnsured = true;
}

const BANK_ELIGIBLE_ROLES = new Set<UserRole>([
  'admin',
  'principal',
  'vice_principal',
  'branch_head',
  'teacher',
]);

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
    case 'owner':
      return 'owner@sanskarpreschool.in';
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
    bank_account_holder: string;
    bank_name: string;
    bank_account_number: string;
    bank_ifsc: string;
    bank_branch_name: string;
    upi_id: string;
  }>(
    `SELECT id, display_name,
            COALESCE(email, '') AS email,
            COALESCE(phone, '') AS phone,
            COALESCE(password_hash, '') AS password_hash,
            COALESCE(photo_url, '') AS photo_url,
            COALESCE(bank_account_holder, '') AS bank_account_holder,
            COALESCE(bank_name, '') AS bank_name,
            COALESCE(bank_account_number, '') AS bank_account_number,
            COALESCE(bank_ifsc, '') AS bank_ifsc,
            COALESCE(bank_branch_name, '') AS bank_branch_name,
            COALESCE(upi_id, '') AS upi_id
     FROM demo_users WHERE id = $1`,
    [actor.userId],
  );
  const row = res.rows[0];
  const email = row?.email || defaultEmailForRole(actor.role);
  const displayName = row?.display_name || actor.name;

  let bankDetails = {
    accountHolderName: row?.bank_account_holder || '',
    bankName: row?.bank_name || '',
    accountNumber: row?.bank_account_number || '',
    ifscCode: row?.bank_ifsc || '',
    bankBranchName: row?.bank_branch_name || '',
    upiId: row?.upi_id || '',
  };

  if (BANK_ELIGIBLE_ROLES.has(actor.role)) {
    const staffRes = await pool.query<{
      bank_account_holder: string;
      bank_name: string;
      bank_account_number: string;
      bank_ifsc: string;
      bank_branch_name: string;
      upi_id: string;
    }>(
      `SELECT COALESCE(bank_account_holder, '') AS bank_account_holder,
              COALESCE(bank_name, '') AS bank_name,
              COALESCE(bank_account_number, '') AS bank_account_number,
              COALESCE(bank_ifsc, '') AS bank_ifsc,
              COALESCE(bank_branch_name, '') AS bank_branch_name,
              COALESCE(upi_id, '') AS upi_id
       FROM staff_members
       WHERE (NULLIF($1, '') IS NOT NULL AND (LOWER(email) = LOWER($1) OR LOWER(login_username) = LOWER($1)))
          OR LOWER(name) = LOWER($2)
       LIMIT 1`,
      [email, displayName],
    );
    const stf = staffRes.rows[0];
    if (stf && (stf.bank_account_number || stf.bank_name || stf.bank_ifsc || stf.bank_account_holder || stf.upi_id)) {
      bankDetails = {
        accountHolderName: stf.bank_account_holder || bankDetails.accountHolderName,
        bankName: stf.bank_name || bankDetails.bankName,
        accountNumber: stf.bank_account_number || bankDetails.accountNumber,
        ifscCode: stf.bank_ifsc || bankDetails.ifscCode,
        bankBranchName: stf.bank_branch_name || bankDetails.bankBranchName,
        upiId: stf.upi_id || bankDetails.upiId,
      };
    }
  }

  return {
    id: row?.id || actor.userId,
    displayName,
    email,
    phone: row?.phone || '+91 98220 41200',
    photoUrl: row?.photo_url ? row.photo_url : null,
    role: actor.role,
    roleLabel: actor.roleLabel,
    hasCustomPassword: Boolean(row?.password_hash),
    bankDetails: BANK_ELIGIBLE_ROLES.has(actor.role) ? bankDetails : undefined,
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

const bankDetailsSchema = z
  .object({
    accountHolderName: z.string().max(120).optional().default(''),
    bankName: z.string().max(120).optional().default(''),
    accountNumber: z.string().max(48).optional().default(''),
    ifscCode: z.string().max(24).optional().default(''),
    bankBranchName: z.string().max(120).optional().default(''),
    upiId: z.string().max(120).optional().default(''),
  })
  .optional();

const updateProfileSchema = z.object({
  displayName: z.string().min(2).max(100),
  email: z.string().email().max(160).optional().or(z.literal('')),
  phone: z.string().max(32).optional(),
  photoUrl: photoUrlSchema,
  currentPassword: z.string().max(100).optional().default(''),
  newPassword: z.string().max(100).optional().default(''),
  bankDetails: bankDetailsSchema,
});

const verifyLoginSchema = z.object({
  role: z
    .enum(['super_admin', 'owner', 'admin', 'principal', 'vice_principal', 'branch_head', 'teacher', 'parent'])
    .optional(),
  password: z.string().max(100).optional().default(''),
});

const updateOwnerProfileSchema = z.object({
  displayName: z.string().min(2).max(100),
  email: z.string().email().max(160).optional().or(z.literal('')),
  phone: z.string().max(32).optional(),
  photoUrl: photoUrlSchema,
  newPassword: z.string().max(100).optional().default(''),
  clearPassword: z.boolean().optional().default(false),
});

async function getOwnerProfileResponse() {
  await ensureProfileColumns();
  const res = await pool.query<{
    id: string;
    display_name: string;
    email: string;
    phone: string;
    password_hash: string;
    photo_url: string;
  }>(
    `SELECT id, display_name,
            COALESCE(email, '') AS email,
            COALESCE(phone, '') AS phone,
            COALESCE(password_hash, '') AS password_hash,
            COALESCE(photo_url, '') AS photo_url
     FROM demo_users
     WHERE id = 'demo-owner'`,
  );
  const row = res.rows[0];
  return {
    id: row?.id || 'demo-owner',
    displayName: row?.display_name || 'Rajendra Deshmukh',
    email: row?.email || defaultEmailForRole('owner'),
    phone: row?.phone || '+91 98220 41200',
    photoUrl: row?.photo_url ? row.photo_url : null,
    role: 'owner' as const,
    roleLabel: ROLE_LABELS.owner,
    hasCustomPassword: Boolean(row?.password_hash),
  };
}

async function listOwnerProfileAuditLogs() {
  const res = await pool.query<{
    id: string;
    ownerId: string;
    action: string;
    module: string;
    actorName: string;
    actorRole: string;
    branchId: string | null;
    branchName: string;
    details: string;
    timestamp: string;
  }>(
    `SELECT id, owner_id AS "ownerId", action, module, actor_name AS "actorName", actor_role AS "actorRole",
            branch_id AS "branchId", branch_name AS "branchName", details, timestamp
     FROM audit_logs
     WHERE module = 'Auth' AND (LOWER(details) LIKE '%owner%' OR actor_role = 'Owner')
     ORDER BY created_at DESC, timestamp DESC
     LIMIT 10`,
  );
  return res.rows;
}

authRouter.get(
  '/owner-profile',
  requireRoles('super_admin'),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const [profile, recentLogs] = await Promise.all([
        getOwnerProfileResponse(),
        listOwnerProfileAuditLogs(),
      ]);
      res.json({profile, recentLogs});
    } catch (err) {
      next(err);
    }
  },
);

authRouter.patch(
  '/owner-profile',
  requireRoles('super_admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await ensureProfileColumns();
      const parsed = updateOwnerProfileSchema.parse(req.body);
      const cleanName = clampStr(parsed.displayName, 100);
      const trimmedNewPassword = parsed.newPassword.trim();
      const wantsPasswordChange = trimmedNewPassword.length > 0;
      const wantsClearPassword = Boolean(parsed.clearPassword) && !wantsPasswordChange;

      if (wantsPasswordChange && trimmedNewPassword.length < 6) {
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
          `SELECT COALESCE(email, '') AS email,
                  COALESCE(phone, '') AS phone,
                  COALESCE(password_hash, '') AS password_hash,
                  COALESCE(photo_url, '') AS photo_url
           FROM demo_users
           WHERE id = 'demo-owner'`,
        );
        const existingRow = existingRes.rows[0];
        const currentHash = existingRow?.password_hash || '';
        const currentEmail = existingRow?.email || defaultEmailForRole('owner');
        const currentPhone = existingRow?.phone || '+91 98220 41200';
        const currentPhotoUrl = existingRow?.photo_url || '';

        const cleanEmail =
          parsed.email !== undefined ? clampStr(parsed.email || currentEmail, 160) : currentEmail;
        const cleanPhone =
          parsed.phone !== undefined ? clampStr(parsed.phone, 32) : currentPhone;

        const nextHash = wantsPasswordChange
          ? hashPassword(trimmedNewPassword)
          : wantsClearPassword
            ? ''
            : currentHash;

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
          if (
            currentPhotoUrl &&
            currentPhotoUrl !== nextPhotoUrl &&
            currentPhotoUrl.startsWith('/api/storage/')
          ) {
            previousPhotoToDelete = currentPhotoUrl;
          }
        }

        await client.query(
          `INSERT INTO demo_users (
             id, display_name, role, branch_id, email, phone, password_hash, photo_url
           )
           VALUES ('demo-owner', $1, 'owner', 'ALL', $2, $3, $4, $5)
           ON CONFLICT (id) DO UPDATE SET
             display_name = EXCLUDED.display_name,
             email = EXCLUDED.email,
             phone = EXCLUDED.phone,
             password_hash = EXCLUDED.password_hash,
             photo_url = EXCLUDED.photo_url`,
          [cleanName, cleanEmail, cleanPhone, nextHash, nextPhotoUrl],
        );

        const auditAction = wantsPasswordChange
          ? 'Owner Profile & Password Updated'
          : wantsClearPassword
            ? 'Owner Password Cleared'
            : 'Owner Profile Updated';
        const auditDetails = wantsPasswordChange
          ? `Super Admin ${req.actor.name} updated Owner profile and reset password for ${cleanName} (${cleanEmail}).`
          : wantsClearPassword
            ? `Super Admin ${req.actor.name} cleared custom password for Owner account ${cleanName} (${cleanEmail}).`
            : `Super Admin ${req.actor.name} updated Owner profile details for ${cleanName} (${cleanEmail}).`;

        const auditLog = await auditRepository.append(
          {
            action: auditAction,
            module: 'Auth',
            actorName: req.actor.name,
            actorRole: req.actor.roleLabel,
            branchId: 'ALL',
            details: auditDetails,
          },
          client,
        );

        return {
          profile: {
            id: 'demo-owner',
            displayName: cleanName,
            email: cleanEmail,
            phone: cleanPhone,
            photoUrl: nextPhotoUrl || null,
            role: 'owner' as const,
            roleLabel: ROLE_LABELS.owner,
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
  },
);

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
        bank_account_holder: string;
        bank_name: string;
        bank_account_number: string;
        bank_ifsc: string;
        bank_branch_name: string;
        upi_id: string;
      }>(
        `SELECT COALESCE(email, '') AS email,
                COALESCE(phone, '') AS phone,
                COALESCE(password_hash, '') AS password_hash,
                COALESCE(photo_url, '') AS photo_url,
                COALESCE(bank_account_holder, '') AS bank_account_holder,
                COALESCE(bank_name, '') AS bank_name,
                COALESCE(bank_account_number, '') AS bank_account_number,
                COALESCE(bank_ifsc, '') AS bank_ifsc,
                COALESCE(bank_branch_name, '') AS bank_branch_name,
                COALESCE(upi_id, '') AS upi_id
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

      const canEditBank = BANK_ELIGIBLE_ROLES.has(req.actor.role);
      const nextBank = {
        accountHolderName:
          canEditBank && parsed.bankDetails
            ? clampStr(parsed.bankDetails.accountHolderName.trim(), 120)
            : existingRow?.bank_account_holder || '',
        bankName:
          canEditBank && parsed.bankDetails
            ? clampStr(parsed.bankDetails.bankName.trim(), 120)
            : existingRow?.bank_name || '',
        accountNumber:
          canEditBank && parsed.bankDetails
            ? clampStr(parsed.bankDetails.accountNumber.replace(/\s+/g, ''), 48)
            : existingRow?.bank_account_number || '',
        ifscCode:
          canEditBank && parsed.bankDetails
            ? clampStr(parsed.bankDetails.ifscCode.trim().toUpperCase(), 24)
            : existingRow?.bank_ifsc || '',
        bankBranchName:
          canEditBank && parsed.bankDetails
            ? clampStr(parsed.bankDetails.bankBranchName.trim(), 120)
            : existingRow?.bank_branch_name || '',
        upiId:
          canEditBank && parsed.bankDetails
            ? clampStr(parsed.bankDetails.upiId.trim(), 120)
            : existingRow?.upi_id || '',
      };

      await client.query(
        `INSERT INTO demo_users (
           id, display_name, role, branch_id, email, phone, password_hash, photo_url,
           bank_account_holder, bank_name, bank_account_number, bank_ifsc, bank_branch_name, upi_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT (id) DO UPDATE SET
           display_name = EXCLUDED.display_name,
           email = EXCLUDED.email,
           phone = EXCLUDED.phone,
           password_hash = EXCLUDED.password_hash,
           photo_url = EXCLUDED.photo_url,
           bank_account_holder = EXCLUDED.bank_account_holder,
           bank_name = EXCLUDED.bank_name,
           bank_account_number = EXCLUDED.bank_account_number,
           bank_ifsc = EXCLUDED.bank_ifsc,
           bank_branch_name = EXCLUDED.bank_branch_name,
           upi_id = EXCLUDED.upi_id`,
        [
          req.actor.userId,
          cleanName,
          req.actor.role,
          req.actor.assignedBranchId,
          cleanEmail,
          cleanPhone,
          nextHash,
          nextPhotoUrl,
          nextBank.accountHolderName,
          nextBank.bankName,
          nextBank.accountNumber,
          nextBank.ifscCode,
          nextBank.bankBranchName,
          nextBank.upiId,
        ],
      );

      if (canEditBank && parsed.bankDetails) {
        await client.query(
          `UPDATE staff_members
           SET bank_account_holder = $1,
               bank_name = $2,
               bank_account_number = $3,
               bank_ifsc = $4,
               bank_branch_name = $5,
               upi_id = $6
           WHERE (NULLIF($7, '') IS NOT NULL AND (LOWER(email) = LOWER($7) OR LOWER(login_username) = LOWER($7)))
              OR LOWER(name) = LOWER($8)`,
          [
            nextBank.accountHolderName,
            nextBank.bankName,
            nextBank.accountNumber,
            nextBank.ifscCode,
            nextBank.bankBranchName,
            nextBank.upiId,
            cleanEmail,
            cleanName,
          ],
        );
      }

      const bankUpdated = Boolean(canEditBank && parsed.bankDetails);
      const auditLog = await auditRepository.append(
        {
          action: wantsPasswordChange
            ? 'Profile & Password Updated'
            : bankUpdated
              ? 'Profile & Bank Details Updated'
              : 'Profile Updated',
          module: 'Auth',
          actorName: cleanName,
          actorRole: req.actor.roleLabel,
          branchId: req.actor.assignedBranchId,
          details: wantsPasswordChange
            ? `Updated profile details and changed password for ${cleanName}.`
            : bankUpdated
              ? `Updated profile details and bank details for ${cleanName} (${cleanEmail}).`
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
          bankDetails: canEditBank ? nextBank : undefined,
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
         WHEN 'owner' THEN 2
         WHEN 'admin' THEN 3
         WHEN 'principal' THEN 4
         WHEN 'vice_principal' THEN 5
         WHEN 'branch_head' THEN 6
         WHEN 'teacher' THEN 7
         WHEN 'parent' THEN 8
         ELSE 9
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
