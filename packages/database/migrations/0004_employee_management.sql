ALTER TABLE employees ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version > 0);
ALTER TABLE employees ADD CONSTRAINT employee_name_length CHECK (length(name) <= 120);
ALTER TABLE admin_audit DROP CONSTRAINT admin_audit_action_check;
ALTER TABLE admin_audit ADD CONSTRAINT admin_audit_action_check CHECK (action IN ('service.created', 'service.updated', 'employee.created', 'employee.updated'));
