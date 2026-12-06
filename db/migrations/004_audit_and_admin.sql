-- سجل تدقيق تراكمي (إضافة فقط) وبذر مدير النظام الأول. لا يحذف صفوفًا ولا يبدّل مخططًا قائمًا.
-- التعقيد: الإدراج O(1). البذر يمس صفًا واحدًا بمعرّف البريد.

CREATE TABLE IF NOT EXISTS art_audit_events (
  id           bigserial PRIMARY KEY,
  actor_id     uuid REFERENCES art_staff (id) ON DELETE SET NULL,
  actor_email  text,
  action       text NOT NULL CHECK (char_length(action) BETWEEN 1 AND 64),
  target       text CHECK (target IS NULL OR char_length(target) <= 200),
  detail       jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS art_audit_events_created_idx ON art_audit_events (created_at);
CREATE INDEX IF NOT EXISTS art_audit_events_actor_idx ON art_audit_events (actor_id);

-- مدير النظام الأول. إعادة التشغيل لا تنشئ صفًا ثانيًا: تُثبَّت الصلاحية إن تغيّرت، ويبقى الاسم كما أُدخل.
INSERT INTO art_staff (email, name, role, departments)
VALUES ('td@alzaad.org.sa', 'مدير النظام', 'admin', '"*"'::jsonb)
ON CONFLICT (email) DO UPDATE SET
  role = 'admin',
  departments = '"*"'::jsonb,
  is_active = true,
  updated_at = now();
