-- قالبا «ترحيب موظف» العرضي والطولي المدمجان في قسم الموارد البشرية. إضافة فقط: لا يمس أي قالب قائم.
INSERT INTO art_templates (id, kind, title, visibility) VALUES
  ('new-staff', 'builtin', 'ترحيب موظف ( عرضي )', '["sec-hr"]'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO art_template_versions (template_id, title, visibility)
SELECT t.id, t.title, t.visibility
FROM art_templates t
WHERE t.id = 'new-staff' AND t.current_version_id IS NULL;

UPDATE art_templates t
SET current_version_id = v.id
FROM art_template_versions v
WHERE t.id = 'new-staff'
  AND t.current_version_id IS NULL
  AND v.template_id = t.id
  AND v.id = (SELECT max(id) FROM art_template_versions WHERE template_id = t.id);

INSERT INTO art_templates (id, kind, title, visibility) VALUES
  ('new-staff-v', 'builtin', 'ترحيب موظف ( طولي )', '["sec-hr"]'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO art_template_versions (template_id, title, visibility)
SELECT t.id, t.title, t.visibility
FROM art_templates t
WHERE t.id = 'new-staff-v' AND t.current_version_id IS NULL;

UPDATE art_templates t
SET current_version_id = v.id
FROM art_template_versions v
WHERE t.id = 'new-staff-v'
  AND t.current_version_id IS NULL
  AND v.template_id = t.id
  AND v.id = (SELECT max(id) FROM art_template_versions WHERE template_id = t.id);
