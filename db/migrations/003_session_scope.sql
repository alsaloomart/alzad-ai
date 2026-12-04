-- نطاق القسم يُحفظ مع المحاولة ثم مع الجلسة. صف الدليل يبقى اختياريًا.
ALTER TABLE art_auth_attempts ADD COLUMN IF NOT EXISTS scope_id text;

ALTER TABLE art_sessions ALTER COLUMN staff_id DROP NOT NULL;
ALTER TABLE art_sessions ADD COLUMN IF NOT EXISTS scope_id text;
ALTER TABLE art_sessions ADD COLUMN IF NOT EXISTS guest_email text;
ALTER TABLE art_sessions ADD COLUMN IF NOT EXISTS guest_name text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'art_sessions_scope_chk'
  ) THEN
    ALTER TABLE art_sessions ADD CONSTRAINT art_sessions_scope_chk CHECK (
      staff_id IS NOT NULL OR (scope_id IS NOT NULL AND guest_email IS NOT NULL)
    );
  END IF;
END $$;
