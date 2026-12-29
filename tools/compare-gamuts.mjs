// Run from the project root with node --experimental-strip-types tools/compare-gamuts.mjs
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import Color from "colorjs.io";
import { generatePalettes, makeSwatch } from "../src/palette.ts";

const profiles = ["srgb", "p3"];
const chromas = [0.05, 0.15, 0.3];
const count = 11;

// Reproduce the earlier two-stage Color.js mapping as a baseline only.
function baselineColors(target) {
  const color = target.clone();
  if (!color.inGamut("p3")) color.toGamut("p3");
  const p3 = color.toString();
  return { p3, srgb: new Color(p3).to("srgb").toString({ format: "hex" }) };
}

function measure(color, target) {
  const [l, c, h] = color.to("oklch").coords.map(Number);
  const [L, , H] = target.coords;
  return {
    coords: [l, c, h],
    lightnessError: Math.abs(l - L) * 100,
    hueError: c >= 0.04 ? Math.abs(((h - H + 540) % 360) - 180) : null,
    chroma: c,
    distance: color.deltaEOK(target),
  };
}

function compare(swatch, target, profile, baseline) {
  const perceptualCss = baseline[profile];
  const perceptual = new Color(perceptualCss);
  const preservedCss = swatch[profile].background;
  const preserved = new Color(preservedCss);
  assert.ok(preserved.inGamut(profile, { epsilon: 1e-9 }));

  const a = measure(perceptual, target);
  const b = measure(preserved, target);
  const hueIncluded = a.hueError !== null && b.hueError !== null;
  return {
    level: swatch.level,
    perceptualCss,
    preservedCss,
    perceptual: a,
    preserved: b,
    hueIncluded,
    difference: perceptual.deltaEOK(preserved),
    textChanges: swatch[profile].text !== (
      perceptual.contrastWCAG21("white") > perceptual.contrastWCAG21("black")
        ? "#fff" : "#000"
    ),
  };
}

function summarize(rows) {
  const hueRows = rows.filter(r => r.hueIncluded);
  const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
  const metrics = (method) => ({
    lightness: mean(rows.map(r => r[method].lightnessError)),
    hue: mean(hueRows.map(r => r[method].hueError)),
    chroma: mean(rows.map(r => r[method].chroma)),
    distance: mean(rows.map(r => r[method].distance)),
  });
  return {
    n: rows.length,
    hueSamples: hueRows.length,
    perceptual: metrics("perceptual"),
    preserved: metrics("preserved"),
    difference: mean(rows.map(r => r.difference)),
    textChanges: rows.filter(r => r.textChanges).length,
    over002: rows.filter(r => r.difference >= 0.02).length,
  };
}

function study(previousRange) {
  const examples = {};
  const samples = { srgb: [], p3: [] };
  const repeats = { perceptual: 0, preserved: 0 };

  function ramp(hue, chroma, size) {
    const generated = previousRange ? null : generatePalettes({
      hueAngle: hue, chromaValue: chroma, numSwatches: size,
    })[0].swatches;

    return Array.from({ length: size }, (_, i) => {
      const fraction = (size - 1 - i) / (size - 1);
      const L = previousRange ? 0.0025 + fraction * 0.995 : 0.1 + fraction * 0.88;
      const target = new Color("oklch", [L, chroma, hue]);
      const swatch = generated?.[i] ?? makeSwatch(
        Math.round(1000 * i / (size - 1)), L, chroma, hue
      );
      const [l, c, h] = new Color(swatch.p3.background).coords.map(Number);
      assert.ok(Math.abs(l - L) < 1e-10 && h === hue && c <= chroma);
      return { target, swatch, baseline: baselineColors(target) };
    });
  }

  for (let hue = 0; hue < 360; hue++) {
    for (const chroma of chromas) {
      const colors = ramp(hue, chroma, count);
      const key = `${hue}/${chroma}`;
      const show = hue % 15 === 0 || hue === 264;
      if (show) examples[key] = {};
      for (const profile of profiles) {
        const pairs = colors.map(({ target, swatch, baseline }) =>
          compare(swatch, target, profile, baseline)
        );
        samples[profile].push(...pairs);
        if (show) examples[key][profile] = pairs.map(row => ({
          perceptual: { css: row.perceptualCss, coords: row.perceptual.coords },
          preserved: { css: row.preservedCss, coords: row.preserved.coords },
          difference: row.difference,
        }));
      }
    }

    const dense = ramp(hue, 0.15, 41);
    const adjacentRepeat = (value, i, colors) => i > 0 && colors[i - 1] === value;
    if (dense.map(r => r.baseline.srgb).some(adjacentRepeat)) repeats.perceptual++;
    if (dense.map(r => r.swatch.srgb.background).some(adjacentRepeat)) repeats.preserved++;
  }

  const summary = { srgb: summarize(samples.srgb), p3: summarize(samples.p3) };
  console.log(previousRange ? "Previous range" : "Generator range", summary, repeats);
  return { examples, summary, repeats };
}

const report = { generator: study(false), previous: study(true) };
const template = readFileSync(new URL("./gamut-report.html", import.meta.url), "utf8");
writeFileSync("gamut-comparison.html",
  template.replace("/*DATA*/", JSON.stringify(report)));
