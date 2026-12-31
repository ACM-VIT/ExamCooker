-- Slots keep the case they were typed in; searches compare upper("slot").
CREATE INDEX IF NOT EXISTS "PastPaper_upper_slot_courseId_idx"
  ON "PastPaper" (upper("slot"), "courseId");
