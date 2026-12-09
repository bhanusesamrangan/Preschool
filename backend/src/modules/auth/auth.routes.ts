import {NextFunction, Request, Response, Router} from 'express';
import {pool} from '../../config/db.js';
import {env} from '../../config/env.js';

export const authRouter = Router();

authRouter.get('/session', (req: Request, res: Response) => {
  res.json({
    actor: req.actor,
    tempRoleSwitcherEnabled: env.allowTempRoleSwitch,
  });
});

authRouter.get('/demo-roles', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await pool.query(
      `SELECT id, display_name AS "displayName", role, branch_id AS "branchId", class_name AS "className", division_name AS "divisionName", student_id AS "studentId"
       FROM demo_users
       ORDER BY CASE role
         WHEN 'super_admin' THEN 1
         WHEN 'admin' THEN 2
         WHEN 'branch_head' THEN 3
         WHEN 'teacher' THEN 4
         WHEN 'parent' THEN 5
         ELSE 6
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
