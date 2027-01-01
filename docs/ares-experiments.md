# ARES preview experiments

The preview keeps the original ARES homepage, colors, logo, and navigation style. New tools should fit into existing event, scouting, and match workflows. No production DNS, branch, database, credentials or external notifications are needed for experiments.

## What's worth borrowing

| Reference | Pattern to test in ARES |
| --- | --- |
| [FTCScout](https://github.com/ftc-scout/ftc-scout) | Event previews and scored-piece field snapshots. Its current 3D feature is Power Play-specific, not robot tracking. |
| [FTSee](https://ftsee.app/) | Find a competition by schedule and region. |
| [The Orange Alliance](https://theorangealliance.org/events/2627-CHN-SHQ2) | Stable event home for results, teams, alliances, awards, and streams. |
| [FIRST FTC Events](https://ftc-events.firstinspires.org/2026/CNSHQ2) and [API](https://ftc-events.firstinspires.org/services/API) | Use authoritative results and clearly separate them from estimates. |
| [FIRST field manual](https://ftc-resources.firstinspires.org/ftc/game/manual-09) | Source for an original simplified BIOBUZZ field reference. Link official CAD instead of redistributing it. |
| [Control Scout](https://controlscout.org/faq) and [FTC Secrets](https://secrets.team31000.org/methodology) | Clear freshness, source lineage, confidence, and historical calibration. |
| [PickListFTC](https://www.picklistftc.com/docs) and [ScoutSelect](https://scoutselect.org/) | Usable pick boards, private notes, availability and draft rehearsal. |
| [FTC Bonfire](https://ftc.ignitepathways.org/) and [FTC Team Scouting](https://joshuavucelich.com/software/ftc-team-scouting/) | Relevant follow categories and offline-first notes. |
| [The Blue Alliance](https://www.thebluealliance.com/apidocs/webhooks) (FRC) | Model posted scores, corrections, future matches and schedule changes as distinct updates. |
| [Statbotics](https://github.com/avgupta456/statbotics) and [Citrus Circuits](https://github.com/frc1678/multiplatform-viewer-2026-public) (FRC) | Separate scoring phases and test predictions on held-out events. Give strategists a dedicated view. |

## Follow-on experiments

- **Draft Rewind.** Compare hypothetical alliance drafts with the field frozen as of qualifying match N. Prevent duplicate picks, support undo, and only reveal actual historical picks on demand. Test against Shanghai #2 (`CNSHQ2`), with no access to scores after the cutoff.
- **Confidence by phase.** Add match count and partner diversity to the current ScoutSheet fit ranks. Evaluate resampling or shrinkage chronologically against raw OPR and a season prior. Publish no win-probability claim without out-of-sample calibration.
- **Actual field scoring overlays.** The initial BIOBUZZ reference does not track robots. Investigate whether official scoring data, source terms, and our ingestion support a verified piece/zone snapshot before adding animation. Keep missing distinct from zero.
- **Event follow.** Start with posted results and corrections in an open tab, preserve last good state, and pause automatic requests when hidden or finished. Verify duplicate, out-of-order, correction, and reconnect cases before considering opt-in push.

## Schedule difficulty (SOS)

Event → Team performance reports a retrospective 0–100 score **within that event**. For each team's eligible posted qualifications, average the combined event OPR of its two opponents. This measures opponents, not the team's partner, wins, penalties awarded to opponents, or advancement odds. OPR is the existing event estimate, not a pre-event forecast. Opponent estimates may change as results are posted.

Skip practices, playoffs, duplicate result numbers, and qualifications with incomplete lineups or a disqualification. A match marked as a surrogate appearance in the posted feed does not count towards that team's schedule, but actual opponents who played as surrogates can still count against the teams they faced. Both opponents need finite event OPR and at least three complete posted appearances. A team needs at least three rated matches and coverage of at least 75% of its otherwise eligible appearances; compare only when four or more teams qualify. Rank average opposing alliance OPR (rounded to one decimal) from 0 to 100 with shared midranks for ties; even scores across the field yield 50 for everyone. A dash means insufficient data, not the easiest schedule. ARES computes this from the dashboard's existing reads, with no additional requests or database writes.

## Pre-scout in ScoutSheet

Once FIRST publishes the event roster, ScoutSheet lets users compare current selected-season OPR, filter by name or number, and save alliance candidates with the existing local shortlist and notes. Desktop also shows season Endgame OPR. The board keeps unranked registrants with a dash; it does not derive a roster from other events or substitute a different season. Season ratings are descriptive snapshots, not event OPR, simulated results, or projected fit. The bounded roster-only ratings read shares the existing event outlook cache. Roster, shortlist and scores have independent loading states; no roster release lead time is assumed.

### Destination advancement (pre-event)

The upcoming event's official advancement panel can disclose registered teams explicitly listed by FIRST as advancing to its published destination from another feeder event. The destination must be an exact event code in the selected season's fresh catalog. One user-initiated request to FIRST's documented advancement source endpoint, through the existing public ARES API, supplies the source records. Only explicit non-declined FIRST slots are shown; unpublished, skipped, unknown and current-event records are not counted. The report link opens the official destination advancement page. Absence is not proof of eligibility, and these annotations do not remove teams from ScoutSheet or change any rankings, prior points, or predicted allocations.

### Incoming championship advancement (2026)

Arizona's official championship roster is empty as of Dec 31, but the FIRST incoming report lists 21 positive distinct teams from six feeder events. For upcoming 2026 events explicitly classified as regional championships (FIRST type 4), the existing advancement panel offers a lazy, retryable incoming report when the official roster is verified empty. These are published advancement entries, not registrations, and never become ScoutSheet participants or forecasts. The distinct FIRST Championship (type 6) instead links the combined Championship/Premier allocations, which do not establish event assignments. No extra eager reads; source links go directly to FIRST.

### Followed team and live match schedule

The event's Next match disclosure now derives from the same qualification/playoff rows and refresh cycle as Matches. Opening it creates no duplicate hybrid requests. On event day both update on the existing visible/online minute cadence with backoff and direct FIRST results; a manual refresh uses that same cycle. Future events are checked once, then wake at venue midnight if still open. Retain last good rows after a failed check and distinguish an empty schedule from an unavailable feed. An unposted 0–0 placeholder is not a played match; a credible start or result timestamp is. Actual posted 0–0 finals remain valid. A time correction is only displayed for the same match. Team dashboards' fixed-team disclosure retains its on-demand behavior. No new polling loop, alerts, production writes or estimates.
