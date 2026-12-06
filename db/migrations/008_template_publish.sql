-- مسودة/نشر وحقول الإصدار ومقاس الصورة. إضافة فقط، وتُعاد بأمان.
ALTER TABLE art_templates ADD COLUMN IF NOT EXISTS status text;
UPDATE art_templates SET status = 'published' WHERE status IS NULL OR status NOT IN ('draft', 'published');
ALTER TABLE art_templates ALTER COLUMN status SET DEFAULT 'published';
ALTER TABLE art_templates ALTER COLUMN status SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'art_templates_status_chk') THEN
    ALTER TABLE art_templates ADD CONSTRAINT art_templates_status_chk CHECK (status IN ('draft', 'published'));
  END IF;
END $$;

ALTER TABLE art_template_versions ADD COLUMN IF NOT EXISTS fields jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE art_template_versions ADD COLUMN IF NOT EXISTS width integer;
ALTER TABLE art_template_versions ADD COLUMN IF NOT EXISTS height integer;
