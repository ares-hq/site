# ScoutSheet fit evaluation

ScoutSheet keeps raw event OPR visible. When a season comparison is available, fit uses event ratings regularized toward the season-wide reference at fixed ridge weight 4. This reduces unstable recommendations from small event samples. Match-count labels describe available evidence, not a probability that a recommendation is correct. The simulator displays estimated scores and margin, not win probabilities.

## Chronological DECODE pilot

The pilot evaluated 196 qualification matches from five FIRST events. It used a separate 36-match seed event, [USTXDAQ1](https://ftc-events.firstinspires.org/2025/USTXDAQ1/qualifications), to set a fixed season mean of 35.44 points per team. The holdout events, in chronological event order, were [USTXMTQ](https://ftc-events.firstinspires.org/2025/USTXMTQ/qualifications), [USTXDAQ2](https://ftc-events.firstinspires.org/2025/USTXDAQ2/qualifications), [CNSHQ2](https://ftc-events.firstinspires.org/2025/CNSHQ2/qualifications), [USCALADBQ1](https://ftc-events.firstinspires.org/2025/USCALADBQ1/qualifications), and [USTXFMQ](https://ftc-events.firstinspires.org/2025/USTXFMQ/qualifications).

An alliance contributes one observation at its displayed official final score, with one unit in each of its two teams' columns. Each forecast used only earlier matches at that event, with same-time matches evaluated together. Raw OPR used the minimum-norm least-squares solution, with the seed mean for an unseen team. Mean-centered ridge used the same prior for every team and minimized squared residuals plus `4 × Σ(team rating − seed mean)²`. This is a pre-match final-score evaluation, not proof of individual team contributions or of the complete fit heuristic. Played-start clocks are a proxy for chronological availability; original post publication and correction times were not available in the archives.

| Model | Alliance score MAE ↓ | Margin MAE ↓ | Non-tie accuracy¹ ↑ | Brier ↓ | Calibration error² ↓ |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fixed seed mean | 59.91 | 54.03 | 50.0% | .2500 | .0692 |
| Raw event OPR | 47.49 | 62.17 | 61.3% | .2439 | .1648 |
| Mean-centered ridge, λ = 4 | 42.86 | 47.12 | 66.4% | .2050 | .1132 |

¹ There were 195 non-tied outcomes. A 50/50 call earns half credit rather than favoring the red side. For the offline calibration comparison only, all models used the same logistic transform of predicted red-minus-blue margin, with scale 27.94793 estimated from seed-event margin dispersion, not holdout matches.

² Five equal-width bins, weighted by their sample counts. The constant 50/50 forecast has a lower calibration error but provides no matchup discrimination. The ridge candidate beat raw OPR on this pilot but still was not calibrated well enough to publish probabilities. A geography shift hurt score predictions at Shanghai. Use multiple seasons and regions with an original posting timeline before revisiting probabilities. A team-history prior, compared with an identical adaptive penalty, improved pooled alliance MAE by only 0.16 points; only six held-out matches had prior data for all four teams. It is not enabled.
