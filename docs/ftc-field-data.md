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
