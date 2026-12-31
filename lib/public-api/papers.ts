import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { course, db, pastPaper, pastPaperToTag, tag } from "@/db";
import { buildPaperSearchWhere } from "@/lib/cli/papers";
import { examTypeLabel } from "@/lib/exam-slug";
import { normalizeGcsUrl } from "@/lib/normalize-gcs-url";
import type { PapersQuery } from "@/lib/public-api/papers-query";
import { absoluteUrl, getPastPaperDetailPath, normalizeTitle } from "@/lib/seo";

const questionPaper = alias(pastPaper, "questionPaper");
const questionPaperCourse = alias(course, "questionPaperCourse");
const answerKey = alias(pastPaper, "answerKey");
const answerKeyCourse = alias(course, "answerKeyCourse");

export async function searchPublicPapers({ q, page, limit, ...filters }: PapersQuery) {
  const where = buildPaperSearchWhere({ query: q, ...filters });

  const [rows, totals] = await Promise.all([
    db
      .select({
        id: pastPaper.id,
        title: pastPaper.title,
        fileUrl: pastPaper.fileUrl,
        thumbnailUrl: pastPaper.thumbNailUrl,
        courseCode: course.code,
        courseTitle: course.title,
        examType: pastPaper.examType,
        year: pastPaper.year,
        semester: pastPaper.semester,
        campus: pastPaper.campus,
        slot: pastPaper.slot,
        hasAnswerKey: pastPaper.hasAnswerKey,
        questionPaperId: questionPaper.id,
        questionPaperCourseCode: questionPaperCourse.code,
        answerKeyId: answerKey.id,
        answerKeyCourseCode: answerKeyCourse.code,
        createdAt: pastPaper.createdAt,
        updatedAt: pastPaper.updatedAt,
      })
      .from(pastPaper)
      .leftJoin(course, eq(pastPaper.courseId, course.id))
      .leftJoin(
        questionPaper,
        and(
          eq(questionPaper.id, pastPaper.questionPaperId),
          eq(questionPaper.isClear, true),
          isNull(questionPaper.moderationArchivedAt),
        ),
      )
      .leftJoin(
        questionPaperCourse,
        eq(questionPaperCourse.id, questionPaper.courseId),
      )
      .leftJoin(
        answerKey,
        and(
          eq(answerKey.questionPaperId, pastPaper.id),
          eq(answerKey.isClear, true),
          isNull(answerKey.moderationArchivedAt),
        ),
      )
      .leftJoin(answerKeyCourse, eq(answerKeyCourse.id, answerKey.courseId))
      .where(where)
      .orderBy(desc(pastPaper.createdAt), desc(pastPaper.id))
      .offset((page - 1) * limit)
      .limit(limit),
    db
      .select({ total: count() })
      .from(pastPaper)
      .leftJoin(course, eq(pastPaper.courseId, course.id))
      .where(where),
  ]);

  const tags = await loadTagNames(rows.map((row) => row.id));
  const total = totals[0]?.total ?? 0;

  return {
    papers: rows.map((row) => ({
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
      tags: tags.get(row.id) ?? [],
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
    },
  };
}

function paperUrl(id: string, courseCode: string | null) {
  return absoluteUrl(getPastPaperDetailPath(id, courseCode));
}

function paperLink(id: string | null, courseCode: string | null) {
  return id ? { id, url: paperUrl(id, courseCode) } : null;
}

async function loadTagNames(paperIds: string[]) {
  const names = new Map<string, string[]>();
  if (paperIds.length === 0) return names;

  const rows = await db
    .select({ paperId: pastPaperToTag.a, name: tag.name })
    .from(pastPaperToTag)
    .innerJoin(tag, eq(pastPaperToTag.b, tag.id))
    .where(inArray(pastPaperToTag.a, paperIds))
    .orderBy(tag.name);

  for (const { paperId, name } of rows) {
    names.set(paperId, [...(names.get(paperId) ?? []), name]);
  }
  return names;
}
