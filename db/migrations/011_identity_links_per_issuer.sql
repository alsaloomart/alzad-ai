-- ART/164: ربط الهوية لكل مزوّد على حدة.
-- الفهرس القديم (staff_id) كان يمنع الموظف المرتبط بإنترَا من أن يُربط أيضًا بموحّد (staff_linked).
-- نُنشئ الفهرس الجديد (staff_id, issuer) أولًا (لا يمكن أن يفشل: القديم أشدّ منه)، ثم نُسقط القديم.
-- الترحيل لا يحذف ولا يعدّل أي صف. والكود السابق يتحقق من التفرد بنفسه، فلا يتأثر لو عاد إليه النشر.
CREATE UNIQUE INDEX IF NOT EXISTS art_identity_links_staff_issuer_uq ON art_identity_links (staff_id, issuer);
DROP INDEX IF EXISTS art_identity_links_staff_uq;
