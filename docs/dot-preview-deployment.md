# ARES preview at dot.ares-bot.com

## Current deployment

- **Cloudflare Pages project:** `ares-dot-preview-git`, connected to [`ares-hq/site`](https://github.com/ares-hq/site/tree/dot-preview).
- **Builds:** automatic on pushes to `dot-preview` only. The project's other branch deployments are disabled. This project calls `dot-preview` its production branch; it is unrelated to the stable ARES site.
- **Git-built fallback URL:** <https://ares-dot-preview-git.pages.dev/>. The custom hostname is `dot.ares-bot.com`; verify it after a domain migration before treating the move as complete.
- **Old fallback:** `ares-dot-preview.pages.dev` stays available as a Direct Upload rollback project. No manual upload is required for routine Git-backed updates.

No apex or existing production DNS records were changed. Keep work limited to the preview project, `dot-preview` branch, and the `dot.ares-bot.com` record. Do not change the apex, `api`, or `studio`.

## Build, verify, and roll back

From the repository root on `dot-preview`, install dependencies with `npm ci`, run `node --test scripts/preview-headers.test.mjs`, and build with `node scripts/build-dot-preview.mjs` (Node 20.19.4+). The output is `dist`. Cloudflare builds this automatically when `dot-preview` changes. In the Pages deployment list, verify the branch and commit SHA, then smoke-test the build on `pages.dev` and the custom hostname. Test the homepage, a directly loaded team dashboard and event page, ScoutSheet, and both team and event search. If a deep link fails, inspect the emitted routes and [Pages serving rules](https://developers.cloudflare.com/pages/configuration/serving-pages/) before changing routing.

The build helper adds a [Cloudflare Pages `_headers` file](https://developers.cloudflare.com/pages/configuration/headers/) to `dist` after Expo exports. Check that HTML returns `X-Robots-Tag: noindex, nofollow` and that fingerprinted Expo JavaScript is eligible for a one-year immutable cache. `noindex` is not access control. HTML and other assets keep the host defaults; ordinary production builds should continue using `npx expo export -p web` without preview headers.

For rollback, restore the last verified deployment in `ares-dot-preview-git`. If the hostname needs to be restored on the old project, rebind only `dot.ares-bot.com` to `ares-dot-preview` after confirming the old Pages URL works. Do not dispatch the repository's GitHub Pages workflow or run `npm run deploy`: both target the production publishing path, not the Cloudflare preview.

## First-release checks (December 6, 2026)

- Verified live team search, the team dashboard, and shortlist and note persistence on Cloudflare Pages; the custom hostname served live team data and returned HTTPS 200 for the homepage and three deep links. Chromium homepage checks covered 320, 390, 1024, and 1440 px with fixture data.
- Three proxied homepage requests to the custom hostname had a median time to first byte of 1.98 s. This is a small lab baseline, not a page-load, load capacity, or Core Web Vitals claim. The main web JS bundle was 2.91 MB raw and ~771 KB gzipped; Cloudflare served the fingerprinted asset with Brotli and an immutable cache header. Prioritize route-level bundle reduction and measure before/after on the same connection and viewport.
- `npm audit --omit=dev` reported 47 dependency advisories (3 critical, 20 high). The critical packages are inherited through tooling dependencies and the report alone does not establish browser exposure. Separate build-time from browser runtime impact, update supported versions, and rerun smoke tests before any production promotion. Do not use a forced major Expo upgrade without validation.

## Cloudflare Git project settings

| Setting | Value |
| --- | --- |
| Source repository | `ares-hq/site` |
| Production branch for this preview project | `dot-preview` |
| Other branch deployments | None |
| Framework preset | None |
| Root directory | Repository root |
| Build command | `node scripts/build-dot-preview.mjs` |
| Build output directory | `dist` |
| Node | 22.16.0 for this preview project, via `NODE_VERSION` |

Expo reads `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` into public JavaScript. Use the intended public API URL and a browser-safe anonymous/publishable client key, never a service-role credential. After any migration, repeat the Pages and custom-domain checks above.

## Feedback inbox

The preview hostname enables the footer Feedback link. The preview build routes only /api/feedback through Pages Functions, and that endpoint accepts only POSTs. The preview Pages project binds the separate ares-dot-feedback D1 database as ARES_FEEDBACK. Initialize or restore the schema with scripts/preview-feedback-schema.sql. There is no public API to list messages. Review submissions from Cloudflare → Storage & databases → D1 → ares-dot-feedback → Explore Data. The form collects a category and message, not a name, email, or IP address; keep this separate from production ARES data.
