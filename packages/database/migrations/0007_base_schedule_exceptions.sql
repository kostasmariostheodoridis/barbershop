ALTER TABLE weekly_schedules ADD COLUMN configured boolean NOT NULL DEFAULT false;
UPDATE weekly_schedules s SET configured = version > 1 OR EXISTS (SELECT 1 FROM weekly_schedule_periods p WHERE p.schedule_id=s.id);
CREATE TABLE calendar_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid REFERENCES employees(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('holiday', 'leave', 'closure')),
  start_date date NOT NULL CHECK (isfinite(start_date)),
  end_date date NOT NULL CHECK (isfinite(end_date) AND end_date >= start_date),
  all_day boolean NOT NULL,
  start_minute integer,
  end_minute integer,
  reason text NOT NULL DEFAULT '' CHECK (length(reason) <= 200),
  active boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind <> 'leave' OR employee_id IS NOT NULL) AND (kind <> 'holiday' OR employee_id IS NULL)),
  CHECK ((all_day AND start_minute IS NULL AND end_minute IS NULL) OR (NOT all_day AND start_date=end_date AND start_minute IS NOT NULL AND end_minute IS NOT NULL AND start_minute >= 0 AND end_minute > start_minute AND end_minute <= 1440))
);
CREATE INDEX calendar_exceptions_lookup_idx ON calendar_exceptions(employee_id, start_date, end_date) WHERE active;
ALTER TABLE admin_audit DROP CONSTRAINT admin_audit_action_check;
ALTER TABLE admin_audit ADD CONSTRAINT admin_audit_action_check CHECK (action IN ('service.created', 'service.updated', 'employee.created', 'employee.updated', 'schedule.updated', 'exception.created', 'exception.updated'));
