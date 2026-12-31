import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPaper, type PaperRow } from "@/lib/public-api/paper-format";

process.env.NEXT_PUBLIC_BASE_URL = "https://papers.example.com";

const added = new Date("2026-01-05T00:00:00.000Z");
const question: PaperRow = {
  id: "q1",
  title: "DSA CAT-1 A1 2025.pdf",
  fileUrl: "https://files.example.com/q1.pdf",
  thumbnailUrl: null,
  courseCode: "BCSE202L",
  courseTitle: "Data Structures and Algorithms",
  examType: "CAT_1",
  year: 2025,
  semester: "FALL",
  campus: "VELLORE",
  slot: "A1",
  hasAnswerKey: false,
  questionPaperId: null,
  questionPaperCourseCode: null,
  answerKeyId: "k1",
  answerKeyCourseCode: "BCSE202L",
  createdAt: added,
  updatedAt: added,
};

test("a question paper links to its answer key", () => {
  assert.deepEqual(formatPaper(question, ["dsa"]), {
    id: "q1",
    title: "DSA CAT-1 A1 2025",
    url: "https://papers.example.com/past_papers/BCSE202L/paper/q1",
    fileUrl: "https://files.example.com/q1.pdf",
    thumbnailUrl: null,
    course: { code: "BCSE202L", title: "Data Structures and Algorithms" },
    examType: "CAT_1",
    examLabel: "CAT-1",
    year: 2025,
    semester: "FALL",
    campus: "VELLORE",
    slot: "A1",
    hasAnswerKey: false,
    questionPaper: null,
    answerKey: {
      id: "k1",
      url: "https://papers.example.com/past_papers/BCSE202L/paper/k1",
    },
    tags: ["dsa"],
    createdAt: "2026-01-05T00:00:00.000Z",
    updatedAt: "2026-01-05T00:00:00.000Z",
  });
});

test("an answer key links back, and missing details are null", () => {
  const key = formatPaper(
    {
      ...question,
      id: "k1",
      courseCode: null,
      courseTitle: null,
      examType: null,
      semester: "UNKNOWN",
      hasAnswerKey: true,
      questionPaperId: "q1",
      questionPaperCourseCode: "BCSE202L",
      answerKeyId: null,
      answerKeyCourseCode: null,
    },
    [],
  );
  assert.equal(key.course, null);
  assert.equal(key.examLabel, null);
  assert.equal(key.semester, null);
  assert.equal(key.answerKey, null);
  assert.deepEqual(key.questionPaper, {
    id: "q1",
    url: "https://papers.example.com/past_papers/BCSE202L/paper/q1",
  });
});
