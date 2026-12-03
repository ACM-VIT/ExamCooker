import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runInNewContext } from "node:vm";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const adapterEntry = pathToFileURL(require.resolve("@opennextjs/cloudflare"));
const { inlineLoadManifest } = await import(
  new URL("../cli/build/patches/plugins/load-manifest.js", adapterEntry)
);
const { patchNextServer } = await import(
  new URL("../cli/build/patches/plugins/next-server.js", adapterEntry)
);

test("Cloudflare inlines preview props and scoped client references without filesystem access", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "examcooker-manifests-"));
  try {
    const outputDir = path.join(root, ".open-next");
    const nextDir = path.join(outputDir, "server-functions/default/apps/web/.next");
    await mkdir(path.join(nextDir, "server/app"), { recursive: true });
    const preview = {
      previewModeId: "fixture-id",
      previewModeSigningKey: "fixture-signing-key",
      previewModeEncryptionKey: "fixture-encryption-key",
    };
    const prerender = { version: 4, routes: {} };
    await writeFile(path.join(nextDir, "server/preview-props.json"), JSON.stringify(preview));
    await writeFile(path.join(nextDir, "prerender-manifest.json"), JSON.stringify(prerender));
    await writeFile(path.join(nextDir, "server/app/page_client-reference-manifest.js"), `
      (() => {
        const l = [["static/chunks/paper-viewer.js"]];
        const e = (id, chunks, async = false) => ({ id, name: "*", chunks, async });
        const m = {"clientModules":{"[project]/app/paper-viewer.tsx":e(42,l[0])}};
        (globalThis.__RSC_MANIFEST ??= {})["/page"] = m;
      })();
    `);

    let updates;
    inlineLoadManifest({
      updateContent(_name, entries) { updates = entries; },
    }, {
      outputDir,
      monorepoRoot: root,
      appBuildOutputPath: path.join(root, "apps/web"),
    });
    const code = await updates[0].callback({ contents: `
      function loadManifest(path, shouldCache = true) { throw new Error("Filesystem unavailable"); }
      function evalManifest(path, shouldCache = true) { throw new Error("Filesystem unavailable"); }
    ` });
    const { load, evaluate } = runInNewContext(`${code}\n({load: loadManifest, evaluate: evalManifest})`);
    assert.deepEqual(JSON.parse(JSON.stringify(load("/.next/server/preview-props.json"))), preview);
    assert.deepEqual(JSON.parse(JSON.stringify(load("/.next/prerender-manifest.json"))), prerender);
    const evaluated = evaluate("/.next/server/app/page_client-reference-manifest.js");
    assert.deepEqual(JSON.parse(JSON.stringify(evaluated.__RSC_MANIFEST["/page"].clientModules)), {
      "[project]/app/paper-viewer.tsx": {
        id: 42, name: "*", chunks: ["static/chunks/paper-viewer.js"], async: false,
      },
    });
    assert.throws(() => load("/.next/unknown.json"), /Unexpected loadManifest/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Cloudflare leaves proxy dispatch to OpenNext without loading a native middleware manifest", async () => {
  const root = tmpdir();
  let updates;
  patchNextServer({
    updateContent(_name, entries) { updates = entries; },
  }, { outputDir: root, monorepoRoot: root, appBuildOutputPath: root });
  const code = await updates[0].callback({ contents: `
    class NextServer {
      getBuildId() { return "fixture"; }
      getMiddlewareConfig() { throw new Error("Dynamic middleware manifest load"); }
      async loadNodeMiddleware() { throw new Error("Duplicate Node middleware dispatch"); }
    }
    new NextServer();
  ` });
  const server = runInNewContext(code);
  assert.equal(server.getMiddlewareConfig(), undefined);
  assert.equal(await server.loadNodeMiddleware(), undefined);
});
