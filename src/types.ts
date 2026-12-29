export type IHarmonyType =
  | "primary"
  | "analogous"
  | "tetradic"
  | "triadic"
  | "split"
  | "complementary";

export type ColorPair = {
  background: string;
  text: "#fff" | "#000";
};

export type Swatch = {
  level: number;
  srgb: ColorPair;
  p3: ColorPair;
};

export type ISwatchPalette = {
  label: string;
  angleOffset: number;
  cssIdentifier: string;
  aliases: string[];
  swatches: Swatch[];
};
