# Score consistency preview

Event and team pages show how far **alliance points before opponent fouls** landed from a pre-match estimate. This uses the same verified score feeds already read by those pages. Endgame is included in the target. Practice, playoffs, DQs, incomplete pairings and results without valid start and posting timestamps are not included. No separate DB writes, API calls, or ScoutSheet changes.

For each eligible qualification, the replay fits only on scores posted **strictly before** that match began. Both alliances share that cutoff. The basic model is an additive teammate fit regularized toward the event mean; it is not an individual robot score. An estimate needs eight previously released matches and at least two earlier matches for each team. An alliance range uses the 80th percentile of prior absolute pre-match errors only after 20 earlier qualifying predictions. Team pages report the median absolute miss for that team's alliances separately for each event; three to seven checked qualifications are explicitly marked a small sample. This is retrospective and uses the actual recorded lineups: the feed is a current snapshot, not a versioned record of past corrections.

## Initial validation (BIOBUZZ, December 13, 2026 UTC)

15 selected completed qualifiers were sampled across the US, Canada, China, Australia and the Netherlands. 14 usable events provided 382 chronological alliance predictions (191 matches). CAONTOQ1 did not pass score-feed validation. 120 predictions across 11 events had enough preceding residuals for comparable ranges. This is a small nonrandom evaluation, not a season-wide claim.

| Candidate | Mean absolute miss (points) | 80% interval coverage | Mean interval width | Interval score (lower is better) |
|---|---:|---:|---:|---:|
| Earlier event mean | 24.80 | — | — | — |
| Raw OPR approximation | 22.34 | 90.8% | 99.27 | 111.69 |
| Shrunk OPR, pooled error range | 19.71 | 80.8% | 74.54 | 98.57 |
| Shrunk OPR, team-adaptive error range | 19.71 | 83.3% | 74.34 | 98.52 |
| Shrunk OPR with opponent terms | 20.07 | 80.0% | 73.27 | 100.41 |

The pooled range was chosen for the preview. Team-adaptive intervals barely improved interval score, and including opponent terms made the point predictions worse in this sample. Neither is enabled in the UI. This does not show a team will always score a given number or establish that opponents never matter. No win probabilities or new ranking were introduced.

Reproduce with Node 24: `node scripts/score-variability-backtest.mjs <fixture-directory> 2026`. For each event save the public FIRST match and qualification detail responses as `<EVENT>-matches.json` and `<EVENT>-scores.json`. The cohort was AUTBQ, AUWAQ, AUWAQ2, CAONSUQ, CAONTOQ1, CAONWAQ, CNHAQ2, CNSHQ1, CNSHQ2, NLTHQ, USAZTUQ, USCANOBEQ, USTXSOEDQ, USTXSOMIQ1 and USUTSAQ. Because the upstream feed can be revised, reruns may differ.
