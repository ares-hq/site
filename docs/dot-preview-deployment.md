# ARES preview at dot.ares-bot.com

## Current deployment

- **Cloudflare Pages project:** `ares-dot-preview` (separate from production).
- **Live Pages URL:** <https://ares-dot-preview.pages.dev/>.
- **Custom domain:** <https://dot.ares-bot.com/> is live and served the public ARES team data over HTTPS. The Pages URL remains the fallback.
- **Source:** `dot-preview` in [`ares-hq/site`](https://github.com/ares-hq/site/tree/dot-preview). The Pages project uses **manual Direct Upload**. Git integration was not connected, so pushing to `dot-preview` does not publish a new build by itself.

No apex or existing production DNS records were changed. Keep changes limited to the preview project and its `dot.ares-bot.com` record; do not change the apex, `api`, or `studio`.

## Build, upload, and roll back

From the repository root on `dot-preview`, install dependencies with `npm ci`, run `node --test scripts/preview-headers.test.mjs`, and build with `node scripts/build-dot-preview.mjs` (Node 20.19.4+). The output is `dist`. Upload the folder or a ZIP with `index.html`, `_headers`, and the rest of `dist` at the ZIP root to the **existing `ares-dot-preview` project**. Verify the deployment on `pages.dev` before verifying the custom hostname. Test the homepage, a directly loaded team dashboard and event page, ScoutSheet, and both team and event search. If a deep link fails, inspect the emitted routes and [Pages serving rules](https://developers.cloudflare.com/pages/configuration/serving-pages/) before changing routing.

The build helper adds a [Cloudflare Pages `_headers` file](https://developers.cloudflare.com/pages/configuration/headers/) to `dist` after Expo exports. Check that HTML returns `X-Robots-Tag: noindex, nofollow` and that fingerprinted Expo JavaScript is eligible for a one-year immutable cache. `noindex` is not access control. HTML and other assets keep the host defaults; ordinary production builds should continue using `npx expo export -p web` without preview headers.

For rollback, restore the last verified deployment or re-upload its artifact in **`ares-dot-preview` only**. Do not dispatch the repository's GitHub Pages workflow or run `npm run deploy`: both target the production publishing path, not the Cloudflare preview.

## First-release checks (December 6, 2026)

- Verified live team search, the team dashboard, and shortlist and note persistence on Cloudflare Pages; the custom hostname served live team data and returned HTTPS 200 for the homepage and three deep links. Chromium homepage checks covered 320, 390, 1024, and 1440 px with fixture data.
- Three proxied homepage requests to the custom hostname had a median time to first byte of 1.98 s. This is a small lab baseline, not a page-load, load capacity, or Core Web Vitals claim. The main web JS bundle was 2.91 MB raw and ~771 KB gzipped; Cloudflare served the fingerprinted asset with Brotli and an immutable cache header. Prioritize route-level bundle reduction and measure before/after on the same connection and viewport.
- `npm audit --omit=dev` reported 47 dependency advisories (3 critical, 20 high). The critical packages are inherited through tooling dependencies and the report alone does not establish browser exposure. Separate build-time from browser runtime impact, update supported versions, and rerun smoke tests before any production promotion. Do not use a forced major Expo upgrade without validation.

## Optional future automation

A Direct Upload project cannot switch to Git integration. To automate without replacing the current project, use a supported CI upload with a scoped Cloudflare token stored in the CI secret store and restricted to preview deployments. For Cloudflare's native Git integration, create a **new, separate** Pages project using the following settings. Verify its default hostname before moving only `dot.ares-bot.com`; leave production unchanged.

| Setting | Value |
| --- | --- |
| Source repository | `ares-hq/site` |
| Production branch for this preview project | `dot-preview` |
| Other branch deployments | None |
| Framework preset | None |
| Root directory | Repository root |
| Build command | `node scripts/build-dot-preview.mjs` |
| Build output directory | `dist` |
| Node | Node 20.19.4 or later (CI uses Node 20; set `NODE_VERSION` to a supported patch release if needed) |

Expo reads `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` into public JavaScript. Use the intended public API URL and a browser-safe anonymous/publishable client key, never a service-role credential. After any migration, repeat the Pages and custom-domain checks above.
