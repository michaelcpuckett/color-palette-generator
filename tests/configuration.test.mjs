import assert from "node:assert/strict";
import test from "node:test";
import { configurationHash, defaults, parseConfiguration, withOptions } from "../src/configuration.ts";
import { generatePalettes, harmonyOptions, paletteCss, toggleHarmony } from "../src/palette.ts";

test("the bare URL restores the defaults and Reset needs no fragment", () => {
  assert.equal(configurationHash(defaults), "");
  for (const hash of ["", "#", "#unrelated", "#angles=&grid=&text="]) {
    assert.deepEqual(parseConfiguration(hash), defaults);
  }
});

test("a bookmark restores the same palettes, CSS and independent views", () => {
  const config = {
    options: {
      hueAngle: 210, chromaValue: 0, numSwatches: 41,
      selectedAngles: { analogous: [-60, 30], complementary: [180] },
    },
    views: {
      0: { level: 0, grid: true, showText: false },
      [-60]: { level: 1000, grid: true, showText: true },
      30: { level: 500, grid: false, showText: true },
      180: { level: 375, grid: false, showText: false },
    },
    theme: "dark",
  };
  const hash = configurationHash(config);
  assert.equal(hash, "#hue=210&chroma=0&swatches=41&angles=-60,30,180&grid=0,-60&text=-60,30&shades=0:0,-60:1000,180:375&theme=dark");
  const restored = parseConfiguration(new URL(hash, "https://example.com/").hash);
  assert.deepEqual(restored, config);
  assert.equal(paletteCss(generatePalettes(restored.options)), paletteCss(generatePalettes(config.options)));
});

test("all combinations of the eleven angles have stable, ordered bookmarks", () => {
  for (let mask = 0; mask < 2 ** harmonyOptions.length; mask++) {
    const enabled = harmonyOptions.filter((_, i) => mask & (1 << i));
    const selectedAngles = enabled.reduceRight((state, { type, angle }) =>
      toggleHarmony(state, type, angle), {});
    const options = { hueAngle: 360, chromaValue: 0.3, numSwatches: 3, selectedAngles };
    const hash = configurationHash({ options, views: {}, theme: "light" });
    const restored = parseConfiguration(hash);
    const expected = enabled.reduce((state, { type, angle }) => toggleHarmony(state, type, angle), {});
    assert.deepEqual(restored.options, { ...options, selectedAngles: expected });
    assert.equal(configurationHash(restored), hash);
  }
});

test("bad values do not break other fields or add unselected palettes", () => {
  const restored = parseConfiguration("#hue=NaN&chroma=0.23&swatches=100000&angles=-30,-30,45,%ZZ&text=30&grid=0&shades=0:1001,-30:-1,45:100&theme=purple");
  assert.deepEqual(restored, {
    options: { ...defaults.options, chromaValue: 0.23, selectedAngles: { analogous: [-30] } },
    views: { 0: { grid: true, level: 500, showText: false } },
  });
  assert.deepEqual(parseConfiguration("#hue=361&chroma=1&swatches=2"), defaults);
});

test("a view follows a hue change but is discarded when its palette is removed", () => {
  const config = parseConfiguration("#angles=-30,30&grid=-30,30&shades=0:250,-30:750");
  const moved = withOptions(config, { ...config.options, hueAngle: 150 });
  assert.deepEqual(moved.views, config.views);
  const selectedAngles = toggleHarmony(moved.options.selectedAngles, "analogous", -30);
  const remaining = withOptions(moved, { ...moved.options, selectedAngles });
  assert.equal(remaining.views[-30], undefined);
  assert.equal(configurationHash(remaining), "#hue=150&angles=30&grid=30&shades=0:250");
});
