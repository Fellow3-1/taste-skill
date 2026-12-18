import { color } from '../assets/effects/fx.js';

// start.mjs accepts brand colors as hex so the emitted CSS, contrast math and
// palette policy all see exactly the same sRGB values.
export const HEX_COLOR = /^#(?:[\da-f]{3}|[\da-f]{6})$/i;
export const VIOLET_HUE = [270, 330];

export function isVioletColor(value) {
  if (typeof value !== 'string' || !HEX_COLOR.test(value)) return false;
  const [, chroma, hue] = color.lch(value);
  return chroma > 0.05 && hue >= VIOLET_HUE[0] && hue <= VIOLET_HUE[1];
}

/** Return human-readable problems for a custom brand palette (no mutation). */
export function validateBrandColors(palette, page) {
  const problems = [];
  const fields = [
    ['bg', true], ['ink', true], ['accent', true], ['surface', false], ['muted', false],
  ];
  const valid = new Set();

  for (const [field, required] of fields) {
    const value = palette?.[field];
    if (value == null && !required) continue;
    if (typeof value !== 'string' || !HEX_COLOR.test(value)) {
      problems.push(`--${field} must be a hex color in #RGB or #RRGGBB form${value == null ? '' : ` (got ${JSON.stringify(value)})`}`);
      continue;
    }
    valid.add(field);
    if (isVioletColor(value)) {
      problems.push(`--${field} is violet/lavender (OKLCH hue 270°–330°), which this design system excludes; choose a hue nearer 255° (blue) or 345° (rose)`);
    }
  }

  const textMin = page === 'place' ? 4.5 : 7;
  if (valid.has('bg') && valid.has('ink')) {
    const ratio = color.contrast(palette.ink, palette.bg);
    if (ratio < textMin) problems.push(`--ink has ${ratio.toFixed(2)}:1 contrast against --bg; needs at least ${textMin}:1 for ${page === 'place' ? 'a place page' : 'body text'}`);
  }
  if (valid.has('surface') && valid.has('ink')) {
    const ratio = color.contrast(palette.ink, palette.surface);
    if (ratio < textMin) problems.push(`--ink has ${ratio.toFixed(2)}:1 contrast against --surface; needs at least ${textMin}:1 for ${page === 'place' ? 'a place page' : 'body text'}`);
  }
  if (valid.has('bg') && valid.has('accent')) {
    const ratio = color.contrast(palette.accent, palette.bg);
    if (ratio < 3) problems.push(`--accent has ${ratio.toFixed(2)}:1 contrast against --bg; an accent must reach at least 3:1 on its ground`);
  }
  return problems;
}
