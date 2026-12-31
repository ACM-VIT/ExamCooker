import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { course, db, pastPaper, pastPaperToTag, tag } from "@/db";
import { buildPaperSearchWhere } from "@/lib/cli/papers";
import { formatPaper } from "@/lib/public-api/paper-format";
import type { PapersQuery } from "@/lib/public-api/papers-query";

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
    papers: rows.map((row) => formatPaper(row, tags.get(row.id) ?? [])),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
    },
  };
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
