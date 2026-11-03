import { calendarExceptionSchema, type ExceptionInput } from '@barbershop/contracts';
import type { Database } from './index.js';
const fields = `id, COALESCE(employee_id::text, 'business') AS target, kind, start_date::text AS "startDate", end_date::text AS "endDate", all_day AS "allDay", start_minute AS "startMinute", end_minute AS "endMinute", reason, active, version`;
export function createExceptionRepository({ pool }: { pool: Pick<Database['pool'], 'query'> }) {
  return {
    async list() {
      const result = await pool.query(`SELECT x.id, COALESCE(x.employee_id::text, 'business') AS target, COALESCE(e.name,b.name) AS "targetName", x.kind,
        x.start_date::text AS "startDate", x.end_date::text AS "endDate", x.all_day AS "allDay", x.start_minute AS "startMinute", x.end_minute AS "endMinute", x.reason, x.active, x.version
        FROM calendar_exceptions x LEFT JOIN employees e ON e.id=x.employee_id CROSS JOIN business_settings b ORDER BY x.start_date DESC, x.created_at DESC, x.id`);
      return calendarExceptionSchema.array().parse(result.rows);
    },
    async create(input: ExceptionInput, userId: string) {
      const result = await pool.query(`WITH changed AS (
        INSERT INTO calendar_exceptions(employee_id, kind, start_date, end_date, all_day, start_minute, end_minute, reason, active)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *
      ), audited AS (
        INSERT INTO admin_audit(user_id,action,entity_id,details) SELECT $10,'exception.created',id,to_jsonb(changed) FROM changed
      ) SELECT ${fields} FROM changed`, [input.target === 'business' ? null : input.target, input.kind, input.startDate, input.endDate, input.allDay, input.startMinute, input.endMinute, input.reason, input.active, userId]);
      return { id: result.rows[0].id as string, version: result.rows[0].version as number };
    },
    async update(id: string, input: ExceptionInput & { version: number }, userId: string) {
      const result = await pool.query(`WITH changed AS (
        UPDATE calendar_exceptions SET employee_id=$2,kind=$3,start_date=$4,end_date=$5,all_day=$6,start_minute=$7,end_minute=$8,reason=$9,active=$10,version=version+1
        WHERE id=$1 AND version=$11 RETURNING *
      ), audited AS (
        INSERT INTO admin_audit(user_id,action,entity_id,details) SELECT $12,'exception.updated',id,to_jsonb(changed) FROM changed
      ) SELECT id,version FROM changed`, [id, input.target === 'business' ? null : input.target, input.kind, input.startDate, input.endDate, input.allDay, input.startMinute, input.endMinute, input.reason, input.active, input.version, userId]);
      return result.rows[0] ? { id: result.rows[0].id as string, version: result.rows[0].version as number } : null;
    },
  };
}
export type ExceptionRepository = ReturnType<typeof createExceptionRepository>;
