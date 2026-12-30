"use client";

import Color from "colorjs.io";
import { memo, useRef, type KeyboardEvent } from "react";
import { signedOffset, swatchProperties } from "@/palette";
import type { PaletteView } from "@/configuration";
import type { ColorPair, ISwatchPalette } from "@/types";
import { CopyButton, Icon } from "./Controls";
import styles from "./SwatchPalette.module.css";

function contrast(pair: ColorPair) {
  const ratio = new Color(pair.background).contrastWCAG21(pair.text);
  return <>{ratio.toFixed(2)}:1 <span className={styles.grade}>{ratio >= 7 ? "AAA" : "AA"}</span></>;
}

export const SwatchPalette = memo(function SwatchPalette({ swatchPalette, hue, view, onChange }: {
  swatchPalette: ISwatchPalette;
  hue: number;
  view: PaletteView;
  onChange: (angle: number, view: PaletteView) => void;
}) {
  const { label, cssIdentifier, swatches } = swatchPalette;
  const { level, grid, showText } = view;
  const angle = signedOffset(swatchPalette.angleOffset);
  const ramp = useRef<HTMLDivElement>(null);
  const last = swatches.length - 1;
  const index = Math.round(level * last / 1000);
  const selected = swatches[index];
  const { background, text } = swatchProperties(cssIdentifier, selected.level);
  const hex = selected.srgb.background.toUpperCase();
  const oklch = selected.p3.background;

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
        {swatches.map(({ level, srgb }, i) => {
          const props = swatchProperties(cssIdentifier, level);
          // When columns get narrow, keep evenly distributed reference labels.
          const tick = (divisions: number) =>
            Math.round(Math.round(i / last * divisions) * last / divisions) === i;
          return (
            <button type="button" key={level} role="radio" aria-checked={index === i}
              aria-label={`Shade ${level}, ${srgb.background}`}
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
              </span>
              <span className={styles.level}
                data-medium={tick(Math.min(10, Math.floor(last / 2)))}
                data-sparse={tick(Math.min(4, Math.max(1, Math.floor(last / 3))))}>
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
        <div className={styles.hex}>
          <h3>Hex · sRGB</h3>
          <CopyButton label={"Copy " + hex} value={hex}>{hex}</CopyButton>
        </div>
        <div className={styles.oklch}>
          <h3>OKLCH · P3</h3>
          <CopyButton label={"Copy " + oklch} value={oklch}>
            <span>{oklch}</span>
          </CopyButton>
        </div>
        <div className={styles.contrast}>
          <h3>Text contrast</h3>
          <div className={styles.srgb}>{contrast(selected.srgb)}</div>
          <div className={styles.p3}>{contrast(selected.p3)}</div>
        </div>
      </div>
    </section>
  );
});
