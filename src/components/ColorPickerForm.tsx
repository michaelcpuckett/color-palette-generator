"use client";

import { useState, type CSSProperties } from "react";
import { formatOffset, harmonyOptions, previewSwatch, rotatedHue, toggleHarmony } from "@/palette";
import type { HarmonySelection, HarmonyType } from "@/types";
import { Icon } from "./Controls";
import styles from "./ColorPickerForm.module.css";

type Options = {
  hueAngle: number;
  chromaValue: number;
  numSwatches: number;
  selectedAngles: HarmonySelection;
};

function Slider({ name, label, value, min, max, step = 1, track, onChange }: {
  name: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  track: string;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const display = step === 1 ? String(value) : value.toFixed(2);
  const degrees = name === "hueAngle";

  function commit() {
    if (draft?.trim() && Number.isFinite(Number(draft))) {
      const rounded = Math.round(Number(draft) / step) * step;
      onChange(Number(Math.min(max, Math.max(min, rounded)).toFixed(2)));
    }
    setDraft(undefined);
  }

  return (
    <div className={styles.control}>
      <label htmlFor={name}>{label}</label>
      <div className={styles.number}>
        <input aria-label={label + " value"} type="number" min={min} max={max} step={step}
          value={draft ?? display}
          onFocus={e => e.target.select()}
          onChange={e => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={e => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setDraft(undefined);
          }} />
        {degrees && draft === undefined && (
          <span style={{ left: `calc(50% + ${(display.length - 1) / 2}ch)` }}>°</span>
        )}
      </div>
      <input id={name} name={name} type="range" min={min} max={max} step={step}
        value={value} aria-valuetext={display + (degrees ? " degrees" : "")}
        style={{ "--fill": track } as CSSProperties}
        onChange={e => onChange(e.target.valueAsNumber)} />
    </div>
  );
}

const hueGradient = "linear-gradient(to right, " +
  Array.from({length: 25}, (_, i) => `oklch(72% 0.19 ${i * 15})`).join(",") + ")";

export function ColorPickerForm({ options, onChange }: {
  options: Options;
  onChange: (options: Options) => void;
}) {
  const { hueAngle, chromaValue, numSwatches, selectedAngles } = options;
  const percent = ((numSwatches - 3) / 38) * 100;

  function toggle(type: HarmonyType, angle: number) {
    onChange({ ...options, selectedAngles: toggleHarmony(selectedAngles, type, angle) });
  }

  return (
    <section className="card" aria-label="Palette settings">
      <div className={styles.sliders}>
        <Slider name="hueAngle" label="Hue" value={hueAngle} min={0} max={360}
          track={hueGradient} onChange={hueAngle => onChange({ ...options, hueAngle })} />
        <Slider name="chromaValue" label="Chroma" value={chromaValue}
          min={0} max={0.3} step={0.01}
          track={`linear-gradient(to right, oklch(75% 0 0), oklch(62% 0.30 ${hueAngle}))`}
          onChange={chromaValue => onChange({ ...options, chromaValue })} />
        <Slider name="numSwatches" label="Swatches" value={numSwatches} min={3} max={41}
          track={`linear-gradient(to right, var(--ink) ${percent}%, var(--track) ${percent}%)`}
          onChange={numSwatches => onChange({ ...options, numSwatches })} />
      </div>
      <div className={styles.harmonies} role="group" aria-labelledby="harmonies">
        <h2 id="harmonies">Harmonies</h2>
        <div className={styles.angles}>
          {harmonyOptions.map(({ type, label, angle }) => {
            const hue = rotatedHue(hueAngle, angle);
            const offset = formatOffset(angle);
            const { srgb, p3 } = previewSwatch(chromaValue, hue);
            const checked = selectedAngles[type]?.includes(angle) ?? false;
            return (
              <button key={type + angle} type="button" aria-pressed={checked}
                aria-label={`${label} ${offset}, hue ${hue}°`}
                onClick={() => toggle(type, angle)}>
                <span className={styles.dot} aria-hidden="true" style={{
                  "--preview": srgb.background,
                  "--preview-text": srgb.text,
                  "--preview-p3": p3.background,
                  "--preview-text-p3": p3.text,
                } as CSSProperties}>
                  {checked && <Icon name="check" size={17} />}
                </span>
                <span>{label}</span>
                <span className={styles.result}>{offset} → {hue}°</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
