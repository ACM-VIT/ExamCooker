# Cloudflare deployment

`examcooker-prod` serves production at `examcooker.acmvit.in`. The legacy
`exam-cooker.acmvit.in` hostname redirects to it. All application traffic,
including sign-in, APIs, uploads, moderation, and MCP, runs on Cloudflare.

## Direct GitHub builds

Cloudflare Workers Builds connects directly to this repository:

| Branch | Worker | Build | Deploy |
| --- | --- | --- | --- |
| `main` | `examcooker-prod` | `pnpm cf:build:prod` | `pnpm cf:deploy:prod` |
| `dev` | `examcooker-canary` | `pnpm cf:build:canary` | deploys (see below) |
| Other branches | `examcooker-canary` | `pnpm cf:build:canary` | `pnpm cf:upload:canary` |

Pull requests merge into `dev` first. `dev` deploys the canary site,
`https://examcooker-canary.acmvit.workers.dev`, which uses production data,
placement and limits; sign-in links still point at the production hostname.
After checking a change there, merge `dev` into `main` to deploy production.
One canary trigger serves every non-`main` branch. Its deploy command works
with any checkout, including branches older than this flow:

```sh
if [ "$WORKERS_CI_BRANCH" = dev ]; then pnpm exec opennextjs-cloudflare deploy --config wrangler.canary.jsonc --cacheChunkSize 5; else pnpm cf:upload:canary; fi
```

Unknown branches upload an inactive version. No canary build can replace
production. `pnpm cf:deploy:canary` runs the same deploy manually. There are no GitHub Actions deployment workflows.

Build settings require `DATABASE_URL`, build-time `AUTH_*` values,
`NEXT_PUBLIC_MICROSERVICE_URL`, and `NEXT_PUBLIC_POSTHOG_*`. Source maps require
`POSTHOG_CLI_API_KEY`, `POSTHOG_CLI_PROJECT_ID`, and `POSTHOG_CLI_HOST`.
Runtime secrets are configured separately. Preserve the application auth secret
when moving hosts so existing sessions remain valid.

Source maps are checked, uploaded, and removed before packaging. Upload failure
stops the build. Browser telemetry and source maps use the same Git revision.

## Runtime and performance

`wrangler.production.jsonc` defines production. `wrangler.canary.jsonc` defines
the canary site and preview uploads; `wrangler.jsonc` defines ec-test. These environments use the
production database and are not disposable data sandboxes.

Production runs near the database in AWS Mumbai using a dedicated Hyperdrive
pool with a 100-connection origin limit. Query caching stays disabled so auth,
upload receipts, and moderation reads remain current. `use cache` data lives
in the regional Cache API and recomputes from Hyperdrive on a miss, which is
faster than an R2 read from Mumbai; route shells persist in R2. Tag
invalidation applies to both. Tag-cache Durable Objects have no regional
replicas, so they sit next to the placed Worker.

The production Worker allows 300,000 ms CPU and 10,000 subrequests per request.
These limits provide execution headroom; latency still depends on application
work, cache hits, and network round trips. Tag caches and application state use
small separate Workers to avoid loading Next.js for each Durable Object call.

Keep `enableCacheInterception: false` so Next resumes dynamic PPR boundaries.
Personalized HTTP responses must remain private/no-store.

### Next.js 16.5 compatibility

Turbopack's build improvements, disk-cache cleanup, and bundle analysis run at
build time and don't require a new Worker capability. The app keeps OpenNext's
existing proxy dispatch and Cache Components patches. The adapter patch also
preserves 16.5's compact client-reference manifests and Turbopack's
promise-returning chunk loader. The Next server skips its middleware manifest
lookup because OpenNext bundles the proxy separately. Upstream still tracks
full Cache Components support in
[OpenNext #1318](https://github.com/opennextjs/opennextjs-cloudflare/pull/1318).

Don't switch existing functions to `use cache: remote` yet. The OpenNext patch sends
both default and remote function entries through the same composable handler,
and ExamCooker intentionally keeps those entries regional, rather than
persisting them in R2. Before switching a public lookup to `use cache: remote`,
verify reuse across two builds and tag invalidation on the canary. Next can
also fall back to build-scoped keys for dependencies with dynamic environment
reads, including the database client's configuration.

Leave Go Route Handlers and Next's experimental safe image optimizer off. Go
needs a native executable, and the production Worker already uses Cloudflare's
Images binding rather than Next's Linux image optimizer.

The first Go candidate would be the cold first-page preview render
(`cloudflare/pdf-preview-worker.ts`, `/render`), not the upload API wrapper.
The renderer opens and rasterizes a PDF, copies pixels, then encodes PNG
before Cloudflare Images produces WebP. Measure those phases and cold-preview
p95 before moving anything. First try generating the preview at upload or
publication and reusing the existing R2 entry. Previews live at
`_previews/v1/{document}/p{page}-r{rotation}.webp`, and the reader reuses one
only when its `sourceEtag` metadata matches the PDF's current ETag, so an
upload-time generator must write that key and that metadata.
If cache misses are frequent and rendering still dominates, compare the
current Worker with a private native render endpoint on Linux. A Next Go
handler is an option there only with a compatible renderer (Next builds Go
with CGO disabled). Keep R2 hits, range delivery, authentication and the upload
receipt in the current Workers.

Old Azure pages must reload before submitting Server Actions. Tabs opened on an
earlier build keep loading that build's hashed files after a deploy: each
production version copies its `/_next/static` chunks, CSS, media and PDF engine
into the `examcooker-prod-static-archive` R2 bucket once, starting from its first
requests (one isolate at a time, under an R2 lock), with a 10-minute cron as a
retry backstop. Requests for files the current build lacks are served from there. Objects
expire after 30 days. Application requests and mutations never use the archive.

## Validation and rollback

Before deploying, verify complete HTML/RSC streams, visible PDFs, authentication
and CSRF isolation, private responses, CLI/MCP access, uploads, and source maps.
Use `cf` to inspect deployments and restore an earlier production Worker version
if needed. Do not restore traffic to the retired Azure App Service.

Azure Blob Storage and the separate upload processor remain part of the asset
pipeline; see [cloudflare-assets.md](cloudflare-assets.md).
