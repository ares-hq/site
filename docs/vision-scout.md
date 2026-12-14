# FTC Vision Scout

From Match Watch, choose **Vision Scout**. The workspace uses an FTC clip you have permission to use and decodes it locally. It does not request, scrape, or download broadcasts, and does not upload the selected file. The event identity is just export context. Official scores, rankings, and scouting picks are never changed.

1. Pause on a fixed angle with the whole field visible. Click the four outside floor corners, clockwise from the upper-left one.
2. Enter team numbers if known. Use **Mark robot** to identify up to four robot tracks on that frame. Mark just above where each robot meets the floor.
3. Set the end time and **Track forward**. Stop early or re-mark a lost track on a clearer frame. The map uses normalized field coordinates. Use From/To to inspect a clip interval.
4. Switch between Paths and Heatmap. Optionally record human-observed actions at clip timestamps. Download the JSON or CSV; those are the way to retain your work.

## What is implemented

- A four-corner projective transform, a bounded local appearance matcher, ambiguity checks for overlapping robot candidates, large-frame-change checks, and independent track segments. It does not join across gaps.
- Tracking stops on low-confidence matches. Similar robots, occlusion, reflections, moving cameras, and lens distortion still need a human to review the results.
- The Clip file picker is deliberately distinct from ARES's YouTube replay player. This version does not identify teams from their robot numbers, detect scored pieces or scoring actions, infer results, or process a tournament unattended.
- Inspired by [Team Paradox’s Parallax](https://github.com/Paradox2102/frc-vision-scorer). Its published detector and OCR pipeline is built for FRC. The ARES implementation is independent and does not copy its source or assume FRC models generalize to FTC.

## Next validation gate

Benchmark fixed-angle FTC footage with reuse permission, across events and seasons. Annotate field anchors and robot positions/IDs at a fixed sample rate, with separate clips for crossings, occlusions and camera changes. Report field error, coverage, identity switches, wrong-team time and false action tags on held-out events. Do not use automated action inference for published scouting until it clears those checks. No official data writes are part of the feature.

Focused tests: `node --test scripts/vision-scout.test.mjs`.
