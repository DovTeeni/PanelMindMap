const clamp = (x, a = 0, b = 255) => Math.max(a, Math.min(b, x));

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const rgbToHex = ([r, g, b]) =>
  '#' + [r, g, b].map(v => clamp(Math.round(v)).toString(16).padStart(2, '0')).join('').toUpperCase();

// amount > 0 mixes toward white, < 0 toward black.
export function shade(hex, amount) {
  const rgb = hexToRgb(hex);
  const target = amount > 0 ? 255 : 0;
  const a = Math.abs(amount);
  return rgbToHex(rgb.map(v => v + (target - v) * a));
}

export function mix(a, b, t = 0.5) {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex(x.map((v, i) => v + (y[i] - v) * t));
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// White or near-black text, whichever reads better on the fill.
export const textOn = hex => (luminance(hex) > 0.38 ? '#1C2230' : '#FFFFFF');

// Sub-issues: alternate darker and lighter shades of the parent, moving further away each pair.
const SHADE_STEPS = [-0.32, 0.3, -0.5, 0.48, -0.18, 0.62];
export const subIssueShade = (parentHex, index) => shade(parentHex, SHADE_STEPS[index % SHADE_STEPS.length]);
