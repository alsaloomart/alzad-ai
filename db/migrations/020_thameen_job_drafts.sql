-- مسودات قالب إعلان وظيفي، صف واحد لكل موظف. إضافة فقط.
CREATE TABLE IF NOT EXISTS art_thameen_job_drafts (
  email       text PRIMARY KEY,
  data        jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
