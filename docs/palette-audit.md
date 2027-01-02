# Palette baseline and design audit

Measured on January 2, 2027 against [the generator](../src/palette.ts) at `da3e4cc` with Node 23.11.0 and Color.js 0.5.2. The [baseline JSON](palette-baseline.json) records the eight groups separately. The evaluator leaves the generator and this snapshot unchanged.

## Default brand spacing

The generator now uses **Redistributed steps** for brand palettes and
their harmonies. It first places the brand at the closest natural shade.
It then scales the lightness and chroma offsets on either side toward the
mean OKLab step distance, keeping the brand and its level fixed. The generator
still uses the original path for palettes created with just hue and chroma.

Two checks distinguish the default from the Phase 4 prototype below.

1. Compare the actual exported colors, including sRGB rounding. Reject a
   candidate if lightness stops decreasing or if the variation of adjacent
   OKLab distances fails to improve. Each gamut makes its own decision.
2. If Standard and Fine choose the same anchor, use the Standard intervals
   for the target and apply the same adjustment to the extra Fine shades.
   Reject it for both if it makes Fine spacing worse. All 484 matching
   anchors in the sample retained identical shared shades in both gamuts.
   An anchor at a Standard endpoint leaves only one side to space.

The following measurements compare the default with separate spacing on
the same 1,103 brands. Counts treat changes no larger than 1e-8 as unchanged.

| Locked brand group | Median variation before → after | P95 variation before → after | More even | Same | Less even |
| --- | ---: | ---: | ---: | ---: | ---: |
| Standard sRGB | 3.46% → 1.31% | 9.92% → 2.66% | 673 | 430 | 0 |
| Standard P3 | 3.02% → <0.001% | 9.60% → 0.50% | 838 | 265 | 0 |
| Fine sRGB | 3.51% → 2.83% | 7.99% → 4.60% | 560 | 543 | 0 |
| Fine P3 | 2.11% → <0.001% | 6.92% → 0.85% | 877 | 226 | 0 |

For `#8ACE00` on Standard sRGB, variation fell from 5.35% to 1.04% and
endpoint contrast rose from 14.07 to 14.13. The green remains at 300.
For `#FFB435` on Fine, the two formats make different decisions. The sRGB
output keeps its original spacing and Display P3 uses redistribution.
The check optimizes overall spacing. Individual intervals can still differ,
and contrast between particular shades can fall. Assigned foregrounds are
recalculated after fitting each adjusted shade to its gamut.

## Phase 4 comparison

Run `npm run lab` and open `tools/palette-lab.html` locally. It includes the
separate-side baseline, the current generator and three alternatives. Choose
a swatch to inspect both versions or use the examples below the charts to
review the largest changes. The generated files stay outside the app.
The figures below record the prototype before the two production checks.

**Redistributing steps produced the best compromise for Standard brand
palettes.** It uses the mean adjacent distance across the whole scale as a
target. On each side it scales the lightness and chroma offsets from the
brand by the target divided by that side’s mean step. It limits expansion
at black and white, keeps chroma nonnegative and fits the resulting colors
to each gamut. Brands at the first or last shade keep their existing scale.

| Locked brand group | Median spacing variation, current → redistributed | P95 variation, current → redistributed | More even | Same | Less even |
| --- | ---: | ---: | ---: | ---: | ---: |
| Standard sRGB | 3.46% → 1.28% | 9.92% → 2.51% | 758 | 275 | 70 |
| Standard P3 | 3.02% → <0.001% | 9.60% → 0.50% | 838 | 265 | 0 |
| Fine sRGB | 3.51% → 2.95% | 7.99% → 4.96% | 566 | 221 | 316 |
| Fine P3 | 2.11% → <0.001% | 6.92% → 0.88% | 881 | 222 | 0 |

For Standard sRGB, median contrast between the endpoints rose from 13.52 to
13.70. It decreased for 419 inputs. For `#8ACE00`, shade 300 stayed exact,
variation fell from 5.35% to 1.04% and endpoint contrast rose from 14.07
to 14.13. Inspect the other variants to see why a single metric can mislead.

| Experiment | Median effect on Standard sRGB | Trade-off |
| --- | --- | --- |
| Balanced steps | Compressing only the side with larger steps reduced brand variation to 1.15%. | Median endpoint contrast fell to 12.84. For `#1E1E1E` it fell from 13.71 to 7.24. |
| Smoother chroma | A 1–2–1 weighted average reduced the largest chroma bend on generated palettes from 0.0409 to 0.0249. | Spacing variation rose from 1.03% to 2.20%. |
| Lighter tints | Moving the lightest shade halfway toward white and tapering the change to 500 raised generated endpoint contrast from 13.42 to 15.86. | Spacing variation rose to 6.78%. |

All 43,576 experimental palette and format combinations passed the applicable
checks. These are transformations of exported primary swatches at a fixed
anchor and hue. The two spacing experiments only run on locked brands.
Independent processing can change shades shared by Standard and Fine.
Before adopting redistribution, examine sRGB rounding on the 316 Fine
regressions and check shared shades and harmony previews together.

## Phase 3 results

The generator now matches brands against every available shade. On Fine, the
algorithm extends the spacing of the adjacent interval to 50 and 950 along the
existing lightness and chroma curves. When a brand occupies either endpoint,
the generator includes that endpoint in the spacing calculation. For pure
black at 950, an equal step would round back to black in sRGB, so 900 uses the
first distinct neutral, `#010101`. P3 retains the calculated step.

The table compares the 95th percentile of adjacent step variation on the
same corpus. Lower percentages indicate more consistent spacing. The middle
column isolates the effect of allowing every shade as a brand match.

| Input | Scale | Format | Original | Placement only | Placement and endpoints |
| --- | --- | --- | ---: | ---: | ---: |
| Generated | Standard | sRGB | 1.58% | 1.58% | 1.58% |
| Generated | Standard | P3 | 0.036% | 0.036% | 0.036% |
| Generated | Fine | sRGB | 5.05% | 5.05% | 2.96% |
| Generated | Fine | P3 | 3.45% | 3.45% | 0.12% |
| Brand | Standard | sRGB | 19.20% | 9.92% | 9.92% |
| Brand | Standard | P3 | 19.60% | 9.60% | 9.60% |
| Brand | Fine | sRGB | 22.61% | 9.08% | 8.00% |
| Brand | Fine | P3 | 22.26% | 8.47% | 6.92% |

All 1,103 locked inputs matched their closest natural P3 shade on each scale.
The smallest Standard sRGB brand step grew from 0.0060 to 0.0666 ΔE.
`#F8F8F8` and `#F9F9F9` both use 100 on Standard and 50 on Fine.
`#8ACE00` still uses 300 on both. Existing links load the current generator,
so the shade numbers and exported CSS for some saved colors can change.

The full 243,264-swatch run had no failures for lightness ordering, distinct
shades, gamut, text contrast or brand fidelity. A separate check covered
512 additional sRGB brands with their +30° and 180° harmonies on both scales
and gamuts (86,016 swatches). It found no failures on those same checks,
with fidelity measured on the primary palette only.

The improvement is uneven. For example, Fine P3 spacing variation for
`#00FF00` went from 13.8% with placement alone to 14.0% after matching the
outer steps to their respective sides. Each side can be evenly spaced while
the two step sizes differ. The chroma curves and the decision to use separate
spacing on either side remain unchanged.

## Original baseline findings

**The original 200–800 brand placement rule limited the available matches.** The generator put 132 of 1,103 brands on Standard (12.0%) and 171 on Fine (15.5%) farther from their closest available natural shade. Each still reproduced the exact input hex. The restriction bought an extra light or dark shade, sometimes at the expense of a useful step.

For example, increasing red, green and blue by one unit each can move the entire scale.

| Locked gray | OKLCH lightness | Standard anchor | First three sRGB swatches | First two P3 step sizes |
| --- | ---: | ---: | --- | --- |
| `#F8F8F8` | 97.91% | 200 | `#FAFAFA` · `#F8F8F8` · `#D4D4D4` | 0.0052 · 0.1099 |
| `#F9F9F9` | 98.21% | 100 | `#F9F9F9` · `#D9D9D9` · `#B9B9B9` | 0.0980 · 0.0980 |

At 200 the second step is about 21 times the first. Crossing the 98% threshold lets the brand occupy 100. The dark end has a similar boundary between `#030303` at 900 and `#040404` at 800.

**The green that prompted this work, `#8ACE00`, already has its closest match at 300 on both scales.** Standard P3 steps above it measure about 0.1138 ΔE and the steps below it measure about 0.1025. Its placement costs zero additional distance.

## Original measurements

The run covered 4,344 inputs, 8,688 generated scales and 243,264 swatches counting both color formats. All 4,412 locked brand checks passed. Every tested scale had strictly decreasing OKLab lightness and distinct shades. No output exceeded its gamut tolerance. The lowest contrast for the assigned black or white text was 4.5828 to 1. These results apply to the sampled colors and foreground choices only.

Spacing variation is the standard deviation of adjacent OKLab distances divided by their mean, expressed here as a percentage. Zero means equal steps. P95 is the value at or below which 95% of the sampled palettes fall.

| Input | Scale | Format | Median variation | P95 variation | P95 within 100–900 | Smallest step |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Generated | Standard | sRGB | 1.03% | 1.58% | 1.58% | 0.08505 |
| Generated | Standard | P3 | <0.001% | 0.036% | 0.036% | 0.08800 |
| Generated | Fine | sRGB | 2.37% | 5.05% | 2.96% | 0.04121 |
| Generated | Fine | P3 | 0.54% | 3.45% | 0.13% | 0.04400 |
| Brand | Standard | sRGB | 4.89% | 19.20% | 19.20% | 0.00597 |
| Brand | Standard | P3 | 4.60% | 19.60% | 19.60% | 0.00522 |
| Brand | Fine | sRGB | 4.50% | 22.61% | 19.31% | 0.00298 |
| Brand | Fine | P3 | 3.88% | 22.26% | 19.60% | 0.00261 |

- **The difference between the two sides of the brand accounts for much of the unevenness.** On Standard P3, P95 variation falls from 19.60% to 0.0015% when measuring each side separately and taking the larger variation. A side with only one interval cannot be scored this way. The full-scale measure retains that interval.
- **The placement rule affects a particular subset.** Standard P3 median variation was 17.80% for the 132 displaced brands and 3.75% for the other 971. Very light and dark colors are more likely to be displaced. This association alone does not establish how much removing the restriction would help.
- **Fine endpoints deserve separate attention.** For generated Fine P3 palettes, excluding 50 and 950 reduces P95 variation from 3.45% to 0.13%. These two swatches sit outside the interval the spacing algorithm refines.
- **Saturated colors often run out of gamut.** Across 360 hues at requested chroma 0.15, median chroma retention at 400–600 was 92.1% in sRGB and 98.9% in P3. At 0.33 the medians were 45.7% and 55.8%. A flat requested chroma does not ensure a flat output.
- **Hue drift is small for the measured colors.** The largest measured sRGB deviation was 2.98° at hue 70°, chroma 0.33. P3 errors stayed below 0.000001°. Low-chroma colors are excluded because hue becomes unstable near gray.

## Audit of generator choices

The following decisions shape the output. Measurements describe their current effects. A single baseline cannot establish optimal values.

| Choice in the code | Why it exists and what the baseline shows | Decision for a future experiment |
| --- | --- | --- |
| Virtual lightness limits 0.98 and 0.10 | Leave room around white and black. Unanchored Standard levels 100 and 900 actually start at 0.892 and 0.188. The same limits trigger the brand placement discontinuities above. | Test the endpoint exceptions separately from the normal range. |
| Midpoint 0.54 | Arithmetic mean of the limits. Spacing moves the actual 500 shade to 51.4–56.5% lightness in generated sRGB. | Keep it derived. Decide whether a fixed middle tone matters before adding a constraint. |
| Closest P3 shade from 200 through 800 | One anchor keeps both exports aligned. The restricted search reserves neighboring shades. Fine adds half steps and 493 brands change labels between scales, including the extreme labels. | Compare with the unrestricted nearest shade and measure the smallest step, duplicates and full-scale variation. Keep exact brand fidelity. |
| Half the remaining lightness near either limit and a 0.05 floor above black | Creates headroom for distinct near-white and near-black shades. No repeats in the corpus. Pure black had the largest Fine P3 within-side variation, 22.67%. | Retain the edge cases as tests. Check whether a minimum useful distance can replace the fixed fractions. |
| Requested full chroma from 400 through 600, extended to the anchor | Preserves a colorful middle and the source. Output depends strongly on hue and gamut. | Compare retention by hue with abrupt chroma changes. Maximizing chroma alone would reward clipping to the gamut boundary. |
| Light tint exponent 1.25 | Softens 100 while giving 200 more color. At requested chroma 0.15, P95 sRGB deviation from even chroma at 200 was 0.00295. At 0.33 it was 0.02775. | Test the curve at moderate and high chroma separately. Decide how pale 100 should be through visual review. |
| Short tint and dark taper with 12% base, quadratic outer falloff and cubic smoothstep | The transition starts up to 100 levels from an edge and spans at least 200 levels. The largest Standard sRGB chroma bend among brands was 0.1723 for saturated blue `#0000FF`. | Inspect chroma peaks and gamut boundaries before tuning. The bend metric also responds to intentional peaks. |
| 100 and 50 level intervals, 100–900 refinement, Fine midpoints | Provide nine or nineteen swatches. Without a brand the shared swatches stay fixed. Fine endpoints bypass the refinement. | Measure endpoint spacing while preserving shared shades. |
| 2.5 level sampling stride and four spacing passes | Numerical accuracy and runtime choices. Standalone Standard P3 variation stayed below 0.101% across the sweep. | Keep until a convergence and timing comparison justifies a change. |
| Zero gamut slack in the search, chroma tolerance 1e-8 and 12-digit OKLCH serialization | Numerical choices. The audit found zero gamut failures with 1e-9 channel tolerance after serialization. The largest locked P3 brand error was below 3e-12 ΔE. | Retain as precision safeguards. Compare any future numerical change against serialized output. |
| Black or white foreground with higher contrast | Evaluates the exported color. All assigned pairs cleared the 4.5 threshold. | Keep as a check independent of spacing. It says nothing about arbitrary swatch pairs. |

The 0–360° and 0–0.33 slider ranges, integer hue and 0.001 chroma increments define the input domain. The upper chroma bound is a UI choice. Palette labels, harmony offsets and the explicit swatch count mode for the older gamut tool are outside this primary-scale audit.

## Run the evaluation

Run from the project root after installing the locked dependencies. Use a Node version supporting the same TypeScript stripping flag as the test suite. The commands measure the current code. The original snapshot used the version of `src/palette.ts` at `da3e4cc`.

```sh
npm run evaluate
npm run --silent evaluate -- --json
npm run --silent evaluate -- --cases
npm test
```

The default command prints tables. The second prints a JSON summary matching the archived fields. The third streams one JSON object per palette and format, with the same measurements plus the input ID. Redirect output to a new file to preserve a run. To reproduce a case, use the hex as a locked brand or enter the hue and chroma in an ID such as `h193/c0.33`. For each brand, the evaluator also generates an unanchored reference using the exact hue and chroma. Reference palettes are excluded from the totals.

### Sampling choices

- 3,241 generated inputs cover every integer hue from 0 through 359 at chroma 0.001, 0.025, 0.05, 0.10, 0.15, 0.20, 0.25, 0.30 and 0.33, plus a single neutral.
- 1,103 locked inputs are the deduplicated union of a 9×9×9 sRGB grid (0, 32, 64, 96, 128, 160, 192, 224, 255), all 256 grays, two 4×4×4 grids near black and white (0–3 and 252–255), and eight project examples listed in [the evaluator](../tools/evaluate-palettes.mjs).
- The corpus deliberately overrepresents edges and neutrals. These are sample frequencies, not estimates of user behavior. Only the primary palette is measured. Harmonies, unlocked brand edits, actual displays and human preferences need separate evaluation.

### Reading the numbers

Each row measures the parsed output from `generatePalettes`. Distances use Euclidean OKLab units on the 0–1 lightness scale. Statistics weight each palette equally, with nearest-rank percentiles. The JSON stores ratios as fractions. The extreme case identifies one input at the minimum for contrast, step size and retention, or at the maximum for other metrics.

| Field | Definition |
| --- | --- |
| `minStep`, `spacingCV`, `coreCV`, `sideCV` | Minimum adjacent distance, population coefficient of variation across all steps, variation from 100–900 and maximum variation on either side of the anchor within 100–900. Omit sides with fewer than two intervals and undefined ratios. |
| `lightnessErrors`, `duplicates` | Number of adjacent lightness ties or increases, and extra copies of the same RGB coordinates anywhere in the palette after rounding each channel to a 1e-9 grid. |
| `maxChromaBend`, `tintImbalance` | Largest absolute change between consecutive chroma increments and absolute deviation of chroma at 200 from the average at 100 and 300. Compare bends within a scale because interval lengths differ. |
| `maxHueError`, `hueSamples` | Largest shortest angular distance from the input hue in degrees and the number of eligible swatches. Use output chroma ≥ 0.04, following the existing gamut tool. Exclude empty samples from percentiles. |
| `minContrast`, `contrastErrors`, `gamutErrors` | Lowest Color.js WCAG 2.1 contrast ratio for assigned text, count below 4.5, and count outside the target gamut with 1e-9 channel tolerance. |
| `brandDelta`, `brandErrors` | Source-to-anchor ΔE and count of anchors with ΔE above 1e-9 or an incorrect six-digit hex after sRGB conversion. |
| `anchor`, `nearest`, `placementCost`, `displaced` | Actual level, closest unrestricted natural P3 level, extra ΔE of the chosen natural candidate before replacement, and count with cost above 1e-9. Both format rows share this P3 comparison. |
| `midLightness`, `middleRetention` | Lightness at 500 and average chroma at 400, 500 and 600 divided by requested chroma for requests ≥ 0.04. Hex rounding can produce a ratio just over one. |

There is no combined quality score. Exactness, ordering, uniqueness, gamut and text contrast are checks. The other metrics describe trade-offs. A preference for equal spacing, a particular tint strength or a certain number of lighter shades still needs a design rationale.
