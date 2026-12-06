# Field layouts and score visuals

The season key is its starting year, as in the FIRST FTC Events API. FIRST's archive uses the ending year. The field viewer depicts the traditional event setup as a simplified schematic, not exact competition dimensions, a match recording, or robot telemetry. The original geometry is drawn from public descriptions and scene facts; official diagrams, CAD, and marks are not bundled.

| ARES season | Traditional field reference |
| --- | --- |
| 2019 SKYSTONE | [FIRST game manual, field figures](https://www.firstinspires.org/sites/default/files/uploads/resource_library/ftc/2019-2020/skystone-game-manual-part-2.pdf#page=7) |
| 2020 ULTIMATE GOAL | [FIRST traditional game manual](https://www.firstinspires.org/sites/default/files/uploads/resource_library/ftc/2020-2021/ultimate-goal-game-manual-part-2-traditional-events.pdf#page=7) |
| 2021 FREIGHT FRENZY | [FIRST traditional game manual and CAD](https://ftc-resources.firstinspires.org/ftc/archive/2022/game) |
| 2022 POWERPLAY | [FIRST game manual and CAD](https://ftc-resources.firstinspires.org/ftc/archive/2023/game) |
| 2023 CENTERSTAGE | [FIRST game manual and CAD](https://ftc-resources.firstinspires.org/ftc/archive/2024/game) |
| 2024 INTO THE DEEP | [FIRST arena section](https://ftc-resources.firstinspires.org/ftc/archive/2025/game/manual-09) |
| 2025 DECODE | [FIRST field resources](https://ftc-resources.firstinspires.org/ftc/archive/2026/field) |
| 2026 BIOBUZZ | [FIRST arena section](https://ftc-resources.firstinspires.org/ftc/archive/2027/game/manual-09) |

## What scores can say

Use the [official seasonal score schemas](https://ftc-events.firstinspires.org/swagger/v2.0/swagger.json) and validate against real posted matches. A missing score is not a zero. Most seasons expose alliance totals and scoring counts, not exact piece coordinates. No official score schema is robot trajectory data.

POWERPLAY records two posted scoring snapshots: `autoJunctions` and `dcJunctions`. The observer-facing 5×5 grid runs from V5 at upper left to Z1 at lower right. Junction arrays are stacks from bottom to top. Piece ownership is relative to the alliance that supplied the payload; translate to absolute red or blue before display, and never add the same scoring position from both viewpoints. Treat a missing or malformed spatial payload as unavailable, not as an empty board. Franklin Division (`FTCCMP1FRAN`), 2022 qualification 2, is a fixture where both array forms are available from the ARES API. The snapshots do not reveal how or when a robot placed a piece within a phase.

Other datasets may expose ordered scoring contents, such as DECODE classifier slots or BIOBUZZ Flower pieces. Before visualizing positions, confirm the slot orientation in the official schema or scorer materials and a real matched result. Until then, keep the existing score breakdown without adding a second comparison. Do not render traditional layouts as verified remote-event setups. The match view exposes a collapsed junction map only when a valid snapshot exists. The event-level field viewer uses release-matched assets and offers a retry and a FIRST guide if a scene cannot load.

## Match scoring view

Event pages retain the interactive 3D season layout. An expanded match has a separate 3D scoring view for its own posted record. Only validated Power Play junction data is placed at exact coordinates. Other seasons can label known field mechanisms with posted counts or points; these labels are not reconstructed pieces or robot positions. Scoring phases are explicit, and missing detail does not create zero markers. The scorer evidence is passed only to the same-origin, selected-match iframe and never added to a URL.

- Power Play: [Franklin Division qualification 2](https://ftc-events.firstinspires.org/2022/FTCCMP1FRAN/qualifications/2) is the two-snapshot test.
- Decode: [Shanghai #2 qualification 5](https://ftc-events.firstinspires.org/2025/CNSHQ2/qualifications/5) has official mechanism counts. The two nine-slot classifier arrays are distinct from the accumulated artifact totals.
- BioBuzz: [2. Hisar Turnuvası qualification 2](https://ftc-events.firstinspires.org/2026/TREYQ2/qualifications/2) returns nonempty scoring- and blue-wall Flower lists in the ARES feed; these are posted container contents, not a match replay.
- The current ARES archive covers seasons starting in 2019–2026. Do not imply that the viewer covers older FTC seasons or displays match data that was not recorded.

## Event streams

The event Match Watch dialog uses FIRST's event listing. It embeds only a specific HTTPS YouTube video from the exact event's official stream metadata, and only after the viewer chooses to load the player. An event stream may have ended or may show a replay; it is not necessarily a matched video timestamp. Do not derive a seek position from a match's clock time.
