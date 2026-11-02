CREATE TABLE staff_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9._-]{3,64}$'),
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'employee')),
  employee_id uuid REFERENCES employees(id) ON DELETE RESTRICT,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (role <> 'employee' OR employee_id IS NOT NULL)
);
CREATE TABLE staff_sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX staff_sessions_user_idx ON staff_sessions(user_id);
CREATE INDEX staff_sessions_expiry_idx ON staff_sessions(expires_at);
CREATE TABLE auth_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid REFERENCES staff_users(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('login', 'logout')),
  created_at timestamptz NOT NULL DEFAULT now()
);
