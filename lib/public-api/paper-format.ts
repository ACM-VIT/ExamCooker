import type { Campus, ExamType, Semester } from "@/db/enums";
import { examTypeLabel } from "@/lib/exam-slug";
import { normalizeGcsUrl } from "@/lib/normalize-gcs-url";
import { absoluteUrl, getPastPaperDetailPath, normalizeTitle } from "@/lib/seo";

export type PaperRow = {
  id: string;
  title: string;
  fileUrl: string;
  thumbnailUrl: string | null;
  courseCode: string | null;
  courseTitle: string | null;
  examType: ExamType | null;
  year: number | null;
  semester: Semester;
  campus: Campus;
  slot: string | null;
  hasAnswerKey: boolean;
  questionPaperId: string | null;
  questionPaperCourseCode: string | null;
  answerKeyId: string | null;
  answerKeyCourseCode: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export function formatPaper(row: PaperRow, tags: string[]) {
  return {
    id: row.id,
    title: normalizeTitle(row.title),
    url: paperUrl(row.id, row.courseCode),
    fileUrl: normalizeGcsUrl(row.fileUrl) ?? row.fileUrl,
    thumbnailUrl: normalizeGcsUrl(row.thumbnailUrl) ?? null,
    course: row.courseCode
      ? { code: row.courseCode, title: row.courseTitle }
      : null,
    examType: row.examType,
    examLabel: row.examType ? examTypeLabel(row.examType) : null,
    year: row.year,
    semester: row.semester === "UNKNOWN" ? null : row.semester,
    campus: row.campus,
    slot: row.slot,
    hasAnswerKey: row.hasAnswerKey,
    questionPaper: paperLink(row.questionPaperId, row.questionPaperCourseCode),
    answerKey: paperLink(row.answerKeyId, row.answerKeyCourseCode),
    tags,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function paperUrl(id: string, courseCode: string | null) {
  return absoluteUrl(getPastPaperDetailPath(id, courseCode));
}

function paperLink(id: string | null, courseCode: string | null) {
  return id ? { id, url: paperUrl(id, courseCode) } : null;
}
