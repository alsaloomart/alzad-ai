-- شهادة الشكر والتقدير: حذف كل ملفات التصميم المرفوعة سابقًا (بطلب صاحب المنصة)
-- فيعود القالب إلى «تصميم المنصة الأساسي» (assets/cert-bg.jpg) دون تداخل.
-- النصوص والحقول والظهور تبقى كما هي.
INSERT INTO art_template_versions (template_id, title, visibility, fields)
SELECT t.id, t.title, t.visibility, COALESCE(v.fields, '[]'::jsonb)
FROM art_templates t LEFT JOIN art_template_versions v ON v.id = t.current_version_id
WHERE t.id = 'cert' AND v.content IS NOT NULL;

UPDATE art_templates t SET current_version_id = (SELECT max(id) FROM art_template_versions WHERE template_id = 'cert'), updated_at = now()
WHERE t.id = 'cert' AND EXISTS (SELECT 1 FROM art_template_versions v WHERE v.id = t.current_version_id AND v.content IS NOT NULL);

UPDATE art_template_versions SET content = NULL, mime = NULL, byte_size = NULL, width = NULL, height = NULL
WHERE template_id = 'cert' AND content IS NOT NULL;
