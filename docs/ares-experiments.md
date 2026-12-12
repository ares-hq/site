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
