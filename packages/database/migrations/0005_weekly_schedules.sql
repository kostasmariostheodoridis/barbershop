CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE weekly_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid REFERENCES employees(id) ON DELETE RESTRICT,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  UNIQUE NULLS NOT DISTINCT (employee_id)
);
CREATE TABLE weekly_schedule_periods (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  schedule_id uuid NOT NULL REFERENCES weekly_schedules(id) ON DELETE RESTRICT,
  weekday integer NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  kind text NOT NULL CHECK (kind IN ('work', 'break')),
  start_minute integer NOT NULL CHECK (start_minute >= 0 AND start_minute < 1440),
  end_minute integer NOT NULL CHECK (end_minute > start_minute AND end_minute <= 1440),
  EXCLUDE USING gist (schedule_id WITH =, weekday WITH =, kind WITH =, int4range(start_minute, end_minute, '[)') WITH &&)
);
INSERT INTO weekly_schedules(employee_id) VALUES (NULL);
INSERT INTO weekly_schedules(employee_id) SELECT id FROM employees;
CREATE FUNCTION initialize_employee_schedule() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN INSERT INTO weekly_schedules(employee_id) VALUES (NEW.id); RETURN NEW; END $$;
CREATE TRIGGER employee_schedule_creation AFTER INSERT ON employees FOR EACH ROW EXECUTE FUNCTION initialize_employee_schedule();
CREATE FUNCTION validate_schedule_breaks() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target uuid;
BEGIN
  target := CASE WHEN TG_OP = 'DELETE' THEN OLD.schedule_id ELSE NEW.schedule_id END;
  IF EXISTS (
    SELECT 1 FROM weekly_schedule_periods b WHERE b.schedule_id = target AND b.kind = 'break'
    AND NOT EXISTS (SELECT 1 FROM weekly_schedule_periods w WHERE w.schedule_id = target AND w.kind = 'work' AND w.weekday = b.weekday AND w.start_minute <= b.start_minute AND w.end_minute >= b.end_minute)
  ) THEN RAISE EXCEPTION 'Break must be contained in a working period' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER schedule_breaks_contained AFTER INSERT OR UPDATE OR DELETE ON weekly_schedule_periods DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_schedule_breaks();
ALTER TABLE admin_audit DROP CONSTRAINT admin_audit_action_check;
ALTER TABLE admin_audit ADD CONSTRAINT admin_audit_action_check CHECK (action IN ('service.created', 'service.updated', 'employee.created', 'employee.updated', 'schedule.updated'));
