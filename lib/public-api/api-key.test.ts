import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { checkApiKey } from "@/lib/public-api/api-key";

const check = (headers: Record<string, string>) =>
  checkApiKey(new Headers(headers));

beforeEach(() => {
  process.env.EXAMCOOKER_API_KEY = "test-key";
});

test("the key is accepted from each supported header", () => {
  assert.equal(check({ "x-api-key": "test-key" }), null);
  assert.equal(check({ "api-key": "test-key" }), null);
  assert.equal(check({ authorization: "Bearer test-key" }), null);
});

test("a missing or wrong key is refused", () => {
  assert.equal(check({})?.status, 401);
  assert.equal(check({ "x-api-key": "other" })?.status, 401);
});

test("nothing is served when the server has no key", () => {
  delete process.env.EXAMCOOKER_API_KEY;
  assert.equal(check({ "x-api-key": "" })?.status, 500);
});
