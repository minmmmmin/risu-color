/** 3つの数の組。RGB（各0〜1）や OKLCH（L, C, H°）に使う */
export type Vec3 = [number, number, number];

export const hexToRgb = (hex: string): Vec3 =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Vec3;

export const rgbToHex = (rgb: Vec3): string =>
  "#" +
  rgb
    .map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, "0"))
    .join("");

// sRGB のガンマを外す / かける
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

export const rgbToOklch = (rgb: Vec3): Vec3 => {
  const [r, g, b] = rgb.map(toLinear) as Vec3;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(a, bb), ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360];
};

/**
 * RGB の3つの値に同じ割合を掛けて、OKLCH の明るさが L になるまで暗くする。
 * 「RGB のまま暗くする」とどうなるかを見せるための計算。
 */
export const darkenRgbTo = (rgb: Vec3, L: number): Vec3 => {
  if (L >= rgbToOklch(rgb)[0]) return rgb;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const k = (lo + hi) / 2;
    if (rgbToOklch(rgb.map((c) => c * k) as Vec3)[0] < L) lo = k;
    else hi = k;
  }
  return rgb.map((c) => c * lo) as Vec3;
};

/** OKLCH → 光の量に比例した RGB。画面に出せない色だと 0〜1 からはみ出す */
const oklchToLinear = ([L, C, H]: Vec3): Vec3 => {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
};

const EPS = 1e-6;
const inGamut = (lin: Vec3) => lin.every((c) => c >= -EPS && c <= 1 + EPS);

/**
 * OKLCH → sRGB。画面に出せない色なら、明るさと色相はそのままで
 * 出せる色になるまで鮮やかさを下げる。clipped は下げたかどうか。
 */
export const oklchToRgb = (lch: Vec3): { rgb: Vec3; clipped: boolean } => {
  const [L, C, H] = lch;
  let lin = oklchToLinear(lch);
  let clipped = false;
  if (!inGamut(lin)) {
    clipped = true;
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinear([L, mid, H]))) lo = mid;
      else hi = mid;
    }
    lin = oklchToLinear([L, lo, H]);
  }
  const rgb = lin.map((c) => toGamma(Math.min(1, Math.max(0, c)))) as Vec3;
  return { rgb, clipped };
};
