"use client";

import { ColorPickerForm } from "@/components/ColorPickerForm";
import { SwatchPalette } from "@/components/SwatchPalette";
import { generatePalettes, paletteCss } from "@/palette";
import type { IHarmonyType } from "@/types";
import { Fragment, useState } from "react";
import styles from "./page.module.css";

export default function Home() {
  const [numSwatches, setNumSwatches] = useState(11);
  const [hueAngle, setHueAngle] = useState(0);
  const [chromaValue, setChromaValue] = useState(0.15);
  const [enabledHarmonyTypes, setEnabledHarmonyTypes] = useState<
    IHarmonyType[]
  >([]);

  const swatchPalettes = generatePalettes({
    hueAngle,
    chromaValue,
    numSwatches,
    enabledHarmonyTypes,
  });
  const css = paletteCss(swatchPalettes);

  return (
    <Fragment>
      <style>{css}</style>
      <header>
        <h1>Color Palette Generator</h1>
        <details>
          <summary>About</summary>
          <div>
            <p>
              This tool creates OKLCH palettes with evenly spaced lightness
              steps from 98% to 10%. Choose a hue and a maximum chroma.
              Each swatch keeps its hue and lightness while reducing chroma
              only as needed to fit sRGB and Display P3 separately.
            </p>
            <p>
              Color harmonies are based on the primary palette. The tool
              generates complementary, split-complementary, triadic, tetradic,
              and analogous palettes. Each harmony is defined by an angle offset
              from the primary palette.
            </p>
            <p>
              Each swatch uses black or white text, whichever gives the higher{" "}
              <a
                href="https://webaim.org/resources/contrastchecker/"
                target="_blank"
              >
                WCAG 2.1 contrast ratio
              </a>
              . Text colors are calculated separately for sRGB and Display P3.
            </p>
            <p>
              Paste the CSS output into your stylesheet to use the palette.
              It defines sRGB hex colors on :root and switches to OKLCH on
              Display P3 screens in browsers that support it.
            </p>
            <p>
              See the code on{" "}
              <a href="https://github.com/michaelcpuckett/oklab-color-palette-generator">
                Github
              </a>
              .
            </p>
            <h2>Useful MDN Links</h2>
            <ul>
              <li>
                <a
                  href="https://developer.mozilla.org/en-US/docs/Glossary/Color_space"
                  target="_blank"
                >
                  Color Spaces
                </a>
              </li>
              <li>
                <a
                  href="https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/oklch"
                  target="_blank"
                >
                  oklch() CSS Function
                </a>
              </li>
              <li>
                <a
                  href="https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/color"
                  target="_blank"
                >
                  color() CSS Function
                </a>
              </li>
            </ul>
          </div>
        </details>
      </header>
      <main className={styles.page}>
        <h2>Configuration</h2>
        <ColorPickerForm
          setNumSwatches={setNumSwatches}
          numSwatches={numSwatches}
          setChromaValue={setChromaValue}
          chromaValue={chromaValue}
          setHueAngle={setHueAngle}
          hueAngle={hueAngle}
          setEnabledHarmonyTypes={setEnabledHarmonyTypes}
          enabledHarmonyTypes={enabledHarmonyTypes}
        />
        <div className="main">
          <h2>Swatch Palettes</h2>
          {swatchPalettes.map((swatchPalette) => (
            <SwatchPalette
              key={swatchPalette.angleOffset}
              swatchPalette={swatchPalette}
            />
          ))}
          <details aria-labelledby="summary--css-output">
            <summary id="summary--css-output">CSS Output</summary>
            <textarea readOnly value={css} />
          </details>
        </div>
      </main>
    </Fragment>
  );
}
