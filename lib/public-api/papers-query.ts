import { z } from "zod";
import { campusValues, semesterValues } from "@/db/enums";
import { parseExamTypeInput } from "@/lib/exam-slug";

const upperCased = z.string().trim().toUpperCase();
const pageNumber = z.coerce.number().int().min(1);

const papersQuerySchema = z.strictObject({
  q: z.string().trim().min(1).optional(),
  course: z.string().trim().min(1).optional(),
  examType: z
    .string()
    .transform((value, context) => {
      const examType = parseExamTypeInput(value);
      if (examType) return examType;
      context.addIssue({ code: "custom", message: "Unknown exam type" });
      return z.NEVER;
    })
    .optional(),
  year: z.coerce.number().int().min(1900).max(2100).optional(),
  semester: upperCased.pipe(z.enum(semesterValues)).optional(),
  campus: upperCased.pipe(z.enum(campusValues)).optional(),
  slot: upperCased.min(1).optional(),
  hasAnswerKey: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  page: pageNumber.max(100_000).default(1),
  limit: pageNumber.max(200).default(40),
});

export type PapersQuery = z.output<typeof papersQuerySchema>;

export function parsePapersQuery(
  params: URLSearchParams,
): { query: PapersQuery } | { error: string } {
  const parsed = papersQuerySchema.safeParse(Object.fromEntries(params));
  if (parsed.success) return { query: parsed.data };

  const [issue] = parsed.error.issues;
  const field = issue.path.join(".");
  return { error: field ? `${field}: ${issue.message}` : issue.message };
}
