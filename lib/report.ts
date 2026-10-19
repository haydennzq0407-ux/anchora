import { z } from "zod";

export const REPORT_REASONS = ["wrong_answer", "unclear", "off_topic", "other"] as const;

export const ReportSchema = z.object({
  questionId: z.uuid(),
  reason: z.enum(REPORT_REASONS),
});
