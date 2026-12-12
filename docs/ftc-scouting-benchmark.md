# FTC scouting benchmark and roadmap

Reviewed December 6, 2026. This is a comparison against ARES before the preview changes, not a list of features already shipped to the preview.

## What ARES already has

[ARES](https://ares-bot.com/) has searchable teams and events, season rankings, individual team dashboards, summaries by scoring phase, and historical match data. The [public site source](https://github.com/ares-hq/site) also has a sortable event dashboard with qualifying and playoff results, up to five overlays on team charts, and ScoutSheet: a live-refreshing partner shortlist with explainable strength/complementarity/recent-form scores, a hide/restore control for taken teams, and a match simulator. The [Discord bot](https://github.com/ares-hq/bot) already handles match predictions and live results. The opportunity is to make those tools easier to find and use during an event, not to build a second recommendation engine.

| Reference | What to borrow, or improve, in ARES |
| --- | --- |
| [FTCScout](https://ftcscout.org/) · [project repository](https://github.com/ftc-scout/ftc-scout) · [maintainer’s feature notes](https://ftcscout.mmathijs.nl/blog) | Before the first match, show registered teams and a season-stat preview. During the event, update results without a reload and distinguish official standings and advancement from provisional estimates. Add filters for specific metrics before pursuing optional field visualizations. |
| [FTSee](https://ftsee.app/) | Make today’s events prominent. Add explicit country and region filters alongside the existing season/date/status controls. Separate current events from archival views and explain when each was refreshed. Consider regional records, EPA, and Worlds tickets after the event workflow works. |
| [The Orange Alliance](https://theorangealliance.org/events/2627-CHN-SHQ2) | Put teams, schedule/results, alliances, awards, and stream links in one event view. Use its Shanghai #2 listing (46 matches, 23 teams, six alliances) as a cross-check against the source, not as data to copy. |
| [PickListFTC](https://www.picklistftc.com/docs) · [ScoutSelect](https://scoutselect.org/) | Give the existing partner shortlist an event-scoped, ordered pick list that survives refresh, supports notes, and can be printed or exported. Add captain/pick-pool views only once the simpler workflow works. |
| [FTC Bonfire](https://ftc.ignitepathways.org/) · [Robolyst](https://robolyst.org/team-management/features/scouting) | Offer event following and opt-in match, schedule, and awards alerts on the web. Later, let pit and match observations complement official stats without making private notes public. |

## Ship in this order

1. **Find the event and start scouting.** Put Events and ScoutSheet where visitors can see them. Link event and season directly into ScoutSheet, handle the pre-match state, and replace false zeros and false “No matches” during loading with explicit states. Keep ARES’s palette and type; favor a compact scoreboard over marketing cards on event days.
2. **Make alliance selection usable in the pit.** Persist picks locally by season and event; support notes, manual ordering, unavailable flags, and print/export. Improve the existing fit score with a season prior for small event samples, a confidence indicator, and plain-language reasons. Backtest chronologically against raw OPR and a simple season baseline before publishing win probabilities; report calibration as well as accuracy.
3. **Make updates dependable.** Show a timestamp and stale/offline state. Poll only visible, active events with backoff and deduplicate concurrent requests. Verify the source and ingest lag separately from browser refresh. Start with in-page event changes; add opt-in browser push for followed events only after duplicate suppression, replay after reconnect, and unsubscribe work. Label provisional advancement separately from official results.

## Release checks

- Exercise home → event → ScoutSheet and team → season → event at 375×812, 834×1112, 1280×800, and 1440×900. Test keyboard focus, no sideways page overflow, reload/share preservation, empty results, pre-event, live, and completed states.
- Record median results of three comparable cold and warm Lighthouse runs for mobile and desktop on production and preview. Track LCP, CLS, interaction behavior, transferred JavaScript, and API request count. Lab benchmarks are not field Core Web Vitals.
- Replay a sequence of published and corrected results. Verify no duplicate alerts, that changes reach a visible event page within two successful refresh cycles once ARES receives them, and that background or completed views do not keep polling.
- The preview must not mutate production data. Keep upstream credentials server-side; rate-limit any new write/subscription endpoints. Preserve attribution to the [FIRST Events API](https://ftc-events.firstinspires.org/services/API).

## Follow-up: make the existing event and match views more useful

- [FTC-Reference's Shanghai #2 Q6](https://ftc-reference.com/events/2026/CNSHQ2/q6) shows per-mechanism totals and four named end-of-match Flower stacks. [The Orange Alliance's Q5](https://theorangealliance.org/matches/2627-CHN-SHQ2-Q005-1) emphasizes phase and mechanism totals. If ARES adds Flower detail, verify order and coordinates against FIRST and a real match first, and distinguish an empty stack from a missing one. No robot replay is implied.
- [The Blue Alliance's webhook types](https://www.thebluealliance.com/apidocs/webhooks) distinguish an upcoming match, a posted result, and a schedule change; [Control Scout](https://controlscout.org/faq) distinguishes open-tab alerts from push. A worthwhile future addition would be a small "Next up" line for a followed team inside Event/Team match results, not a new dashboard.
- [FIRST's advancement points](https://ftc-events.firstinspires.org/2026/USMITEQ/advancementpoints) lists advancement status separately from point rank; [oddbot's match view](https://oddbot.org/2026/match/CNSHQ2/Q-5) keeps the pre-match forecast separate from the actual result. Both are candidates for existing tables and match rows, not new pages.
