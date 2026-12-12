# ARES preview: release order and next checks

1. Event discovery: keep the homepage's original layout with discoverable Events and ScoutSheet links; preserve event/season deep links and distinguish an unplayed schedule, load errors, and real posted results.
2. Pit scouting: maintain event-local picks, ordering, availability, notes, print and CSV. Keep raw OPR visible beside a season-adjusted, evidence-labeled fit heuristic. See [the chronological pilot](ares-fit-evaluation.md). No win probabilities in the UI.
3. Updates: keep Match Watch and ScoutSheet freshness visible, follow only while active and visible, and distinguish browser checks, official posting, and database ingestion. See [the source notes](ares-update-freshness.md).

The 3D field supports match ledgers and event scoring averages in addition to the spatial parts FIRST actually records. Phase comparisons use one unit and shared scale at a time. A map cannot reveal robot trajectories or every point's location.

## Remaining experiments and gates

- Next up now also opens inside the team’s expanded event card, without changing the event’s followed team. Preserve scheduled local times. Keep improving how the feed distinguishes posted scores, corrections and verified schedule changes.
- Evaluate the scoring prior across more seasons/regions with archived posting-time evidence. Measure ranking with a held-out outcome proxy and test calibration prospectively before ever restoring percentages. Do not substitute final-season data for what was known on event day.
- Official advancement now shows FIRST-published criteria in 2023+ and an optional posted points snapshot in 2025+. Neither is a forecast or an inferred cutoff. Keep points distinct from invitation outcomes. Before predicting advancement, validate seasons, ties, already-advanced/declined entries, destinations, and multiple revisions from the independent FIRST sources.
- Keep browser or device delivery separate from the in-page feed. Do not add closed-tab push or a subscription write until delivery deduplication, replay after reconnect, explicit opt-in, permissions, rate limits, and unsubscribe have been verified.
- Continue comparing official game geometry, data availability and fixture examples for each season. Publish only verified location semantics. Keep schematics visually simple and avoid a simulated route presented as recorded movement.
- Profile the remaining network and JavaScript costs separately. The event load change reduced the initial selected route's FIRST requests from 45 to five; that is a request-count result, not a database or sitewide latency guarantee. Review eager search loads and startup JavaScript before considering production database changes.
- In release checks, group Lighthouse samples by the exact deployed asset set instead of mixing different preview versions. Record cold and warm runs separately; label results as lab measurements, not field Core Web Vitals or Supabase timings.
