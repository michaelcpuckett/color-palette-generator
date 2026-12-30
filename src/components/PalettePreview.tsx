"use client";

import { useId, useState, type CSSProperties } from "react";
import { defaultView, type Configuration } from "@/configuration";
import { signedOffset, swatchProperties } from "@/palette";
import type { ISwatchPalette } from "@/types";
import styles from "./PalettePreview.module.css";

const example = {
  title: "Morning at the lake",
  caption: "The trail was quiet except for the sound of water.",
  birds: true,
};

function Lake({ birds }: { birds: boolean }) {
  const sky = useId();
  const pine = useId();
  return (
    <svg className={styles.lake} viewBox="0 0 480 210" preserveAspectRatio="xMidYMid slice"
      role="img" aria-label={`Sunrise over a mountain lake${birds ? " with birds in flight" : ""}`}>
      <defs>
        <linearGradient id={sky} x2="0" y2="1">
          <stop stopColor="var(--sky)" />
          <stop offset="1" stopColor="var(--horizon)" />
        </linearGradient>
        <path id={pine} d="M0 0l-8 26 4-2-10 22 7-3-12 24 16-4v12h6V63l16 4-12-24 7 3-10-22 4 2Z" />
      </defs>
      <rect width="480" height="140" fill={`url(#${sky})`} />
      <circle cx="302" cy="79" r="42" fill="var(--white)" />
      <path fill="var(--ridge)" d="M0 95 84 46l65 48 62-36 55 45 37-14 62 23 115-70v98H0Z" />
      <path fill="var(--hills)" d="M0 62Q70 77 114 110L200 91l81 38 75-46 26 10 98-49v96H0Z" />
      <path fill="var(--shore)" d="M0 91q80 0 139 28l80 17H0Zm480-20-92 39-66 26h158Z" />
      <path fill="var(--water)" d="M0 135h480v75H0Z" />
      <path fill="var(--white)" opacity=".7" d="M254 136h88l-63 3Zm27 8h55l-29 3Zm-17 8h52l-16 3Zm20 9h41l-26 3Zm-8 12h39l-18 2Z" />
      <g fill="var(--forest)">
        <path d="M0 133q105 21 172 50l93 27H0Zm480 13-116 33-93 31h209Z" />
        <use href={`#${pine}`} transform="translate(19 29) scale(1.85)" />
        <use href={`#${pine}`} transform="translate(58 66) scale(1.35)" />
        <use href={`#${pine}`} transform="translate(90 111) scale(.85)" />
        <use href={`#${pine}`} transform="translate(122 137) scale(.6)" />
        <use href={`#${pine}`} transform="translate(405 132) scale(.6)" />
        <use href={`#${pine}`} transform="translate(441 93)" />
        <use href={`#${pine}`} transform="translate(470 68) scale(1.3)" />
      </g>
      {birds && <path fill="none" stroke="var(--forest)" strokeWidth="2.5" strokeLinecap="round"
        d="M135 45q8-2 13 5 3-9 11-10m11-16q7 0 10 5 5-7 11-6m-82 4q5 0 8 4 2-6 8-6" />}
    </svg>
  );
}

export function PalettePreview({ palettes, views }: {
  palettes: ISwatchPalette[];
  views: Configuration["views"];
}) {
  const [card, setCard] = useState(example);
  const [primary, accent = primary] = palettes;
  const secondary = palettes.at(-1)!;
  const color = (palette: ISwatchPalette, level: number) =>
    `var(${swatchProperties(palette.cssIdentifier, level).background})`;
  const selected = (palette: ISwatchPalette) =>
    views[signedOffset(palette.angleOffset)]?.level ?? defaultView.level;
  const stops = palettes.map(palette => color(palette, selected(palette)));
  const style = {
    "--backdrop": stops.length === 1 ? stops[0] : `linear-gradient(120deg, ${stops.join(", ")})`,
    "--action": stops[0],
    "--action-text": `var(${swatchProperties(primary.cssIdentifier, selected(primary)).text})`,
    "--sky": color(primary, 300),
    "--horizon": color(accent, 100),
    "--ridge": color(accent, 400),
    "--hills": color(secondary, 500),
    "--shore": color(primary, 700),
    "--water": color(secondary, 200),
    "--forest": color(primary, 900),
  } as CSSProperties;

  return (
    <section className={styles.preview} style={style} aria-label="Palette preview">
      <div className={styles.example}>
        <article className={styles.postcard}>
          <Lake birds={card.birds} />
          <div>
            <h3>{card.title}</h3>
            <p>{card.caption}</p>
          </div>
        </article>
        <form className={styles.form} aria-label="Edit example postcard"
          onSubmit={event => event.preventDefault()}
          onReset={event => { event.preventDefault(); setCard(example); }}>
          <h2>Postcard preview</h2>
          <label>Title
            <input value={card.title} maxLength={48}
              onChange={event => setCard({ ...card, title: event.target.value })} />
          </label>
          <label>Caption
            <textarea rows={2} value={card.caption} maxLength={120}
              onChange={event => setCard({ ...card, caption: event.target.value })} />
          </label>
          <div className={styles.actions}>
            <label>
              <input type="checkbox" checked={card.birds}
                onChange={event => setCard({ ...card, birds: event.target.checked })} />
              Show birds
            </label>
            <button type="reset">Reset card</button>
          </div>
        </form>
      </div>
    </section>
  );
}
