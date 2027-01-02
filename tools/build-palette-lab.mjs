import { readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { generatePalettes } from "../src/palette.ts";
import { inputs, measure } from "./evaluate-palettes.mjs";
import { variants, experiment, inspect } from "./palette-experiments.mjs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

function score(palette, gamut, input, details) {
  const m = measure(palette, gamut, input);
  return {
    spacing: m.spacingCV,
    bend: m.maxChromaBend,
    range: details.span,
    light: details.coords[0][0],
    contrast: details.colors[0].contrastWCAG21(details.colors.at(-1)),
    failures: m.contrastErrors + m.duplicates + m.lightnessErrors + m.gamutErrors + (m.brandErrors ?? 0),
  };
}

function summarize(rows) {
  const scores = {};
  for (const metric of ["spacing", "bend", "range", "light", "contrast"]) {
    const percentile = (key, p) => rows.map(r => r[key][metric]).sort((a, b) => a - b)[Math.ceil(rows.length * p) - 1];
    const changes = rows.map(({ id, control, candidate }) => ({
      id, delta: candidate[metric] - control[metric],
    })).sort((a, b) => a.delta - b.delta);
    scores[metric] = {
      median: [percentile("control", 0.5), percentile("candidate", 0.5)],
      p95: [percentile("control", 0.95), percentile("candidate", 0.95)],
      up: changes.filter(c => c.delta > 1e-8).length,
      down: changes.filter(c => c.delta < -1e-8).length,
      increase: changes.filter(c => c.delta > 1e-8).slice(-3).reverse(),
      decrease: changes.filter(c => c.delta < -1e-8).slice(0, 3),
    };
  }
  return {
    count: rows.length, scores,
    failures: rows.filter(r => r.candidate.failures).map(r => r.id),
    worst: rows.toSorted((a, b) => b.candidate.spacing - a.candidate.spacing).slice(0, 3).map(r => r.id),
  };
}

function study() {
  const groups = {};
  let count = 0;
  for (const input of inputs()) {
    const { startingColor, hueAngle, chromaValue } = input;
    const type = startingColor ? "brand" : "generated";
    const id = startingColor?.hex ?? `h${hueAngle}/c${chromaValue}`;
    for (const scale of ["standard", "fine"]) {
      const options = { ...input, scale };
      const [palette] = generatePalettes(options, "separate");
      const production = startingColor && generatePalettes(options)[0];
      for (const gamut of ["srgb", "p3"]) {
        const source = inspect(palette, gamut);
        const control = score(palette, gamut, input, source);
        if (control.failures) throw new Error("Control failed at " + id);
        for (const variant of Object.keys(variants)) {
          if (!startingColor && ["balance", "redistribute"].includes(variant)) continue;
          const next = variant === "redistribute" ? production : experiment(palette, gamut, options, variant, source);
          const candidate = score(next, gamut, input, inspect(next, gamut));
          const key = [variant, type, scale, gamut].join("/");
          (groups[key] ??= []).push({ id, control, candidate });
        }
      }
    }
    if (++count % 500 === 0) console.log("Measured", count, "inputs");
  }
  return Object.fromEntries(Object.entries(groups).map(([key, rows]) => [key, summarize(rows)]));
}

// Bundle local ES modules so the report opens from disk without a server.
const moduleUrl = code => "data:text/javascript;base64," + Buffer.from(code).toString("base64");
const palette = stripTypeScriptTypes(read("../src/palette.ts"));
const imports = {
  "colorjs.io": moduleUrl(read(import.meta.resolve("colorjs.io/dist/color.min.js"))),
  "palette": moduleUrl(palette),
  "experiments": moduleUrl(read("./palette-experiments.mjs").replace('"../src/palette.ts"', '"palette"')),
};
const cache = new URL("./palette-lab-results.json", import.meta.url);
const summary = process.argv.includes("--render") ? JSON.parse(readFileSync(cache, "utf8")) : study();
if (!process.argv.includes("--render")) writeFileSync(cache, JSON.stringify(summary, null, 2) + "\n");
const html = read("./palette-lab.template.html")
  .replace("/* LICENSE */", () => read("../node_modules/colorjs.io/LICENSE"))
  .replace("/* IMPORTS */", () => JSON.stringify({ imports }))
  .replace("/* RESULTS */", () => JSON.stringify(summary));
writeFileSync(new URL("./palette-lab.html", import.meta.url), html);
console.log("Saved tools/palette-lab.html");
for (const [key, { failures, scores }] of Object.entries(summary)) {
  console.log(key, failures.length, ...Object.values(scores).map(s => s.median.map(v => v.toFixed(5)).join("/")));
}
