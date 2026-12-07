-- ART/161: صوتيات الهوية MP3. إضافة فقط: جدولان جديدان، ولا تعديل ولا حذف لما سبق.
-- المحتوى bytea داخل PostgreSQL حتى تشمله النسخ الاحتياطية المعتادة. الحد 10MB للملف.
-- الظهور: "*" لكل الموظفين أو مصفوفة أقسام، والافتراضي قسم الإعلام. الأرشفة تخفي ولا تحذف.
CREATE TABLE IF NOT EXISTS art_audio (
  id                  text PRIMARY KEY CHECK (id ~ '^au-[0-9a-f]{16}$'),
  title               text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  visibility          jsonb NOT NULL DEFAULT '["sec-media"]'::jsonb,
  current_version_id  bigint,
  archived_at         timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS art_audio_versions (
  id          bigserial PRIMARY KEY,
  audio_id    text NOT NULL REFERENCES art_audio (id),
  mime        text NOT NULL CHECK (mime = 'audio/mpeg'),
  byte_size   integer NOT NULL CHECK (byte_size > 0 AND byte_size <= 10485760),
  content     bytea NOT NULL,
  created_by  uuid REFERENCES art_staff (id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS art_audio_versions_audio_idx ON art_audio_versions (audio_id, id);
