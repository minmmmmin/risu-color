import { describe, expect, it } from "vitest";
import { darkenRgbTo, hexToRgb, oklchToRgb, rgbToHex, rgbToOklch } from "./color";
import { createRecolor } from "./recolor";

describe("OKLCH", () => {
  // 記事の実行結果と同じになるか
  it.each([
    ["#eed79d", 0.88, 0.08, 89],
    ["#7e5b07", 0.5, 0.1, 82],
    ["#885629", 0.5, 0.09, 60],
  ])("%s", (hex, L, C, H) => {
    const [l, c, h] = rgbToOklch(hexToRgb(hex));
    expect(l).toBeCloseTo(L, 2);
    expect(c).toBeCloseTo(C, 2);
    expect(Math.round(h)).toBe(H);
  });

  it("行って戻ると同じ色になる", () => {
    for (const hex of ["#000000", "#ffffff", "#eed79d", "#7e5b07", "#3060ff", "#ff0000"]) {
      const { rgb, clipped } = oklchToRgb(rgbToOklch(hexToRgb(hex)));
      expect(rgbToHex(rgb)).toBe(hex);
      expect(clipped).toBe(false);
    }
  });

  it("画面に出せない色は、明るさと色相を保って鮮やかさを下げる", () => {
    const { rgb, clipped } = oklchToRgb([0.5, 0.4, 60]);
    expect(clipped).toBe(true);
    const [L, C, H] = rgbToOklch(rgb);
    expect(L).toBeCloseTo(0.5, 2);
    expect(H).toBeCloseTo(60, 0);
    expect(C).toBeLessThan(0.4);
  });
});

describe("RGB のまま暗くする", () => {
  it("明るさは狙いどおり、色相はそのまま、鮮やかさは落ちる", () => {
    const body = hexToRgb("#eed79d");
    const [bL, bC, bH] = rgbToOklch(body);
    const [L, C, H] = rgbToOklch(darkenRgbTo(body, 0.5));
    expect(L).toBeCloseTo(0.5, 3);
    expect(H).toBeCloseTo(bH, 0);
    expect(C).toBeLessThan(bC * 0.6);
    expect(L).toBeLessThan(bL);
  });

  it("体より明るくはしない", () => {
    const body = hexToRgb("#eed79d");
    expect(darkenRgbTo(body, 0.95)).toEqual(body);
  });
});

describe("recolor", () => {
  const body = [0xee, 0xd7, 0x9d] as [number, number, number];
  const stripe = [0x7e, 0x5b, 0x07] as [number, number, number];
  const recolor = createRecolor(body, stripe);
  const run = (pixels: number[][], next: [number, number, number]) => {
    const src = new Uint8ClampedArray(pixels.flatMap((p) => [...p, 255]));
    const dst = new Uint8ClampedArray(src.length);
    recolor(src, dst, next);
    return [...Array(pixels.length)].map((_, i) => [...dst.slice(i * 4, i * 4 + 3)]);
  };
  const blue: [number, number, number] = [0x30, 0x60, 0xff];

  it("縞は新しい色に、体・黒・ピンクはそのまま", () => {
    const pink = [0xf7, 0xb8, 0xc0];
    expect(run([stripe, body, [2, 2, 2], pink], blue)).toEqual([blue, body, [2, 2, 2], pink]);
  });

  it("縞と体の境目は、混ざっている割合の分だけ寄せる", () => {
    const mid = body.map((b, i) => (b + stripe[i]!) / 2);
    const expected = body.map((b, i) => Math.round((b + blue[i]!) / 2));
    run([mid], blue)[0]!.forEach((v, i) => expect(v).toBeCloseTo(expected[i]!, -0.5));
  });
});
