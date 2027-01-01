"use client";

import Color from "colorjs.io";
import { memo, useRef, type KeyboardEvent } from "react";
import { signedOffset, swatchProperties } from "@/palette";
import type { PaletteView } from "@/configuration";
import type { ColorPair, Gamut, ISwatchPalette } from "@/types";
import { CopyButton, Icon } from "./Controls";
import styles from "./SwatchPalette.module.css";

function contrast(pair: ColorPair) {
  const ratio = new Color(pair.background).contrastWCAG21(pair.text);
  return <>{ratio.toFixed(2)}:1 <span className={styles.grade}>{ratio >= 7 ? "AAA" : "AA"}</span></>;
}

export const SwatchPalette = memo(function SwatchPalette({ swatchPalette, hue, view, onChange, gamut }: {
  swatchPalette: ISwatchPalette;
  gamut: Gamut;
  hue: number;
  view: PaletteView;
  onChange: (angle: number, view: PaletteView) => void;
}) {
  const { label, cssIdentifier, swatches } = swatchPalette;
  const { level, grid, showText } = view;
  const angle = signedOffset(swatchPalette.angleOffset);
  const ramp = useRef<HTMLDivElement>(null);
  const last = swatches.length - 1;
  const index = swatches.findIndex(swatch => swatch.level === level);
  const selected = swatches[index];
  const { background, text } = swatchProperties(cssIdentifier, selected.level);
  const pair = selected[gamut];
  const value = gamut === "srgb" ? pair.background.toUpperCase() : pair.background;

  function move(to: number, focus = false) {
    const next = Math.min(last, Math.max(0, to));
    if (level !== swatches[next].level) onChange(angle, { ...view, level: swatches[next].level });
    if (focus) (ramp.current?.children[next] as HTMLButtonElement)?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const rowLength = grid && ramp.current
      ? getComputedStyle(ramp.current).gridTemplateColumns.split(" ").length : 1;
    const targets: Record<string, number> = {
      ArrowLeft: index - 1, ArrowRight: index + 1,
      ArrowUp: index - rowLength, ArrowDown: index + rowLength,
      Home: 0, End: last,
    };
    if (e.key in targets) {
      e.preventDefault();
      move(targets[e.key], true);
    }
  }

  return (
    <section className={`card ${styles.palette}`} aria-label={label + " palette"}>
      <div className={styles.header}>
        <h2>{label} <span>{swatchPalette.angleOffset ? "→ " : ""}{hue}°</span></h2>
        <button className={styles.letters} type="button" aria-pressed={showText}
          onClick={() => onChange(angle, { ...view, showText: !showText })}
          aria-label="Text preview" title="Text preview">
          Aa
        </button>
        <div className="segment" role="group" aria-label="Swatch layout">
          <button type="button" onClick={() => onChange(angle, { ...view, grid: false })} aria-pressed={!grid}
            aria-label="Strip view" title="Strip view"><Icon name="strip" size={16} /><span>Strip</span></button>
          <button type="button" onClick={() => onChange(angle, { ...view, grid: true })} aria-pressed={grid}
            aria-label="Grid view" title="Grid view"><Icon name="grid" size={16} /><span>Grid</span></button>
        </div>
      </div>
      <div ref={ramp} className={grid ? styles.grid : styles.strip}
        role="radiogroup" aria-label={label + " shades"} onKeyDown={onKeyDown}
        onPointerMove={e => {
          if (grid || !(e.buttons & 1)) return;
          const rect = e.currentTarget.getBoundingClientRect();
          move(Math.floor((e.clientX - rect.left) / rect.width * swatches.length));
        }}>
        {swatches.map((swatch, i) => {
          const { level } = swatch;
          const starting = level === swatchPalette.startingLevel;
          const props = swatchProperties(cssIdentifier, level);
          return (
            <button type="button" key={level} role="radio" aria-checked={index === i}
              title={starting ? "Starting color" : undefined}
              aria-label={`Shade ${level}, ${starting ? "starting color, " : ""}${swatch[gamut].background}`}
              tabIndex={index === i ? 0 : -1}
              onClick={e => { if (e.detail === 0) move(i); }}
              onPointerDown={e => {
                if (e.button !== 0) return;
                move(i);
                if (!grid) e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerUp={e => {
                if (!grid && e.pointerType === "mouse") {
                  (ramp.current?.children[index] as HTMLButtonElement)?.focus({ preventScroll: true });
                }
              }}>
              <span className={styles.color} style={{
                backgroundColor: `var(${props.background})`,
                color: `var(${props.text})`,
              }}>
                {showText ? <b>Aa</b> : i === index && <Icon name="check" size={21} />}
                {starting && <span className={styles.marker} aria-hidden="true" />}
              </span>
              <span className={styles.level}
                data-medium={swatches.length === 9 ? i % 2 === 0 : level % 100 === 0}
                data-sparse={i === 0 || i === last || level % 250 === 0}>
                {level}
              </span>
            </button>
          );
        })}
      </div>
      <div className={styles.inspector}>
        <div className={styles.sample} style={{
          backgroundColor: `var(${background})`, color: `var(${text})`,
        }}>Aa</div>
        <div className={styles.shade}>
          <h3>Shade</h3>
          <div>
            <button aria-label="Previous shade" disabled={!index} onClick={() => move(index - 1)}>
              <Icon name="prev" size={15} />
            </button>
            <output>{selected.level}</output>
            <button aria-label="Next shade" disabled={index === last} onClick={() => move(index + 1)}>
              <Icon name="next" size={15} />
            </button>
          </div>
        </div>
        <div className={styles.value}>
          <h3>{gamut === "srgb" ? "Hex · sRGB" : "OKLCH · P3"}</h3>
          <CopyButton key={gamut} label={"Copy " + value} value={value}>
            <span>{value}</span>
          </CopyButton>
        </div>
        <div className={styles.contrast}>
          <h3>Text contrast</h3>
          <div>{contrast(pair)}</div>
        </div>
      </div>
    </section>
  );
});
