import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runInNewContext, runInThisContext } from "node:vm";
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

function patchInstalledNextServer() {
  const root = tmpdir();
  let updates;
  const plugin = patchNextServer({
    updateContent(_name, entries) { updates = entries; },
  }, {
    nextVersion: require("next/package.json").version,
    outputDir: root,
    monorepoRoot: root,
    appBuildOutputPath: root,
  });
  let onEnd;
  plugin.setup({ onEnd(callback) { onEnd = callback; } });
  return { updater: updates[0], onEnd };
}

function nextServerUpdater() {
  return patchInstalledNextServer().updater;
}

test("Cloudflare leaves proxy dispatch to OpenNext in the installed Next server", async () => {
  const serverPath = require.resolve("next/dist/server/next-server.js");
  const contents = await readFile(serverPath, "utf8");
  const updater = nextServerUpdater();
  assert.match(serverPath, updater.filter);
  assert.ok(contents.match(updater.contentFilter), "OpenNext must pick up the installed server module");
  const code = await updater.callback({ contents, path: serverPath });
  const serverModule = { exports: {} };
  const load = runInThisContext(
    `(function (exports, require, module, __filename, __dirname) {\n${code}\n})`,
    { filename: serverPath },
  );
  load(serverModule.exports, createRequire(serverPath), serverModule, serverPath, path.dirname(serverPath));
  const server = Object.create(serverModule.exports.default.prototype);
  Object.defineProperty(server, "distDir", {
    get() { throw new Error("The Worker must not try to resolve a middleware manifest on disk"); },
  });
  assert.equal(server.getMiddlewareConfig(), undefined);
  assert.equal(await server.loadNodeMiddleware(), undefined);
});

test("a real bundle registers the Next server rewrite", async () => {
  const requireFromAdapter = createRequire(adapterEntry);
  const { build } = requireFromAdapter("esbuild");
  const { ContentUpdater } = await import(
    pathToFileURL(requireFromAdapter.resolve("@opennextjs/aws/plugins/content-updater.js"))
  );
  const root = tmpdir();
  const buildOpts = {
    nextVersion: require("next/package.json").version,
    outputDir: root,
    monorepoRoot: root,
    appBuildOutputPath: root,
  };
  const updater = new ContentUpdater(buildOpts);
  const serverPath = require.resolve("next/dist/server/next-server.js");
  const { outputFiles } = await build({
    entryPoints: [serverPath],
    bundle: true,
    write: false,
    platform: "node",
    logLevel: "silent",
    plugins: [
      {
        name: "only-the-server-module",
        setup({ onResolve }) {
          onResolve({ filter: /.*/ }, ({ kind }) =>
            kind === "entry-point" ? undefined : { external: true },
          );
        },
      },
      patchNextServer(updater, buildOpts),
      updater.plugin,
    ],
  });
  assert.match(outputFiles[0].text, /getMiddlewareConfig\([^)]*\) \{\s*return (?:void 0|undefined);\s*\}/);
});

test("Cloudflare packaging fails when the middleware config rewrite no longer matches", async () => {
  const serverPath = require.resolve("next/dist/server/next-server.js");
  const updater = nextServerUpdater();
  const contents = `
    class NextServer {
      getBuildId() { return "fixture"; }
      getRenamedMiddlewareConfig() { throw new Error("Dynamic middleware manifest load"); }
    }
  `;
  await assert.rejects(
    updater.callback({ contents, path: serverPath }),
    /Failed to patch Next\.js .* middleware config .*getMiddlewareConfig/,
  );
});

test("Cloudflare packaging fails when the Next server module is never rewritten", async () => {
  const { onEnd } = patchInstalledNextServer();
  assert.throws(() => onEnd({ errors: [] }), /middleware config patch matched nothing/);
  assert.doesNotThrow(() => onEnd({ errors: [{ text: "earlier failure" }] }));
});

test("Cloudflare packaging passes once the installed Next server is rewritten", async () => {
  const serverPath = require.resolve("next/dist/server/next-server.js");
  const { updater, onEnd } = patchInstalledNextServer();
  await updater.callback({ contents: await readFile(serverPath, "utf8"), path: serverPath });
  assert.doesNotThrow(() => onEnd({ errors: [] }));
});
