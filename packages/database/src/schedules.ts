import { schedulesSchema, type ScheduleInput } from '@barbershop/contracts';
import type { Database } from './index.js';
export function createScheduleRepository({ pool }: { pool: Pick<Database['pool'], 'query' | 'connect'> }) {
  return {
    async list() {
      const result = await pool.query(`SELECT COALESCE(e.id::text, 'business') AS target, COALESCE(e.name, b.name) AS name,
        COALESCE(e.active, true) AS active, ws.version, ws.configured, b.timezone,
        COALESCE(jsonb_agg(jsonb_build_object('weekday', p.weekday, 'kind', p.kind, 'startMinute', p.start_minute, 'endMinute', p.end_minute) ORDER BY p.weekday, p.start_minute, p.kind) FILTER (WHERE p.id IS NOT NULL), '[]'::jsonb) AS periods
        FROM weekly_schedules ws LEFT JOIN employees e ON e.id=ws.employee_id CROSS JOIN business_settings b
        LEFT JOIN weekly_schedule_periods p ON p.schedule_id=ws.id
        GROUP BY ws.id, e.id, b.name, b.timezone ORDER BY ws.employee_id NULLS FIRST`);
      return schedulesSchema.parse({ timezone: result.rows[0]?.timezone, schedules: result.rows });
    },
    async update(target: string, input: ScheduleInput, userId: string) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const changed = await client.query('UPDATE weekly_schedules SET version=version+1, configured=true WHERE employee_id IS NOT DISTINCT FROM $1::uuid AND version=$2 RETURNING id, version', [target === 'business' ? null : target, input.version]);
        if (!changed.rowCount) { await client.query('ROLLBACK'); return null; }
        const row = changed.rows[0];
        await client.query('DELETE FROM weekly_schedule_periods WHERE schedule_id=$1', [row.id]);
        await client.query(`INSERT INTO weekly_schedule_periods(schedule_id, weekday, kind, start_minute, end_minute)
          SELECT $1, p.weekday, p.kind, p."startMinute", p."endMinute" FROM jsonb_to_recordset($2::jsonb) AS p(weekday integer, kind text, "startMinute" integer, "endMinute" integer)`, [row.id, JSON.stringify(input.periods)]);
        await client.query("INSERT INTO admin_audit(user_id, action, entity_id, details) VALUES ($1, 'schedule.updated', $2, $3::jsonb)", [userId, row.id, JSON.stringify({ target, version: row.version, periods: input.periods })]);
        await client.query('COMMIT');
        return { version: row.version as number };
      } catch(error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    },
  };
}
export type ScheduleRepository = ReturnType<typeof createScheduleRepository>;
