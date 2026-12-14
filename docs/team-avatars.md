# Team avatars
ARES displays the current team-submitted image published by FIRST, not a school logo, a search image, or an inferred historical logo. Teams not listed by FIRST remain text-only. The site fetches one same-origin catalog on demand, then uses lazy, no-referrer image requests to the official FIRST Event Portal. Match-number chips do not request logos.

To refresh, run `node scripts/update-team-avatars.mjs 2027` (the FIRST portal year is the FTC season's start year plus one), then `node --test scripts/team-avatars.test.mjs`. On a failed or incomplete source response keep the last good snapshot. The catalog stores IDs only; it does not copy or bundle image files.
