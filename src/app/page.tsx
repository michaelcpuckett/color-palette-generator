"use client";

import { ColorPickerForm } from "@/components/ColorPickerForm";
import { CopyButton, Icon, ThemeToggle } from "@/components/Controls";
import { PalettePreview } from "@/components/PalettePreview";
import { SwatchPalette } from "@/components/SwatchPalette";
import {
  defaults,
  defaultView,
  withOptions,
  type PaletteView,
} from "@/configuration";
import {
  generatePalettes,
  paletteCss,
  paletteDisplayOrder,
  rotatedHue,
  signedOffset,
} from "@/palette";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "./page.module.css";
import { useConfiguration } from "./useConfiguration";

function About({ hue }: { hue: number }) {
  function sample(offsets: number[], lightness: number[] = []) {
    return (
      <span className={styles.sample} aria-hidden="true">
        {offsets.map((offset, index) => (
          <span
            key={index}
            style={{
              background: `oklch(${lightness[index] ?? 65}% 0.14 ${rotatedHue(hue, offset)})`,
            }}
          />
        ))}
      </span>
    );
  }

  return (
    <div className={styles.about}>
      <p>
        Set your base color with Hue, Chroma and Lightness. Lightness starts
        at 54%. Moving it adjusts the lighter and darker shades around
        your base color.
      </p>
      <p>
        Paste a hex color or use the color picker to lock all three sliders.
        The triangle marks your brand color. Unlock to adjust it, then lock
        again to keep the new hex.
      </p>
      <p>
        Under Brand color, leave Auto selected for the closest match or
        choose a Primary shade to keep your color at that number, even
        while locked. Standard shows the nearest available shade and Fine
        restores your exact choice. Clearing the hex restores Auto and
        resets Lightness to 54%.
      </p>
      <p>
        Standard gives you nine shades from 100 to 900. Fine adds a shade
        between each pair, plus 50 and 950. Auto compares your base
        color with every shade of the original Display P3 palette. It chooses
        the closest match in OKLab using both lightness and chroma. Switching
        scales can change which shade is closest.
      </p>
      <p>
        Your exact brand color takes the place of the matching shade in both
        previews. The generator adjusts lighter and darker shades toward
        a common step size. It checks the exported colors separately in
        sRGB and Display P3 and keeps the more even spacing. When both scales
        place your brand at the same level, their shared shades stay identical.
      </p>
      <p>
        Color preview switches between sRGB hex and Display P3 values expressed
        in OKLCH. The contrast ratio uses the selected format. CSS exports
        always include both formats.
      </p>
      <p>
        Bookmark this page or use Copy link to reopen your settings, selected
        shades and palette layouts. Reset clears the settings from the URL.
      </p>
      <h3>Color harmonies</h3>
      <p>
        The wheel shows your base hue at the top. Select individual sections or
        use the buttons below the wheel to add a whole harmony. Press a dashed
        button to complete a partial harmony or a filled button to remove it.
      </p>
      <dl className={styles.guide}>
        <dt>Monochromatic {sample([0, 0, 0], [85, 65, 45])}</dt>
        <dd>
          Keep just the base hue for a quiet, cohesive palette. Try a pale shade
          for the background and a dark shade for text.
        </dd>
        <dt>Analogous {sample([-60, -30, 0, 30, 60])}</dt>
        <dd>
          Neighboring hues blend smoothly in gradients. Choose Close (±30°) for
          a subtle shift or Far (±60°) for more variety.
        </dd>
        <dt>Complementary {sample([0, 180])}</dt>
        <dd>
          Hues 180° apart make bold accents. Pair Base with 180°, or try +30°
          with −150°. Let one dominate and use the other for highlights.
        </dd>
        <dt>Split complementary {sample([0, 150, -150])}</dt>
        <dd>
          Pair Base with the neighbors of its opposite (±150°). Try one accent
          for headings and the other for illustrations.
        </dd>
        <dt>Triadic {sample([0, 120, -120])}</dt>
        <dd>
          Base and ±120° give you three evenly spaced hues. Try them for a
          lively illustration or a chart with three series.
        </dd>
        <dt>Tetradic {sample([0, 90, 180, -90])}</dt>
        <dd>
          Base, ±90° and 180° form a square. Give one hue the most space so the
          other three can stand out in small doses. Selecting either −90° or
          +90° starts the dashed highlight.
        </dd>
      </dl>
      <h3>Practical tips</h3>
      <p>
        <strong>Check lightness as well as hue.</strong> Opposite hues can look
        equally light, making text hard to read. Try moving one shade lighter or
        darker and check the contrast ratio for your text and background.
      </p>
      <p>
        <strong>Try the 60–30–10 rule.</strong> As a starting point, use roughly
        60% of the space for a dominant color, 30% for a secondary color and 10%
        for accents such as buttons or links.
      </p>
      <h3>Inspect a swatch</h3>
      <p>
        Select any shade or use the arrow keys to move along the palette. Grid
        view shows every shade number. Select a color value to copy it.
      </p>
      <p>
        Each swatch uses black or white text, whichever gives the higher{" "}
        <a href="https://webaim.org/resources/contrastchecker/">
          WCAG contrast ratio
        </a>
        . We calculate contrast separately for the exported sRGB and Display P3
        colors.
      </p>
      <h3>Learn more</h3>
      <p className={styles.links}>
        <a href="https://developer.mozilla.org/en-US/docs/Glossary/Color_space">
          Color spaces
        </a>
        <a href="https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/oklch">
          oklch()
        </a>
        <a href="https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/color">
          color()
        </a>
      </p>
      <h3>Who made this</h3>
      <p>
        <a href="https://michaelpuckett.engineer" target="_blank">
          Michael Puckett
        </a>{" "}
        is a creative technologist who has engineered design systems for large
        companies and startups. The code for this website is available on{" "}
        <a
          href="https://github.com/michaelcpuckett/color-palette-generator"
          target="_blank"
        >
          GitHub
        </a>
        .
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
  const { config, update, link } = useConfiguration();
  const { options, views, theme, gamut = "p3" } = config;
  const [supportsP3, setSupportsP3] = useState<boolean>();
  useEffect(() => {
    const screen = window.matchMedia("(color-gamut: p3)");
    const sync = () =>
      setSupportsP3(screen.matches && CSS.supports("color", "oklch(50% 0 0)"));
    sync();
    screen.addEventListener("change", sync);
    return () => screen.removeEventListener("change", sync);
  }, []);
  const changeView = useCallback(
    (angle: number, view: PaletteView) => {
      update((previous) => ({
        ...previous,
        views: { ...previous.views, [angle]: view },
      }));
    },
    [update],
  );
  const [panel, setPanel] = useState<"about" | "export" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const palettes = useMemo(
    () => generatePalettes(options).sort(paletteDisplayOrder),
    [options],
  );
  const previewCss = useMemo(
    () => paletteCss(palettes, gamut),
    [palettes, gamut],
  );
  const css = useMemo(
    () => (panel === "export" ? paletteCss(palettes) : ""),
    [panel, palettes],
  );

  function openPanel(name: "about" | "export") {
    setPanel(name);
    dialog.current?.showModal();
  }

  return (
    <main className={styles.page}>
      <style>{previewCss}</style>
      <header>
        <div className={styles.topbar}>
          <div
            style={{
              flexGrow: 1,
            }}
          >
            <ThemeToggle
              theme={theme}
              onChange={(mode) =>
                update((previous) => ({ ...previous, theme: mode }))
              }
            />
          </div>
          <CopyButton
            className={`quiet ${styles.link}`}
            value={link}
            label="Copy link"
            icon="link"
          >
            <span>Copy link</span>
          </CopyButton>
        </div>
        <div className={styles.intro}>
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
              }}
            >
              <div className={styles.brand}>
                <Image
                  src="/icon.svg"
                  alt=""
                  width={48}
                  height={43}
                  unoptimized
                />
              </div>
              <h1>Color palette generator</h1>
            </div>
            <p>
              Create harmonious color scales and export them as CSS variables.
            </p>
          </div>
          <div className={styles.actions}>
            <button className="quiet" onClick={() => update(() => defaults)}>
              <Icon name="reset" size={17} />
              Reset
            </button>
            <button className="solid" onClick={() => openPanel("export")}>
              <Icon name="code" />
              Export CSS
            </button>
          </div>
        </div>
      </header>

      <ColorPickerForm
        options={options}
        primary={palettes[0]}
        onChange={(next) => update((previous) => withOptions(previous, next))}
        gamut={gamut}
        supportsP3={supportsP3}
        onGamutChange={(gamut) =>
          update((previous) => ({ ...previous, gamut }))
        }
      />
      <div className={styles.palettes}>
        {palettes.map((palette) => (
          <SwatchPalette
            key={palette.angleOffset}
            swatchPalette={palette}
            gamut={gamut}
            view={views[signedOffset(palette.angleOffset)] ?? defaultView}
            onChange={changeView}
            hue={rotatedHue(Math.round(options.hueAngle), palette.angleOffset)}
          />
        ))}
        <PalettePreview palettes={palettes} views={views} gamut={gamut} />
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginTop: "20px",
        }}
      >
        <button className="quiet" onClick={() => openPanel("about")}>
          Learn More
        </button>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="panel-heading"
        onClose={() => setPanel(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className={styles.panel}>
          <div className={styles.panelTitle}>
            <h2 id="panel-heading">
              {panel === "about" ? "About the generator" : "Export CSS"}
            </h2>
            <button aria-label="Close" onClick={() => dialog.current?.close()}>
              <Icon name="close" size={21} />
            </button>
          </div>
          {panel === "about" && <About hue={options.hueAngle} />}
          {panel === "export" && (
            <>
              <p>
                Paste these variables into your stylesheet. They use sRGB hex
                colors by default and switch to OKLCH on supported Display P3
                screens.
              </p>
              <textarea
                aria-label="CSS output"
                value={css}
                readOnly
                wrap="off"
                onFocus={(event) => event.currentTarget.select()}
              />
              <div className={styles.actions}>
                <button className="quiet" onClick={() => downloadCss(css)}>
                  <Icon name="download" />
                  Download .css
                </button>
                <CopyButton className="solid" label="Copy CSS" value={css}>
                  Copy CSS
                </CopyButton>
              </div>
            </>
          )}
        </div>
      </dialog>
    </main>
  );
}
