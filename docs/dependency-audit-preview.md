# Preview dependency review, December 7, 2026

On `dot-preview` only, refreshed the lockfile's cross-spawn, shell-quote, and tar versions within their callers' existing compatible ranges. No Expo, React Native, or direct dependency version changed.

The npm audit of the dependency tree with dev packages omitted went from 47 findings (3 critical) to 45 (0 critical, 21 high, 23 moderate, and 1 low). This includes Expo build and development tooling under production dependencies. cross-spawn is used by the Expo command runner, shell-quote by React DevTools, and tar by Expo CLI. None of these three were present in the source lists of the preview's two web JavaScript bundles. A compatible tar update resolves several advisories, but remaining advisories require a supported dependency upgrade. Do not treat the npm count as the count of browser vulnerabilities, or this change as a clean audit.

Verified the clean dependency install, TypeScript check, unit suite, and Cloudflare-style static export. Keep future upgrades isolated to preview and do not force a major Expo upgrade based solely on the audit output.
