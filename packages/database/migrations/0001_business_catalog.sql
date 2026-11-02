CREATE TABLE installation (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  installation_id text NOT NULL UNIQUE,
  environment text NOT NULL CHECK (environment IN ('demo', 'production')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE business_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  timezone text NOT NULL DEFAULT 'Europe/Athens',
  currency text NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
  is_demo boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  duration_minutes integer NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 1440),
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE employee_services (
  employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  PRIMARY KEY (employee_id, service_id)
);
CREATE INDEX employee_services_service_idx ON employee_services(service_id);
CREATE INDEX services_public_order_idx ON services(display_order, id) WHERE active;
CREATE INDEX employees_public_order_idx ON employees(display_order, id) WHERE active;
