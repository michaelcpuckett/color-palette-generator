"use client";

import type { GeneratorOptions } from "@/configuration";
import {
  formatOffset,
  harmonyOptions,
  harmonyPresets,
  hasCrowdedShades,
  normalizeHex,
  parseStartingColor,
  presetState,
  previewSwatch,
  rotatedHue,
  shadeSteps,
  startingLevel,
  toggleHarmony,
  togglePreset,
} from "@/palette";
import type { Gamut, ISwatchPalette, Swatch } from "@/types";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import styles from "./ColorPickerForm.module.css";
import { Icon } from "./Controls";

function Slider({
  name,
  label,
  value,
  min,
  max,
  step = 1,
  track,
  disabled,
  onChange,
}: {
  name: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  track: string;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const degrees = name === "hueAngle";
  const percent = name === "lightness";
  const display = degrees ? String(Math.round(value))
    : percent ? String(Number(value.toFixed(1)))
    : value.toFixed(3).replace(/0$/, "");

  function commit() {
    if (draft?.trim() && Number.isFinite(Number(draft))) {
      const rounded = Math.round(Number(draft) / step) * step;
      onChange(Number(Math.min(max, Math.max(min, rounded)).toFixed(3)));
    }
    setDraft(undefined);
  }

  return (
    <div
      className={styles.control}
      title={disabled ? "Unlock the brand color to edit " + label : undefined}
    >
      <label htmlFor={name}>{label}</label>
      <div className={styles.number}>
        <input
          aria-label={label + " value"}
          type="number"
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          value={draft ?? display}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setDraft(undefined);
          }}
        />
        {(degrees || percent) && draft === undefined && (
          <span style={{ left: `calc(50% + ${(display.length - 1) / 2}ch)` }}>
            {degrees ? "°" : "%"}
          </span>
        )}
      </div>
      <input
        id={name}
        name={name}
        type="range"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={display}
        aria-valuetext={display + (degrees ? " degrees" : percent ? " percent" : "")}
        style={{ "--fill": track } as CSSProperties}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </div>
  );
}

const hueGradient =
  "linear-gradient(to right, " +
  Array.from({ length: 25 }, (_, i) => `oklch(72% 0.19 ${i * 15})`).join(",") +
  ")";

type PickerProps = {
  options: GeneratorOptions;
  onChange: (options: GeneratorOptions) => void;
};

function StartingColorField({
  options,
  onChange,
  base,
  swatches,
}: PickerProps & { base: Swatch; swatches: Swatch[] }) {
  const hexInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState(false);
  const hex = normalizeHex(base.srgb.background)!;
  const locked = options.startingColor?.locked ?? false;
  const value = draft ?? (options.startingColor ? hex.toUpperCase() : "");
  const hasBrandColor = options.startingColor && value.trim() !== "";
  const manual = options.brandShade !== undefined;
  const autoLevel = manual ? startingLevel(options, options.scale) : base.level;
  const crowded = manual && base.level !== autoLevel && hasCrowdedShades(swatches, base.level);

  function cancel() {
    setDraft(undefined);
    setError(false);
  }

  function apply(value: string) {
    if (!value.trim() || value.trim() === "#") {
      cancel();
      if (options.startingColor) {
        onChange({ ...options, startingColor: undefined });
      }
      return;
    }
    const startingColor = parseStartingColor(value);
    if (!startingColor) {
      setError(true);
      return;
    }
    cancel();
    onChange({ ...options, startingColor });
  }

  function toggleLock() {
    if (options.startingColor?.locked) {
      onChange({
        ...options,
        startingColor: { ...options.startingColor, locked: false },
      });
    } else {
      // Lock the current chip, including any slider edits since unlocking.
      apply(hex);
    }
  }

  return (
    <div>
      <div className={styles.scale}>
        <div className={styles.brandLabel}>
          <label htmlFor="startingHex">Brand color</label>
          {hasBrandColor ? (
            <>
              <span hidden id="brandStatus">
                {locked ? "Locked at " : ""}Primary {base.level}
              </span>
              <select
                className={styles.brandShade}
                aria-label="Brand shade"
                aria-describedby="hexHint"
                title="Choose the Primary shade for your brand color"
                value={manual ? base.level : "auto"}
                onChange={(e) => onChange({
                  ...options,
                  brandShade: e.target.value === "auto" ? undefined : Number(e.target.value),
                })}
              >
                <option value="auto">Auto · {autoLevel}</option>
                {swatches.map(({ level }) => (
                  <option key={level} value={level}>Primary {level}</option>
                ))}
              </select>
            </>
          ) : (
            <span className={styles.range} id="brandStatus">Optional hex color</span>
          )}
        </div>
        <div className={styles.hex}>
          <span className={styles.picker}>
            <input
              type="color"
              aria-label="Choose brand color"
              title="Choose brand color"
              value={hex}
              onChange={(e) => apply(e.target.value)}
            />
            {!hasBrandColor && <Icon name="dropper" />}
          </span>
          <input
            ref={hexInput}
            id="startingHex"
            type="text"
            autoComplete="off"
            spellCheck={false}
            aria-describedby="brandStatus hexHint"
            aria-invalid={error}
            placeholder="Hex color"
            value={value}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              const value = e.target.value;
              // Wait for blur or Enter before treating three typed digits as shorthand.
              if (!value.trim() || /^#?[a-f0-9]{6}$/i.test(value.trim())) {
                apply(value);
              } else {
                setDraft(value);
                setError(!/^#?[a-f0-9]{0,6}$/i.test(value.trim()));
              }
            }}
            onPaste={(e) => {
              const value = e.clipboardData.getData("text");
              if (normalizeHex(value)) {
                e.preventDefault();
                apply(value);
              }
            }}
            onBlur={() => {
              if (draft && (draft.trim() === "#" || normalizeHex(draft))) apply(draft);
              else cancel();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && draft !== undefined) apply(draft);
              if (e.key === "Escape") cancel();
            }}
          />
          {value && (
            <button
              type="button"
              className={styles.clear}
              aria-label="Clear brand color"
              title="Clear brand color"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                apply("");
                hexInput.current?.focus();
              }}
            >
              <Icon name="close" size={16} />
            </button>
          )}
          {hasBrandColor && (
            <button
              type="button"
              aria-label="Lock brand color"
              aria-pressed={locked}
              aria-describedby="brandStatus"
              onClick={toggleLock}
              title={
                locked ? "Unlock to edit Hue, Chroma and Lightness" : "Lock brand color"
              }
            >
              <Icon name={locked ? "lock" : "unlock"} size={17} />
            </button>
          )}
        </div>
      </div>
      <div id="hexHint" role="status" className={styles.note}>
        {error ? "Enter a 3- or 6-digit hex color, such as #2563EB." : hasBrandColor && crowded ? (
          <>
            <Icon name="info" size={16} />
            <span>Some shades are close together. Try Auto · {autoLevel} for more contrast between shades.</span>
          </>
        ) : null}
      </div>
    </div>
  );
}

// Match the tab order to the clockwise positions, starting next to Primary.
const clockwise = [...harmonyOptions].sort(
  (a, b) => rotatedHue(0, a.angle) - rotatedHue(0, b.angle),
);

function HarmonyWheel({
  options,
  onChange,
  gamut,
  base,
}: PickerProps & { gamut: Gamut; base: Swatch }) {
  const { hueAngle, chromaValue, selectedAngles, lightness } = options;
  const [hovered, setHovered] = useState<number>();
  const [focused, setFocused] = useState<number>();
  const preview = clockwise.find(({ angle }) => angle === (hovered ?? focused));

  // Hover and focus only change the readout. Recompute gamut mapping on color edits.
  const slices = useMemo(() => {
    const styles: Record<number, CSSProperties> = {};
    for (const { angle } of [{ angle: 0 }, ...clockwise]) {
      const pair =
        angle === 0
          ? base[gamut]
          : previewSwatch(
              chromaValue,
              rotatedHue(hueAngle, angle),
              lightness,
            )[gamut];
      styles[angle] = {
        "--angle": `${angle}deg`,
        "--preview": pair.background,
        "--preview-text": pair.text,
      } as CSSProperties;
    }
    return styles;
  }, [base, chromaValue, hueAngle, gamut, lightness]);

  return (
    <div className={styles.wheel} role="group" aria-label="Harmonies">
      <span
        className={styles.slice}
        style={slices[0]}
        title={`Primary, hue ${Math.round(hueAngle)}°`}
      >
        <span>Base</span>
      </span>
      {clockwise.map(({ type, label, angle }) => {
        const checked = selectedAngles[type]?.includes(angle) ?? false;
        const offset = formatOffset(angle);
        return (
          <button
            key={angle}
            type="button"
            className={styles.slice}
            style={slices[angle]}
            aria-pressed={checked}
            aria-label={`${label} ${offset}, hue ${rotatedHue(Math.round(hueAngle), angle)}°`}
            onPointerMove={() => setHovered(angle)}
            onPointerLeave={() => setHovered(undefined)}
            onFocus={() => {
              setHovered(undefined);
              setFocused(angle);
            }}
            onBlur={() => setFocused(undefined)}
            onClick={() =>
              onChange({
                ...options,
                selectedAngles: toggleHarmony(selectedAngles, type, angle),
              })
            }
          >
            <span>{checked ? <Icon name="check" size={22} /> : offset}</span>
          </button>
        );
      })}
      <div className={styles.hub} aria-hidden="true">
        <strong>{preview?.label ?? "Harmonies"}</strong>
        <span>
          {preview
            ? `${formatOffset(preview.angle)} → ${rotatedHue(Math.round(hueAngle), preview.angle)}°`
            : "Select a color"}
        </span>
      </div>
    </div>
  );
}

function HarmonyPresets({ options, onChange }: PickerProps) {
  return (
    <div className={styles.presets} role="group" aria-label="Harmony presets">
      {harmonyPresets.map((preset) => {
        const angles = preset.members.map(({ angle }) => angle);
        const description =
          preset.label + " · " + angles.map(formatOffset).join(", ");
        return (
          <button
            key={preset.label}
            type="button"
            title={description}
            aria-label={description}
            aria-pressed={presetState(options.selectedAngles, preset)}
            onClick={() =>
              onChange({
                ...options,
                selectedAngles: togglePreset(options.selectedAngles, preset),
              })
            }
          >
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <circle
                cx="12"
                cy="12"
                r="9"
                stroke="currentColor"
                strokeWidth="1.3"
                fill="none"
                opacity=".5"
              />
              {[0, ...angles].map((angle) => (
                <circle
                  key={angle}
                  cx="12"
                  cy="3"
                  r={angle ? 1.9 : 2.35}
                  fill="currentColor"
                  transform={`rotate(${angle} 12 12)`}
                />
              ))}
            </svg>
            {preset.label}
          </button>
        );
      })}
    </div>
  );
}

export function ColorPickerForm({
  options,
  onChange,
  gamut,
  primary,
  supportsP3,
  onGamutChange,
}: PickerProps & {
  primary: ISwatchPalette;
  gamut: Gamut;
  supportsP3?: boolean;
  onGamutChange: (gamut: Gamut) => void;
}) {
  const { hueAngle, chromaValue, lightness, scale } = options;
  const locked = options.startingColor?.locked ?? false;
  const step = shadeSteps[scale];
  const base = primary.swatches.find(
    (swatch) => swatch.level === (primary.baseLevel ?? 500),
  )!;

  return (
    <section
      className={`card ${styles.settings}`}
      aria-label="Palette settings"
    >
      <div className={styles.sliders}>
        <StartingColorField options={options} onChange={onChange} base={base} swatches={primary.swatches} />
        <Slider
          name="hueAngle"
          label="Hue"
          disabled={locked}
          value={hueAngle}
          min={0}
          max={360}
          track={hueGradient}
          onChange={(hueAngle) => onChange({ ...options, hueAngle })}
        />
        <Slider
          name="chromaValue"
          label="Chroma"
          disabled={locked}
          value={chromaValue}
          min={0}
          max={0.33}
          step={0.001}
          track={`linear-gradient(to right, oklch(75% 0 0), oklch(62% 0.33 ${hueAngle}))`}
          onChange={(chromaValue) => onChange({ ...options, chromaValue })}
        />
        <Slider
          name="lightness"
          label="Lightness"
          disabled={locked}
          value={lightness * 100}
          min={0}
          max={100}
          step={0.1}
          track={`linear-gradient(to right, #000, oklch(25% ${chromaValue} ${hueAngle}), oklch(50% ${chromaValue} ${hueAngle}), oklch(75% ${chromaValue} ${hueAngle}), #fff)`}
          onChange={(value) => onChange({ ...options, lightness: Math.round(value * 10) / 1000 })}
        />
        <div className={styles.scale}>
          <div>
            <span id="shade-scale">Shade scale</span>
            <span className={styles.range} aria-live="polite">
              {1000 / step - 1} shades · {step}–{1000 - step}
            </span>
          </div>
          <div className="segment" role="group" aria-labelledby="shade-scale">
            <button
              type="button"
              aria-pressed={scale === "standard"}
              onClick={() => onChange({ ...options, scale: "standard" })}
            >
              Standard
            </button>
            <button
              type="button"
              aria-pressed={scale === "fine"}
              onClick={() => onChange({ ...options, scale: "fine" })}
            >
              Fine
            </button>
          </div>
        </div>
        <div>
          <div className={styles.scale}>
            <span id="gamut-label">Color preview</span>
            <div className="segment" role="group" aria-labelledby="gamut-label">
              <button
                type="button"
                aria-pressed={gamut === "srgb"}
                onClick={() => onGamutChange("srgb")}
              >
                Hex · sRGB
              </button>
              <button
                type="button"
                aria-pressed={gamut === "p3"}
                aria-describedby={
                  supportsP3 === false ? "gamut-note" : undefined
                }
                onClick={() => onGamutChange("p3")}
              >
                Display P3
              </button>
            </div>
          </div>
          <div className={styles.note} id="gamut-note" role="status">
            {supportsP3 === false && (
              <>
                <Icon name="info" size={16} />
                <span>
                  This screen can’t show the full Display P3 gamut. P3 previews
                  are approximate.
                </span>
              </>
            )}
          </div>
        </div>
      </div>
      <HarmonyWheel
        options={options}
        onChange={onChange}
        gamut={gamut}
        base={base}
      />
      <HarmonyPresets options={options} onChange={onChange} />
    </section>
  );
}
