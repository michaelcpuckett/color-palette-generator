"use client";

import { useMemo, useRef, useState } from "react";
import { ColorPickerForm } from "@/components/ColorPickerForm";
import { CopyButton, Icon, ThemeToggle } from "@/components/Controls";
import { SwatchPalette } from "@/components/SwatchPalette";
import { generatePalettes, paletteCss, paletteDisplayOrder, rotatedHue } from "@/palette";
import type { HarmonySelection } from "@/types";
import styles from "./page.module.css";

const defaults = {
  hueAngle: 0,
  chromaValue: 0.15,
  numSwatches: 11,
  selectedAngles: {} as HarmonySelection,
};

function About() {
  return (
    <div className={styles.about}>
      <p>Choose a hue and a maximum chroma. Each palette has evenly spaced
        OKLCH lightness steps from 98% to 10%. The generator keeps hue and
        lightness fixed and reduces chroma only as needed for each display gamut.</p>
      <h3>Color harmonies</h3>
      <p>Harmonies rotate the primary hue. Analogous colors sit at ±30° and
        ±60°, triadic at ±120°, split complementary at ±150° and complementary
        at 180°. For a full square tetradic palette, select both Tetradic
        angles (−90° and +90°) and Complementary (180°).
        Select each angle separately to add it to the preview and CSS export.
        The arrow points from the rotation to the resulting hue.</p>
      <h3>Inspect a swatch</h3>
      <p>Select any shade or use the arrow keys to move along the palette.
        Grid view shows every shade number. Select a color value to copy it.</p>
      <p>Each swatch uses black or white text, whichever gives the higher{" "}
        <a href="https://webaim.org/resources/contrastchecker/">WCAG contrast ratio</a>.
        We calculate contrast separately for the exported sRGB and Display P3 colors.</p>
      <h3>Learn more</h3>
      <p className={styles.links}>
        <a href="https://developer.mozilla.org/en-US/docs/Glossary/Color_space">Color spaces</a>
        <a href="https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/oklch">oklch()</a>
        <a href="https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/color">color()</a>
        <a href="https://github.com/michaelcpuckett/color-palette-generator">GitHub</a>
      </p>
    </div>
  );
}

function downloadCss(css: string) {
  const url = URL.createObjectURL(new Blob([css], { type: "text/css" }));
  const link = document.createElement("a");
  link.download = "palette.css";
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Home() {
  const [options, setOptions] = useState(defaults);
  const [resetCount, setResetCount] = useState(0);
  const [panel, setPanel] = useState<"about" | "export" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const palettes = useMemo(() => generatePalettes(options).sort(paletteDisplayOrder), [options]);
  const css = useMemo(() => paletteCss(palettes), [palettes]);

  function openPanel(name: "about" | "export") {
    setPanel(name);
    dialog.current?.showModal();
  }

  return (
    <main className={styles.page}>
      <style>{css}</style>
      <header>
        <div className={styles.topbar}>
          <div className={styles.brand}>
            <svg width="38" height="34" viewBox="0 0 38 34" aria-hidden="true">
              <rect x="2" y="3" width="13" height="30" rx="4" fill="#6676ed" />
              <rect x="2" y="3" width="13" height="30" rx="4" fill="#21bbab" transform="rotate(27 8.5 26.5)" />
              <rect x="2" y="3" width="13" height="30" rx="4" fill="#ffb435" transform="rotate(54 8.5 26.5)" />
              <rect x="2" y="3" width="13" height="30" rx="4" fill="#ed507c" transform="rotate(81 8.5 26.5)" />
              <circle cx="8.5" cy="26.5" r="2" fill="white" />
            </svg>
            OKLCH
          </div>
          <button className="quiet" onClick={() => openPanel("about")}>
            <Icon name="info" size={16} />About
          </button>
          <ThemeToggle />
        </div>
        <div className={styles.intro}>
          <div>
            <h1>Color palette generator</h1>
            <p>Create harmonious color scales and export them as CSS variables.</p>
          </div>
          <div className={styles.actions}>
            <button className="quiet" onClick={() => {
              setOptions(defaults);
              setResetCount(count => count + 1);
            }}>
              <Icon name="reset" size={17} />Reset
            </button>
            <button className="solid" onClick={() => openPanel("export")}>
              <Icon name="code" />Export CSS
            </button>
          </div>
        </div>
      </header>

      <ColorPickerForm options={options} onChange={setOptions} />
      <div className={styles.palettes} key={resetCount}>
        {palettes.map(palette => (
          <SwatchPalette key={palette.angleOffset} swatchPalette={palette}
            hue={rotatedHue(options.hueAngle, palette.angleOffset)} />
        ))}
      </div>

      <dialog ref={dialog} aria-labelledby="panel-heading"
        onClose={() => setPanel(null)}
        onClick={event => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}>
        <div className={styles.panel}>
          <div className={styles.panelTitle}>
            <h2 id="panel-heading">{panel === "about" ? "About the generator" : "Export CSS"}</h2>
            <button aria-label="Close" onClick={() => dialog.current?.close()}>
              <Icon name="close" size={21} />
            </button>
          </div>
          {panel === "about" && <About />}
          {panel === "export" && (
            <>
              <p>Paste these variables into your stylesheet. They use sRGB hex
                colors by default and switch to OKLCH on supported Display P3 screens.</p>
              <textarea aria-label="CSS output" value={css} readOnly wrap="off"
                onFocus={event => event.currentTarget.select()} />
              <div className={styles.actions}>
                <button className="quiet" onClick={() => downloadCss(css)}>
                  <Icon name="download" />Download .css
                </button>
                <CopyButton className="solid" label="Copy CSS" value={css}>Copy CSS</CopyButton>
              </div>
            </>
          )}
        </div>
      </dialog>
    </main>
  );
}
