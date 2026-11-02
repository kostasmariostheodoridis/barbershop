ALTER TABLE services ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version > 0);
ALTER TABLE services ADD CONSTRAINT service_name_length CHECK (length(name) <= 120);
ALTER TABLE services ADD CONSTRAINT service_price_limit CHECK (price_cents <= 100000000);
CREATE TABLE admin_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES staff_users(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('service.created', 'service.updated')),
  entity_id uuid NOT NULL,
  details jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_created_idx ON admin_audit(created_at);
