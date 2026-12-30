import Color from "colorjs.io";
import type {
  ColorPair, HarmonySelection, HarmonyType, IHarmonyType, ISwatchPalette, Swatch,
} from "./types";

type PaletteOptions = {
  hueAngle: number;
  chromaValue: number;
  numSwatches: number;
  enabledHarmonyTypes?: readonly IHarmonyType[];
  selectedAngles?: HarmonySelection;
};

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

const white = new Color("#fff");
const black = new Color("#000");
const minLightness = 0.1;
const maxLightness = 0.98;

export function rotatedHue(hue: number, offset: number) {
  return (((hue + offset) % 360) + 360) % 360;
}

export function previewSwatch(chroma: number, hue: number) {
  return makeSwatch(500, (minLightness + maxLightness) / 2, chroma, hue);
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
  numSwatches,
  enabledHarmonyTypes = [],
  selectedAngles = {},
}: PaletteOptions): ISwatchPalette[] {
  if (!Number.isInteger(numSwatches) || numSwatches < 2 || numSwatches > 1001) {
    throw new RangeError("The 0–1000 scale needs between 2 and 1001 swatches.");
  }
  if (!Number.isFinite(hueAngle)) {
    throw new RangeError("Hue must be finite.");
  }
  if (!Number.isFinite(chromaValue) || chromaValue < 0) {
    throw new RangeError("Chroma must be finite and nonnegative.");
  }

  const intervals = numSwatches - 1;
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
    const swatches = Array.from({ length: numSwatches }, (_, i) => {
      const level = Math.round((i * 1000) / intervals);
      const lightness = minLightness + (intervals - i) * step;
      return makeSwatch(level, lightness, chromaValue, hue);
    });

    const label = active.map(({ type }) => type === "primary" ? "Primary" : names[type]).join(" / ");
    palettes.push({
      angleOffset,
      label: angleOffset ? label + " " + formatOffset(signedOffset(angleOffset)) : label,
      cssIdentifier: active[0].id,
      aliases: active.slice(1).map(({ id }) => id),
      swatches,
    });
  }
  return palettes;
}

export function swatchProperties(id: string, level: number) {
  return {
    background: `--swatch--${id}--${level}`,
    text: `--swatch--text-on--${id}--${level}`,
  };
}

export function paletteCss(palettes: ISwatchPalette[]): string {
  const fallback: string[] = [];
  const wide: string[] = [];

  for (const { cssIdentifier, aliases, swatches } of palettes) {
    for (const { level, srgb, p3 } of swatches) {
      const { background, text } = swatchProperties(cssIdentifier, level);
      fallback.push(
        `  ${background}: ${srgb.background};`,
        `  ${text}: ${srgb.text};`
      );
      wide.push(
        `      ${background}: ${p3.background};`,
        `      ${text}: ${p3.text};`
      );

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

  return `:root {
${fallback.join("\n")}
}

@media (color-gamut: p3) {
  @supports (color: oklch(50% 0 0)) {
    :root {
${wide.join("\n")}
    }
  }
}`;
}
