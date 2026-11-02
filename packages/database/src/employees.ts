import { adminEmployeeSchema, type EmployeeInput } from '@barbershop/contracts';
import type { Database } from './index.js';
export function createEmployeeRepository({ pool }: { pool: Pick<Database['pool'], 'query'> }) {
  return {
    async list() {
      const result = await pool.query(`SELECT e.id, e.name, e.active, e.version,
        COALESCE(array_agg(es.service_id ORDER BY es.service_id) FILTER (WHERE es.service_id IS NOT NULL), ARRAY[]::uuid[]) AS "serviceIds"
        FROM employees e LEFT JOIN employee_services es ON es.employee_id=e.id
        GROUP BY e.id ORDER BY e.display_order, e.created_at, e.id`);
      return adminEmployeeSchema.array().parse(result.rows);
    },
    async create(input: EmployeeInput, userId: string) {
      const result = await pool.query(`WITH changed AS (
        INSERT INTO employees(name, active) VALUES ($1,$2) RETURNING *
      ), assigned AS (
        INSERT INTO employee_services(employee_id, service_id) SELECT c.id, s FROM changed c CROSS JOIN unnest($3::uuid[]) s
      ), audited AS (
        INSERT INTO admin_audit(user_id, action, entity_id, details)
        SELECT $4, 'employee.created', id, to_jsonb(changed) || jsonb_build_object('serviceIds', $3::uuid[]) FROM changed
      ) SELECT id, name, active, version, $3::uuid[] AS "serviceIds" FROM changed`, [input.name, input.active, input.serviceIds, userId]);
      return adminEmployeeSchema.parse(result.rows[0]);
    },
    async update(id: string, input: EmployeeInput & { version: number }, userId: string) {
      const result = await pool.query(`WITH changed AS (
        UPDATE employees SET name=$2, active=$3, version=version+1 WHERE id=$1 AND version=$5 RETURNING *
      ), removed AS (
        DELETE FROM employee_services es USING changed c WHERE es.employee_id=c.id AND NOT (es.service_id=ANY($4::uuid[]))
      ), assigned AS (
        INSERT INTO employee_services(employee_id, service_id)
        SELECT c.id, s FROM changed c CROSS JOIN unnest($4::uuid[]) s
        WHERE NOT EXISTS (SELECT 1 FROM employee_services es WHERE es.employee_id=c.id AND es.service_id=s)
      ), audited AS (
        INSERT INTO admin_audit(user_id, action, entity_id, details)
        SELECT $6, 'employee.updated', id, to_jsonb(changed) || jsonb_build_object('serviceIds', $4::uuid[]) FROM changed
      ) SELECT id, name, active, version, $4::uuid[] AS "serviceIds" FROM changed`, [id, input.name, input.active, input.serviceIds, input.version, userId]);
      return result.rows[0] ? adminEmployeeSchema.parse(result.rows[0]) : null;
    },
  };
}
export type EmployeeRepository = ReturnType<typeof createEmployeeRepository>;
