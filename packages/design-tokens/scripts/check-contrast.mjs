import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const tokens = JSON.parse(await readFile(path.join(root, "tokens.json"), "utf8"));
const palette = tokens.color.palette;
const dist = path.join(root, "dist");

const failures = [];
const warnings = [];

const isHex = (value) => /^#[0-9a-fA-F]{6}$/.test(value);

const channel = (value) => {
  const normalized = value / 255;
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex) => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

const ratio = (foreground, background) => {
  const a = luminance(foreground);
  const b = luminance(background);
  const light = Math.max(a, b);
  const dark = Math.min(a, b);
  return (light + 0.05) / (dark + 0.05);
};

const resolve = (value) => palette[value] ?? value;

const rows = [];
for (const pair of tokens.contrastPairs) {
  const foreground = resolve(pair.foreground);
  const background = resolve(pair.background);

  if (!isHex(foreground) || !isHex(background)) {
    failures.push(`${pair.role}: colors must resolve to 6-digit hex (got ${foreground} / ${background})`);
    continue;
  }

  if (pair.exempt) {
    rows.push({ ...pair, foreground, background, actual: null, pass: true, note: "Exempt" });
    continue;
  }

  const actual = Number(ratio(foreground, background).toFixed(2));
  const pass = actual >= pair.min;
  rows.push({ ...pair, foreground, background, actual, pass, note: pass ? "Pass" : "Fail" });
  if (!pass) failures.push(`${pair.role}: ${actual}:1 is below the required ${pair.min}:1`);
}

for (const [name, state] of Object.entries(tokens.moneyStates)) {
  for (const field of ["foreground", "background", "line", "icon", "labelKey", "helperKey"]) {
    if (!state[field]) failures.push(`moneyStates.${name}: missing ${field}`);
  }
  if (state.colorOnly !== false) failures.push(`moneyStates.${name}: colorOnly must be false`);
  if (!tokens.icons[state.icon]) failures.push(`moneyStates.${name}: icon "${state.icon}" is not in icons`);
}

for (const [name, value] of Object.entries(tokens.color.semantic)) {
  if (!isHex(resolve(value)) && !String(value).startsWith("rgba(")) {
    failures.push(`semantic.${name}: unresolved color "${value}"`);
  }
}

for (const [name, value] of Object.entries(palette)) {
  if (!isHex(value)) failures.push(`palette.${name}: "${value}" is not a 6-digit hex`);
}

const report = [
  "# Design Token Contrast Report",
  "",
  `Generated from \`tokens.json\` for **${tokens.meta.name}** v${tokens.meta.version}.`,
  "",
  "WCAG 2.2 AA: 4.5:1 for normal text; 3:1 for large text, UI boundaries and icons. Disabled text is exempt but always carries a written reason.",
  "",
  "| Role | Foreground | Background | Ratio | Required | Result |",
  "|---|---|---|---|---|---|",
  ...rows.map(
    (row) =>
      `| ${row.role} | \`${row.foreground}\` | \`${row.background}\` | ${row.actual === null ? "exempt" : `${row.actual}:1`} | ${row.min === null ? "exempt" : `${row.min}:1`} | ${row.pass ? row.note : "**Fail**"} |`
  ),
  "",
  `**Summary:** ${rows.length - failures.length}/${rows.length} pairs pass; ${failures.length} failure(s).`,
  ""
];

if (warnings.length) {
  report.push("## Warnings", "", ...warnings.map((warning) => `- ${warning}`), "");
}

await mkdir(dist, { recursive: true });
await writeFile(path.join(dist, "contrast-report.md"), report.join("\n"), "utf8");
await writeFile(
  path.join(dist, "contrast-report.json"),
  `${JSON.stringify({ generatedFrom: tokens.meta.version, rows, failures, warnings }, null, 2)}\n`,
  "utf8"
);

console.log(report.join("\n"));

if (failures.length) {
  console.error(`\n${failures.length} contrast or token failure(s).`);
  process.exit(1);
}
