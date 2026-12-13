# ARES Site

Web front end for [ARES](https://ares-bot.com): FTC team and event stats, scouting and match watch. Expo + React Native Web.

```bash
npm ci
npx expo start --web   # dev server
npm test               # node --test
```

## Deploy

- **ares-bot.com:** every push to `main` is tested, exported and published to GitHub Pages.
- **Production API worker** (`/api/feedback`, `/api/practice-schedule`, `/api/service-status`): [`workers/`](workers) is deployed by CI when it or [`functions/`](functions) changes.
- **dot.ares-bot.com preview:** Cloudflare Pages project `ares-dot-preview-git` builds `dot-preview` with `node scripts/build-dot-preview.mjs`.

Tests sit next to the code they cover; tests for `public/` and `functions/` live in [`scripts/`](scripts), since those folders are served as-is.
