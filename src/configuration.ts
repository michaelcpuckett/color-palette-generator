import {
  defaultLightness, harmonyOptions, nearestShade, parseStartingColor, resolveBrandShade, startingLevel,
  type ShadeScale, type StartingColor,
} from "./palette.ts";
import type { Gamut, HarmonySelection } from "./types";

export type GeneratorOptions = {
  hueAngle: number;
  chromaValue: number;
  lightness: number;
  startingColor?: StartingColor;
  brandShade?: number;
  scale: ShadeScale;
  selectedAngles: HarmonySelection;
};

export type PaletteView = { level: number; grid: boolean; showText: boolean };
export type Theme = "light" | "dark";
export type Configuration = {
  options: GeneratorOptions;
  // Key views by signed rotation, with 0 for Primary, independent of the base hue.
  views: Partial<Record<number, PaletteView>>;
  theme?: Theme;
  gamut?: Gamut;
};

export const defaultView: PaletteView = { level: 500, grid: false, showText: true };
export const defaults: Configuration = {
  options: { hueAngle: 0, chromaValue: 0.15, lightness: defaultLightness, scale: "standard", selectedAngles: {} },
  views: {},
};

function activeAngles(selection: HarmonySelection) {
  return harmonyOptions
    .filter(({ type, angle }) => selection[type]?.includes(angle))
    .map(({ angle }) => angle);
}

function primaryLevel(options: GeneratorOptions) {
  const manual = options.startingColor && resolveBrandShade(options.brandShade, options.scale);
  return manual ?? startingLevel(options, options.scale);
}

export function withOptions(config: Configuration, options: GeneratorOptions): Configuration {
  const previous = config.options;
  const cleared = previous.startingColor && !options.startingColor;
  if (options.startingColor?.locked) {
    const { hueAngle, chromaValue, lightness } = options.startingColor;
    options = { ...options, hueAngle, chromaValue, lightness };
  } else if (cleared) {
    // Release the brand's lightness and keep the displayed hue and chroma.
    options = {
      ...options,
      hueAngle: Math.round(options.hueAngle),
      chromaValue: Number(options.chromaValue.toFixed(3)),
      lightness: defaultLightness,
    };
    delete options.startingColor;
  }
  if ("brandShade" in options && (!options.startingColor || resolveBrandShade(options.brandShade, "fine") === undefined)) {
    options = { ...options };
    delete options.brandShade;
  }
  const changedColor = options.startingColor?.hex !== previous.startingColor?.hex;
  const changedShade = options.brandShade !== previous.brandShade;
  const moved = previous.lightness !== options.lightness || previous.hueAngle !== options.hueAngle ||
    previous.chromaValue !== options.chromaValue || previous.scale !== options.scale;
  if (!changedColor && !changedShade && !moved && options.selectedAngles === previous.selectedAngles) {
    return { ...config, options };
  }
  // Removing a palette also removes its inspector settings from the bookmark.
  const views: Configuration["views"] = {};
  for (const angle of [0, ...activeAngles(options.selectedAngles)]) {
    const view = config.views[angle];
    if (view) views[angle] = { ...view, level: nearestShade(view.level, options.scale) };
  }
  // Lightness directly selects the base. For other edits keep a manually inspected shade.
  if (!cleared && (changedColor || changedShade || previous.lightness !== options.lightness ||
      (moved && (config.views[0] ?? defaultView).level === primaryLevel(previous)))) {
    const level = primaryLevel(options);
    const view = views[0] ?? defaultView;
    if (options.startingColor || level !== defaultView.level || view.grid || !view.showText) {
      views[0] = { ...view, level };
    } else {
      delete views[0];
    }
  }
  return { ...config, options, views };
}

export function configurationHash({ options, views, theme, gamut }: Configuration): string {
  const { hueAngle, chromaValue, lightness, scale, selectedAngles, startingColor } = options;
  const angles = activeAngles(selectedAngles);
  const fields = new URLSearchParams();
  if (startingColor) {
    fields.set("hex", startingColor.hex.slice(1));
    if (options.brandShade !== undefined) fields.set("brandShade", String(options.brandShade));
  }
  const base = startingColor ?? defaults.options;
  if (!startingColor?.locked) {
    if (hueAngle !== base.hueAngle) fields.set("hue", String(hueAngle));
    if (chromaValue !== base.chromaValue) fields.set("chroma", String(chromaValue));
    if (lightness !== base.lightness) fields.set("lightness", String(Math.round(lightness * 1000) / 10));
    if (startingColor) fields.set("lock", "0");
  }
  if (scale !== defaults.options.scale) fields.set("scale", scale);
  if (angles.length) fields.set("angles", angles.join(","));

  const offsets = [0, ...angles];
  const grid = offsets.filter(angle => views[angle]?.grid);
  const text = offsets.filter(angle => views[angle]?.showText ?? defaultView.showText);
  const shades = offsets.flatMap(angle => {
    const level = views[angle]?.level;
    if (level === undefined) return [];
    const initial = angle === 0 ? primaryLevel(options) : defaultView.level;
    return level === initial ? [] : [angle + ":" + level];
  });
  if (grid.length) fields.set("grid", grid.join(","));
  if (text.length !== offsets.length) fields.set("text", text.join(",") || "none");
  if (shades.length) fields.set("shades", shades.join(","));
  if (theme) fields.set("theme", theme);
  if (gamut) fields.set("gamut", gamut);
  const hash = fields.toString().replaceAll("%2C", ",").replaceAll("%3A", ":");
  return hash ? "#" + hash : "";
}

export function parseConfiguration(hash: string): Configuration {
  const fields = new URLSearchParams(hash.replace(/^#/, ""));
  const list = (key: string) => new Set(fields.get(key)?.split(","));
  function number(key: string, min: number, max: number, fallback: number) {
    const raw = fields.get(key);
    if (!raw || !/^\d+(?:\.\d+)?$/.test(raw)) return fallback;
    const value = Number(raw);
    if (value < min || value > max) return fallback;
    if (key === "lightness") return Math.round(value * 10) / 1000;
    return key === "chroma" ? Number(value.toFixed(3)) : Math.round(value);
  }

  // Only accept known rotations, once each, in the same order as the controls.
  const angles = list("angles");
  const selectedAngles: HarmonySelection = {};
  for (const { type, angle } of harmonyOptions) {
    if (angles.has(String(angle))) {
      selectedAngles[type] = [...(selectedAngles[type] ?? []), angle];
    }
  }

  // Map old slider bookmarks to the closer of 9 and 19 shades, preferring Standard on ties.
  const fine = fields.has("scale") ? fields.get("scale") === "fine" : number("swatches", 3, 41, 9) > 14;
  const scale = fine ? "fine" : "standard";
  const startingColor = parseStartingColor(fields.get("hex") ?? "");
  const shade = fields.get("brandShade") ?? "";
  const brandShade = startingColor && /^\d{2,3}$/.test(shade) ? resolveBrandShade(Number(shade), "fine") : undefined;
  const lightness = number("lightness", 0, 100, NaN);
  // Older shared links with slider overrides allowed the source shade to change.
  if (startingColor) {
    const lock = fields.get("lock");
    const edited = fields.has("hue") || fields.has("chroma") || Number.isFinite(lightness);
    startingColor.locked = lock === "1" || (lock !== "0" && !edited);
  }
  const base = startingColor ?? defaults.options;
  const options: GeneratorOptions = {
    ...(startingColor && { startingColor }),
    ...(brandShade !== undefined && { brandShade }),
    hueAngle: startingColor?.locked ? base.hueAngle : number("hue", 0, 360, base.hueAngle),
    chromaValue: startingColor?.locked ? base.chromaValue : number("chroma", 0, 0.33, base.chromaValue),
    lightness: startingColor?.locked || !Number.isFinite(lightness) ? base.lightness : lightness,
    scale,
    selectedAngles,
  };
  const grid = list("grid");
  const text = list("text");
  // Existing links list the palettes with text. An omitted list now means all of them.
  const offsets = [0, ...activeAngles(selectedAngles)];
  const explicitText = text.has("none") || offsets.some(angle => text.has(String(angle)));
  const shades = new Map<number, number>();
  for (const pair of list("shades")) {
    const match = /^(-?\d{1,3}):(\d{1,4})$/.exec(pair);
    if (match && Number(match[2]) <= 1000) shades.set(Number(match[1]), Number(match[2]));
  }
  const views: Configuration["views"] = {};
  for (const angle of offsets) {
    const initial = angle === 0 ? primaryLevel(options) : defaultView.level;
    const level = nearestShade(shades.get(angle) ?? initial, scale);
    const isGrid = grid.has(String(angle));
    const showText = explicitText ? text.has(String(angle)) : defaultView.showText;
    if ((angle === 0 && startingColor) || initial !== defaultView.level || level !== defaultView.level ||
        isGrid || showText !== defaultView.showText) {
      views[angle] = { level, grid: isGrid, showText };
    }
  }
  const theme = fields.get("theme");
  const gamut = fields.get("gamut");
  return {
    options,
    views,
    ...(theme === "light" || theme === "dark" ? { theme } : {}),
    ...(gamut === "srgb" || gamut === "p3" ? { gamut } : {}),
  };
}
