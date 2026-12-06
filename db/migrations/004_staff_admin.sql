-- إدارة الموظفين من داخل المنصة: طلب الانضمام يحفظ الاسم والقسم المختار عند أول دخول،
-- ويعتمده مدير المنصة (دور admin) فيُنشأ صف art_staff ويُربط الحساب.
ALTER TABLE art_access_requests ADD COLUMN IF NOT EXISTS name text;
ALTER TABLE art_access_requests ADD COLUMN IF NOT EXISTS scope_id text;
ALTER TABLE art_access_requests ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE art_access_requests ADD COLUMN IF NOT EXISTS staff_id uuid REFERENCES art_staff (id) ON DELETE SET NULL;
