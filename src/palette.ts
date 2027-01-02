import Color from "colorjs.io";
import type {
  ColorPair, Gamut, HarmonySelection, HarmonyType, IHarmonyType, ISwatchPalette, Swatch,
} from "./types";

export const shadeSteps = { standard: 100, fine: 50 } as const;
export type ShadeScale = keyof typeof shadeSteps;

export function nearestShade(level: number, scale: ShadeScale) {
  const step = shadeSteps[scale];
  return Math.min(1000 - step, Math.max(step, Math.round(level / step) * step));
}

type PaletteOptions = {
  hueAngle: number;
  chromaValue: number;
  lightness?: number;
  startingColor?: StartingColor;
  brandShade?: number;
  enabledHarmonyTypes?: readonly IHarmonyType[];
  selectedAngles?: HarmonySelection;
} & (
  | { scale?: ShadeScale; numSwatches?: never }
  | { numSwatches: number; scale?: never }
);

type Harmony = {
  type: IHarmonyType;
  id: string;
};

// One palette per offset. A shared angle can have several names in the CSS.
const harmonies: Record<number, Harmony[]> = {
  0: [{ type: "primary", id: "primary" }],
  30: [{ type: "analogous", id: "analogous-1" }],
  60: [{ type: "analogous", id: "analogous-2" }],
  90: [{ type: "tetradic", id: "tetradic-1" }],
  120: [{ type: "triadic", id: "triadic-1" }],
  150: [{ type: "split", id: "split-1" }],
  180: [
    { type: "complementary", id: "complementary" },
    { type: "tetradic", id: "tetradic-2" },
  ],
  210: [{ type: "split", id: "split-2" }],
  240: [{ type: "triadic", id: "triadic-2" }],
  270: [{ type: "tetradic", id: "tetradic-3" }],
  300: [{ type: "analogous", id: "analogous-negative-2" }],
  330: [{ type: "analogous", id: "analogous-negative-1" }],
};

// Use signed offsets for the controls so selections survive a change of base hue.
export function signedOffset(offset: number) {
  return offset > 180 ? offset - 360 : offset;
}

export function formatOffset(angle: number) {
  const sign = angle < 0 ? "−" : angle === 180 ? "" : "+";
  return sign + Math.abs(angle) + "°";
}

const names: Record<HarmonyType, string> = {
  analogous: "Analogous",
  triadic: "Triadic",
  split: "Split complementary",
  tetradic: "Tetradic",
  complementary: "Complementary",
};

// Show only the first role for each angle. Full harmony exports can still use aliases.
export const harmonyOptions = Object.entries(harmonies)
  .flatMap(([offset, roles]) => {
    const { type } = roles[0];
    if (type === "primary") return [];
    return [{ type, label: names[type], angle: signedOffset(Number(offset)) }];
  })
  .sort((a, b) => a.angle - b.angle);

// Keep Primary first, then follow the same signed angles as the controls.
export function paletteDisplayOrder(a: ISwatchPalette, b: ISwatchPalette) {
  if (!a.angleOffset || !b.angleOffset) return a.angleOffset - b.angleOffset;
  return signedOffset(a.angleOffset) - signedOffset(b.angleOffset);
}

export function toggleHarmony(
  selection: HarmonySelection,
  type: HarmonyType,
  angle: number
): HarmonySelection {
  const active = selection[type] ?? [];
  return {
    ...selection,
    [type]: active.includes(angle)
      ? active.filter(offset => offset !== angle)
      : [...active, angle],
  };
}

// Use the wheel's canonical roles so Tetradic and Complementary share one 180° selection.
export const harmonyPresets = [
  { label: "Analogous (Close)", angles: [-30, 30] },
  { label: "Analogous (Far)", angles: [-60, 60] },
  { label: names.triadic, angles: [-120, 120] },
  { label: names.tetradic, angles: [-90, 90, 180] },
  { label: names.split, angles: [-150, 150] },
  { label: names.complementary, angles: [180] },
].map(({ label, angles }) => ({
  label,
  members: harmonyOptions.filter(({ angle }) => angles.includes(angle)),
}));

type HarmonyPreset = (typeof harmonyPresets)[number];

export function presetState(selection: HarmonySelection, { members }: HarmonyPreset) {
  const active = members.filter(({ type, angle }) => selection[type]?.includes(angle));
  if (active.length === members.length) return true;
  // The shared 180° completes Tetradic, but only a quarter turn starts it.
  return active.some(({ type }) => type !== "complementary") ? "mixed" : false;
}

export function togglePreset(selection: HarmonySelection, preset: HarmonyPreset) {
  const remove = presetState(selection, preset) === true;
  let next = selection;
  for (const { type, angle } of preset.members) {
    if (remove || !selection[type]?.includes(angle)) next = toggleHarmony(next, type, angle);
  }
  return next;
}

const white = new Color("#fff");
const black = new Color("#000");
const minLightness = 0.1;
const maxLightness = 0.98;
export const defaultLightness = (minLightness + maxLightness) / 2;

export type StartingColor = {
  hex: string;
  locked: boolean;
  lightness: number;
  hueAngle: number;
  chromaValue: number;
};

export function normalizeHex(input: string): string | undefined {
  const digits = input.trim().replace(/^#/, "").toLowerCase();
  if (!/^(?:[a-f0-9]{3}|[a-f0-9]{6})$/.test(digits)) return;
  return "#" + (digits.length === 3 ? digits.replace(/./g, "$&$&") : digits);
}

export function parseStartingColor(input: string): StartingColor | undefined {
  const hex = normalizeHex(input);
  if (!hex) return;
  const [lightness, chroma, hue] = new Color(hex).to("oklch").coords;
  return {
    hex,
    locked: true,
    lightness: Math.min(lightness, 1),
    hueAngle: Number.isFinite(hue) ? hue : 0,
    chromaValue: Number.isFinite(hue) ? chroma : 0,
  };
}

type BaseColor = Pick<StartingColor, "hueAngle" | "chromaValue" | "lightness">;

function startingLevels(color: BaseColor) {
  // Match the unanchored P3 ramp before rounding so the preview gamut never
  // moves the brand. Include every shade available on the chosen scale.
  const natural = perceptualRamp("p3", color.hueAngle, color.chromaValue);
  // A slider can request more chroma than the display can show. Match the
  // realizable color, especially at 0% and 100% where chroma must be zero.
  const targetChroma = fitChroma(color.lightness, color.chromaValue, color.hueAngle, "p3").coords[1];
  const closest = { standard: 100, fine: 50 };
  let bestStandard = Infinity;
  let bestFine = Infinity;
  for (let level = shadeSteps.fine; level < 1000; level += shadeSteps.fine) {
    const [lightness, chroma] = natural(level).coords;
    // All candidates share the brand hue, so OKLab ΔE reduces to two axes.
    const distance = Math.hypot(lightness - color.lightness, chroma - targetChroma);
    if (distance < bestFine) {
      closest.fine = level;
      bestFine = distance;
    }
    if (level % shadeSteps.standard === 0 && distance < bestStandard) {
      closest.standard = level;
      bestStandard = distance;
    }
  }
  return closest;
}

export function startingLevel(color: BaseColor, scale: ShadeScale) {
  return startingLevels(color)[scale];
}

// Keep a Fine-only choice in the bookmark while Standard shows its nearest shade.
export function resolveBrandShade(shade: number | undefined, scale: ShadeScale) {
  if (shade === undefined || nearestShade(shade, "fine") !== shade) return;
  return nearestShade(shade, scale);
}

// Interpolate each side separately so the source shade keeps its exact lightness.
function anchoredLightness(level: number, anchor: number, lightness: number) {
  if (level === anchor) return lightness;
  // Near either limit, use some of the remaining room toward white or black
  // so the extra shades do not all round to the same hex as the brand.
  const lightEnd = Math.max(maxLightness, (1 + lightness) / 2);
  const darkEnd = Math.min(minLightness, lightness / 2);
  if (level < anchor) return lightness + (lightEnd - lightness) * (anchor - level) / anchor;
  return lightness + (darkEnd - lightness) * (level - anchor) / (1000 - anchor);
}

// Keep the middle shades and the brand at full chroma. Near either end,
// continue the taper beyond the scale to keep the neighboring shades close.
function chromaFactor(level: number, anchor = 500) {
  const firstFull = Math.min(400, anchor);
  const lastFull = Math.max(600, anchor);
  if (level >= firstFull && level <= lastFull) return 1;

  // Across a full tint range, build chroma gradually from zero. This keeps
  // 100 soft and avoids concentrating the increase between 200 and 300.
  if (level < firstFull && firstFull === 400) return (level / firstFull) ** 1.25;

  // Keep the shorter taper for light brands and the falloff toward black.
  const edge = Math.min(level, 1000 - level);
  const span = level < firstFull ? firstFull : 1000 - lastFull;
  const start = Math.min(100, span - 200);
  if (edge < start) return 0.12 * (edge / start) ** 2;
  const t = (edge - start) / (span - start);
  return 0.12 + 0.88 * t * t * (3 - 2 * t);
}

export function rotatedHue(hue: number, offset: number) {
  return (((hue + offset) % 360) + 360) % 360;
}

export function previewSwatch(chroma: number, hue: number, lightness?: number) {
  if (lightness !== undefined) return makeSwatch(500, lightness, chroma, hue);
  return perceptualScale(hue, chroma)(500);
}

function textColor(background: Color): ColorPair["text"] {
  return background.contrastWCAG21(white) > background.contrastWCAG21(black)
    ? "#fff"
    : "#000";
}

// Keep hue and lightness fixed and search only the chroma axis. Zero
// tolerance prevents a second gamut mapping when the result is serialized.
function fitChroma(
  lightness: number,
  chroma: number,
  hue: number,
  gamut: "srgb" | "p3"
): Color {
  const color = new Color("oklch", [lightness, chroma, hue]);
  color.coords[1] = upperBound(chroma, candidate => {
    color.coords[1] = candidate;
    return color.inGamut(gamut, { epsilon: 0 });
  });
  return color;
}

// Largest value in [0, maximum] that stays within the given limit.
function upperBound(maximum: number, fits: (candidate: number) => boolean) {
  if (fits(maximum)) return maximum;
  let low = 0;
  let high = maximum;
  while (high - low > 1e-8) {
    const mid = (low + high) / 2;
    if (fits(mid)) low = mid;
    else high = mid;
  }
  return low;
}

// At fixed hue each linear RGB channel is L³ + aL²C + bLC² + cC³.
// Derive the coefficients from Color.js once per ramp, avoiding thousands
// of full color conversions on every slider movement.
function chromaSampler(hue: number, gamut: Gamut) {
  const rgb = (l: number, c: number) =>
    new Color("oklch", [l, c, hue]).to(gamut + "-linear").coords;
  const plus = rgb(1, 1);
  const minus = rgb(1, -1);
  const cubic = rgb(0, 1);
  const quadratic = plus.map((v, i) => (v + minus[i]) / 2 - 1);
  const linear = plus.map((v, i) => (v - minus[i]) / 2 - cubic[i]);
  return (l: number, requested: number) => upperBound(requested, c => {
    for (let i = 0; i < 3; i++) {
      const channel = l ** 3 + c * (linear[i] * l * l + c * (quadratic[i] * l + c * cubic[i]));
      if (channel < 0 || channel > 1) return false;
    }
    return true;
  });
}

// Both scales use the same path. A brand splits it into two independently
// spaced sections so its exact shade never moves.
function perceptualRamp(gamut: Gamut, hue: number, chroma: number, anchor?: number, lightness = defaultLightness) {
  const lightnessAt = (level: number) => anchoredLightness(level, anchor ?? 500, lightness);
  const chromaAt = (level: number) => chroma * chromaFactor(level, anchor);
  const sample = chromaSampler(hue, gamut);
  const positions = new Map<number, number>();

  function space(from: number, to: number) {
    if (from === to) return;
    const step = (to - from) % 100 === 0 ? 100 : 50;
    const count = (to - from) / step;
    const stride = 2.5;
    let points = Array.from({ length: (to - from) / stride + 1 }, (_, i) => from + i * stride);

    // Sample the full path first, then refine the selected swatches using
    // their direct distances. This compensates for bends at the gamut limit.
    for (let pass = 0; pass < 4; pass++) {
      const distances = new Float64Array(points.length);
      let prevL = lightnessAt(from);
      let prevC = sample(prevL, chromaAt(from));
      for (let i = 1; i < points.length; i++) {
        const l = lightnessAt(points[i]);
        const c = sample(l, chromaAt(points[i]));
        // With hue held constant, OKLab ΔE is exactly hypot(ΔL, ΔC).
        distances[i] = distances[i - 1] + Math.hypot(l - prevL, c - prevC);
        prevL = l;
        prevC = c;
      }

      const total = distances[distances.length - 1];
      // A manually placed white or black can leave a whole side with no range.
      if (total === 0) {
        points = Array.from({ length: count + 1 }, (_, j) => from + j * step);
        break;
      }
      let i = 1;
      points = Array.from({ length: count + 1 }, (_, j) => {
        if (j === 0) return from;
        if (j === count) return to;
        const target = total * j / count;
        while (distances[i] < target) i++;
        const fraction = (target - distances[i - 1]) / (distances[i] - distances[i - 1]);
        return points[i - 1] + fraction * (points[i] - points[i - 1]);
      });
    }
    points.forEach((position, i) => positions.set(from + i * step, position));
  }

  // Include a brand at 50 or 950 in the spacing calculation itself.
  if (anchor === undefined) space(100, 900);
  else if (anchor <= 100) space(anchor, 900);
  else if (anchor >= 900) space(100, anchor);
  else {
    space(100, anchor);
    space(anchor, 900);
  }

  // Extend the nearest interval by one Fine step along the same gamut-fitted
  // path. Only the outer swatch moves, preserving every shared Standard shade.
  function outerPosition(level: number) {
    const edge = level === 50 ? 100 : 900;
    const direction = level - edge;
    const l = lightnessAt(edge);
    const c = sample(l, chromaAt(edge));
    const distance = (position: number) => {
      const nextL = lightnessAt(position);
      return Math.hypot(nextL - l, sample(nextL, chromaAt(position)) - c);
    };
    const neighbor = positions.get(edge - direction);
    const target = neighbor !== undefined
      ? distance(neighbor)
      : distance(positions.get(edge - 2 * direction)!) / 2;
    const steps = upperBound(2, n => distance(edge + direction * n) <= target);
    return edge + direction * steps;
  }

  return (level: number) => {
    const position = positions.get(level);
    if (position !== undefined) {
      const fitted = fitChroma(lightnessAt(position), chromaAt(position), hue, gamut);
      // A Fine step above a near-black base can still round to black in sRGB.
      if (gamut === "srgb" && level === 900 && anchor === 950 && backgroundValue(fitted, gamut) === "#000") {
        return new Color("#010101");
      }
      return fitted;
    }
    if (level === 50 || level === 950) {
      const outer = outerPosition(level);
      return fitChroma(lightnessAt(outer), chromaAt(outer), hue, gamut);
    }

    // Fine inserts OKLab midpoints without shifting the Standard colors.
    const left = positions.get(level - 50);
    const right = positions.get(level + 50);
    if (left === undefined || right === undefined) return fitChroma(lightnessAt(level), chromaAt(level), hue, gamut);
    const l1 = lightnessAt(left);
    const l2 = lightnessAt(right);
    const c1 = sample(l1, chromaAt(left));
    const c2 = sample(l2, chromaAt(right));
    return fitChroma((l1 + l2) / 2, (c1 + c2) / 2, hue, gamut);
  };
}

function perceptualScale(hue: number, chroma: number, anchor?: number, lightness = defaultLightness) {
  const srgb = perceptualRamp("srgb", hue, chroma, anchor, lightness);
  const p3 = perceptualRamp("p3", hue, chroma, anchor, lightness);
  return (level: number) => formatSwatch(level, srgb(level), p3(level));
}

export function makeSwatch(
  level: number,
  lightness: number,
  chroma: number,
  hue: number
): Swatch {
  const p3 = fitChroma(lightness, chroma, hue, "p3");
  const srgb = fitChroma(lightness, chroma, hue, "srgb");
  return formatSwatch(level, srgb, p3);
}

function backgroundValue(color: Color, gamut: Gamut) {
  if (gamut === "srgb") return color.to("srgb").toString({ format: "hex" });
  // Color.js can emit tiny coordinates in scientific notation, but its
  // OKLCH parser only accepts decimal numbers when we measure the result.
  const precision = 12;
  return color.toString({ precision }).replace(/\d+(?:\.\d+)?e-\d+/g,
    value => Number(value).toFixed(precision));
}

function formatSwatch(level: number, srgb: Color, p3: Color): Swatch {
  const oklch = backgroundValue(p3, "p3");
  const hex = backgroundValue(srgb, "srgb");

  // Measure the actual exported colors, including rounding to 8-bit sRGB.
  return {
    level,
    srgb: { background: hex, text: textColor(new Color(hex)) },
    p3: { background: oklch, text: textColor(new Color(oklch)) },
  };
}

function stepDistances(colors: Color[]) {
  return colors.slice(1).map((color, i) => color.deltaEOK(colors[i]));
}

function mean(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function hasCrowdedShades(swatches: Swatch[], anchor: number) {
  const colors = swatches.map(s => new Color(s.srgb.background).to("oklab"));
  // Advisory only. Flag near-duplicates or a side with less than half the
  // normal lightness range for its number of steps.
  if (stepDistances(colors).some(distance => distance < 0.02)) return true;
  const split = swatches.findIndex(s => s.level === anchor);
  const last = colors.length - 1;
  const base = colors[split].coords[0];
  const minimum = (maxLightness - minLightness) * swatches[0].level / 2000;
  return colors[0].coords[0] - base < split * minimum ||
    base - colors[last].coords[0] < (last - split) * minimum;
}

function spacingVariation(steps: number[]) {
  const average = mean(steps);
  return Math.sqrt(mean(steps.map(step => (step - average) ** 2))) / average;
}

// Very compressed manual scales can reverse order after 8-bit rounding.
// Work outward from the brand, nudging only the affected hex values.
function preserveHexOrder(swatches: Swatch[], anchor: number) {
  const center = swatches.findIndex(s => s.level === anchor);
  const base = new Color(swatches[center].srgb.background).to("oklab").coords[0];
  for (const direction of [-1, 1]) {
    let previous = base;
    for (let i = center + direction; i >= 0 && i < swatches.length; i += direction) {
      const swatch = swatches[i];
      const color = new Color(swatch.srgb.background);
      let lightness = color.to("oklab").coords[0];
      if ((lightness - previous) * direction >= 0) {
        const limit = direction < 0 ? 1 : 0;
        while ((lightness - previous) * direction >= 0 && color.coords.some(c => c !== limit)) {
          for (let j = 0; j < 3; j++) {
            color.coords[j] = Math.min(1, Math.max(0, color.coords[j] - direction / 255));
          }
          lightness = color.to("oklab").coords[0];
        }
        swatch.srgb = { background: backgroundValue(color, "srgb"), text: textColor(color) };
      }
      previous = lightness;
    }
  }
}

// Scale both sides about the fixed brand toward one mean OKLab distance.
// Work from the actual output so the decision includes 8-bit rounding.
function redistributeSteps(swatches: Swatch[], anchor: number, hue: number, gamut: Gamut, shared: boolean) {
  const center = swatches.findIndex(s => s.level === anchor);
  const end = swatches.length - 1;
  if (center <= 0 || center === end) return swatches;

  const colors = swatches.map(s => new Color(s[gamut].background));
  const coords = colors.map(c => c.to("oklch").coords);
  // If both scales chose this anchor, use the Standard intervals for the
  // target and apply the same factors to the extra Fine swatches.
  const standard = (_: Color, i: number) => swatches[i].level % shadeSteps.standard === 0;
  const steps = stepDistances(shared ? colors.filter(standard) : colors);
  const split = shared ? anchor / shadeSteps.standard - 1 : center;
  if (split === 0 || split === steps.length) return swatches;
  const target = mean(steps);
  const [baseL, baseC] = coords[center];
  if (coords[0][0] <= baseL || coords[end][0] >= baseL) return swatches;
  // Limit each side as a whole so clipping at white or black cannot collapse
  // several neighboring shades to the same lightness.
  const lighter = Math.min(target / mean(steps.slice(0, split)), (1 - baseL) / (coords[0][0] - baseL));
  const darker = Math.min(target / mean(steps.slice(split)), baseL / (baseL - coords[end][0]));
  const backgrounds = swatches.map((swatch, i) => {
    if (i === center) return swatch[gamut].background;
    const factor = i < center ? lighter : darker;
    const [l, c] = coords[i];
    const lightness = Math.max(0, Math.min(1, baseL + (l - baseL) * factor));
    const chroma = Math.max(0, baseC + (c - baseC) * factor);
    return backgroundValue(fitChroma(lightness, chroma, hue, gamut), gamut);
  });

  const candidate = backgrounds.map(value => new Color(value));
  const lightness = candidate.map(c => c.to("oklab").coords[0]);
  if (lightness.some((l, i) => i > 0 && l >= lightness[i - 1])) return swatches;
  const next = stepDistances(shared ? candidate.filter(standard) : candidate);
  if (spacingVariation(next) >= spacingVariation(steps)) return swatches;
  if (shared && spacingVariation(stepDistances(candidate)) > spacingVariation(stepDistances(colors))) {
    return swatches;
  }

  return swatches.map((swatch, i) => {
    const background = backgrounds[i];
    if (background === swatch[gamut].background) return swatch;
    return { ...swatch, [gamut]: { background, text: textColor(candidate[i]) } };
  });
}

export function generatePalettes({
  hueAngle,
  chromaValue,
  startingColor,
  brandShade,
  lightness = startingColor?.lightness,
  scale = "standard",
  numSwatches,
  enabledHarmonyTypes = [],
  selectedAngles = {},
}: PaletteOptions, spacing: "redistributed" | "separate" = "redistributed"): ISwatchPalette[] {
  // A locked brand determines the entire scale and every harmony.
  if (startingColor?.locked) {
    hueAngle = startingColor.hueAngle;
    chromaValue = startingColor.chromaValue;
    lightness = startingColor.lightness;
  }
  if (numSwatches !== undefined &&
      (!Number.isInteger(numSwatches) || numSwatches < 2 || numSwatches > 1001)) {
    throw new RangeError("The 0–1000 scale needs between 2 and 1001 swatches.");
  }
  if (!Number.isFinite(hueAngle)) {
    throw new RangeError("Hue must be finite.");
  }
  if (!Number.isFinite(chromaValue) || chromaValue < 0) {
    throw new RangeError("Chroma must be finite and nonnegative.");
  }
  if (lightness !== undefined && (!Number.isFinite(lightness) || lightness < 0 || lightness > 1)) {
    throw new RangeError("Lightness must be between 0 and 1.");
  }

  // Explicit counts retain fixed lightness samples for the gamut comparison tool.
  const manual = startingColor && numSwatches === undefined ? resolveBrandShade(brandShade, scale) : undefined;
  const levels = manual === undefined && lightness !== undefined && numSwatches === undefined
    ? startingLevels({ hueAngle, chromaValue, lightness }) : undefined;
  const anchor = manual ?? levels?.[scale];
  // Generate and validate the shared ramp once, then select the requested levels.
  const shared = spacing === "redistributed" && (manual !== undefined
    ? manual % shadeSteps.standard === 0
    : levels !== undefined && levels.standard === levels.fine);
  const intervals = numSwatches === undefined ? 1000 / shadeSteps[shared ? "fine" : scale] : numSwatches - 1;
  const first = numSwatches === undefined ? 1 : 0;
  const step = (maxLightness - minLightness) / intervals;
  const palettes: ISwatchPalette[] = [];

  for (const [offset, roles] of Object.entries(harmonies)) {
    const angleOffset = Number(offset);
    // An explicit subset overrides whole-group selection for this role only.
    const active = roles.filter(
      ({ type }) => type === "primary" ||
        (selectedAngles[type]?.includes(signedOffset(angleOffset)) ??
          enabledHarmonyTypes.includes(type))
    );
    if (!active.length) continue;

    const hue = rotatedHue(hueAngle, angleOffset);
    const atLevel = numSwatches === undefined
      ? perceptualScale(hue, chromaValue, anchor, lightness)
      : undefined;
    let swatches = Array.from({ length: numSwatches ?? intervals - 1 }, (_, index) => {
      const i = first + index;
      const level = Math.round((i * 1000) / intervals);
      if (!atLevel) return makeSwatch(level, minLightness + (intervals - i) * step, chromaValue, hue);
      if (angleOffset === 0 && level === anchor && startingColor &&
          hueAngle === startingColor.hueAngle && chromaValue === startingColor.chromaValue &&
          lightness === startingColor.lightness) {
        // The source fits both gamuts. Skip gamut mapping at the sRGB boundary.
        const text = textColor(new Color(startingColor.hex));
        const oklch = backgroundValue(new Color("oklch", [startingColor.lightness, chromaValue, hue]), "p3");
        return {
          level,
          srgb: { background: startingColor.hex, text },
          p3: { background: oklch, text },
        };
      }
      return atLevel(level);
    });

    if (anchor !== undefined && spacing === "redistributed") {
      swatches = redistributeSteps(swatches, anchor, hue, "srgb", shared);
      swatches = redistributeSteps(swatches, anchor, hue, "p3", shared);
    }
    if (manual !== undefined) preserveHexOrder(swatches, manual);
    if (shared && scale === "standard") {
      swatches = swatches.filter(s => s.level % shadeSteps.standard === 0);
    }

    const label = active.map(({ type }) => type === "primary" ? "Primary" : names[type]).join(" / ");
    palettes.push({
      angleOffset,
      ...(angleOffset === 0 && anchor !== undefined ? { baseLevel: anchor } : {}),
      ...(angleOffset === 0 && startingColor && anchor !== undefined ? { startingLevel: anchor } : {}),
      label: angleOffset ? label + " " + formatOffset(signedOffset(angleOffset)) : label,
      cssIdentifier: active[0].id,
      aliases: active.slice(1).map(({ id }) => id),
      swatches,
    });
  }
  return palettes;
}

export function swatchProperties(id: string, level: number) {
  const background = `--${id}-${level}`;
  return { background, text: `${background}-foreground` };
}

// A preview uses one explicit gamut. Exports adapt to the viewer's display.
export function paletteCss(palettes: ISwatchPalette[], preview?: Gamut): string {
  const fallback: string[] = [];
  const wide: string[] = [];

  for (const { cssIdentifier, aliases, swatches } of palettes) {
    for (const swatch of swatches) {
      const { level, p3 } = swatch;
      const pair = swatch[preview ?? "srgb"];
      const { background, text } = swatchProperties(cssIdentifier, level);
      fallback.push(
        `  ${background}: ${pair.background};`,
        `  ${text}: ${pair.text};`
      );
      if (!preview) {
        wide.push(
          `      ${background}: ${p3.background};`,
          `      ${text}: ${p3.text};`
        );
      }

      // Aliases resolve on :root after the active gamut's overrides cascade.
      for (const id of aliases) {
        const alias = swatchProperties(id, level);
        fallback.push(
          `  ${alias.background}: var(${background});`,
          `  ${alias.text}: var(${text});`
        );
      }
    }
  }

  const root = `:root {
  --white: #fff;
  --black: #000;

${fallback.join("\n")}
}`;
  if (preview) return root;

  return `${root}

@media (color-gamut: p3) {
  @supports (color: oklch(50% 0 0)) {
    :root {
${wide.join("\n")}
    }
  }
}`;
}
