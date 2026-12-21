import type { Vec3 } from "./color";

/**
 * 体の色・縞の色・線の黒の3色が混ざってできた絵の、縞の色だけを差し替える。
 *
 * 各ピクセルの色 c を「体 × a + 縞 × b（残りは黒）」と見て、a と b を
 * 最小二乗で求める。縞と体、縞と黒の境目のなじんだピクセルも、
 * 縞が混ざっている割合 b の分だけ新しい色に寄せる。
 * 3色の混ざりで説明できないピクセル（鼻のピンクなど）はそのまま残す。
 *
 * 色はすべて 0〜255。
 */
export const createRecolor = (body: Vec3, stripe: Vec3) => {
  // 正規方程式 (AᵀA) x = Aᵀc を解くための前計算。A = [body stripe]
  const dot = (u: Vec3, v: Vec3) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const bb = dot(body, body);
  const bs = dot(body, stripe);
  const ss = dot(stripe, stripe);
  const det = bb * ss - bs * bs;

  // 3色の混ざりからこれ以上ずれていたら、別の色の部分とみなす
  const MAX_RESIDUAL = 16;
  const MIN_STRIPE = 0.02;

  return (src: Uint8ClampedArray, dst: Uint8ClampedArray, next: Vec3) => {
    const d0 = next[0] - stripe[0];
    const d1 = next[1] - stripe[1];
    const d2 = next[2] - stripe[2];

    for (let i = 0; i < src.length; i += 4) {
      const r = src[i]!;
      const g = src[i + 1]!;
      const b = src[i + 2]!;
      dst[i] = r;
      dst[i + 1] = g;
      dst[i + 2] = b;
      dst[i + 3] = src[i + 3]!;
      if (src[i + 3] === 0) continue;

      const cb = r * body[0] + g * body[1] + b * body[2];
      const cs = r * stripe[0] + g * stripe[1] + b * stripe[2];
      let wBody = (ss * cb - bs * cs) / det;
      let wStripe = (bb * cs - bs * cb) / det;
      if (wStripe < MIN_STRIPE) continue;
      wBody = Math.max(0, wBody);
      wStripe = Math.min(1, wStripe);

      const e0 = r - (wBody * body[0] + wStripe * stripe[0]);
      const e1 = g - (wBody * body[1] + wStripe * stripe[1]);
      const e2 = b - (wBody * body[2] + wStripe * stripe[2]);
      if (e0 * e0 + e1 * e1 + e2 * e2 > MAX_RESIDUAL * MAX_RESIDUAL) continue;

      // 縞が混ざっている分だけ、縞の色の差を足す（Uint8ClampedArray なので自動で 0〜255 に収まる）
      dst[i] = r + wStripe * d0;
      dst[i + 1] = g + wStripe * d1;
      dst[i + 2] = b + wStripe * d2;
    }
  };
};
