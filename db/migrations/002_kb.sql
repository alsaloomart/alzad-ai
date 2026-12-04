-- قاعدة المعرفة الكاملة (بيانات الموظفين: الخطة التشغيلية، نماذج الخطابات والتغريدات، قوالب الأقسام).
-- تُستورد يدوياً بـ npm run kb:import ولا تُحفظ في المستودع ولا في ملفات الواجهة الثابتة.
CREATE TABLE IF NOT EXISTS art_kb (
  id         smallint PRIMARY KEY CHECK (id = 1),
  data       jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
