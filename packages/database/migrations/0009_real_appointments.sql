ALTER TABLE business_settings ADD COLUMN cancellation_notice_minutes integer NOT NULL DEFAULT 120 CHECK (cancellation_notice_minutes BETWEEN 0 AND 10080);
CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK (length(name) BETWEEN 2 AND 120),
  telephone text NOT NULL, email text, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(name,telephone)
);
CREATE INDEX customers_telephone_idx ON customers(telephone);
CREATE TABLE appointments (
  id uuid PRIMARY KEY, reference text NOT NULL UNIQUE,
  request_id uuid NOT NULL UNIQUE, request_hash text NOT NULL, management_token_hash text NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
  employee_name text NOT NULL, customer_name text NOT NULL, telephone text NOT NULL, email text,
  service_name text NOT NULL, duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 1 AND 1440), price_cents integer NOT NULL CHECK (price_cents >= 0),
  timezone text NOT NULL, start_at timestamptz NOT NULL, end_at timestamptz NOT NULL CHECK (end_at > start_at),
  buffer_before_minutes integer NOT NULL CHECK (buffer_before_minutes BETWEEN 0 AND 240), buffer_after_minutes integer NOT NULL CHECK (buffer_after_minutes BETWEEN 0 AND 240),
  occupied_start timestamptz NOT NULL, occupied_end timestamptz NOT NULL CHECK (occupied_end > occupied_start),
  cancellation_notice_minutes integer NOT NULL CHECK (cancellation_notice_minutes >= 0),
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled','completed','no_show')),
  source text NOT NULL CHECK (source IN ('online','telephone','walk_in')),
  created_by uuid REFERENCES staff_users(id) ON DELETE RESTRICT, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at=start_at+duration_minutes*interval '1 minute'),
  CHECK (occupied_start=start_at-buffer_before_minutes*interval '1 minute'), CHECK (occupied_end=end_at+buffer_after_minutes*interval '1 minute'),
  EXCLUDE USING gist (employee_id WITH =, tstzrange(occupied_start,occupied_end,'[)') WITH &&) WHERE (status <> 'cancelled')
);
CREATE INDEX appointments_start_idx ON appointments(start_at);
CREATE TABLE appointment_services (
  appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT, service_id uuid NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  service_name text NOT NULL, duration_minutes integer NOT NULL CHECK (duration_minutes > 0), price_cents integer NOT NULL CHECK (price_cents >= 0), PRIMARY KEY(appointment_id,service_id)
);
CREATE TABLE appointment_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('created','cancelled')), actor_id uuid REFERENCES staff_users(id) ON DELETE RESTRICT, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION serialize_booking_changes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN PERFORM pg_advisory_xact_lock(73100422); RETURN NULL; END $$;
DO $$ DECLARE target text; BEGIN
  FOREACH target IN ARRAY ARRAY['business_settings','services','employees','employee_services','weekly_schedules','weekly_schedule_periods','calendar_exceptions','customers','appointments','appointment_services'] LOOP
    EXECUTE format('CREATE TRIGGER booking_change_lock BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH STATEMENT EXECUTE FUNCTION serialize_booking_changes()',target);
  END LOOP;
END $$;
