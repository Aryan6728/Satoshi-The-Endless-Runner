import { CHARACTERS, LEVELS, type ThemeName, type UpgradeKey } from "@/game/meta";

const KEY = "satoshi.save.v2";
const LEGACY = "ashline.save.v1";
const STASH = "satoshi.guest.stash";

export type Upgrades = Record<UpgradeKey, number>;

export type SaveData = {
  version: 2;
  best: number;
  bestChain: number;
  muted: boolean;
  sats: number;
  cleared: number;
  unlocked: number;
  level: number;
  character: string;
  owned: string[];
  upgrades: Upgrades;
  theme: ThemeName;
};

const emptyUpgrades = (): Upgrades => ({ jump: 0, slide: 0, magnet: 0, shield: 0 });

function defaultTheme(): ThemeName {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

const empty = (): SaveData => ({
  version: 2,
  best: 0,
  bestChain: 0,
  muted: false,
  sats: 0,
  cleared: 0,
  unlocked: 1,
  level: 1,
  character: "courier",
  owned: ["courier"],
  upgrades: emptyUpgrades(),
  theme: defaultTheme(),
});

function clampInt(n: unknown, max: number) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(max, Math.floor(v)));
}

export function normalize(raw: Partial<SaveData> | null): SaveData {
  const base = empty();
  if (!raw) return base;
  const owned = Array.isArray(raw.owned) ? raw.owned.filter((id) => CHARACTERS.some((c) => c.id === id)) : [];
  if (!owned.includes("courier")) owned.unshift("courier");
  const unlocked = Math.max(1, Math.min(LEVELS.length, clampInt(raw.unlocked, LEVELS.length) || 1));
  const level = Math.max(1, Math.min(unlocked, clampInt(raw.level, LEVELS.length) || 1));
  const character = owned.includes(String(raw.character)) ? String(raw.character) : "courier";
  const up = raw.upgrades ?? emptyUpgrades();
  return {
    version: 2,
    best: clampInt(raw.best, 1e9),
    bestChain: clampInt(raw.bestChain, 1e6),
    muted: Boolean(raw.muted),
    sats: clampInt(raw.sats, 1e9),
    cleared: clampInt(raw.cleared, LEVELS.length),
    unlocked,
    level,
    character,
    owned,
    upgrades: {
      jump: clampInt(up.jump, 3),
      slide: clampInt(up.slide, 3),
      magnet: clampInt(up.magnet, 3),
      shield: clampInt(up.shield, 1),
    },
    theme: raw.theme === "light" ? "light" : raw.theme === "dark" ? "dark" : base.theme,
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalize(JSON.parse(raw) as Partial<SaveData>);
    const legacy = localStorage.getItem(LEGACY);
    if (!legacy) return empty();
    const old = JSON.parse(legacy) as { best?: number; bestChain?: number; muted?: boolean };
    return normalize({ best: old.best, bestChain: old.bestChain, muted: old.muted });
  } catch {
    return empty();
  }
}

export function writeSave(data: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...data, version: 2 }));
  } catch {
    /* storage unavailable */
  }
}

export function stashGuestSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) localStorage.setItem(STASH, raw);
  } catch {
    /* storage unavailable */
  }
}

export function restoreGuestSave() {
  try {
    const raw = localStorage.getItem(STASH);
    if (raw) localStorage.setItem(KEY, raw);
  } catch {
    /* storage unavailable */
  }
}
