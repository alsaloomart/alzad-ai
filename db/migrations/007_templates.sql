-- سجل القوالب. الإصدارات تُضاف ولا تُحذف. الأرشفة تخفي القالب وتُبقي البايتات.
-- الظهور: "*" لكل الموظفين، أو مصفوفة معرّفات أقسام. القوالب الحالية تُبذر بظهورها الحالي.
CREATE TABLE IF NOT EXISTS art_templates (
  id                  text PRIMARY KEY CHECK (char_length(id) BETWEEN 1 AND 40),
  kind                text NOT NULL CHECK (kind IN ('builtin', 'upload')),
  title               text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  visibility          jsonb NOT NULL,
  current_version_id  bigint,
  archived_at         timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS art_template_versions (
  id           bigserial PRIMARY KEY,
  template_id  text NOT NULL REFERENCES art_templates (id),
  title        text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  visibility   jsonb NOT NULL,
  mime         text,
  byte_size    integer CHECK (byte_size IS NULL OR (byte_size > 0 AND byte_size <= 5242880)),
  content      bytea,
  created_by   uuid REFERENCES art_staff (id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS art_template_versions_tpl_idx ON art_template_versions (template_id, id);

INSERT INTO art_templates (id, kind, title, visibility) VALUES
  ('cert', 'builtin', 'شهادة شكر وتقدير', '["sec-hr"]'::jsonb),
  ('condo', 'builtin', 'تعزية', '["sec-pr"]'::jsonb),
  ('welcome-back', 'builtin', 'عودًا حميدًا للموظف', '["sec-hr","sec-media","sec-pr"]'::jsonb),
  ('newborn', 'builtin', 'تهنئة مولود', '["sec-hr"]'::jsonb),
  ('prof-cert', 'builtin', 'الحصول على شهادة مهنية', '["sec-hr","sec-media"]'::jsonb),
  ('endcard', 'builtin', 'كليشة الختام', '["sec-media"]'::jsonb),
  ('qr', 'builtin', 'حركة الباركود', '["sec-media"]'::jsonb),
  ('about', 'builtin', 'عن الجمعية ونبرة الكتابة', '"*"'::jsonb),
  ('lguide', 'builtin', 'استخدام الشعار', '"*"'::jsonb),
  ('colors', 'builtin', 'الألوان', '"*"'::jsonb),
  ('font', 'builtin', 'خط جمعية الزاد', '"*"'::jsonb),
  ('logo', 'builtin', 'الشعار والسوشل ميديا', '"*"'::jsonb),
  ('icons', 'builtin', 'أيقونات الزاد', '"*"'::jsonb),
  ('lgm', 'builtin', 'حركات الشعار', '"*"'::jsonb),
  ('motion', 'builtin', 'موشن الزاد', '"*"'::jsonb),
  ('mlib', 'builtin', 'مكتبة الحركات', '"*"'::jsonb),
  ('counter', 'builtin', 'عدّاد الأرقام', '"*"'::jsonb),
  ('pptx', 'builtin', 'قوالب عروض بوربوينت', '"*"'::jsonb),
  ('prompt', 'builtin', 'البرومبت', '"*"'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO art_template_versions (template_id, title, visibility)
SELECT t.id, t.title, t.visibility
FROM art_templates t
WHERE t.current_version_id IS NULL;

UPDATE art_templates t
SET current_version_id = v.id
FROM art_template_versions v
WHERE t.current_version_id IS NULL
  AND v.template_id = t.id
  AND v.id = (SELECT max(id) FROM art_template_versions WHERE template_id = t.id);
