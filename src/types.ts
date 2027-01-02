export type IHarmonyType =
  | "primary"
  | "analogous"
  | "tetradic"
  | "triadic"
  | "split"
  | "complementary";

export type HarmonyType = Exclude<IHarmonyType, "primary">;
export type HarmonySelection = Partial<Record<HarmonyType, readonly number[]>>;

export type ColorPair = {
  background: string;
  text: "#fff" | "#000";
};

export type Gamut = "srgb" | "p3";

export type Swatch = {
  level: number;
  srgb: ColorPair;
  p3: ColorPair;
};

export type ISwatchPalette = {
  label: string;
  angleOffset: number;
  baseLevel?: number;
  startingLevel?: number;
  cssIdentifier: string;
  aliases: string[];
  swatches: Swatch[];
};
