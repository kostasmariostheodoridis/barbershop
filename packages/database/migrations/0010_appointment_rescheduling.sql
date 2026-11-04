ALTER TABLE appointments ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK(version>0);
ALTER TABLE appointment_events ADD COLUMN details jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE appointment_events DROP CONSTRAINT appointment_events_kind_check;
ALTER TABLE appointment_events ADD CONSTRAINT appointment_events_kind_check CHECK(kind IN ('created','cancelled','rescheduled'));
CREATE TABLE appointment_mutations (
  request_id uuid PRIMARY KEY,
  appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
  request_hash text NOT NULL,
  result_version integer NOT NULL CHECK(result_version>0),
  actor_id uuid REFERENCES staff_users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX appointment_mutations_appointment_idx ON appointment_mutations(appointment_id);
