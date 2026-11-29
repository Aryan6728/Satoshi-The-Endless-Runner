export type ThemeName = "dark" | "light";
export type UpgradeKey = "jump" | "slide" | "magnet" | "shield";

export type Tint = { rotate: number; sat: number; light: number };

export type CharacterDef = {
  id: string;
  name: string;
  cost: number;
  tint: Tint | null;
};

export type LevelDef = {
  id: number;
  name: string;
  goal: number;
  pace: number;
  reward: number;
};

export const CHARACTERS: CharacterDef[] = [
  { id: "courier", name: "Courier", cost: 0, tint: null },
  { id: "satoshi", name: "Satoshi", cost: 50, tint: { rotate: 32, sat: 1.3, light: 0.04 } },
  { id: "node", name: "Node", cost: 120, tint: { rotate: 155, sat: 1.2, light: 0.02 } },
  { id: "ember", name: "Ember", cost: 220, tint: { rotate: -16, sat: 1.45, light: 0 } },
  { id: "ghost", name: "Ghost", cost: 360, tint: { rotate: 200, sat: 0.1, light: 0.3 } },
];

export const LEVELS: LevelDef[] = [
  { id: 1, name: "Genesis", goal: 20, pace: 0, reward: 40 },
  { id: 2, name: "Halving", goal: 32, pace: 0.14, reward: 60 },
  { id: 3, name: "Mempool", goal: 46, pace: 0.28, reward: 85 },
  { id: 4, name: "Lightning", goal: 62, pace: 0.4, reward: 110 },
  { id: 5, name: "The Chain", goal: 80, pace: 0.52, reward: 150 },
  { id: 6, name: "Mainnet", goal: 0, pace: 0.62, reward: 0 },
];

export const UPGRADES: { key: UpgradeKey; name: string; blurb: string; costs: number[] }[] = [
  { key: "jump", name: "Jump", blurb: "Higher arc", costs: [30, 70, 130] },
  { key: "slide", name: "Slide", blurb: "Longer duck", costs: [30, 70, 130] },
  { key: "magnet", name: "Magnet", blurb: "Wider coin pull", costs: [25, 60, 110] },
  { key: "shield", name: "Shield", blurb: "One free hit", costs: [90] },
];

export function showMeters(internal: number) {
  return Math.floor(internal * 10);
}

export function characterById(id: string) {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

export function levelById(id: number) {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}

export type WorldPaint = {
  sky: [string, string, string, string];
  moon: string;
  far: string;
  near: string;
  trim: string;
  window: string;
  windowLit: string;
  ground: string;
  edge: string;
  dash: string;
  studioTop: string;
  studioBot: string;
  pedestal: string;
  pedestalEdge: string;
  vignette: string;
};

export function worldPaint(theme: ThemeName): WorldPaint {
  if (theme === "light") {
    return {
      sky: ["#f3e6cf", "#f7f3ea", "#ead7b4", "#e0b15e"],
      moon: "#fff8ea",
      far: "#d7c2a2",
      near: "#b69470",
      trim: "#8d6b45",
      window: "#c4a076",
      windowLit: "#c4840a",
      ground: "#efe4d2",
      edge: "#8d6b45",
      dash: "#b8860b",
      studioTop: "#f7f1e6",
      studioBot: "#e7d3b0",
      pedestal: "#c4a076",
      pedestalEdge: "#8d6b45",
      vignette: "rgba(80,50,20,0.16)",
    };
  }
  return {
    sky: ["#100e0c", "#1c1612", "#3a2418", "#8a5324"],
    moon: "#f3efe6",
    far: "#241c17",
    near: "#14110e",
    trim: "#2a2118",
    window: "#5c4328",
    windowLit: "#e8a317",
    ground: "#1a1612",
    edge: "#5c4a32",
    dash: "#e8a317",
    studioTop: "#12100e",
    studioBot: "#3a2418",
    pedestal: "#2a2118",
    pedestalEdge: "#5c4328",
    vignette: "rgba(0,0,0,0.38)",
  };
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

function hueToRgb(p: number, q: number, t: number) {
  let x = t;
  if (x < 0) x += 1;
  if (x > 1) x -= 1;
  if (x < 1 / 6) return p + (q - p) * 6 * x;
  if (x < 1 / 2) return q;
  if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = ((h % 360) + 360) % 360 / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hueToRgb(p, q, hn + 1 / 3) * 255),
    Math.round(hueToRgb(p, q, hn) * 255),
    Math.round(hueToRgb(p, q, hn - 1 / 3) * 255),
  ];
}

export function tintImage(img: HTMLImageElement, tint: Tint) {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.drawImage(img, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    const [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
    const [r, g, b] = hslToRgb((h + tint.rotate + 360) % 360, Math.min(1, s * tint.sat), Math.min(1, Math.max(0, l + tint.light)));
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
