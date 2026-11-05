ALTER TABLE staff_users ADD CONSTRAINT staff_employee_unique UNIQUE(employee_id);

ALTER TABLE staff_users ADD CONSTRAINT owner_employee_check CHECK(role<>'owner' OR employee_id IS NULL);
CREATE TABLE employee_account_audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor_id uuid NOT NULL REFERENCES staff_users(id),employee_id uuid NOT NULL REFERENCES employees(id),created_at timestamptz NOT NULL DEFAULT now());
