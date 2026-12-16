-- مدير احتياطي محلي (مستقل عن إنترَا ودليل art_staff).
CREATE TABLE IF NOT EXISTS art_local_admins (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username        text NOT NULL,
  password_hash   text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  last_login_at   timestamptz,
  failed_attempts integer NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until    timestamptz,
  disabled        boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS art_local_admins_username_uq ON art_local_admins (username);

ALTER TABLE art_sessions ADD COLUMN IF NOT EXISTS local_admin_id uuid REFERENCES art_local_admins (id) ON DELETE CASCADE;

ALTER TABLE art_sessions DROP CONSTRAINT IF EXISTS art_sessions_scope_chk;
ALTER TABLE art_sessions ADD CONSTRAINT art_sessions_scope_chk CHECK (
  staff_id IS NOT NULL
  OR local_admin_id IS NOT NULL
  OR (scope_id IS NOT NULL AND guest_email IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS art_sessions_local_admin_idx ON art_sessions (local_admin_id) WHERE local_admin_id IS NOT NULL;