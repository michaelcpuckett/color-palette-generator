import assert from "node:assert/strict";
import test from "node:test";
import { generatePalettes, parseStartingColor } from "../src/palette.ts";
import { experiment, inspect, variants } from "../tools/palette-experiments.mjs";
import { measure } from "../tools/evaluate-palettes.mjs";

function brand(hex, scale) {
  const startingColor = parseStartingColor(hex);
  const { hueAngle, chromaValue } = startingColor;
  const input = { startingColor, hueAngle, chromaValue, scale };
  return { input, palette: generatePalettes(input, "separate")[0] };
}

test("studies preserve the anchor and leave the control untouched", () => {
  for (const hex of ["#8ace00", "#0000ff", "#ffffff", "#000000", "#101a29", "#00ffff"]) {
    for (const scale of ["standard", "fine"]) {
      const { input, palette } = brand(hex, scale);
      const original = structuredClone(palette);
      for (const gamut of ["srgb", "p3"]) {
        const other = gamut === "srgb" ? "p3" : "srgb";
        for (const variant of Object.keys(variants)) {
          const changed = experiment(palette, gamut, input, variant);
          const result = measure(changed, gamut, input);
          for (const field of ["contrastErrors", "brandErrors", "lightnessErrors", "duplicates", "gamutErrors"]) {
            assert.equal(result[field], 0, [hex, scale, gamut, variant, field].join(" "));
          }
          if (variant === "redistribute") assert.deepEqual(changed, generatePalettes(input)[0]);
          else assert.deepEqual(changed.swatches.map(s => s[other]), original.swatches.map(s => s[other]));
        }
      }
      assert.deepEqual(palette, original);
    }
  }
});

test("redistribution avoids the large contrast loss from compressing the long side of a dark gray", () => {
  const { input, palette } = brand("#1e1e1e", "standard");
  const contrast = p => {
    const { colors } = inspect(p, "srgb");
    return colors[0].contrastWCAG21(colors.at(-1));
  };
  const compressed = experiment(palette, "srgb", input, "balance");
  const shared = experiment(palette, "srgb", input, "redistribute");
  assert.ok(contrast(shared) > contrast(compressed) + 5);
  assert.ok(measure(shared, "srgb", input).spacingCV < measure(palette, "srgb", input).spacingCV);
});

test("generated studies lift only tints or smooth interior chroma", () => {
  const input = { hueAngle: 195, chromaValue: 0.175 };
  const [palette] = generatePalettes(input);
  const lifted = experiment(palette, "p3", input, "lift");
  const smoothed = experiment(palette, "p3", input, "smooth");
  assert.deepEqual(lifted.swatches.slice(4), palette.swatches.slice(4));
  assert.ok(inspect(lifted, "p3").span > inspect(palette, "p3").span);
  assert.equal(smoothed.swatches[0], palette.swatches[0]);
  assert.equal(smoothed.swatches.at(-1), palette.swatches.at(-1));
  assert.ok(measure(smoothed, "p3", input).maxChromaBend < measure(palette, "p3", input).maxChromaBend);
});
