import "./style.css";
import {
  darkenRgbTo,
  hexToRgb,
  oklchToRgb,
  rgbToHex,
  rgbToOklch,
  type Vec3,
} from "./color";
import { createRecolor } from "./recolor";

const BODY = "#eed79d";
const ORIGINAL_STRIPE = "#7e5b07";
const BODY_LCH = rgbToOklch(hexToRgb(BODY));

const PRESETS = [
  { label: "今の縞", hex: "#7e5b07" },
  { label: "体の色相のまま暗く", hex: "#78601b" },
  { label: "赤みに寄せて暗く", hex: "#885629" },
  { label: "もっと赤みに寄せる", hex: "#8d5136" },
];

/** 平面の範囲。縦は明るさ L、横は体の色相からのずれ（度） */
const PAD = { lTop: 0.92, lBottom: 0.25, dhLeft: -60, dhRight: 20 };

type Mode = "oklch" | "rgb";
type SliderDef = { label: string; min: number; max: number; step: number; digits: number };

const SLIDERS: Record<Mode, SliderDef[]> = {
  oklch: [
    { label: "明るさ L", min: 0, max: 1, step: 0.01, digits: 2 },
    { label: "鮮やかさ C", min: 0, max: 0.25, step: 0.005, digits: 3 },
    { label: "色相 H", min: 0, max: 360, step: 1, digits: 0 },
  ],
  rgb: [
    { label: "R", min: 0, max: 255, step: 1, digits: 0 },
    { label: "G", min: 0, max: 255, step: 1, digits: 0 },
    { label: "B", min: 0, max: 255, step: 1, digits: 0 },
  ],
};

/**
 * 選んでいる色は lch で持つ。
 * RGB から逆算すると、鮮やかさが低いときに色相がぶれるため。
 */
const state: { mode: Mode; lch: Vec3; rgb: Vec3; clipped: boolean } = {
  mode: "oklch",
  lch: rgbToOklch(hexToRgb(ORIGINAL_STRIPE)),
  rgb: hexToRgb(ORIGINAL_STRIPE),
  clipped: false,
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = $<HTMLCanvasElement>("risu");
const ctx = canvas.getContext("2d")!;
const pad = $("pad");
const padCanvas = $<HTMLCanvasElement>("pad-canvas");
const padCtx = padCanvas.getContext("2d")!;
const padMarks = $("pad-marks");
const chromaInput = $<HTMLInputElement>("chroma");
const slidersEl = $("sliders");
const presetsEl = $("presets");
const tabs = [...document.querySelectorAll<HTMLButtonElement>("[data-mode]")];

const recolor = createRecolor(
  hexToRgb(BODY).map((c) => c * 255) as Vec3,
  hexToRgb(ORIGINAL_STRIPE).map((c) => c * 255) as Vec3,
);
let source: ImageData | undefined;
let output: ImageData | undefined;

const setFromLch = (lch: Vec3) => {
  const { rgb, clipped } = oklchToRgb(lch);
  state.lch = lch;
  state.rgb = rgb;
  state.clipped = clipped;
};

const setFromRgb = (rgb: Vec3) => {
  state.rgb = rgb;
  state.lch = rgbToOklch(rgb);
  state.clipped = false;
};

/* ---------- 平面（明るさ × 色相のずれ） ---------- */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const hueShift = (H: number) => ((H - BODY_LCH[2] + 540) % 360) - 180;

/** 平面上の位置（0〜1） */
const toPad = (L: number, H: number) => ({
  x: (hueShift(H) - PAD.dhLeft) / (PAD.dhRight - PAD.dhLeft),
  y: (PAD.lTop - L) / (PAD.lTop - PAD.lBottom),
});

const fromPad = (x: number, y: number) => ({
  L: PAD.lTop - clamp(y, 0, 1) * (PAD.lTop - PAD.lBottom),
  H: (BODY_LCH[2] + PAD.dhLeft + clamp(x, 0, 1) * (PAD.dhRight - PAD.dhLeft) + 360) % 360,
});

let drawnChroma = -1;

/** 鮮やかさを固定して、平面の全体を塗る。画面に出せない色は斜線をかける */
const drawPad = () => {
  const C = state.lch[1];
  if (C === drawnChroma) return;
  drawnChroma = C;
  const { width: w, height: h } = padCanvas;
  const img = padCtx.createImageData(w, h);
  const paper = [0xfb, 0xf6, 0xee];
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const { L, H } = fromPad(px / (w - 1), py / (h - 1));
      const { rgb, clipped } = oklchToRgb([L, C, H]);
      const i = (py * w + px) * 4;
      const hatch = clipped && ((px + py) >> 3) % 2 === 0;
      for (let k = 0; k < 3; k++) {
        const c = rgb[k]! * 255;
        img.data[i + k] = hatch ? (c + paper[k]!) / 2 : c;
      }
      img.data[i + 3] = 255;
    }
  }
  padCtx.putImageData(img, 0, 0);
};

const mark = (cls: string, L: number, H: number, color: string, text = "", title = "") => {
  const { x, y } = toPad(L, H);
  const el = document.createElement("span");
  el.className = `mark ${cls}`;
  el.style.left = `${clamp(x, 0, 1) * 100}%`;
  el.style.top = `${clamp(y, 0, 1) * 100}%`;
  el.style.background = color;
  el.textContent = text;
  if (title) el.title = title;
  return el;
};

const pickAt = (e: PointerEvent) => {
  const r = pad.getBoundingClientRect();
  const { L, H } = fromPad((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  setFromLch([L, state.lch[1], H]);
  render();
};

pad.addEventListener("pointerdown", (e) => {
  pad.setPointerCapture(e.pointerId);
  pickAt(e);
});
pad.addEventListener("pointermove", (e) => {
  if (pad.hasPointerCapture(e.pointerId)) pickAt(e);
});
pad.addEventListener("keydown", (e) => {
  const step = e.shiftKey ? 5 : 1;
  const [L, C, H] = state.lch;
  const moves: Record<string, Vec3> = {
    ArrowUp: [L + 0.01 * step, C, H],
    ArrowDown: [L - 0.01 * step, C, H],
    ArrowLeft: [L, C, (H - step + 360) % 360],
    ArrowRight: [L, C, (H + step) % 360],
  };
  const next = moves[e.key];
  if (!next) return;
  e.preventDefault();
  next[0] = clamp(next[0], 0, 1);
  setFromLch(next);
  render();
});

chromaInput.addEventListener("input", () => {
  setFromLch([state.lch[0], Number(chromaInput.value), state.lch[2]]);
  render();
});

/* ---------- RGB のまま暗くした色 ---------- */

const rgbDarkened = () => darkenRgbTo(hexToRgb(BODY), state.lch[0]);

/* ---------- 色見本を押したとき ---------- */

$("body-swatch").addEventListener("click", () => {
  setFromRgb(hexToRgb(BODY));
  render();
});

$<HTMLInputElement>("stripe-picker").addEventListener("input", (e) => {
  setFromRgb(hexToRgb((e.target as HTMLInputElement).value));
  render();
});

$("rgb-apply").addEventListener("click", () => {
  setFromRgb(rgbDarkened());
  render();
});

/* ---------- 数字で細かく動かすスライダー ---------- */

const sliderValues = (): Vec3 =>
  state.mode === "oklch" ? state.lch : (state.rgb.map((c) => Math.round(c * 255)) as Vec3);

/** スライダーの帯に、その値にしたときの色を並べる */
const trackGradient = (index: number): string => {
  const def = SLIDERS[state.mode][index]!;
  const stops: string[] = [];
  for (let i = 0; i <= 12; i++) {
    const v = def.min + ((def.max - def.min) * i) / 12;
    const values = [...sliderValues()] as Vec3;
    values[index] = v;
    const hex =
      state.mode === "oklch"
        ? rgbToHex(oklchToRgb(values).rgb)
        : rgbToHex(values.map((c) => c / 255) as Vec3);
    stops.push(hex);
  }
  return `linear-gradient(to right, ${stops.join(", ")})`;
};

const buildSliders = () => {
  slidersEl.replaceChildren(
    ...SLIDERS[state.mode].map((def, index) => {
      const row = document.createElement("label");
      row.className = "slider";
      row.innerHTML = `<span class="name">${def.label}</span><input type="range" min="${def.min}" max="${def.max}" step="${def.step}" /><output></output>`;
      const input = row.querySelector("input")!;
      input.addEventListener("input", () => {
        const values = [...sliderValues()] as Vec3;
        values[index] = Number(input.value);
        if (state.mode === "oklch") setFromLch(values);
        else setFromRgb(values.map((c) => c / 255) as Vec3);
        render();
      });
      return row;
    }),
  );
};

/* ---------- 描画 ---------- */

const signed = (v: number, digits: number) => {
  const s = v.toFixed(digits);
  if (Number(s) === 0) return (0).toFixed(digits);
  return v > 0 ? `+${s}` : s.replace("-", "−");
};

const render = () => {
  const hex = rgbToHex(state.rgb);
  const [L, C, H] = state.lch;

  // 平面
  drawPad();
  const ghost = rgbDarkened();
  const ghostLch = rgbToOklch(ghost);
  padMarks.replaceChildren(
    mark("body", BODY_LCH[0], BODY_LCH[2], BODY, "", `体 ${BODY}`),
    ...PRESETS.map((p, i) => {
      const [pL, , pH] = rgbToOklch(hexToRgb(p.hex));
      return mark("preset", pL, pH, p.hex, String(i + 1), p.label);
    }),
    mark("ghost", ghostLch[0], ghostLch[2], "", "", "RGB のまま暗くした色"),
    mark("current", L, H, hex),
  );
  pad.setAttribute(
    "aria-valuetext",
    `明るさ ${L.toFixed(2)}、色相のずれ ${signed(hueShift(H), 0)}°`,
  );

  chromaInput.value = String(C);
  chromaInput.style.background = `linear-gradient(to right, ${[0, 0.05, 0.1, 0.15, 0.2]
    .map((c) => rgbToHex(oklchToRgb([L, c, H]).rgb))
    .join(", ")})`;
  $("chroma-out").textContent = C.toFixed(3);

  // 細かいスライダー
  const values = sliderValues();
  slidersEl.querySelectorAll<HTMLLabelElement>(".slider").forEach((row, i) => {
    const def = SLIDERS[state.mode][i]!;
    const input = row.querySelector("input")!;
    input.value = String(values[i]);
    input.style.background = trackGradient(i);
    row.querySelector("output")!.textContent = values[i]!.toFixed(def.digits);
  });
  tabs.forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.mode === state.mode)));

  // 色見本と差
  $("stripe-chip").style.background = hex;
  $<HTMLInputElement>("stripe-picker").value = hex;
  $("stripe-hex").textContent = hex;

  const body = hexToRgb(BODY);
  const [dr, dg, db] = state.rgb.map((c, i) => Math.round((c - body[i]!) * 255));
  $("diff-rgb").textContent = `R ${signed(dr!, 0)} / G ${signed(dg!, 0)} / B ${signed(db!, 0)}`;

  // 表示する OKLCH は実際に出ている色から計算する（色域外で鮮やかさを下げた分も反映）
  const [sL, sC, sH] = rgbToOklch(state.rgb);
  $("diff-oklch").textContent = `明るさ ${signed(sL - BODY_LCH[0], 2)} / 鮮やかさ ${signed(sC - BODY_LCH[1], 2)} / 色相 ${signed(hueShift(sH), 0)}°`;
  $("css-oklch").textContent = `color: oklch(${sL.toFixed(2)} ${sC.toFixed(3)} ${sH.toFixed(0)});`;

  // RGB のまま暗くした色
  const ghostHex = rgbToHex(ghost);
  $("rgb-chip").style.background = ghostHex;
  $("rgb-text").innerHTML =
    ghostLch[0] >= BODY_LCH[0] - 0.005
      ? "縞を体より暗くすると、ここに比べる色が出ます。"
      : `<code>${ghostHex}</code>：色相はそのままで、くすむ`;

  presetsEl.querySelectorAll<HTMLButtonElement>("button").forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.hex === hex));
  });

  if (source && output) {
    recolor(source.data, output.data, state.rgb.map((c) => c * 255) as Vec3);
    ctx.putImageData(output, 0, 0);
  }
};

presetsEl.replaceChildren(
  ...PRESETS.map(({ label, hex }, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.hex = hex;
    const [pL, , pH] = rgbToOklch(hexToRgb(hex));
    button.innerHTML = `<span class="chip" style="background:${hex}">${i + 1}</span><span class="label">${label}</span><span class="meta">明るさ ${signed(pL - BODY_LCH[0], 2)} / 色相 ${signed(hueShift(pH), 0)}°</span>`;
    button.addEventListener("click", () => {
      setFromRgb(hexToRgb(hex));
      render();
    });
    return button;
  }),
);

tabs.forEach((tab) =>
  tab.addEventListener("click", () => {
    state.mode = tab.dataset.mode as Mode;
    buildSliders();
    render();
  }),
);

// 上のタブ：平面で選ぶか、数字で細かく動かすか。色の状態は共通なので切り替えても保たれる
const viewTabs = [...document.querySelectorAll<HTMLButtonElement>("[data-view]")];
const showView = (view: string) => {
  viewTabs.forEach((tab) => {
    const selected = tab.dataset.view === view;
    tab.setAttribute("aria-selected", String(selected));
    $(tab.getAttribute("aria-controls")!).hidden = !selected;
  });
};
viewTabs.forEach((tab) => tab.addEventListener("click", () => showView(tab.dataset.view!)));
showView("pad");

const image = new Image();
image.src = "/risu.png";
image.decode().then(() => {
  ctx.drawImage(image, 0, 0);
  source = ctx.getImageData(0, 0, canvas.width, canvas.height);
  output = ctx.createImageData(source);
  render();
});

buildSliders();
render();
