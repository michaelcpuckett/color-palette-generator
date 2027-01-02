// Run with npm run evaluate. See docs/palette-audit.md for units and sampling.
import { pathToFileURL } from "node:url";
import Color from "colorjs.io";
import { generatePalettes, parseStartingColor } from "../src/palette.ts";

const chromas = [0.001, 0.025, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.33];
const scales = ["standard", "fine"];
const gamuts = ["srgb", "p3"];
const epsilon = 1e-9;
const hueFloor = 0.04;
const contrastFloor = 4.5;

function brandSamples() {
  const samples = new Set([
    "#8ace00", "#0cff99", "#ffb435", "#2563eb", "#1e3a8a", "#101a29", "#008080", "#aabbcc",
  ]);
  const byte = n => n.toString(16).padStart(2, "0");
  for (let i = 0; i < 256; i++) samples.add("#" + byte(i).repeat(3));
  for (const grid of [[0, 32, 64, 96, 128, 160, 192, 224, 255], [0, 1, 2, 3], [252, 253, 254, 255]]) {
    for (const r of grid) for (const g of grid) for (const b of grid) {
      samples.add("#" + byte(r) + byte(g) + byte(b));
    }
  }
  return samples;
}

export function* inputs() {
  yield { hueAngle: 0, chromaValue: 0 };
  for (let hueAngle = 0; hueAngle < 360; hueAngle++) {
    for (const chromaValue of chromas) yield { hueAngle, chromaValue };
  }
  for (const hex of brandSamples()) {
    const startingColor = parseStartingColor(hex);
    const { hueAngle, chromaValue } = startingColor;
    yield { hueAngle, chromaValue, startingColor };
  }
}

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function variation(steps) {
  const average = mean(steps);
  if (!average) return null;
  return Math.sqrt(mean(steps.map(step => (step - average) ** 2))) / average;
}

// Compare parsed output, including hex quantization and OKLCH serialization.
export function measure(palette, gamut, { hueAngle, chromaValue, startingColor }) {
  const { swatches, startingLevel } = palette;
  const colors = swatches.map(s => new Color(s[gamut].background));
  const coords = colors.map(c => c.to("oklch").coords.map(Number));
  const steps = colors.slice(1).map((color, i) => color.deltaEOK(colors[i]));
  const contrasts = colors.map((c, i) => c.contrastWCAG21(swatches[i][gamut].text));
  const hues = [];
  const bends = [];
  let lightnessErrors = 0;
  const unique = new Set();
  for (const [i, [l, c, h]] of coords.entries()) {
    if (![l, c, contrasts[i]].every(Number.isFinite) || (c >= hueFloor && !Number.isFinite(h))) {
      throw new Error("Invalid color at " + swatches[i].level);
    }
    if (i && l >= coords[i - 1][0]) lightnessErrors++;
    if (c >= hueFloor) hues.push(Math.abs(((h - hueAngle + 540) % 360) - 180));
    if (i && i + 1 < colors.length) bends.push(Math.abs(coords[i - 1][1] - 2 * c + coords[i + 1][1]));
    // Compare rendered coordinates, so e.g. #fff and #ffffff are identical.
    unique.add(colors[i].to(gamut).coords.map(x => Math.round(x / epsilon)).join(","));
  }
  const section = (from, to) =>
    steps.filter((_, i) => swatches[i].level >= from && swatches[i + 1].level <= to);
  const result = {
    swatches: colors.length,
    hueSamples: hues.length,
    lightnessErrors,
    duplicates: colors.length - unique.size,
    gamutErrors: colors.filter(c => !c.inGamut(gamut, { epsilon })).length,
    contrastErrors: contrasts.filter(ratio => ratio < contrastFloor).length,
    minContrast: Math.min(...contrasts),
    minStep: Math.min(...steps),
    spacingCV: variation(steps),
    coreCV: variation(section(100, 900)),
    maxChromaBend: Math.max(...bends),
    maxHueError: hues.length ? Math.max(...hues) : null,
  };
  if (startingColor) {
    const i = swatches.findIndex(s => s.level === startingLevel);
    const source = new Color(startingColor.hex);
    const brand = colors[i];
    const hex = brand.to("srgb").toString({ format: "hex", collapse: false });
    result.brandDelta = brand.deltaEOK(source);
    result.brandErrors = Number(hex !== startingColor.hex || result.brandDelta > epsilon);
    result.anchor = startingLevel;
    // The generator spaces these sections independently. A single interval
    // cannot tell us anything about consistency within a section.
    const sides = [section(100, startingLevel), section(startingLevel, 900)];
    const variations = sides.filter(s => s.length > 1).map(variation).filter(v => v !== null);
    result.sideCV = variations.length ? Math.max(...variations) : null;
  } else {
    const at = level => coords[swatches.findIndex(s => s.level === level)];
    result.midLightness = at(500)[0];
    result.tintImbalance = Math.abs(at(200)[1] - (at(100)[1] + at(300)[1]) / 2);
    result.middleRetention = chromaValue >= hueFloor
      ? mean([400, 500, 600].map(level => at(level)[1])) / chromaValue : null;
  }
  return result;
}

// Diagnose placement separately from exact preservation after anchoring.
function placement({ hueAngle, chromaValue, startingColor }, scale, anchor) {
  const [natural] = generatePalettes({ hueAngle, chromaValue, scale });
  const brand = new Color(startingColor.hex);
  const candidates = natural.swatches.map(s => ({
    level: s.level, distance: new Color(s.p3.background).deltaEOK(brand),
  }));
  const nearest = candidates.reduce((a, b) => a.distance <= b.distance ? a : b);
  const chosen = candidates.find(s => s.level === anchor);
  return {
    nearest: nearest.level,
    placementCost: chosen.distance - nearest.distance,
  };
}

export function* evaluate(samples = inputs()) {
  for (const input of samples) {
    const { startingColor, hueAngle, chromaValue } = input;
    const id = startingColor?.hex ?? `h${hueAngle}/c${chromaValue}`;
    for (const scale of scales) {
      const [palette] = generatePalettes({ ...input, scale });
      const match = startingColor && placement(input, scale, palette.startingLevel);
      for (const gamut of gamuts) {
        const group = [startingColor ? "brand" : "generated", scale, gamut].join("/");
        yield { group, id, ...measure(palette, gamut, input), ...match };
      }
    }
  }
}

function distribution(rows, key, lowerIsWorse = false) {
  const values = rows.filter(row => row[key] != null).sort((a, b) => a[key] - b[key]);
  if (!values.length) return null;
  const at = p => values[Math.ceil(values.length * p) - 1][key];
  const worst = values.at(lowerIsWorse ? 0 : -1);
  return {
    n: values.length, min: values[0][key], p05: at(0.05), median: at(0.5),
    p95: at(0.95), max: at(1), extremeCase: worst.id,
  };
}

export function summarize(rows) {
  const brand = rows[0].anchor !== undefined;
  const sum = key => rows.reduce((total, row) => total + row[key], 0);
  const metrics = ["minContrast", "minStep", "spacingCV", "coreCV", "maxChromaBend", "maxHueError"];
  const checks = ["lightnessErrors", "duplicates", "gamutErrors", "contrastErrors"];
  if (brand) {
    metrics.push("brandDelta", "placementCost", "sideCV");
    checks.push("brandErrors");
  } else {
    metrics.push("midLightness", "tintImbalance", "middleRetention");
  }
  const failures = {};
  for (const key of checks) {
    const affected = rows.filter(r => r[key] > 0);
    failures[key] = { count: sum(key), palettes: affected.length, examples: affected.slice(0, 5).map(r => r.id) };
  }
  const stats = {};
  for (const key of metrics) {
    stats[key] = distribution(rows, key, ["minContrast", "minStep", "middleRetention"].includes(key));
  }
  return {
    palettes: rows.length, swatches: sum("swatches"), hueSamples: sum("hueSamples"),
    ...(brand && { displaced: rows.filter(row => row.placementCost > epsilon).length }),
    failures, stats,
  };
}

export function report(rows) {
  const groups = {};
  for (const row of rows) (groups[row.group] ??= []).push(row);
  return Object.fromEntries(Object.entries(groups).map(([key, group]) => [key, summarize(group)]));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  if (mode && !["--json", "--cases"].includes(mode)) throw new Error("Expected --json or --cases");
  if (mode === "--cases") {
    for (const row of evaluate()) console.log(JSON.stringify(row));
  } else {
    const results = report(evaluate());
    if (mode === "--json") {
      console.log(JSON.stringify(results, null, 2));
    } else {
      for (const [group, result] of Object.entries(results)) {
        console.log(`\n${group}  ${result.palettes} palettes  ${result.swatches} swatches  ${result.hueSamples} hue samples`);
        for (const [key, { count, palettes, examples }] of Object.entries(result.failures)) {
          console.log(key, count, "in", palettes, "palettes", ...examples);
        }
        if (result.displaced !== undefined) console.log("Displaced from closest P3 shade", result.displaced);
        console.table(result.stats);
      }
    }
  }
}
