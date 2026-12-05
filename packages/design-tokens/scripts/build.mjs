import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const tokensPath = path.join(root, "tokens.json");
const distPath = path.join(root, "dist");

const tokens = JSON.parse(await readFile(tokensPath, "utf8"));
const palette = tokens.color.palette;

const resolve = (value) => palette[value] ?? value;

const semantic = Object.fromEntries(
  Object.entries(tokens.color.semantic).map(([name, value]) => [name, resolve(value)])
);

const moneyStates = Object.fromEntries(
  Object.entries(tokens.moneyStates).map(([name, state]) => [
    name,
    {
      ...state,
      foreground: resolve(state.foreground),
      background: resolve(state.background),
      line: resolve(state.line)
    }
  ])
);

const resolved = {
  meta: tokens.meta,
  color: { palette, semantic },
  moneyStates,
  typography: tokens.typography,
  space: tokens.space,
  size: tokens.size,
  radius: tokens.radius,
  elevation: tokens.elevation,
  motion: tokens.motion,
  icons: tokens.icons
};

const cssVariables = {};
const css = [":root {"];

const add = (name, value) => {
  cssVariables[name] = value;
  css.push(`  ${name}: ${value};`);
};

for (const [name, value] of Object.entries(palette)) add(`--color-${name}`, value);
for (const [name, value] of Object.entries(semantic)) add(`--color-${name}`, value);

add("--font-arabic", tokens.typography.fontFamily.arabic);
add("--font-latin", tokens.typography.fontFamily.latin);
add("--weight-regular", String(tokens.typography.weight.regular));
add("--weight-semibold", String(tokens.typography.weight.semibold));

for (const [name, style] of Object.entries(tokens.typography.scale)) {
  add(`--type-${name}-size`, `${style.size}px`);
  add(`--type-${name}-line-height-latin`, `${style.lineHeightLatin}px`);
  add(`--type-${name}-line-height-arabic`, `${style.lineHeightArabic}px`);
  add(`--type-${name}-weight`, String(style.weight));
}

for (const [name, value] of Object.entries(tokens.space)) add(`--${name}`, `${value}px`);
for (const [name, value] of Object.entries(tokens.size)) add(`--size-${name}`, `${value}px`);
for (const [name, value] of Object.entries(tokens.radius)) add(`--${name}`, `${value}px`);

for (const [name, value] of Object.entries(tokens.motion)) {
  if (name.startsWith("duration-")) add(`--${name}`, `${value}ms`);
  else if (name.startsWith("easing-")) add(`--${name}`, value);
}

add("--elevation-e0-border", tokens.elevation.e0.border);
add("--elevation-e1-border", tokens.elevation.e1.border);
add("--elevation-e2-border", tokens.elevation.e2.border);
add("--elevation-e2-shadow", tokens.elevation.e2.shadow);
add("--elevation-scrim", tokens.elevation.scrim.background);

css.push("}", "");

await mkdir(distPath, { recursive: true });
await writeFile(path.join(distPath, "tokens.css"), `${css.join("\n")}\n`, "utf8");
await writeFile(
  path.join(distPath, "tokens.js"),
  `export const tokens = ${JSON.stringify(resolved, null, 2)};\n\nexport const cssVariables = ${JSON.stringify(cssVariables, null, 2)};\n`,
  "utf8"
);
await writeFile(path.join(distPath, "tokens.json"), `${JSON.stringify(resolved, null, 2)}\n`, "utf8");
await copyFile(path.join(root, "src", "tokens.d.ts"), path.join(distPath, "tokens.d.ts"));

console.log(`Built ${Object.keys(palette).length} palette colors, ${Object.keys(semantic).length} semantic colors and ${Object.keys(tokens.typography.scale).length} type styles.`);
