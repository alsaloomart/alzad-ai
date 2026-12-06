-- سجل تدقيق إضافي. الصفوف تُضاف ولا تُستبدل، حتى يبقى من غيّر الدور أو القسم أو الإيقاف ومتى.
CREATE TABLE IF NOT EXISTS art_audit_events (
  id           bigserial PRIMARY KEY,
  actor_id     uuid REFERENCES art_staff (id) ON DELETE SET NULL,
  actor_email  text,
  action       text NOT NULL CHECK (char_length(action) BETWEEN 1 AND 64),
  target       text CHECK (target IS NULL OR char_length(target) <= 200),
  detail       jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS art_audit_events_created_idx ON art_audit_events (created_at);
CREATE INDEX IF NOT EXISTS art_audit_events_target_idx ON art_audit_events (target);
