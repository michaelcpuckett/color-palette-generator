import assert from "node:assert/strict";
import test from "node:test";
import { configurationHash, defaults, defaultView, parseConfiguration, withOptions } from "../src/configuration.ts";
import {
  generatePalettes, harmonyOptions, harmonyPresets, paletteCss, parseStartingColor, presetState, toggleHarmony, togglePreset,
} from "../src/palette.ts";

test("a shared P3 palette with near-zero complementary chroma renders on both scales", () => {
  const hash = "#hex=9c97c4&hue=329&chroma=0.283&lightness=79.9&lock=0&angles=180&theme=dark&gamut=p3";
  const config = parseConfiguration(hash);
  assert.equal(configurationHash(config), hash);
  for (const scale of ["standard", "fine"]) {
    const palettes = generatePalettes({ ...config.options, scale });
    assert.equal(palettes[0].baseLevel, 300);
    assert.equal(palettes[1].angleOffset, 180);
    assert.match(paletteCss(palettes, config.gamut), /--complementary-300: oklch\(79\.9% 0\.283 149\)/);
    assert.doesNotMatch(paletteCss(palettes), /undefined|NaN|\de-\d/);
  }
});

test("Lightness uses percentages in links and selects the base on both scales", () => {
  assert.equal(defaults.options.lightness, 0.54);
  assert.deepEqual(parseConfiguration("#lightness=54"), defaults);
  for (const value of ["", "NaN", "100.1", "-1", "abc"]) {
    assert.deepEqual(parseConfiguration("#lightness=" + value), defaults);
  }
  for (const [lightness, percent, standard, fineLevel] of [[0, "0", 900, 950], [0.776, "77.6", 300, 250], [1, "100", 100, 50]]) {
    const config = withOptions(defaults, { ...defaults.options, lightness });
    assert.equal(configurationHash(config), "#lightness=" + percent);
    const fine = withOptions(config, { ...config.options, scale: "fine" });
    for (const [state, level] of [[config, standard], [fine, fineLevel]]) {
      assert.equal(state.views[0].level, level);
      assert.equal(generatePalettes(state.options)[0].baseLevel, level);
      assert.deepEqual(parseConfiguration(configurationHash(state)), state);
    }
    assert.deepEqual(withOptions(config, defaults.options), defaults);
  }
});

test("unlocking preserves full precision until a Lightness edit moves the base", () => {
  const brand = parseConfiguration("#hex=8ace00");
  assert.deepEqual(parseConfiguration("#hex=8ace00&lock=1&lightness=32.1"), brand);
  assert.deepEqual(withOptions(brand, { ...brand.options, lightness: 0.321 }), brand);
  const unlocked = withOptions(brand, {
    ...brand.options, startingColor: { ...brand.options.startingColor, locked: false },
  });
  assert.equal(unlocked.options.lightness, parseStartingColor("8ace00").lightness);
  assert.deepEqual(generatePalettes(unlocked.options), generatePalettes(brand.options));
  assert.equal(configurationHash(unlocked), "#hex=8ace00&lock=0");
  assert.equal(unlocked.views[0].level, 300);
  const edited = withOptions(unlocked, { ...unlocked.options, lightness: 0.321 });
  assert.deepEqual(edited.views[0], { level: 700, showText: true });
  const hash = configurationHash(edited);
  assert.equal(hash, "#hex=8ace00&lightness=32.1&lock=0");
  assert.deepEqual(parseConfiguration(hash), edited);
  const [palette] = generatePalettes(edited.options);
  const base = palette.swatches.find(s => s.level === palette.startingLevel);
  assert.equal(base.level, 700);
  assert.equal(base.srgb.background, "#243b00");
  const locked = withOptions(edited, { ...edited.options, startingColor: parseStartingColor(base.srgb.background) });
  assert.equal(configurationHash(locked), "#hex=243b00");
  assert.deepEqual(parseConfiguration(configurationHash(locked)), locked);
  const cleared = withOptions(edited, { ...edited.options, startingColor: undefined });
  assert.equal(cleared.options.lightness, 0.54);
  assert.deepEqual(parseConfiguration(configurationHash(cleared)), cleared);
});

test("starting colors select the source shade and preserve display and harmony preferences", () => {
  const original = parseConfiguration("#angles=180&text=180&shades=0:300,180:800&gamut=p3");
  const startingColor = parseStartingColor("abc");
  const { hueAngle, chromaValue } = startingColor;
  const config = withOptions(original, { ...original.options, hueAngle, chromaValue, startingColor });
  assert.deepEqual(config.views[0], { level: 200, showText: false });
  assert.deepEqual(config.views[180], original.views[180]);
  assert.equal(configurationHash(config), "#hex=aabbcc&angles=180&text=180&shades=180:800&gamut=p3");
  assert.deepEqual(parseConfiguration(configurationHash(config)), config);
  const fine = withOptions(config, { ...config.options, scale: "fine" });
  assert.equal(fine.views[0].level, 200);
  const white = parseConfiguration("#hex=fff");
  assert.equal(white.views[0].level, 100);
  assert.equal(withOptions(white, { ...white.options, scale: "fine" }).views[0].level, 50);
  assert.deepEqual(parseConfiguration("#hex=invalid"), defaults);
});

test("brand shade overrides are independent of the lock, inspector and color edits", () => {
  const auto = parseConfiguration("#hex=8ace00&angles=180&shades=0:100,180:800");
  const pinned = withOptions(auto, { ...auto.options, brandShade: 500 });
  assert.deepEqual(pinned.views[0], { level: 500, showText: true });
  assert.deepEqual(pinned.views[180], auto.views[180]);
  assert.equal(pinned.options.startingColor.locked, true);
  assert.equal(configurationHash(pinned), "#hex=8ace00&brandShade=500&angles=180&shades=180:800");
  assert.deepEqual(parseConfiguration(configurationHash(pinned)), pinned);
  const inspected = parseConfiguration("#hex=8ace00&brandShade=500&shades=0:200");
  assert.equal(inspected.views[0].level, 200);
  assert.equal(generatePalettes(inspected.options)[0].startingLevel, 500);
  assert.deepEqual(parseConfiguration(configurationHash(inspected)), inspected);

  const unlocked = withOptions(pinned, {
    ...pinned.options, startingColor: { ...pinned.options.startingColor, locked: false },
  });
  const edited = withOptions(unlocked, { ...unlocked.options, lightness: 0.35 });
  assert.equal(edited.views[0].level, 500);
  assert.equal(generatePalettes(edited.options)[0].startingLevel, 500);
  assert.deepEqual(parseConfiguration(configurationHash(edited)), edited);
  const relocked = withOptions(edited, { ...edited.options, startingColor: parseStartingColor("123456") });
  assert.equal(relocked.options.brandShade, 500);
  assert.equal(generatePalettes(relocked.options)[0].startingLevel, 500);

  const reset = withOptions(pinned, { ...pinned.options, brandShade: undefined });
  assert.equal(reset.views[0].level, 300);
  assert.deepEqual(generatePalettes(reset.options), generatePalettes(auto.options));
  assert.deepEqual(parseConfiguration(configurationHash(reset)), reset);
  const cleared = withOptions(pinned, { ...pinned.options, startingColor: undefined });
  assert.equal(cleared.options.brandShade, undefined);
  assert.doesNotMatch(configurationHash(cleared), /brandShade/);
});

test("a manual slider shade survives edits, scale changes and links without a hex", () => {
  const initial = parseConfiguration("#scale=fine");
  const pinned = withOptions(initial, { ...initial.options, brandShade: 350 });
  const edited = withOptions(pinned, { ...pinned.options, lightness: 0.8 });
  assert.equal(edited.views[0].level, 350);
  assert.equal(configurationHash(edited), "#brandShade=350&lightness=80&scale=fine");
  const standard = withOptions(edited, { ...edited.options, scale: "standard" });
  assert.equal(standard.views[0].level, 400);
  assert.equal(generatePalettes(standard.options)[0].baseLevel, 400);
  const restored = parseConfiguration(configurationHash(standard));
  assert.deepEqual(withOptions(restored, { ...restored.options, scale: "fine" }), edited);

  const inspected = parseConfiguration(configurationHash(standard) + "&shades=0:500");
  assert.equal(inspected.views[0].level, 500);
  assert.equal(generatePalettes(inspected.options)[0].baseLevel, 400);
  assert.deepEqual(parseConfiguration(configurationHash(inspected)), inspected);
  const auto = withOptions(inspected, { ...inspected.options, brandShade: undefined });
  assert.deepEqual(auto, parseConfiguration("#lightness=80"));
});

test("Fine-only brand shades survive Standard and bookmarks, invalid overrides are ignored", () => {
  for (const [level, nearest] of [[50, 100], [350, 400], [950, 900]]) {
    const fine = parseConfiguration("#hex=8ace00&brandShade=" + level + "&scale=fine");
    const standard = withOptions(fine, { ...fine.options, scale: "standard" });
    assert.equal(standard.options.brandShade, level);
    assert.equal(standard.views[0].level, nearest);
    assert.equal(generatePalettes(standard.options)[0].startingLevel, nearest);
    const restored = parseConfiguration(configurationHash(standard));
    assert.deepEqual(restored, standard);
    assert.deepEqual(withOptions(restored, { ...restored.options, scale: "fine" }), fine);
  }
  for (const value of ["", "0", "123", "300.5", "1000", "-100", "auto", "500abc"]) {
    assert.deepEqual(parseConfiguration("#hex=abc&brandShade=" + value), parseConfiguration("#hex=abc"));
    assert.deepEqual(parseConfiguration("#brandShade=" + value), defaults);
  }
  assert.equal(configurationHash(parseConfiguration("#brandShade=500")), "#brandShade=500");
});

test("the brand inspector follows the closest shade through scale changes and shared links", () => {
  for (const [hex, standard, fineLevel] of [
    ["0cff99", 200, 200], ["101a29", 900, 850], ["8ace00", 300, 300], ["ffb435", 200, 250],
    ["f8f8f8", 100, 50], ["040404", 900, 950], ["00ffff", 100, 150],
  ]) {
    const initial = parseConfiguration("#hex=" + hex);
    const fine = withOptions(initial, { ...initial.options, scale: "fine" });
    for (const [config, level] of [[initial, standard], [fine, fineLevel]]) {
      assert.equal(config.views[0].level, level);
      assert.equal(generatePalettes(config.options)[0].startingLevel, level);
      assert.deepEqual(parseConfiguration(configurationHash(config)), config);
    }
    assert.deepEqual(withOptions(fine, initial.options), initial);
  }
});

test("clearing a brand color releases the lock and keeps a slider base", () => {
  for (const lock of ["0", "1"]) {
    const before = parseConfiguration(`#hex=2563eb&lock=${lock}&angles=180&scale=fine&text=180&gamut=srgb`);
    const cleared = withOptions(before, { ...before.options, startingColor: undefined });
    assert.equal(cleared.options.startingColor, undefined);
    assert.equal(cleared.options.hueAngle, 263);
    assert.equal(cleared.options.chromaValue, 0.215);
    assert.deepEqual(cleared.views, before.views);
    const [primary] = generatePalettes(cleared.options);
    assert.equal(primary.startingLevel, undefined);
    assert.equal(primary.baseLevel, cleared.views[0].level);
    const hash = configurationHash(cleared);
    assert.equal(hash, "#hue=263&chroma=0.215&scale=fine&angles=180&text=180&gamut=srgb");
    assert.deepEqual(parseConfiguration(hash), cleared);
  }
});

test("unlocked slider edits and inspecting a different shade survive sharing a hex-based palette", () => {
  const config = parseConfiguration("#hex=1e3a8a&lock=0&shades=0:500");
  assert.equal(config.views[0].level, 500);
  const edited = withOptions(config, { ...config.options, hueAngle: 190, chromaValue: 0.123 });
  const restored = parseConfiguration(configurationHash(edited));
  assert.deepEqual(restored, edited);
  const [primary] = generatePalettes(restored.options);
  const swatch = primary.swatches.find(s => s.level === primary.startingLevel);
  assert.notEqual(swatch.srgb.background, "#1e3a8a");
  assert.equal(primary.startingLevel, 700);
  assert.equal(withOptions(restored, { ...restored.options, scale: "fine" }).views[0].level, 500);
});

test("brand colors lock on entry and keep their lock state when shared, including after edits", () => {
  assert.equal(defaults.options.startingColor, undefined);
  assert.equal(parseStartingColor("2563eb").locked, true);
  const initial = parseConfiguration("#hex=2563eb&angles=180&shades=0:800");
  assert.equal(initial.options.startingColor.locked, true);
  const blocked = withOptions(initial, { ...initial.options, hueAngle: 83, chromaValue: 0.2 });
  assert.deepEqual(blocked, initial);
  assert.deepEqual(parseConfiguration("#hex=2563eb&lock=1&hue=83&chroma=0.2&angles=180&shades=0:800"), initial);
  const unlocked = withOptions(initial, {
    ...initial.options, startingColor: { ...initial.options.startingColor, locked: false },
  });
  const edited = withOptions(unlocked, { ...unlocked.options, hueAngle: 83, chromaValue: 0.2 });
  assert.deepEqual(unlocked.views, initial.views);
  for (const state of [initial, edited, unlocked, parseConfiguration("#hex=2563eb&lock=0")]) {
    const restored = parseConfiguration(configurationHash(state));
    assert.deepEqual(restored, state);
    assert.equal(paletteCss(generatePalettes(restored.options)), paletteCss(generatePalettes(state.options)));
  }
  assert.deepEqual(parseConfiguration("#hex=2563eb&hue=83&chroma=0.2&angles=180&shades=0:800"), edited);
  assert.deepEqual(parseConfiguration("#lock=1"), defaults);
});

test("preset buttons round-trip through wheel angles and can clear the same set", () => {
  const expected = {
    "Analogous (Close)": "-30,30",
    "Analogous (Far)": "-60,60",
    Triadic: "-120,120",
    Tetradic: "-90,90,180",
    "Split complementary": "-150,150",
    Complementary: "180",
  };
  assert.equal(harmonyPresets.length, Object.keys(expected).length);
  for (const preset of harmonyPresets) {
    assert.equal(presetState({}, preset), false);
    const selectedAngles = togglePreset({}, preset);
    const hash = configurationHash({ ...defaults, options: { ...defaults.options, selectedAngles } });
    assert.equal(hash, "#angles=" + expected[preset.label]);
    const restored = parseConfiguration(hash).options.selectedAngles;
    assert.equal(presetState(restored, preset), true);
    const removed = togglePreset(restored, preset);
    assert.equal(generatePalettes({ ...defaults.options, selectedAngles: removed }).length, 1);
  }
});

test("completing a partial preset keeps other angles and their inspector settings", () => {
  const close = harmonyPresets.find(p => p.label === "Analogous (Close)");
  const far = harmonyPresets.find(p => p.label === "Analogous (Far)");
  const config = parseConfiguration("#angles=-60,30,60&shades=30:700,60:400");
  const before = config.options.selectedAngles;
  assert.equal(presetState(before, close), "mixed");
  const both = togglePreset(before, close);
  assert.equal(presetState(both, close), true);
  assert.equal(presetState(both, far), true);
  assert.deepEqual(before.analogous, [-60, 30, 60]);
  assert.equal(both.analogous.length, 4);
  const next = withOptions(config, { ...config.options, selectedAngles: togglePreset(both, close) });
  assert.equal(configurationHash(next), "#angles=-60,60&shades=60:400");
});

test("Tetradic starts at either quarter turn and needs both plus 180° to be complete", () => {
  const square = harmonyPresets.find(p => p.label === "Tetradic");
  const complement = harmonyPresets.find(p => p.label === "Complementary");
  const opposite = togglePreset({}, complement);
  assert.equal(presetState(opposite, complement), true);
  assert.equal(presetState(opposite, square), false);
  const selected = togglePreset(opposite, square);
  assert.equal(presetState(selected, square), true);
  assert.equal(presetState(selected, complement), true);
  for (const angles of ["-90", "90", "-90,90", "-90,180", "90,180"]) {
    const partial = parseConfiguration("#angles=" + angles).options.selectedAngles;
    assert.equal(presetState(partial, square), "mixed", angles);
    const completed = togglePreset(partial, square);
    assert.equal(presetState(completed, square), true);
    assert.equal(completed.tetradic.length, 2);
    assert.deepEqual(completed.complementary, [180]);
  }
});

test("the bare URL restores the defaults and Reset needs no fragment", () => {
  assert.equal(configurationHash(defaults), "");
  for (const hash of ["", "#", "#unrelated", "#angles=&text="]) {
    assert.deepEqual(parseConfiguration(hash), defaults);
  }
});

test("older Grid links keep shade and text selections without saving the layout", () => {
  const hash = "#hex=8ace00&brandShade=350&scale=fine&angles=180&text=180&shades=0:250,180:650&gamut=p3";
  const restored = parseConfiguration(hash + "&grid=0,180");
  assert.deepEqual(restored, parseConfiguration(hash));
  assert.equal(configurationHash(restored), hash);
  assert.deepEqual(parseConfiguration("#grid=0"), defaults);
});

test("text defaults on for every palette and can be switched off independently", () => {
  const config = parseConfiguration("#angles=30&shades=0:600,30:300");
  assert.equal(defaultView.showText, true);
  assert.equal(config.views[0].showText, true);
  assert.equal(config.views[30].showText, true);
  assert.equal(configurationHash(config), "#angles=30&shades=0:600,30:300");
  config.views[0].showText = false;
  assert.equal(configurationHash(config), "#angles=30&text=30&shades=0:600,30:300");
  assert.deepEqual(parseConfiguration(configurationHash(config)), config);
  config.views[30].showText = false;
  assert.equal(configurationHash(config), "#angles=30&text=none&shades=0:600,30:300");
  assert.deepEqual(parseConfiguration(configurationHash(config)), config);
  assert.equal(parseConfiguration("#text=none").views[0].showText, false);
});

test("a preview gamut is optional, linkable and independent of exported CSS", () => {
  const original = parseConfiguration("#angles=180");
  assert.equal(original.gamut, undefined);
  assert.deepEqual(parseConfiguration("#gamut=other"), defaults);
  for (const gamut of ["srgb", "p3"]) {
    const hash = configurationHash({ ...original, gamut });
    assert.equal(hash, "#angles=180&gamut=" + gamut);
    const restored = parseConfiguration(hash);
    assert.deepEqual(restored, { ...original, gamut });
    assert.equal(paletteCss(generatePalettes(restored.options)), paletteCss(generatePalettes(original.options)));
  }
});

test("Standard is the default and old swatch counts map to the nearest scale", () => {
  assert.equal(defaults.options.scale, "standard");
  assert.equal(parseConfiguration("#swatches=11").options.scale, "standard");
  assert.equal(parseConfiguration("#swatches=14").options.scale, "standard");
  assert.equal(parseConfiguration("#swatches=41").options.scale, "fine");
  assert.equal(parseConfiguration("#scale=other").options.scale, "standard");
  const old = parseConfiguration("#swatches=41&angles=-60,180&shades=0:0,-60:1000,180:375");
  assert.equal(configurationHash(old), "#scale=fine&angles=-60,180&shades=0:50,-60:950,180:400");
});

test("switching scales keeps each inspector on an available shade", () => {
  const fine = parseConfiguration("#scale=fine&angles=-60,30,180&text=180&shades=0:50,-60:150,30:700,180:950");
  const standard = withOptions(fine, { ...fine.options, scale: "standard" });
  assert.equal(configurationHash(standard), "#angles=-60,30,180&text=180&shades=0:100,-60:200,30:700,180:900");
  assert.deepEqual(withOptions(standard, fine.options).views, standard.views);
});

test("a bookmark restores the same palettes, CSS and independent views", () => {
  const config = {
    options: {
      hueAngle: 210, chromaValue: 0, lightness: 0.54, scale: "fine",
      selectedAngles: { analogous: [-60, 30], complementary: [180] },
    },
    views: {
      0: { level: 50, showText: false },
      [-60]: { level: 950, showText: true },
      180: { level: 350, showText: false },
    },
    theme: "dark",
  };
  const hash = configurationHash(config);
  assert.equal(hash, "#hue=210&chroma=0&scale=fine&angles=-60,30,180&text=-60,30&shades=0:50,-60:950,180:350&theme=dark");
  const restored = parseConfiguration(new URL(hash, "https://example.com/").hash);
  assert.deepEqual(restored, config);
  assert.equal(paletteCss(generatePalettes(restored.options)), paletteCss(generatePalettes(config.options)));
});

test("all combinations of the eleven angles have stable, ordered bookmarks", () => {
  for (let mask = 0; mask < 2 ** harmonyOptions.length; mask++) {
    const enabled = harmonyOptions.filter((_, i) => mask & (1 << i));
    const selectedAngles = enabled.reduceRight((state, { type, angle }) =>
      toggleHarmony(state, type, angle), {});
    const options = { hueAngle: 360, chromaValue: 0.3, lightness: 0.54, scale: "standard", selectedAngles };
    const hash = configurationHash({ options, views: {}, theme: "light" });
    const restored = parseConfiguration(hash);
    const expected = enabled.reduce((state, { type, angle }) => toggleHarmony(state, type, angle), {});
    assert.deepEqual(restored.options, { ...options, selectedAngles: expected });
    assert.equal(configurationHash(restored), hash);
  }
});

test("bad values do not break other fields or add unselected palettes", () => {
  const restored = parseConfiguration("#hue=NaN&chroma=0.23&swatches=100000&angles=-30,-30,45,%ZZ&text=30&shades=0:1001,-30:-1,45:100&theme=purple");
  assert.deepEqual(restored, {
    options: { ...defaults.options, chromaValue: 0.23, selectedAngles: { analogous: [-30] } },
    views: {},
  });
  assert.deepEqual(parseConfiguration("#hue=361&chroma=1&swatches=2"), defaults);
});

test("a view follows a hue change but is discarded when its palette is removed", () => {
  const config = parseConfiguration("#scale=fine&angles=-30,30&shades=0:250,-30:750,30:650");
  const moved = withOptions(config, { ...config.options, hueAngle: 150 });
  assert.deepEqual(moved.views, config.views);
  const selectedAngles = toggleHarmony(moved.options.selectedAngles, "analogous", -30);
  const remaining = withOptions(moved, { ...moved.options, selectedAngles });
  assert.equal(remaining.views[-30], undefined);
  assert.equal(configurationHash(remaining), "#hue=150&scale=fine&angles=30&shades=0:250,30:650");
});
