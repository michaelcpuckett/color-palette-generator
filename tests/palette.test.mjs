import assert from "node:assert/strict";
import test from "node:test";
import Color from "colorjs.io";
import {
  generatePalettes, harmonyOptions, hasCrowdedShades, makeSwatch, paletteCss, paletteDisplayOrder,
  parseStartingColor, previewSwatch, rotatedHue, toggleHarmony,
} from "../src/palette.ts";

const defaults = { hueAngle: 0, chromaValue: 0.15, numSwatches: 11 };
const offsets = {
  analogous: [30, 60, 300, 330],
  complementary: [180],
  split: [150, 210],
  tetradic: [90, 180, 270],
  triadic: [120, 240],
};

test("starting colors accept short or long hex with an optional hash and reject alpha and partial values", () => {
  for (const value of ["abc", " #ABC ", "#aabbCC", "AABBCC"]) {
    assert.equal(parseStartingColor(value).hex, "#aabbcc");
  }
  for (const value of ["", "#", "##fff", "abcde", "#fff8", "#ffffff00", "12345g", "red", "0x123456"]) {
    assert.equal(parseStartingColor(value), undefined);
  }
});

test("every manual shade preserves the brand, harmony lightness and exported CSS", () => {
  const startingColor = parseStartingColor("#8ace00");
  const options = { startingColor, hueAngle: 0, chromaValue: 0, selectedAngles: { complementary: [180] } };
  for (const scale of ["standard", "fine"]) {
    const step = scale === "fine" ? 50 : 100;
    for (let brandShade = step; brandShade < 1000; brandShade += step) {
      const palettes = generatePalettes({ ...options, scale, brandShade });
      const [primary, opposite] = palettes;
      assert.equal(primary.startingLevel, brandShade);
      assert.equal(primary.baseLevel, brandShade);
      assert.equal(opposite.startingLevel, undefined);
      const brand = primary.swatches.find(s => s.level === brandShade);
      assert.equal(brand.srgb.background, startingColor.hex);
      const css = paletteCss(palettes);
      for (const gamut of ["srgb", "p3"]) {
        assert.ok(css.includes("--primary-" + brandShade + ": " + brand[gamut].background + ";"));
      }
      for (const palette of palettes) {
        const swatch = palette.swatches.find(s => s.level === brandShade);
        assert.ok(Math.abs(new Color(swatch.p3.background).coords[0] - startingColor.lightness) < 1e-10);
      }
      if (scale === "standard") {
        const fine = generatePalettes({ ...options, scale: "fine", brandShade });
        for (const [i, palette] of palettes.entries()) {
          assert.deepEqual(fine[i].swatches.filter(s => s.level % 100 === 0), palette.swatches);
        }
      }
    }
  }
});

test("manual shade placement preserves the slider color in both gamuts without a hex", () => {
  const options = { hueAngle: 145, chromaValue: 0.3, lightness: 0.7, selectedAngles: { complementary: [180] } };
  const expected = previewSwatch(options.chromaValue, options.hueAngle, options.lightness);
  assert.equal(new Color(expected.p3.background).inGamut("srgb"), false);
  for (const [scale, brandShade] of [["standard", 800], ["fine", 350]]) {
    const palettes = generatePalettes({ ...options, scale, brandShade });
    const [primary, opposite] = palettes;
    assert.equal(primary.baseLevel, brandShade);
    assert.equal(primary.startingLevel, undefined);
    assert.equal(opposite.baseLevel, undefined);
    const base = primary.swatches.find(s => s.level === brandShade);
    assert.deepEqual(base, { ...expected, level: brandShade });
    const css = paletteCss(palettes);
    for (const gamut of ["srgb", "p3"]) {
      assert.ok(css.includes("--primary-" + brandShade + ": " + expected[gamut].background + ";"));
    }
  }
});

test("compressed manual scales warn and stay ordered even at the limits of sRGB", () => {
  for (const [hex, brandShade, warn] of [
    ["fff", 500, true], ["000", 500, true], ["ff0", 700, true], ["140126", 150, true],
    ["8ace00", 700, true], ["8ace00", 400, false],
  ]) {
    const startingColor = parseStartingColor(hex);
    const [primary] = generatePalettes({ startingColor, brandShade, scale: "fine", hueAngle: 0, chromaValue: 0 });
    assert.equal(hasCrowdedShades(primary.swatches, brandShade), warn, hex);
    for (const gamut of ["srgb", "p3"]) {
      let previous = Infinity;
      for (const swatch of primary.swatches) {
        const color = new Color(swatch[gamut].background);
        const lightness = color.to("oklab").coords[0];
        assert.ok(lightness <= previous + 1e-10);
        assert.ok(color.contrastWCAG21(swatch[gamut].text) >= 4.5);
        previous = lightness;
      }
    }
  }
});

test("the source hex remains exact and harmonies share its lightness at the brand shade", () => {
  const examples = {
    // Expected levels on Standard and Fine respectively.
    "#ffb435": [200, 250], "#2563eb": [500, 500], "#1e3a8a": [700, 650], "#808080": [400, 450],
    "#0cff99": [200, 200], "#ffff00": [100, 100], "#101a29": [900, 850], "#f8f8f8": [100, 50],
    "#040404": [900, 950], "#ffffff": [100, 50], "#000000": [900, 950], "#010101": [900, 950],
    "#00ffff": [100, 150], "#182238": [800, 800],
    "#0000ff": [600, 550], "#ff00ff": [400, 400], "#8ace00": [300, 300],
  };
  for (const [hex, [standard, fine]] of Object.entries(examples)) {
    const startingColor = parseStartingColor(hex);
    const { hueAngle, chromaValue } = startingColor;
    for (const scale of ["standard", "fine"]) {
      const palettes = generatePalettes({
        hueAngle, chromaValue, startingColor, scale, selectedAngles: { complementary: [180] },
      });
      const [primary, opposite] = palettes;
      const level = primary.startingLevel;
      assert.equal(level, scale === "standard" ? standard : fine, hex + " " + scale);
      assert.equal(opposite.startingLevel, undefined);
      const hexes = primary.swatches.map(s => new Color(s.srgb.background).toString({ format: "hex" }));
      assert.equal(new Set(hexes).size, hexes.length, hex + " " + scale);
      const source = primary.swatches.find(s => s.level === level);
      assert.equal(source.srgb.background, hex);
      assert.equal(new Color(source.p3.background).to("srgb").toString({ format: "hex", collapse: false }), hex);
      const css = paletteCss(palettes);
      assert.ok(css.includes(`--primary-${level}: ${hex};`));
      assert.ok(css.includes(`--primary-${level}: ${source.p3.background};`));
      assert.doesNotMatch(css, /NaN|Infinity/);
      const partner = opposite.swatches.find(s => s.level === level);
      assert.equal(new Color(partner.p3.background).coords[0], new Color(source.p3.background).coords[0]);
      for (const palette of palettes) {
        let last = Infinity;
        for (const swatch of palette.swatches) {
          const lightness = new Color(swatch.p3.background).coords[0];
          assert.ok(lightness < last);
          last = lightness;
        }
      }
    }
  }
});

test("brand placement matches the closest natural P3 shade by OKLab distance", () => {
  for (const hex of [
    "#8ace00", "#ffb435", "#ff00ff", "#00ff00", "#0000ff", "#1e3a8a",
    "#f8f8f8", "#f9f9f9", "#030303", "#040404", "#101a29", "#00ffff", "#ffff00",
  ]) {
    const startingColor = parseStartingColor(hex);
    const { hueAngle, chromaValue } = startingColor;
    const brand = new Color(hex);
    for (const scale of ["standard", "fine"]) {
      const options = { hueAngle, chromaValue, scale };
      const [natural] = generatePalettes(options);
      const [anchored] = generatePalettes({ ...options, startingColor });
      const distance = s => brand.deltaE(new Color(s.p3.background), "OK");
      const [closest] = natural.swatches.toSorted((a, b) => distance(a) - distance(b));
      assert.equal(anchored.startingLevel, closest.level, hex + " " + scale);
      assert.equal(anchored.swatches.find(s => s.level === closest.level).srgb.background, hex);
    }
  }
});

test("saturated palettes have even adjacent OKLab distances within each display gamut", () => {
  for (const hueAngle of [0, 30, 90, 145, 155, 210, 264, 330]) {
    const [palette] = generatePalettes({ hueAngle, chromaValue: 0.33 });
    for (const gamut of ["srgb", "p3"]) {
      const colors = palette.swatches.map(s => new Color(s[gamut].background));
      const steps = colors.slice(1).map((color, i) => color.deltaE(colors[i], "OK"));
      assert.ok(Math.max(...steps) - Math.min(...steps) < 0.006, `${hueAngle}° ${gamut}: ${steps}`);
    }
  }
});

test("light tints stay soft and gain chroma evenly from 100 through 300", () => {
  const chromaValue = 0.15;
  for (const hueAngle of [0, 90, 145, 195, 270]) {
    const [palette] = generatePalettes({ hueAngle, chromaValue });
    for (const gamut of ["srgb", "p3"]) {
      const [light, middle, deep] = palette.swatches.slice(0, 3)
        .map(s => new Color(s[gamut].background).to("oklch").coords[1]);
      const context = `${hueAngle}° ${gamut}`;
      assert.ok(light > 0 && light < chromaValue / 4, context);
      assert.ok(light < middle && middle < deep, context);
      assert.ok(Math.abs(middle - (light + deep) / 2) < 0.005, context);
    }
  }
});

test("Fine half steps are perceptual midpoints of the shared pink shades", () => {
  const [palette] = generatePalettes({ hueAngle: 0, chromaValue: 0.33, scale: "fine" });
  for (const gamut of ["srgb", "p3"]) {
    const colors = palette.swatches.map(s => new Color(s[gamut].background));
    for (let i = 2; i < colors.length - 1; i += 2) {
      const before = colors[i].deltaE(colors[i - 1], "OK");
      const after = colors[i].deltaE(colors[i + 1], "OK");
      assert.ok(Math.abs(before - after) < 0.005);
    }
  }
});

test("Fine endpoints continue each side's spacing before redistribution", () => {
  const examples = [
    { hueAngle: 201, chromaValue: 0.33 }, { hueAngle: 109, chromaValue: 0.33 },
    ...["#ffff00", "#0cff99", "#8ace00", "#101a29", "#00ffff"].map(hex => ({
      hueAngle: 0, chromaValue: 0, startingColor: parseStartingColor(hex),
    })),
  ];
  for (const options of examples) {
    const [palette] = generatePalettes({ ...options, scale: "fine" }, "separate");
    for (const gamut of ["srgb", "p3"]) {
      const colors = palette.swatches.map(s => new Color(s[gamut].background));
      const steps = colors.slice(1).map((color, i) => color.deltaEOK(colors[i]));
      const tolerance = gamut === "srgb" ? 0.006 : 0.00001;
      assert.ok(Math.abs(steps[0] - steps[1]) < tolerance);
      assert.ok(Math.abs(steps.at(-1) - steps.at(-2)) < tolerance);
    }
  }
});

test("near-white and near-black brands avoid compressed steps across the old cutoffs", () => {
  for (const hex of ["#f8f8f8", "#f9f9f9", "#030303", "#040404", "#000000", "#ffffff"]) {
    const startingColor = parseStartingColor(hex);
    for (const scale of ["standard", "fine"]) {
      const [palette] = generatePalettes({ hueAngle: 0, chromaValue: 0, startingColor, scale });
      const colors = palette.swatches.map(s => new Color(s.p3.background));
      const steps = colors.slice(1).map((color, i) => color.deltaEOK(colors[i]));
      assert.ok(Math.max(...steps) - Math.min(...steps) < 0.00001, hex + " " + scale);
      if (hex === "#000000" && scale === "fine") {
        assert.equal(palette.swatches.at(-2).srgb.background, "#010101");
      }
    }
  }
});

test("brand green at 200 has similar OKLab spacing on both sides in both scales", () => {
  const startingColor = parseStartingColor("#0CFF99");
  for (const scale of ["standard", "fine"]) {
    const [primary] = generatePalettes({ hueAngle: 156, chromaValue: 0.213, startingColor, scale });
    const swatch = level => primary.swatches.find(s => s.level === level);
    assert.equal(primary.startingLevel, 200);
    assert.equal(swatch(100).srgb.background, "#a1ffc4");
    assert.equal(swatch(200).srgb.background, "#0cff99");
    assert.equal(swatch(300).srgb.background, "#03da81");
    assert.equal(swatch(900).srgb.background, "#0b170f");
    const brand = new Color(startingColor.hex);
    const distance = level => brand.deltaE(new Color(swatch(level).srgb.background), "OK");
    const step = scale === "standard" ? 100 : 50;
    assert.ok(Math.abs(distance(200 - step) - distance(200 + step)) < 0.015);
    assert.match(paletteCss([primary]), /--primary-200: #0cff99;/);
  }
});

test("redistribution preserves shared shades, exact brands, previews and CSS", () => {
  const startingColor = parseStartingColor("#8ace00");
  const options = { startingColor, hueAngle: 0, chromaValue: 0, selectedAngles: { complementary: [180] } };
  const standard = generatePalettes(options);
  const fine = generatePalettes({ ...options, scale: "fine" });
  assert.equal(standard[0].startingLevel, 300);
  assert.equal(fine[0].startingLevel, 300);
  assert.deepEqual(standard[0].swatches.map(s => s.srgb.background), [
    "#d6e4c8", "#b0da82", "#8ace00", "#72ab00", "#5a8901", "#446801", "#2e4900", "#1d2d07", "#0f130a",
  ]);
  const css = paletteCss(standard);
  for (const [i, palette] of standard.entries()) {
    assert.deepEqual(fine[i].swatches.filter(s => s.level % 100 === 0), palette.swatches);
    for (const swatch of palette.swatches) {
      for (const { background, text } of [swatch.srgb, swatch.p3]) {
        const key = "--" + palette.cssIdentifier + "-" + swatch.level;
        assert.ok(css.includes(key + ": " + background + ";"));
        assert.ok(css.includes(key + "-foreground: " + text + ";"));
        assert.ok(new Color(background).contrastWCAG21(text) >= 4.5);
      }
    }
  }
  const preview = previewSwatch(startingColor.chromaValue, rotatedHue(startingColor.hueAngle, 180), startingColor.lightness);
  const opposite = standard[1].swatches.find(s => s.level === 300);
  for (const gamut of ["srgb", "p3"]) assert.deepEqual(opposite[gamut], preview[gamut]);
});

test("the spacing decision includes rounding and is independent for each gamut", () => {
  const startingColor = parseStartingColor("#ffb435");
  const options = { startingColor, hueAngle: 0, chromaValue: 0, scale: "fine" };
  const [original] = generatePalettes(options, "separate");
  const [adjusted] = generatePalettes(options);
  assert.deepEqual(adjusted.swatches.map(s => s.srgb), original.swatches.map(s => s.srgb));
  assert.notDeepEqual(adjusted.swatches.map(s => s.p3), original.swatches.map(s => s.p3));
});

test("a dark brand at 800 keeps more chroma in its 900 neighbor than in the distant 100", () => {
  const startingColor = parseStartingColor("#182238");
  const [primary] = generatePalettes({ hueAngle: 0, chromaValue: 0, startingColor });
  const chroma = level => Number(new Color(primary.swatches.find(s => s.level === level).p3.background).coords[1]);
  assert.equal(primary.startingLevel, 800);
  assert.ok(chroma(900) > chroma(100));
  assert.ok(chroma(900) < chroma(800));
});

test("generated primary and harmony scales taper their chroma toward both ends", () => {
  const palettes = generatePalettes({
    hueAngle: 156, chromaValue: 0.1, scale: "fine", selectedAngles: { complementary: [180] },
  });
  for (const palette of palettes) {
    const chroma = level => Number(new Color(palette.swatches.find(s => s.level === level).p3.background).coords[1]);
    assert.equal(chroma(500), 0.1);
    for (const edge of [0, 1000]) {
      const fromEdge = distance => chroma(Math.abs(edge - distance));
      assert.ok(fromEdge(50) < fromEdge(100));
      assert.ok(fromEdge(100) < fromEdge(200));
      assert.ok(fromEdge(200) < fromEdge(500));
    }
  }
});

test("manual Lightness fixes the base swatch and matches the wheel and CSS across both gamuts", () => {
  for (const scale of ["standard", "fine"]) {
    for (const lightness of [0, 0.001, 0.54, 0.776, 0.999, 1]) {
      const palettes = generatePalettes({
        hueAngle: 130, chromaValue: 0.33, lightness, scale, selectedAngles: { complementary: [180] },
      });
      const css = paletteCss(palettes);
      const level = palettes[0].baseLevel;
      assert.equal(palettes[0].startingLevel, undefined);
      for (const palette of palettes) {
        const base = palette.swatches.find(s => s.level === level);
        const preview = previewSwatch(0.33, rotatedHue(130, palette.angleOffset), lightness);
        assert.ok(Math.abs(new Color(base.p3.background).coords[0] - lightness) < 1e-10);
        for (const gamut of ["srgb", "p3"]) {
          assert.deepEqual(base[gamut], preview[gamut]);
          assert.ok(css.includes(base[gamut].background));
          let last = Infinity;
          for (const swatch of palette.swatches) {
            const l = new Color(swatch[gamut].background).to("oklab").coords[0];
            assert.ok(l < last);
            last = l;
          }
        }
      }
    }
  }
  for (const lightness of [-0.01, 1.01, NaN, Infinity]) {
    assert.throws(() => generatePalettes({ hueAngle: 0, chromaValue: 0, lightness }), RangeError);
  }
});

test("locking keeps every shade and harmony based on the brand hue, chroma and lightness", () => {
  const startingColor = parseStartingColor("#2563EB");
  for (const scale of ["standard", "fine"]) {
    const options = { startingColor, scale, selectedAngles: { complementary: [180] } };
    const original = generatePalettes({ ...options, hueAngle: startingColor.hueAngle, chromaValue: startingColor.chromaValue });
    const edited = { ...options, hueAngle: 83, chromaValue: 0.18, lightness: 0.76 };
    const locked = generatePalettes(edited);
    const free = generatePalettes({ ...edited, startingColor: { ...startingColor, locked: false } });
    assert.equal(locked[0].startingLevel, 500);
    assert.deepEqual(locked, original);
    assert.equal(paletteCss(locked), paletteCss(original));
    assert.notDeepEqual(locked[0], free[0]);
    assert.notDeepEqual(locked[1], free[1]);
  }
});

test("neutral colors and exact opposite hue edits keep a valid locked palette", () => {
  for (const hex of ["#ffffff", "#000000", "#808080", "#2563eb", "#ff00ff"]) {
    const startingColor = parseStartingColor(hex);
    const [primary] = generatePalettes({
      startingColor, scale: "fine", hueAngle: rotatedHue(startingColor.hueAngle, 180),
      chromaValue: startingColor.chromaValue || 0.2,
    });
    assert.equal(primary.swatches.find(s => s.level === primary.startingLevel).srgb.background, hex);
    assert.doesNotMatch(paletteCss([primary]), /NaN|Infinity/);
  }
});

test("Fine adds half steps without changing Standard shades or exporting endpoints", () => {
  const options = { hueAngle: 210, chromaValue: 0.23, selectedAngles: { complementary: [180] } };
  const standard = generatePalettes(options);
  const fine = generatePalettes({ ...options, scale: "fine" });
  for (const [i, palette] of standard.entries()) {
    assert.deepEqual(palette.swatches.map(s => s.level), [100, 200, 300, 400, 500, 600, 700, 800, 900]);
    assert.deepEqual(fine[i].swatches.map(s => s.level), Array.from({ length: 19 }, (_, n) => 50 * (n + 1)));
    assert.deepEqual(fine[i].swatches.filter(s => s.level % 100 === 0), palette.swatches);
    assert.deepEqual(palette.swatches[4], previewSwatch(options.chromaValue, rotatedHue(options.hueAngle, palette.angleOffset)));
  }
  assert.doesNotMatch(paletteCss(standard), /-(?:0|50|150|950|1000):/);
  assert.match(paletteCss(fine), /--complementary-150:/);
  assert.doesNotMatch(paletteCss(fine), /-(?:0|1000):/);
});

test("explicit gamut sample counts span 0 to 1000 with evenly rounded labels", () => {
  for (let numSwatches = 3; numSwatches <= 41; numSwatches++) {
    const [palette] = generatePalettes({ ...defaults, numSwatches });
    const levels = palette.swatches.map(({ level }) => level);
    assert.equal(levels.length, numSwatches);
    assert.equal(levels[0], 0);
    assert.equal(levels.at(-1), 1000);
    for (let i = 1; i < numSwatches; i++) {
      assert.ok(levels[i] > levels[i - 1]);
      assert.ok(Math.abs(levels[i] - (1000 * i) / (numSwatches - 1)) <= 0.5);
    }
    if (numSwatches === 7) {
      assert.deepEqual(levels, [0, 167, 333, 500, 667, 833, 1000]);
    }
  }
});

test("levels run from 98% to 10% lightness with a 54% midpoint", () => {
  const [palette] = generatePalettes({ ...defaults, chromaValue: 0 });
  palette.swatches.forEach(({ p3 }, i) => {
    const [lightness, chroma] = new Color(p3.background).coords;
    assert.ok(Math.abs(lightness - (0.98 - i * 0.088)) < 1e-6);
    assert.equal(Number(chroma), 0);
  });
  const [primary] = generatePalettes(defaults);
  assert.equal(primary.swatches[5].srgb.background, "#b0416b");
  assert.equal(primary.swatches[5].p3.background, "oklch(54% 0.15 0)");
});

test("gamut mapping keeps the requested hue and lightness and only reduces chroma", () => {
  for (const hueAngle of [0, 40, 105, 180, 210, 255, 264, 330]) {
    const [palette] = generatePalettes({
      hueAngle, chromaValue: 0.3, numSwatches: 41,
    });
    const hex = new Set();
    palette.swatches.forEach(({ p3, srgb }, i) => {
      const color = new Color(p3.background);
      const [l, c, h] = color.coords.map(Number);
      assert.ok(Math.abs(l - (0.98 - i * 0.022)) < 1e-10);
      assert.equal(h, hueAngle);
      assert.ok(c > 0 && c <= 0.3);
      assert.ok(color.inGamut("p3", { epsilon: 1e-9 }));
      if (c < 0.3) {
        const more = new Color("oklch", [l, c + 1e-7, h]);
        assert.ok(!more.inGamut("p3", { epsilon: 0 }));
      }
      hex.add(srgb.background);
    });
    assert.equal(hex.size, 41);
  }
});

test("sRGB reduces chroma independently of the Display P3 result", () => {
  const [palette] = generatePalettes({ ...defaults, hueAngle: 105 });
  assert.equal(palette.swatches[0].srgb.background, "#fffcc5");
  const p3 = new Color(palette.swatches[0].p3.background);
  assert.ok(!p3.inGamut("srgb"));
  assert.notEqual(p3.to("srgb").toString({ format: "hex" }), "#fffcc5");
});

test("all 32 harmony combinations produce exactly one palette per angle", () => {
  const types = Object.keys(offsets);
  for (let mask = 0; mask < 2 ** types.length; mask++) {
    const enabledHarmonyTypes = types.filter((_, i) => mask & (1 << i));
    const palettes = generatePalettes({
      ...defaults,
      hueAngle: 330,
      chromaValue: 0.03,
      numSwatches: 3,
      enabledHarmonyTypes,
    });
    const expected = new Set([0, ...enabledHarmonyTypes.flatMap(t => offsets[t])]);
    assert.deepEqual(
      palettes.map(p => p.angleOffset),
      [...expected].sort((a, b) => a - b)
    );
    for (const { angleOffset, swatches } of palettes) {
      const hue = new Color(swatches[1].p3.background).coords[2];
      assert.equal(Number(hue), (330 + angleOffset) % 360);
    }
  }
});

test("each harmony angle can add and remove a single palette independently", () => {
  for (const { type, angle } of harmonyOptions) {
    assert.ok(offsets[type].includes((angle + 360) % 360));
    const selectedAngles = toggleHarmony({}, type, angle);
    const palettes = generatePalettes({ ...defaults, selectedAngles });
    assert.deepEqual(palettes.map(p => p.angleOffset), [0, (angle + 360) % 360]);
    const off = toggleHarmony(selectedAngles, type, angle);
    assert.deepEqual(off[type], []);
    assert.deepEqual(selectedAngles[type], [angle]);
  }
});

test("angle previews and CSS follow selected offsets across slider changes", () => {
  const pair = toggleHarmony(toggleHarmony({}, "analogous", -60), "analogous", 30);
  for (const settings of [
    { ...defaults, hueAngle: 210 },
    { hueAngle: 10, chromaValue: 0.3, numSwatches: 41 },
    { hueAngle: 350, chromaValue: 0.04, numSwatches: 3 },
  ]) {
    const palettes = generatePalettes({ ...settings, selectedAngles: pair });
    assert.deepEqual(palettes.map(p => p.label), ["Primary", "Analogous +30°", "Analogous −60°"]);
    assert.deepEqual(palettes.map(p => p.cssIdentifier), [
      "primary", "analogous-1", "analogous-negative-2",
    ]);
    for (const [index, offset] of [[1, 30], [2, -60]]) {
      const hue = rotatedHue(settings.hueAngle, offset);
      assert.equal(hue, (settings.hueAngle + 360 + offset) % 360);
      const midpoint = palettes[index].swatches.find(s => s.level === 500);
      assert.deepEqual(midpoint, makeSwatch(500, 0.54, settings.chromaValue, hue));
    }
    const css = paletteCss(palettes);
    assert.match(css, /--analogous-1-500:/);
    assert.match(css, /--analogous-negative-2-500-foreground:/);
    assert.doesNotMatch(css, /analogous-2-|analogous-negative-1-/);
  }
  const last = toggleHarmony(pair, "analogous", 30);
  const none = toggleHarmony(last, "analogous", -60);
  assert.deepEqual(generatePalettes({ ...defaults, selectedAngles: none })
    .map(p => p.cssIdentifier), ["primary"]);
});

test("controls, previews and CSS follow signed angles with just one 180° option", () => {
  assert.deepEqual(harmonyOptions.map(option => option.angle),
    [-150, -120, -90, -60, -30, 30, 60, 90, 120, 150, 180]);
  assert.equal(harmonyOptions.at(-1).type, "complementary");

  const selectedAngles = harmonyOptions.reduceRight(
    (selection, { type, angle }) => toggleHarmony(selection, type, angle), {}
  );
  const palettes = generatePalettes({ ...defaults, hueAngle: 210, selectedAngles })
    .sort(paletteDisplayOrder);
  assert.deepEqual(palettes.map(p => p.angleOffset),
    [0, 210, 240, 270, 300, 330, 30, 60, 90, 120, 150, 180]);
  assert.equal(palettes.at(-1).label, "Complementary 180°");
  const css = paletteCss(palettes);
  assert.match(css, /--complementary-500:/);
  assert.doesNotMatch(css, /tetradic-2/);
  assert.ok(css.indexOf("--split-2-0:") < css.indexOf("--split-1-0:"));

  const withoutComplement = toggleHarmony(selectedAngles, "complementary", 180);
  const remaining = generatePalettes({ ...defaults, selectedAngles: withoutComplement });
  assert.ok(!remaining.some(p => p.angleOffset === 180));
});

test("text contrast is evaluated after mapping and rounding in each gamut", () => {
  const palettes = generatePalettes({
    ...defaults,
    hueAngle: 270,
    chromaValue: 0.3,
    numSwatches: 12,
    enabledHarmonyTypes: Object.keys(offsets),
  });
  const swatch = palettes[0].swatches[5];
  assert.equal(swatch.level, 455);
  assert.deepEqual(swatch.srgb, { background: "#4a65ff", text: "#000" });
  assert.equal(swatch.p3.text, "#fff");

  for (const { swatches } of palettes) {
    for (const { srgb, p3 } of swatches) {
      for (const { background, text } of [srgb, p3]) {
        const color = new Color(background);
        const ratio = color.contrastWCAG21(text);
        assert.ok(ratio >= 4.5);
        assert.ok(ratio >= color.contrastWCAG21(text === "#fff" ? "#000" : "#fff"));
      }
    }
  }
});

test("CSS defines white and black once for all harmonies and gamuts", () => {
  for (const scale of ["standard", "fine"]) {
    const css = paletteCss(generatePalettes({
      hueAngle: 210, chromaValue: 0.15, scale, selectedAngles: { complementary: [180] },
    }));
    assert.match(css, /^:root \{\s*--white: #fff;\s*--black: #000;/);
    assert.equal(css.match(/--white:/g).length, 1);
    assert.equal(css.match(/--black:/g).length, 1);
  }
});

test("tiny OKLCH coordinates round-trip as decimals without losing chroma", () => {
  const { p3 } = makeSwatch(50, 0.98, 3.1924e-8, 149);
  assert.equal(p3.background, "oklch(98% 0.000000031924 149)");
  const color = new Color(p3.background);
  assert.equal(Number(color.coords[1]), 3.1924e-8);
  assert.ok(color.contrastWCAG21(p3.text) >= 4.5);
});

test("preview mode fixes the background and matching text to the selected gamut", () => {
  const palettes = generatePalettes({ hueAngle: 270, chromaValue: 0.3, numSwatches: 12 });
  const hex = paletteCss(palettes, "srgb");
  const p3 = paletteCss(palettes, "p3");
  assert.doesNotMatch(hex, /@media|oklch/);
  assert.match(hex, /--primary-455: #4a65ff;/);
  assert.match(hex, /--primary-455-foreground: #000;/);
  assert.doesNotMatch(p3, /@media|#4a65ff/);
  assert.match(p3, /--primary-455: oklch\(/);
  assert.match(p3, /--primary-455-foreground: #fff;/);
});

test("CSS pairs the fallback and wide-gamut text with their backgrounds", () => {
  const css = paletteCss(generatePalettes({
    ...defaults,
    hueAngle: 270,
    chromaValue: 0.3,
    numSwatches: 12,
  }));
  const [fallback, wide] = css.split("@media (color-gamut: p3)");
  assert.match(fallback, /^:root \{[^{}]+\}\s*$/);
  assert.match(fallback, /--primary-455: #4a65ff;/);
  assert.match(fallback, /--primary-455-foreground: #000;/);
  assert.match(wide, /^\s*\{\s*@supports \(color: oklch\(50% 0 0\)\) \{\s*:root \{[^{}]+\}\s*\}\s*\}$/);
  assert.match(wide, /--primary-455: oklch\(/);
  assert.match(wide, /--primary-455-foreground: #fff;/);
});

test("only tetradic exports the quarter turns, including alongside analogous", () => {
  const analogous = generatePalettes({
    ...defaults,
    enabledHarmonyTypes: ["analogous"],
  });
  assert.deepEqual(analogous.map(p => p.cssIdentifier), [
    "primary", "analogous-1", "analogous-2",
    "analogous-negative-2", "analogous-negative-1",
  ]);
  assert.doesNotMatch(paletteCss(analogous), /tetradic|analogous-(negative-)?3/);

  const combined = generatePalettes({
    ...defaults,
    enabledHarmonyTypes: ["analogous", "tetradic"],
  });
  const css = paletteCss(combined);
  assert.doesNotMatch(css, /analogous-(negative-)?3/);
  assert.match(css, /--tetradic-1-500: oklch\(54% [\d.]+ 90\);/);
  assert.match(css, /--tetradic-3-500: oklch\(54% [\d.]+ 270\);/);
});

test("complementary and tetradic share a single 180° palette and CSS aliases", () => {
  const palettes = generatePalettes({
    ...defaults,
    enabledHarmonyTypes: ["complementary", "tetradic"],
  });
  const css = paletteCss(palettes);
  assert.ok(!css.includes("\\"));
  assert.ok(css.includes("--tetradic-2-500: var(--complementary-500);"));
  assert.ok(css.includes("--tetradic-2-500-foreground: var(--complementary-500-foreground);"));
  const tetradic = generatePalettes({ ...defaults, enabledHarmonyTypes: ["tetradic"] });
  assert.deepEqual(tetradic.map(p => p.cssIdentifier), [
    "primary", "tetradic-1", "tetradic-2", "tetradic-3",
  ]);
});

test("invalid inputs cannot create non-finite values or repeated levels", () => {
  for (const input of [
    { numSwatches: 1 }, { numSwatches: 3.5 }, { numSwatches: 1002 },
    { hueAngle: NaN }, { chromaValue: -0.1 }, { chromaValue: Infinity },
  ]) {
    assert.throws(() => generatePalettes({ ...defaults, ...input }), RangeError);
  }
});
