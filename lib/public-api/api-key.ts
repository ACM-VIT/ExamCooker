export type ApiKeyFailure = { status: 401 | 500; error: string };

export function checkApiKey(headers: Headers): ApiKeyFailure | null {
  const expected = process.env.EXAMCOOKER_API_KEY?.trim();
  if (!expected) {
    return {
      status: 500,
      error: "EXAMCOOKER_API_KEY is not configured on the server",
    };
  }

  const provided = readApiKey(headers);
  if (!provided) return { status: 401, error: "Missing API key" };
  if (provided !== expected) return { status: 401, error: "Invalid API key" };
  return null;
}

function readApiKey(headers: Headers) {
  const authorization =
    headers.get("authorization") || headers.get("authentication");
  const token = authorization?.replace(/^Bearer\s+/i, "").trim();
  return (
    token ||
    headers.get("x-api-key")?.trim() ||
    headers.get("api-key")?.trim() ||
    null
  );
}
