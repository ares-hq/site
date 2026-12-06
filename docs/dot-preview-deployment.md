# ARES preview at dot.ares-bot.com

Use a new Cloudflare Pages project for the preview, not a second custom domain on the production project. In this **new project only**, set:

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

Expo uses `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in public JavaScript. Configure the intended public API URL and its browser-safe anonymous/publishable client key, never a service-role credential. Verify event search as well as team search, since they use different data paths. Do not change existing Cloudflare records for the apex, `api`, or `studio`.

Verify the `pages.dev` deployment first (homepage, a deep-linked team page, a real event page, and ScoutSheet). Then add `dot.ares-bot.com` in the preview project’s **Custom domains** tab and let Pages configure its zone record. Verify HTTPS and the same direct URLs on the custom domain. If a deep link fails, inspect emitted routes and the [Pages SPA fallback rules](https://developers.cloudflare.com/pages/configuration/serving-pages/) before changing routing.

The preview helper adds a [Cloudflare Pages `_headers` file](https://developers.cloudflare.com/pages/configuration/headers/) to `dist` after Expo exports. `X-Robots-Tag: noindex, nofollow` discourages indexing; it is not access control. Browsers may cache fingerprinted Expo JavaScript for one year; HTML and other assets retain the host defaults. Ordinary production builds should keep using `npx expo export -p web`, which does not add preview headers.

Run `node --test scripts/preview-headers.test.mjs` locally. After deploy, inspect response headers for the homepage and a fingerprinted JavaScript file. For rollback, restore the previous deploy **in the preview project**. Do not dispatch the existing GitHub Pages workflow: it targets the repository's production Pages site.
