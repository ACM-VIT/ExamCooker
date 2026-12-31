import assert from "node:assert/strict";
import { test } from "node:test";
import {
  STUCK_TIMEOUT_BASE_MS,
  STUCK_TIMEOUT_MAX_MS,
  getStuckTimeoutMs,
} from "./inline-youtube-watchdog";

test("retries back off up to a cap", () => {
  assert.equal(getStuckTimeoutMs(0), STUCK_TIMEOUT_BASE_MS);
  assert.equal(getStuckTimeoutMs(1), STUCK_TIMEOUT_BASE_MS * 2);
  assert.equal(getStuckTimeoutMs(50), STUCK_TIMEOUT_MAX_MS);
  assert.equal(getStuckTimeoutMs(Number.NaN), STUCK_TIMEOUT_BASE_MS);
});
