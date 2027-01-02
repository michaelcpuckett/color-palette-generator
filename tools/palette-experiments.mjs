import Color from "colorjs.io";
import { generatePalettes, makeSwatch } from "../src/palette.ts";

export const variants = {
  redistribute: {
    name: "Redistributed steps",
    description: "The generator moves both sides toward one average step size. It keeps the original spacing if the exported result would be less even.",
  },
  balance: {
    name: "Balanced steps",
    description: "Compress the side with larger average steps to match the other side. Keep the brand fixed.",
  },
  smooth: {
    name: "Smoother chroma",
    description: "Average each interior shade’s chroma with its neighbors, giving the center twice the weight. Keep lightness and the brand fixed.",
  },
  lift: {
    name: "Lighter tints",
    description: "Move the lightest shade halfway toward white in lightness. Fade the adjustment to zero at the brand or at 500.",
  },
};

export function inspect(palette, gamut) {
  const shades = palette.swatches.map(s => s[gamut]);
  const colors = shades.map(s => new Color(s.background));
  const steps = colors.slice(1).map((color, i) => color.deltaEOK(colors[i]));
  const coords = colors.map(c => c.to("oklch").coords.map(Number));
  const ratios = colors.map((color, i) => color.contrastWCAG21(shades[i].text));
  const span = coords[0][0] - coords.at(-1)[0];
  return { shades, colors, steps, coords, ratios, span };
}

// The default study uses the shipping generator. Other experiments run on
// the separate-side baseline and transform only the selected gamut.
export function experiment(palette, gamut, options, variant, source = inspect(palette, gamut)) {
  if (variant === "redistribute") return generatePalettes(options)[0];
  const hue = options.hueAngle;
  const { coords, steps } = source;
  const anchor = palette.swatches.findIndex(s => s.level === (palette.startingLevel ?? 500));
  const end = coords.length - 1;
  let side = 0;
  let factor = 1;
  if (variant === "balance") {
    if (!palette.startingLevel || anchor === 0 || anchor === end) return palette;
    const average = values => values.reduce((a, b) => a + b, 0) / values.length;
    const before = average(steps.slice(0, anchor));
    const after = average(steps.slice(anchor));
    side = before > after ? -1 : 1;
    factor = Math.min(before, after) / Math.max(before, after);
  }
  const swatches = palette.swatches.map((swatch, i) => {
    if (swatch.level === palette.startingLevel) return swatch;
    let [l, c] = coords[i];
    if (variant === "balance") {
      if (Math.sign(i - anchor) !== side) return swatch;
      const [baseL, baseC] = coords[anchor];
      l = baseL + (l - baseL) * factor;
      c = baseC + (c - baseC) * factor;
    } else if (variant === "smooth") {
      if (i === 0 || i === end) return swatch;
      c = (coords[i - 1][1] + 2 * c + coords[i + 1][1]) / 4;
    } else if (variant === "lift") {
      if (i >= anchor) return swatch;
      l += (1 - coords[0][0]) / 2 * (anchor - i) / anchor;
    } else {
      throw new Error("Unknown experiment " + variant);
    }
    const pair = makeSwatch(swatch.level, l, c, hue)[gamut];
    return { ...swatch, [gamut]: pair };
  });
  return { ...palette, swatches };
}
