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
  startingColor?: StartingColor;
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
const midpoint = (minLightness + maxLightness) / 2;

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

export function startingLevel(color: StartingColor, scale: ShadeScale) {
  const level = nearestShade(1000 * (maxLightness - color.lightness) / (maxLightness - minLightness), scale);
  // Beyond the ramp there is no room for a lighter tint or a darker shade.
  if (color.lightness >= maxLightness || color.lightness <= minLightness) return level;
  return Math.min(800, Math.max(200, level));
}

// Interpolate each side separately so the source shade keeps its exact lightness.
function anchoredLightness(level: number, anchor: number, lightness: number) {
  if (level === anchor) return lightness;
  // Near either limit, use some of the remaining room toward white or black
  // so the extra shades do not all round to the same hex as the brand.
  const lightEnd = Math.max(maxLightness, (1 + lightness) / 2);
  const darkEnd = Math.min(minLightness, lightness / 2);
  if (level < anchor) {
    // Leave enough space above pure black for a visible first step on Fine.
    const start = Math.max(lightness, minLightness / 2);
    return start + (lightEnd - start) * (anchor - level) / anchor;
  }
  return lightness + (darkEnd - lightness) * (level - anchor) / (1000 - anchor);
}

// Keep the middle shades and the brand at full chroma. Give each taper at
// least two Standard steps so a brand at 200 or 800 still has a close neighbor.
function chromaFactor(level: number, anchor = 500) {
  const firstFull = Math.min(400, anchor);
  const lastFull = Math.max(600, anchor);
  if (level >= firstFull && level <= lastFull) return 1;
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

export function previewSwatch(chroma: number, hue: number, lightness = midpoint) {
  return makeSwatch(500, lightness, chroma, hue);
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
  const fits = () => color.inGamut(gamut, { epsilon: 0 });
  if (fits()) return color;

  let low = 0;
  let high = chroma;
  while (high - low > 1e-8) {
    const mid = (low + high) / 2;
    color.coords[1] = mid;
    if (fits()) low = mid;
    else high = mid;
  }
  color.coords[1] = low;
  return color;
}

export function makeSwatch(
  level: number,
  lightness: number,
  chroma: number,
  hue: number
): Swatch {
  const p3 = fitChroma(lightness, chroma, hue, "p3");
  const srgb = fitChroma(lightness, chroma, hue, "srgb");
  const oklch = p3.toString({ precision: 12 });
  const hex = srgb.to("srgb").toString({ format: "hex" });

  // Measure the actual exported colors, including rounding to 8-bit sRGB.
  return {
    level,
    srgb: { background: hex, text: textColor(new Color(hex)) },
    p3: { background: oklch, text: textColor(new Color(oklch)) },
  };
}

export function generatePalettes({
  hueAngle,
  chromaValue,
  startingColor,
  scale = "standard",
  numSwatches,
  enabledHarmonyTypes = [],
  selectedAngles = {},
}: PaletteOptions): ISwatchPalette[] {
  // A locked brand determines the entire scale and every harmony.
  if (startingColor?.locked) {
    hueAngle = startingColor.hueAngle;
    chromaValue = startingColor.chromaValue;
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

  // Both scales use the same lightness ramp, excluding its 0 and 1000 endpoints.
  // Explicit sample counts still cover the full ramp for the gamut comparison tool.
  const intervals = numSwatches === undefined ? 1000 / shadeSteps[scale] : numSwatches - 1;
  const first = numSwatches === undefined ? 1 : 0;
  const step = (maxLightness - minLightness) / intervals;
  const anchor = startingColor && numSwatches === undefined ? startingLevel(startingColor, scale) : undefined;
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
    const swatches = Array.from({ length: numSwatches ?? intervals - 1 }, (_, index) => {
      const i = first + index;
      const level = Math.round((i * 1000) / intervals);
      const lightness = startingColor && anchor !== undefined
        ? anchoredLightness(level, anchor, startingColor.lightness)
        : minLightness + (intervals - i) * step;
      if (angleOffset === 0 && level === anchor && startingColor &&
          hueAngle === startingColor.hueAngle && chromaValue === startingColor.chromaValue) {
        // The source fits both gamuts. Skip gamut mapping at the sRGB boundary.
        const text = textColor(new Color(startingColor.hex));
        const oklch = new Color("oklch", [lightness, chromaValue, hue]).toString({ precision: 12 });
        return {
          level,
          srgb: { background: startingColor.hex, text },
          p3: { background: oklch, text },
        };
      }
      // The gamut comparison tool samples constant chroma across the full ramp.
      const chroma = numSwatches === undefined ? chromaValue * chromaFactor(level, anchor) : chromaValue;
      return makeSwatch(level, lightness, chroma, hue);
    });

    const label = active.map(({ type }) => type === "primary" ? "Primary" : names[type]).join(" / ");
    palettes.push({
      angleOffset,
      ...(angleOffset === 0 && anchor !== undefined ? { startingLevel: anchor } : {}),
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
