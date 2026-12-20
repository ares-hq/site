# Foul luck in event Team performance

The Luck column is a retrospective indicator for a team's alliance results in
this event's posted qualifications, not a season ranking input or an estimate
of robot ability. The calculation uses the existing FIRST match result read;
it adds no API calls. SOS stays alongside Luck as separate context. A tough
schedule isn't itself evidence that a match outcome changed.

For each supported qualification compare the sign of the posted Red minus Blue
margin with the sign after subtracting **both** alliances' awarded penalty
points. FIRST's `scoreRedFoul` reports points committed by Red (and therefore
awarded to Blue); `scoreBlueFoul` is the reverse. A loss to tie, tie to win, or
loss to win each counts as one improvement; the changes in the other direction
each count as one worsening. A score movement with no win/tie/loss change does
not count. This is score arithmetic, not a simulation of how the match would
have played out or blame assigned to any individual robot.

Each alliance member gets the same result change for that match, excluding
their own surrogate appearances. Only uniquely numbered, posted qualifications
with all four stations, four distinct teams and no disqualification are in
scope. Missing, negative, non-integer or greater-than-final penalty points are
unknown. Explicit zero is valid; the detailed score endpoint is not used as a
fallback for a missing field. As in SOS, the panel keeps scope to this event,
doesn't alter official standings, and excludes practice and playoffs.

A team needs at least three checked matches and 75% coverage of otherwise
eligible qualifications. An arrow requires more improvements than worsenings
(↑), or vice versa (↓); with missing matches it appears only when the uncovered
matches cannot erase the direction. A dash covers even and insufficient data
(the accessible label distinguishes them). Expand **Foul luck details** to see
helped and hurt counts, qualification numbers and coverage for teams with an
observed outcome change.

Prediction upsets are intentionally unavailable. Ratings recalculated after a
match, including current event OPR and current-season data, can include the
very result being evaluated. An upset feature needs a verifiably frozen
prediction tied to the lineup and posted before the match starts; never
backfill missing predictions with today's data. A season-wide rank annotation
would need an appropriately sourced, precomputed season rollup, not per-visitor
requests for every event.

The optional **Qualification recap** view in Event → Team performance shows the latest FIRST qualification-rank averages and official W–L–T alongside W–L–T with both alliances' awarded foul points subtracted. It requests the event-wide FIRST standings only when opened. Repeat opponents count each time they play; require both opponent ranks per counted match. The same verified posted qualification lineups used for SOS and Luck exclude ambiguous matches, DQs and the team's own surrogate appearances. An asterisk marks a smaller sample than the team’s qualification count; missing scores or ranks never count as zero. This is score arithmetic, not a replay of how the match would have gone.
