-- إيقاف قالب «الزاد في شهر» بطلب صاحب المنصة. أرشفة فقط: الصف وإصداراته باقيان ولا يُحذف شيء، ولا يُعدَّل الترحيل 013.
UPDATE art_templates SET archived_at = now(), updated_at = now()
WHERE id = 'monthly' AND archived_at IS NULL;
