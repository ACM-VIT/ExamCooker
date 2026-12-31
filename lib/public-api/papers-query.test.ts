import assert from "node:assert/strict";
import test from "node:test";
import { parsePapersQuery } from "@/lib/public-api/papers-query";

const parse = (query: string) => parsePapersQuery(new URLSearchParams(query));

test("an empty query asks for the first page of every paper", () => {
  assert.deepEqual(parse(""), { query: { page: 1, limit: 40 } });
});

test("filters accept the spellings people type", () => {
  assert.deepEqual(
    parse(
      "course=bcse202l&examType=cat-1&year=2025&semester=fall&campus=vellore&slot=a1&hasAnswerKey=false&page=2&limit=10",
    ),
    {
      query: {
        course: "bcse202l",
        examType: "CAT_1",
        year: 2025,
        semester: "FALL",
        campus: "VELLORE",
        slot: "A1",
        hasAnswerKey: false,
        page: 2,
        limit: 10,
      },
    },
  );
});

test("invalid and unknown parameters are refused by name", () => {
  for (const [query, field] of [
    ["examType=cat-9", "examType"],
    ["examType=constructor", "examType"],
    ["year=latest", "year"],
    ["semester=spring", "semester"],
    ["campus=delhi", "campus"],
    ["hasAnswerKey=1", "hasAnswerKey"],
    ["page=0", "page"],
    ["limit=201", "limit"],
    ["includeDrafts=1", "includeDrafts"],
  ]) {
    const parsed = parse(query);
    assert.ok("error" in parsed, query);
    assert.match(parsed.error, new RegExp(field), query);
  }
});
