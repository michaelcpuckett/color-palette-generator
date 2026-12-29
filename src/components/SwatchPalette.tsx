import { swatchProperties } from "@/palette";
import type { ISwatchPalette } from "@/types";
import styles from "./SwatchPalette.module.css";

export function SwatchPalette({
  swatchPalette: { label, cssIdentifier, swatches, angleOffset },
}: {
  swatchPalette: ISwatchPalette;
}) {
  return (
    <>
      <h3>
        {label} - {angleOffset}°
      </h3>
      <ul role="list" className={styles.swatches}>
        {swatches.map(({ level }) => {
          const { background, text } = swatchProperties(cssIdentifier, level);
          return (
            <li key={level} className={`swatch swatch--${level}`}>
              <div
                aria-hidden="true"
                style={{
                  backgroundColor: `var(${background})`,
                  color: `var(${text})`,
                }}
              >
                Aa
              </div>
              <small>
                <span className="visually-hidden">Swatch </span>
                {level}
              </small>
            </li>
          );
        })}
      </ul>
    </>
  );
}
