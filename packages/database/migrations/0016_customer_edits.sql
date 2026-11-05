ALTER TABLE customers ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK(version>0);
CREATE TABLE customer_edit_audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,customer_id uuid NOT NULL REFERENCES customers(id),actor_id uuid NOT NULL REFERENCES staff_users(id),created_at timestamptz NOT NULL DEFAULT now(),version integer NOT NULL);
