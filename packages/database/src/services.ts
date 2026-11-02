import { adminServiceSchema, type ServiceInput } from '@barbershop/contracts';
import type { Database } from './index.js';
const columns = 'id, name, duration_minutes AS "durationMinutes", price_cents AS "priceCents", active, version';
export function createServiceRepository({ pool }: { pool: Pick<Database['pool'], 'query'> }) {
  return {
    async list() {
      const result = await pool.query(`SELECT ${columns} FROM services ORDER BY display_order, created_at, id`);
      return adminServiceSchema.array().parse(result.rows);
    },
    async create(input: ServiceInput, userId: string) {
      const result = await pool.query(`WITH changed AS (
        INSERT INTO services(name, duration_minutes, price_cents, active) VALUES ($1,$2,$3,$4) RETURNING *
      ), audited AS (
        INSERT INTO admin_audit(user_id, action, entity_id, details)
        SELECT $5, 'service.created', id, to_jsonb(changed) FROM changed
      ) SELECT ${columns} FROM changed`, [input.name, input.durationMinutes, input.priceCents, input.active, userId]);
      return adminServiceSchema.parse(result.rows[0]);
    },
    async update(id: string, input: ServiceInput & { version: number }, userId: string) {
      const result = await pool.query(`WITH changed AS (
        UPDATE services SET name=$2, duration_minutes=$3, price_cents=$4, active=$5, version=version+1
        WHERE id=$1 AND version=$6 RETURNING *
      ), audited AS (
        INSERT INTO admin_audit(user_id, action, entity_id, details)
        SELECT $7, 'service.updated', id, to_jsonb(changed) FROM changed
      ) SELECT ${columns} FROM changed`, [id, input.name, input.durationMinutes, input.priceCents, input.active, input.version, userId]);
      return result.rows[0] ? adminServiceSchema.parse(result.rows[0]) : null;
    },
  };
}
export type ServiceRepository = ReturnType<typeof createServiceRepository>;
