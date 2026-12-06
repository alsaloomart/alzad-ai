-- إعدادات المنصة التي يغيّرها مدير المنصة من داخلها (مثل صلاحيات ظهور القوالب والأدوات).
CREATE TABLE IF NOT EXISTS art_settings (
  key         text PRIMARY KEY CHECK (char_length(key) <= 60),
  data        jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
