-- قالب «الزاد في شهر» (محرر التقرير الشهري) المدمج في قسم الإعلام. إضافة فقط: لا يمس أي قالب قائم.
INSERT INTO art_templates (id, kind, title, visibility) VALUES
  ('monthly', 'builtin', 'الزاد في شهر', '["sec-media"]'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO art_template_versions (template_id, title, visibility)
SELECT t.id, t.title, t.visibility
FROM art_templates t
WHERE t.id = 'monthly' AND t.current_version_id IS NULL;

UPDATE art_templates t
SET current_version_id = v.id
FROM art_template_versions v
WHERE t.id = 'monthly'
  AND t.current_version_id IS NULL
  AND v.template_id = t.id
  AND v.id = (SELECT max(id) FROM art_template_versions WHERE template_id = t.id);
