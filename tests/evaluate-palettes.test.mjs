import assert from "node:assert/strict";
import test from "node:test";
import { generatePalettes, parseStartingColor } from "../src/palette.ts";
import { evaluate, inputs, measure, report } from "../tools/evaluate-palettes.mjs";

function ramp(backgrounds, text = "#000") {
  return {
    swatches: backgrounds.map((background, i) => ({
      level: (i + 1) * 100, p3: { background, text },
    })),
  };
}

const input = { hueAngle: 0, chromaValue: 0.1 };

test("the baseline includes distinct inputs, all hue degrees and all grays", () => {
  const samples = [...inputs()];
  const brands = samples.filter(s => s.startingColor).map(s => s.startingColor.hex);
  const plain = samples.filter(s => !s.startingColor);
  assert.equal(new Set(brands).size, brands.length);
  assert.equal(new Set(plain.map(s => s.hueAngle)).size, 360);
  assert.equal(plain.filter(s => !s.chromaValue).length, 1);
  for (let i = 0; i < 256; i++) assert.ok(brands.includes("#" + i.toString(16).padStart(2, "0").repeat(3)));
});

test("equal OKLab steps give zero variation and hue wraps at 360 degrees", () => {
  const colors = [80, 70, 60, 50, 40, 30].map(l => `oklch(${l}% 0.1 359)`);
  const m = measure(ramp(colors), "p3", { ...input, hueAngle: 1 });
  assert.ok(m.spacingCV < 1e-10);
  assert.ok(Math.abs(m.minStep - 0.1) < 1e-10);
  assert.equal(m.maxHueError, 2);
  assert.equal(m.maxChromaBend, 0);
  assert.equal(m.lightnessErrors, 0);
  assert.equal(m.duplicates, 0);
});

test("measure counts repeated colors, nondecreasing steps, bad contrast and gamut violations", () => {
  const m = measure(ramp(["#fff", "#ffffff", "#000", "#888", "#000", "oklch(50% 0.6 120)"]), "p3", input);
  assert.equal(m.duplicates, 2);
  assert.equal(m.lightnessErrors, 3);
  assert.equal(m.minStep, 0);
  assert.equal(m.minContrast, 1);
  assert.ok(m.contrastErrors >= 2);
  assert.equal(m.gamutErrors, 1);
  assert.equal(m.hueSamples, 1);
  assert.ok(Math.abs(m.maxChromaBend - 0.6) < 1e-8);
});

test("brand fidelity catches a changed color even if it rounds to the same hex", () => {
  const startingColor = parseStartingColor("#000");
  const palette = ramp(["#fff", "#aaa", "oklch(1% 0 0)"]);
  palette.startingLevel = 300;
  const m = measure(palette, "p3", { ...input, startingColor });
  assert.equal(m.brandErrors, 1);
  assert.ok(Math.abs(m.brandDelta - 0.01) < 1e-10);
  assert.equal(m.maxHueError, null);
});

test("variation separates a change across the brand from unequal steps on either side", () => {
  const palette = ramp([90, 80, 70, 50, 30].map(l => `oklch(${l}% 0 0)`));
  palette.startingLevel = 300;
  const m = measure(palette, "p3", { ...input, startingColor: parseStartingColor("#aaa") });
  assert.ok(Math.abs(m.spacingCV - 1 / 3) < 1e-10);
  assert.ok(m.sideCV < 1e-10);
});

test("reports keep scales and gamuts separate and distinguish placement from fidelity", () => {
  const brands = ["#8ace00", "#f8f8f8"].map(hex => {
    const startingColor = parseStartingColor(hex);
    const { hueAngle, chromaValue } = startingColor;
    return { startingColor, hueAngle, chromaValue };
  });
  const rows = [...evaluate([input, ...brands])];
  const results = report(rows);
  assert.equal(Object.keys(results).length, 8);
  assert.equal(results["generated/standard/srgb"].swatches, 9);
  assert.equal(results["brand/fine/p3"].swatches, 38);
  assert.equal(results["brand/standard/p3"].displaced, 0);
  const displaced = rows.map(r => r.id === "#f8f8f8" ? { ...r, placementCost: 0.088 } : r);
  assert.equal(report(displaced)["brand/standard/p3"].displaced, 1);
  assert.equal(results["brand/standard/p3"].failures.brandErrors.count, 0);
  for (const row of rows.filter(r => r.id === "#8ace00")) {
    assert.equal(row.anchor, 300);
    assert.equal(row.placementCost, 0);
  }
});

test("redistribution never increases exported step variation, including on harmonies", () => {
  for (const hex of ["#8ace00", "#ffb435", "#0cff99", "#00ffff", "#0000ff", "#9d9d9d", "#008080", "#101a29"]) {
    const startingColor = parseStartingColor(hex);
    const { hueAngle, chromaValue } = startingColor;
    for (const scale of ["standard", "fine"]) {
      const options = { startingColor, hueAngle, chromaValue, scale, selectedAngles: { complementary: [180] } };
      const before = generatePalettes(options, "separate");
      const after = generatePalettes(options);
      for (const [i, palette] of after.entries()) {
        const source = i === 0 ? options : { hueAngle: (hueAngle + 180) % 360, chromaValue };
        for (const gamut of ["srgb", "p3"]) {
          const baseline = measure(before[i], gamut, source);
          const result = measure(palette, gamut, source);
          const context = [hex, scale, palette.label, gamut].join(" ");
          assert.ok(result.spacingCV <= baseline.spacingCV + 1e-10, context);
          assert.equal(result.lightnessErrors + result.duplicates + result.gamutErrors + result.contrastErrors, 0, context);
          if (i === 0 && hex === "#8ace00") assert.ok(result.spacingCV < baseline.spacingCV, context);
        }
      }
    }
  }
});
