#!/usr/bin/env node
/**
 * The console's colour contract.
 *
 * A typechecker cannot see that a colour variable changed role: `brandSoft` was
 * mint *text* in the dark theme and became a pale lavender *tint* in the paper
 * one, so course codes and prices stayed the same variable and went to roughly
 * 1.2:1. Nothing failed; the text was simply invisible. This script reads the
 * tokens out of app/globals.css and measures every pair the stylesheet actually
 * puts together, so that change fails a check instead of a reader.
 *
 *   node scripts/contrast-check.mjs
 *
 * Exits 1 on any pair below its threshold. No browser, no dependencies.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CSS = resolve(ROOT, "app/globals.css");

/** WCAG 2.2: 4.5:1 for body text, 3:1 for large text and UI boundaries. */
const SMALL = 4.5;
const LARGE = 3;

/**
 * Every pairing the stylesheet uses, named by the rule that uses it. If a rule
 * starts using a new pair, add it here: the list is the contract, not a sample.
 */
const PAIRS = [
  // body and page chrome
  ["ink", "canvas", SMALL, "body text (.page-title, .stat-value)"],
  ["ink-soft", "canvas", SMALL, ".page-sub, .muted, .empty p"],
  ["ink-faint", "canvas", SMALL, ".small, .hint, .crumbs, .sidebar-foot"],
  ["ink", "surface", SMALL, ".card-title, table cells"],
  ["ink-soft", "surface", SMALL, ".card-sub, .card-foot"],
  ["ink-faint", "surface-2", SMALL, "table head, .nav-label on the paper sidebar"],
  ["ink-soft", "surface-2", SMALL, ".nav-link, table row hover"],
  ["ink", "surface-2", SMALL, ".banner, .msg.user"],
  // the signal
  ["brand", "canvas", SMALL, ".eyebrow, links, .tab.active"],
  ["brand", "surface", SMALL, "inline links inside cards"],
  ["brand-deep", "canvas", SMALL, "hover/visited links"],
  ["card", "brand", SMALL, ".btn.primary label"],
  ["ink", "signal-soft", SMALL, ".nav-link.active, .module-num, .lesson-type.lab"],
  ["brand", "signal-soft", SMALL, ".module-num digits"],
  // state colours, which are small text on a tinted chip
  ["ok", "surface", SMALL, ".chip.ok, .banner.ok"],
  ["warn", "surface", SMALL, ".chip.warn, .banner.warn"],
  ["bad", "surface", SMALL, ".chip.bad, .banner.bad"],
  ["ok", "canvas", SMALL, ".portal-badge.is-done"],
  ["bad", "canvas", SMALL, ".btn.danger"],
  // the certificate is ink on card stock, with a brass rule
  ["ink", "card", SMALL, "certificate body"],
  ["ink-soft", "card", SMALL, "certificate sub-line and grid"],
  ["brass", "card", LARGE, "certificate border (2px rule)"],
  // lines and fills only need the UI threshold
  ["line-strong", "canvas", LARGE, "input border, .chip outline"],
];

const raw = readFileSync(CSS, "utf8").replace(/\r\n/g, "\n");

/** The first :root block is the theme; later blocks would be overrides. */
function readTokens(css) {
  const start = css.indexOf(":root {");
  if (start < 0) throw new Error("no :root block in app/globals.css");
  const end = css.indexOf("\n}", start);
  const body = css.slice(start, end);
  const tokens = new Map();
  for (const line of body.split("\n")) {
    const match = /^\s*(--[a-z0-9-]+)\s*:\s*([^;]+);/.exec(line);
    if (match) tokens.set(match[1].slice(2), match[2].trim());
  }
  return tokens;
}

const tokens = readTokens(raw);

/** Follow var() aliases to a literal colour, and refuse anything unreadable. */
function colourOf(name, seen = new Set()) {
  if (seen.has(name)) throw new Error(`var() cycle at --${name}`);
  seen.add(name);
  const value = tokens.get(name);
  if (!value) throw new Error(`--${name} is not defined in :root`);
  const alias = /^var\(--([a-z0-9-]+)\)$/.exec(value);
  if (alias) return colourOf(alias[1], seen);
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) return hex[1];
  const rgba = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(value);
  if (rgba) return [1, 2, 3].map((i) => Number(rgba[i]).toString(16).padStart(2, "0")).join("");
  throw new Error(`--${name} is not a colour (${value}); translucency cannot be measured`);
}

function luminance(hex) {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = (channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function ratio(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

let failures = 0;
const rows = [];
for (const [fg, bg, threshold, use] of PAIRS) {
  let fgHex, bgHex;
  try {
    fgHex = colourOf(fg);
    bgHex = colourOf(bg);
  } catch (error) {
    failures += 1;
    rows.push(`FAIL  ${fg} on ${bg}: ${error.message}`);
    continue;
  }
  const measured = ratio(fgHex, bgHex);
  const ok = measured >= threshold;
  if (!ok) failures += 1;
  rows.push(
    `${ok ? "ok  " : "FAIL"}  ${measured.toFixed(2)}:1 (needs ${threshold}:1)  ${fg} on ${bg}  — ${use}`,
  );
}

console.log(rows.join("\n"));
console.log(
  failures === 0
    ? `\nPASS — ${PAIRS.length} pairs, every one at or above its threshold`
    : `\nFAILED — ${failures} of ${PAIRS.length} pairs below threshold`,
);
process.exit(failures === 0 ? 0 : 1);
