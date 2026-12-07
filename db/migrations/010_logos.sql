-- ART/161-هـ: مكتبة الشعارات. إضافة فقط: جدولان جديدان، ولا تعديل ولا حذف لما سبق.
-- كل شعار سجل مستقل له ظهوره وألوانه وتوقفات تدرّجه. المحتوى bytea داخل PostgreSQL حتى تشمله النسخ الاحتياطية.
-- الصيغ SVG (بعد التعقيم) وPNG وJPG فقط، والحد 10MB. الظهور الافتراضي "*" لكل الموظفين. الأرشفة تخفي ولا تحذف.
CREATE TABLE IF NOT EXISTS art_logos (
  id                  text PRIMARY KEY CHECK (id ~ '^lg-[0-9a-f]{16}$'),
  title               text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  visibility          jsonb NOT NULL DEFAULT '"*"'::jsonb,
  colors              jsonb NOT NULL DEFAULT '["#951A41","#E6B022","#928888","#4B4B4B","#6D6B6C","#383838","#FFFFFF"]'::jsonb
                      CHECK (jsonb_typeof(colors) = 'array' AND jsonb_array_length(colors) BETWEEN 1 AND 16),
  gradient            jsonb NOT NULL DEFAULT '[{"color":"#951A41","pos":45},{"color":"#C3663C","pos":100}]'::jsonb
                      CHECK (jsonb_typeof(gradient) = 'array' AND jsonb_array_length(gradient) BETWEEN 2 AND 8),
  current_version_id  bigint,
  archived_at         timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS art_logo_versions (
  id          bigserial PRIMARY KEY,
  logo_id     text NOT NULL REFERENCES art_logos (id),
  mime        text NOT NULL CHECK (mime IN ('image/svg+xml', 'image/png', 'image/jpeg')),
  byte_size   integer NOT NULL CHECK (byte_size > 0 AND byte_size <= 10485760),
  width       integer CHECK (width IS NULL OR width > 0),
  height      integer CHECK (height IS NULL OR height > 0),
  analysis    jsonb NOT NULL DEFAULT '{}'::jsonb,
  content     bytea NOT NULL,
  created_by  uuid REFERENCES art_staff (id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS art_logo_versions_logo_idx ON art_logo_versions (logo_id, id);
