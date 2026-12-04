-- الزاد/آرت — المخطط الأول (PostgreSQL 14+)
-- دليل الموظفين، ربط هوية موحّد، الجلسات، محاولات الدخول، طلبات الوصول، وأحداث الاستخدام.
-- لا تُحفظ رموز أو أسرار نصًا صريحًا: الجلسات والمحاولات تُحفظ ببصمة SHA-256، ورمز الوصول مختوم (AES-256-GCM).

CREATE TABLE IF NOT EXISTS art_staff (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email        text NOT NULL,
  name         text NOT NULL,
  role         text NOT NULL DEFAULT 'staff'
               CHECK (role IN ('admin', 'media', 'brand', 'relations', 'ai', 'staff')),
  -- '*' لكل الإدارات، أو مصفوفة معرّفات مثل ["sec-pr","sec-fundraising"]
  departments  jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active    boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT art_staff_email_lower CHECK (email = lower(btrim(email)))
);
CREATE UNIQUE INDEX IF NOT EXISTS art_staff_email_uq ON art_staff (email);

CREATE TABLE IF NOT EXISTS art_identity_links (
  issuer      text NOT NULL,
  subject     text NOT NULL,
  staff_id    uuid NOT NULL REFERENCES art_staff (id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (issuer, subject)
);
CREATE UNIQUE INDEX IF NOT EXISTS art_identity_links_staff_uq ON art_identity_links (staff_id);

CREATE TABLE IF NOT EXISTS art_auth_csrf (
  token_hash  text PRIMARY KEY,
  expires_at  timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS art_auth_attempts (
  state_hash     text PRIMARY KEY,
  nonce_hash     text NOT NULL,
  verifier_seal  text NOT NULL,
  expires_at     timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS art_sessions (
  token_hash         text PRIMARY KEY,
  staff_id           uuid NOT NULL REFERENCES art_staff (id) ON DELETE CASCADE,
  issuer             text NOT NULL,
  subject            text NOT NULL,
  access_seal        text NOT NULL,
  access_expires_at  timestamptz NOT NULL,
  expires_at         timestamptz NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  revoked_at         timestamptz
);
CREATE INDEX IF NOT EXISTS art_sessions_staff_idx ON art_sessions (staff_id);
CREATE INDEX IF NOT EXISTS art_sessions_expires_idx ON art_sessions (expires_at);

-- هوية موثّقة بلا موظف مطابق: تنتظر قرار المسؤول (لا يُنشأ حساب تلقائيًا)
CREATE TABLE IF NOT EXISTS art_access_requests (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issuer      text NOT NULL,
  subject     text NOT NULL,
  email       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  closed_at   timestamptz,
  decision    text CHECK (decision IN ('APPROVED', 'REJECTED')),
  note        text
);
CREATE UNIQUE INDEX IF NOT EXISTS art_access_requests_open_uq
  ON art_access_requests (issuer, subject) WHERE closed_at IS NULL;

-- أحداث استخدام مجمّعة للوحة القيادة لاحقًا (بلا نص محادثات ولا بيانات شخصية)
CREATE TABLE IF NOT EXISTS art_usage_events (
  id          bigserial PRIMARY KEY,
  staff_id    uuid REFERENCES art_staff (id) ON DELETE SET NULL,
  unit        text,
  kind        text NOT NULL CHECK (char_length(kind) <= 40),
  label       text CHECK (label IS NULL OR char_length(label) <= 80),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS art_usage_events_created_idx ON art_usage_events (created_at);
