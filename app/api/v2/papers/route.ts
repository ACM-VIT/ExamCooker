import { unstable_rethrow } from "next/navigation";
import { NextRequest, NextResponse } from "next/server";
import { checkApiKey } from "@/lib/public-api/api-key";
import { searchPublicPapers } from "@/lib/public-api/papers";
import { parsePapersQuery } from "@/lib/public-api/papers-query";

export async function GET(request: NextRequest) {
  try {
    const denied = checkApiKey(request.headers);
    if (denied) {
      return NextResponse.json({ error: denied.error }, { status: denied.status });
    }

    const parsed = parsePapersQuery(request.nextUrl.searchParams);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    return NextResponse.json(await searchPublicPapers(parsed.query));
  } catch (error) {
    unstable_rethrow(error);
    console.error("papers v2 api error", error);
    return NextResponse.json({ error: "Could not load papers" }, { status: 500 });
  }
}
