# Papers API

`GET /api/v2/papers` lists published past papers, newest first. Send the value
of `EXAMCOOKER_API_KEY` as `x-api-key`, `api-key`, or
`Authorization: Bearer <key>`.

```sh
curl -H "x-api-key: $EXAMCOOKER_API_KEY" \
  "https://examcooker.acmvit.in/api/v2/papers?course=BCSE202L&examType=CAT-1&hasAnswerKey=false"
```

## Filters

All are optional and combine with AND. Unknown parameters and invalid values
return 400 with a message that names the parameter.

| Parameter | Matches |
| --- | --- |
| `q` | Part of the paper title, course code, or course title |
| `course` | Exact course code |
| `examType` | `CAT_1` and the other `examTypeValues` in `db/enums.ts`, or a label such as `CAT-1` |
| `year` | Year recorded for the paper |
| `semester` | `FALL`, `WINTER`, `SUMMER`, `WEEKEND`, or `UNKNOWN` |
| `campus` | One of `campusValues` in `db/enums.ts` |
| `slot` | Exact slot, such as `A1` |
| `hasAnswerKey` | `true` or `false` |
| `page` | Page number, from 1 |
| `limit` | Papers per page, 1 to 200 (default 40) |

## Response

```json
{
  "papers": [
    {
      "id": "q1",
      "title": "Data Structures and Algorithms [BCSE202L] CAT-1 A1 2025",
      "url": "https://examcooker.acmvit.in/past_papers/BCSE202L/paper/q1",
      "fileUrl": "https://storage.googleapis.com/bucket/q1.pdf",
      "thumbnailUrl": "https://storage.googleapis.com/bucket/q1.png",
      "course": { "code": "BCSE202L", "title": "Data Structures and Algorithms" },
      "examType": "CAT_1",
      "examLabel": "CAT-1",
      "year": 2025,
      "semester": "FALL",
      "campus": "VELLORE",
      "slot": "A1",
      "hasAnswerKey": false,
      "questionPaper": null,
      "answerKey": {
        "id": "k1",
        "url": "https://examcooker.acmvit.in/past_papers/BCSE202L/paper/k1"
      },
      "tags": [],
      "createdAt": "2026-01-05T00:00:00.000Z",
      "updatedAt": "2026-01-05T00:00:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 40,
    "total": 1,
    "totalPages": 1,
    "hasNextPage": false
  }
}
```

- `url` is the paper's page and `fileUrl` is the PDF.
- `hasAnswerKey` is true when the PDF contains answers. It can be a separate
  key or a question paper with the answers in it.
- `questionPaper` is set on a separate key and points to its question paper.
  `answerKey` is the same link in the other direction. Only published papers
  are linked.
- Details that were never recorded are `null`.

Errors have the form `{ "error": "..." }`, with status 400 for a bad parameter,
401 for a missing or wrong key, and 500 when the server fails.

## Moving from `/api/papers`

`/api/papers` keeps its response format for existing clients. New clients should
use v2.

| `/api/papers` | `/api/v2/papers` |
| --- | --- |
| `subject=` | `q=`, or `course=` for an exact code. Tags are not searched. |
| `includeDrafts=1` | Not available |
| `url`, `paperUrl`, `link`, `paper_link`, `downloadUrl`, `finalUrl`, `final_url`, `file_url` | `url` |
| `exam`, `examType`, `paperType` | `examLabel`, or `examType` for the fixed value |
| `year` as text | `year` as a number |
| `name`, `subject`, `courseName` | `course.title` |
| `courseCode`, `subjectCode` | `course.code` |
| `thumbnailUrl`, `thumbNailUrl` | `thumbnailUrl` |
