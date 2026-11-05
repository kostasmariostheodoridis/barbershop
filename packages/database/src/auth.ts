import { z } from 'zod';
import type { Database } from './index.js';
import { sessionUserSchema } from '@barbershop/contracts';
export function createAuthRepository(database: Database) {
  const { pool } = database;
  return {
    async findUser(username: string) {
      const result = await pool.query(`SELECT id, username, role, password_hash AS "passwordHash" FROM staff_users WHERE username = $1 AND active AND (role='owner' OR EXISTS(SELECT 1 FROM employees e WHERE e.id=staff_users.employee_id AND e.active))`, [username]);
      return result.rows[0] ? sessionUserSchema.extend({ passwordHash: z.string() }).parse(result.rows[0]) : null;
    },
    async createSession(tokenHash: string, userId: string, expiresAt: Date) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const inserted = await client.query('INSERT INTO staff_sessions(token_hash, user_id, expires_at) SELECT $1, id, $3 FROM staff_users WHERE id = $2 AND active RETURNING user_id', [tokenHash, userId, expiresAt]);
        if (!inserted.rowCount) throw new Error('Inactive account');
        await client.query("INSERT INTO auth_audit(user_id, action) VALUES ($1, 'login')", [userId]);
        await client.query('COMMIT');
      } catch(error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    },
    async getSession(tokenHash: string) {
      const result = await pool.query(`SELECT u.id, u.username, u.role FROM staff_sessions s JOIN staff_users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now() AND u.active AND (u.role='owner' OR EXISTS(SELECT 1 FROM employees e WHERE e.id=u.employee_id AND e.active))`, [tokenHash]);
      return result.rows[0] ? sessionUserSchema.parse(result.rows[0]) : null;
    },
    async revokeSession(tokenHash: string) {
      await pool.query("WITH removed AS (DELETE FROM staff_sessions WHERE token_hash = $1 RETURNING user_id) INSERT INTO auth_audit(user_id, action) SELECT user_id, 'logout' FROM removed", [tokenHash]);
    },
  };
}
export type AuthRepository = ReturnType<typeof createAuthRepository>;
