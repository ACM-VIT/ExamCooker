import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runInNewContext } from "node:vm";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const adapterEntry = pathToFileURL(require.resolve("@opennextjs/cloudflare"));
const { patchTurbopackRuntimeCode } = await import(
  new URL("../cli/build/patches/plugins/turbopack.js", adapterEntry)
);
test("the bundled chunk lookup preserves Turbopack's promise-returning loader", async () => {
  const chunks = path.join(tmpdir(), "examcooker-turbopack", ".next/server/chunks");
  const expectedChunk = path.join(chunks, "paper.js");
  const code = patchTurbopackRuntimeCode({
    code: `
      function requireChunk(chunkPath) {
        const resolved = "/filesystem-unavailable/" + chunkPath;
        return Promise.resolve(require(resolved));
      }
      requireChunk("server/chunks/paper.js");
    `,
    filePath: path.join(chunks, "[turbopack]_runtime.js"),
    tracedFiles: [expectedChunk],
  });
  const chunksModule = ["fixture"];
  const result = runInNewContext(code, {
    require(filename) {
      assert.equal(filename, expectedChunk);
      return chunksModule;
    },
  });
  assert.equal(typeof result.then, "function");
  assert.equal(await result, chunksModule);
});
