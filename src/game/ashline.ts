import { Sfx } from "@/game/audio";
import {
  CHARACTERS,
  LEVELS,
  characterById,
  levelById,
  showMeters,
  tintImage,
  worldPaint,
  type LevelDef,
  type ThemeName,
  type UpgradeKey,
  type WorldPaint,
} from "@/game/meta";
import { loadSave, writeSave, type SaveData } from "@/game/save";

const STEP = 1 / 60;
const SLIDE = 1.45;
const GRAV = 18.5;
const JUMP = 6.4;

export type Phase = "menu" | "play" | "crash" | "over" | "clear";

export type Hud = {
  score: number;
  best: number;
  chain: number;
  mult: number;
  pace: number;
  meters: number;
  goal: number;
  levelName: string;
  sats: number;
};

export type OverInfo = {
  score: number;
  best: number;
  chain: number;
  bestChain: number;
  record: boolean;
  meters: number;
  coins: number;
  levelName: string;
};

export type ClearInfo = {
  score: number;
  meters: number;
  reward: number;
  coins: number;
  levelName: string;
  hasNext: boolean;
};

type Hooks = {
  onPhase: (phase: Phase) => void;
  onHud: (hud: Hud) => void;
  onOver: (info: OverInfo) => void;
  onClear: (info: ClearInfo) => void;
  onBoot: (save: SaveData) => void;
  onMeta: (save: SaveData) => void;
};

type Kind = "crate" | "spikes" | "beam" | "drone";
type Rect = { x: number; y: number; w: number; h: number };
type Frame = { bx: number; by: number; bw: number; bh: number };

type Obs = {
  alive: boolean;
  kind: Kind;
  x: number;
  w: number;
  h: number;
  gap: number;
  passed: boolean;
  bob: number;
};

type Coin = { alive: boolean; x: number; y: number; r: number };
type Bit = {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  g: number;
};
type Floater = { alive: boolean; x: number; y: number; text: string; life: number };

const JUMP_KEYS = new Set(["Space", "ArrowUp", "KeyW"]);
const SLIDE_KEYS = new Set(["ArrowDown", "KeyS"]);

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

function hash(n: number) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function overlap(a: Rect, b: Rect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function sliceSheet(img: HTMLImageElement, cols: number, rows: number): Frame[] {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0);
  const { data, width } = ctx.getImageData(0, 0, img.width, img.height);
  const cw = img.width / cols;
  const ch = img.height / rows;
  const frames: Frame[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = Math.floor(c * cw);
      const y0 = Math.floor(r * ch);
      const x1 = Math.floor((c + 1) * cw);
      const y1 = Math.floor((r + 1) * ch);
      let minX = x1;
      let minY = y1;
      let maxX = x0;
      let maxY = y0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          if (data[(y * width + x) * 4 + 3] > 32) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < minX) frames.push({ bx: x0, by: y0, bw: 1, bh: 1 });
      else frames.push({ bx: minX, by: minY, bw: maxX - minX + 1, bh: maxY - minY + 1 });
    }
  }
  return frames;
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export class Ashline {
  private ctx: CanvasRenderingContext2D;
  private sfx = new Sfx();
  private disposed = false;
  private raf = 0;
  private ro: ResizeObserver;
  private w = 360;
  private h = 640;
  private dpr = 1;
  private acc = 0;
  private last = 0;
  private time = 0;
  private paused = false;
  private phase: Phase = "menu";
  private reduce: boolean;

  private save: SaveData;
  private best: number;
  private bestChain: number;
  private score = 0;
  private meters = 0;
  private chain = 0;
  private peak = 0;
  private chainT = 0;
  private elapsed = 0;
  private camera = 0;
  private trauma = 0;
  private flash = 0;
  private hitstop = 0;
  private tumble = 0;
  private rot = 0;

  private lift = 0;
  private vy = 0;
  private grounded = true;
  private coyote = 0;
  private jumpBuffer = 0;
  private slideBuffer = 0;
  private jumpQueued = false;
  private jumpAt = -10;
  private sliding = 0;
  private slideHeld = false;
  private slideT = 0;
  private landT = 0;
  private runT = 0;
  private lastFoot = 0;
  private lastKind: Kind | null = null;
  private shield = 0;
  private grace = 0;
  private runSats = 0;
  private paidMark = 0;
  private previewId: string | null = null;
  private skins: Record<string, Record<string, HTMLCanvasElement>> = {};

  private keys = new Set<string>();
  private gesture: { id: number; x: number; y: number; used: boolean } | null = null;
  private padJump = false;
  private padSlide = false;

  private imgs: Record<string, HTMLImageElement | null> = {};
  private frames: Record<string, Frame[]> = {};
  private refH = 200;
  private far: HTMLCanvasElement | null = null;
  private near: HTMLCanvasElement | null = null;
  private builtW = 0;
  private builtH = 0;

  private obs: Obs[] = Array.from({ length: 14 }, () => ({
    alive: false,
    kind: "crate" as Kind,
    x: 0,
    w: 0,
    h: 0,
    gap: 0,
    passed: false,
    bob: 0,
  }));
  private coins: Coin[] = Array.from({ length: 24 }, () => ({ alive: false, x: 0, y: 0, r: 8 }));
  private coinSeq = 0;
  private bits: Bit[] = Array.from({ length: 90 }, () => ({
    alive: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    max: 1,
    size: 2,
    color: "#e8a317",
    g: 0,
  }));
  private pops: Floater[] = Array.from({ length: 10 }, () => ({
    alive: false,
    x: 0,
    y: 0,
    text: "",
    life: 0,
  }));

  constructor(
    private canvas: HTMLCanvasElement,
    private hooks: Hooks,
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    this.ctx = ctx;
    this.reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.save = loadSave();
    this.best = this.save.best;
    this.bestChain = this.save.bestChain;
    this.sfx.setMuted(this.save.muted);
    this.applyTheme();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
  }

  start() {
    this.resize();
    this.hooks.onBoot(this.save);
    this.hooks.onPhase("menu");
    void this.loadArt();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onHide);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
  }

  destroy() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onHide);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
  }

  setMuted(muted: boolean) {
    this.sfx.setMuted(muted);
    this.save = { ...this.save, muted };
    this.commit();
  }

  setPreview(id: string) {
    this.previewId = CHARACTERS.some((c) => c.id === id) ? id : null;
  }

  setLevel(id: number) {
    if (id < 1 || id > this.save.unlocked) return;
    this.save = { ...this.save, level: id };
    this.commit();
  }

  toggleTheme() {
    const theme: ThemeName = this.save.theme === "dark" ? "light" : "dark";
    this.save = { ...this.save, theme };
    this.applyTheme();
    this.builtW = 0;
    this.commit();
  }

  buyCharacter(id: string) {
    const def = characterById(id);
    if (def.id !== id) return;
    if (this.save.owned.includes(id)) {
      this.save = { ...this.save, character: id };
      this.previewId = id;
      this.commit();
      return;
    }
    if (this.save.sats < def.cost) return;
    this.save = {
      ...this.save,
      sats: this.save.sats - def.cost,
      owned: [...this.save.owned, id],
      character: id,
    };
    this.previewId = id;
    this.commit();
  }

  buyUpgrade(key: UpgradeKey) {
    const def = { jump: [30, 70, 130], slide: [30, 70, 130], magnet: [25, 60, 110], shield: [90] }[key];
    const rank = this.save.upgrades[key];
    const cost = def[rank];
    if (cost == null || this.save.sats < cost) return;
    this.save = {
      ...this.save,
      sats: this.save.sats - cost,
      upgrades: { ...this.save.upgrades, [key]: rank + 1 },
    };
    this.commit();
  }

  toMenu() {
    this.phase = "menu";
    this.lift = 0;
    this.vy = 0;
    this.grounded = true;
    this.sliding = 0;
    this.hooks.onPhase("menu");
  }

  nextLevel() {
    const next = this.save.level + 1;
    if (next > this.save.unlocked || next > LEVELS.length) return;
    this.save = { ...this.save, level: next };
    this.commit();
    this.startRun();
  }

  private commit() {
    this.save = { ...this.save, best: this.best, bestChain: this.bestChain, muted: this.sfx.muted };
    writeSave(this.save);
    this.hooks.onMeta(this.save);
  }

  private applyTheme() {
    document.documentElement.dataset.theme = this.save.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", this.save.theme === "light" ? "#f6f1e7" : "#12110e");
  }

  private paint(): WorldPaint {
    return worldPaint(this.save.theme);
  }

  private levelDef(): LevelDef {
    return levelById(this.save.level);
  }

  private jumpPower() {
    return JUMP * (1 + 0.08 * this.save.upgrades.jump);
  }

  private slideLen() {
    return SLIDE * (1 + 0.18 * this.save.upgrades.slide);
  }

  private shownId() {
    if (this.phase === "menu" && this.previewId) return this.previewId;
    return this.save.character;
  }

  private sprite(sheet: string): CanvasImageSource | null {
    return this.skins[this.shownId()]?.[sheet] ?? this.imgs[sheet];
  }

  pressSlide() {
    this.sfx.unlock();
    if (this.phase !== "play" || this.sliding > 0) return;
    if (!this.grounded && this.lift < this.ph() * 0.45) {
      this.lift = 0;
      this.vy = 0;
      this.grounded = true;
      this.jumpBuffer = 0;
      this.doSlide();
      return;
    }
    if (!this.grounded) {
      this.vy = Math.max(this.vy, this.ph() * 12);
      this.slideBuffer = 0.45;
      return;
    }
    this.doSlide();
  }

  setSlideHold(held: boolean) {
    this.slideHeld = held;
    if (held) this.pressSlide();
  }

  startRun() {
    this.sfx.unlock();
    this.score = 0;
    this.meters = 0;
    this.chain = 0;
    this.peak = 0;
    this.chainT = 0;
    this.elapsed = 0;
    this.lift = 0;
    this.vy = 0;
    this.grounded = true;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.slideBuffer = 0;
    this.jumpQueued = false;
    this.sliding = 0;
    this.slideHeld = false;
    this.slideT = 0;
    this.coinSeq = 0;
    this.landT = 0;
    this.rot = 0;
    this.tumble = 0;
    this.hitstop = 0;
    this.flash = 0;
    this.trauma = 0;
    this.lastKind = null;
    this.shield = this.save.upgrades.shield;
    this.grace = 0;
    this.runSats = 0;
    this.paidMark = 0;
    for (const o of this.obs) o.alive = false;
    for (const c of this.coins) c.alive = false;
    for (const b of this.bits) b.alive = false;
    for (const p of this.pops) p.alive = false;
    this.phase = "play";
    this.canvas.focus({ preventScroll: true });
    this.hooks.onPhase("play");
  }

  private async loadArt() {
    const names = ["run", "jump", "slide", "coin", "crate", "spikes", "beam", "drone"];
    const loaded = await Promise.all(names.map((name) => loadImage(`/sprites/${name}.png`)));
    if (this.disposed) return;
    names.forEach((name, i) => {
      this.imgs[name] = loaded[i];
    });
    for (const name of ["run", "jump", "slide", "coin"]) {
      const img = this.imgs[name];
      if (img) this.frames[name] = sliceSheet(img, 2, 2);
    }
    const run = this.frames.run;
    if (run?.length) {
      const hs = run.map((f) => f.bh).sort((a, b) => a - b);
      this.refH = hs[Math.floor(hs.length / 2)] || this.refH;
    }
    this.bakeSkins();
  }

  private bakeSkins() {
    this.skins = {};
    for (const char of CHARACTERS) {
      const pack: Record<string, HTMLCanvasElement> = {};
      for (const name of ["run", "jump", "slide"]) {
        const img = this.imgs[name];
        if (!img || !char.tint) continue;
        pack[name] = tintImage(img, char.tint);
      }
      this.skins[char.id] = pack;
    }
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    try {
      this.frame(now);
    } catch (err) {
      console.error(err);
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private frame(now: number) {
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0);
    this.last = now;
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    this.flash = Math.max(0, this.flash - dt * 2.8);
    this.pollPad();
    if (this.hitstop > 0) this.hitstop -= dt;
    else if (!this.paused) {
      this.acc += dt;
      let guard = 0;
      while (this.acc >= STEP && guard++ < 5) {
        this.step(STEP);
        this.acc -= STEP;
      }
    }
    this.render();
    const level = this.levelDef();
    const goal = level.goal;
    this.hooks.onHud({
      score: Math.floor(this.phase === "menu" ? 0 : this.score),
      best: this.best,
      chain: this.phase === "menu" ? 0 : this.chain,
      mult: this.mult(),
      pace: goal > 0 ? Math.min(1, this.meters / goal) : this.diff(),
      meters: showMeters(this.meters),
      goal: showMeters(goal),
      levelName: level.name,
      sats: this.save.sats + this.runSats,
    });
  }

  private step(dt: number) {
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.slideBuffer = Math.max(0, this.slideBuffer - dt);
    this.landT = Math.max(0, this.landT - dt);
    this.grace = Math.max(0, this.grace - dt);
    if (this.phase === "menu") {
      this.scroll(dt, this.speed() * 0.38);
      this.stepBits(dt);
      this.dustStep(dt);
      return;
    }
    if (this.phase === "crash") {
      this.tumble += dt;
      this.rot += dt * 6.5;
      this.vy += this.ph() * GRAV * dt;
      this.lift -= this.vy * dt;
      if (this.lift < 0) {
        this.lift = 0;
        this.vy = 0;
      }
      this.scroll(dt, this.speed() * 0.18);
      this.stepBits(dt);
      this.stepPops(dt);
      if (this.tumble > 0.72) this.finish();
      return;
    }
    if (this.phase !== "play") return;
    this.elapsed += dt;
    this.act();
    this.body(dt);
    const spd = this.speed();
    const dist = spd * dt;
    const n = Math.max(1, Math.ceil(dist / 8));
    for (let i = 0; i < n; i++) {
      this.scroll(dt / n, spd);
      this.collide();
      if (this.phase !== "play") return;
    }
    this.spawn();
    const ph = this.ph();
    const mult = this.mult();
    this.meters += (spd / ph) * dt * 0.55;
    this.score += (spd / ph) * dt * 8 * mult;
    const goal = this.levelDef().goal;
    if (goal > 0 && this.meters >= goal) {
      this.clearLevel();
      return;
    }
    if (goal === 0) {
      const mark = Math.floor(this.meters / 18);
      if (mark > this.paidMark) {
        const gain = (mark - this.paidMark) * 20;
        this.paidMark = mark;
        this.runSats += gain;
        const pop = this.pops.find((p) => !p.alive);
        if (pop) {
          pop.alive = true;
          pop.x = this.px();
          pop.y = this.ground() - this.lift - this.ph() * 0.9;
          pop.text = `+${gain} SAT`;
          pop.life = 0.8;
        }
      }
    }
    if (this.chain > 0) {
      this.chainT -= dt;
      if (this.chainT <= 0) this.chain = 0;
    }
    this.stepBits(dt);
    this.stepPops(dt);
    this.dustStep(dt);
  }

  private act() {
    if (this.jumpBuffer > 0) {
      if (this.sliding > 0) this.jumpQueued = true;
      else if (this.grounded || this.coyote > 0) {
        this.jumpBuffer = 0;
        this.doJump();
      }
    }
    if (this.slideBuffer > 0 && this.grounded && this.sliding <= 0) {
      this.slideBuffer = 0;
      this.doSlide();
    }
  }

  private doJump() {
    const ph = this.ph();
    this.vy = -ph * this.jumpPower();
    this.grounded = false;
    this.coyote = 0;
    this.lift = Math.max(this.lift, 1);
    this.jumpAt = this.time;
    this.landT = 0;
    this.sfx.jump();
  }

  private doSlide() {
    this.sliding = this.slideLen();
    this.slideT = 0;
    this.vy = 0;
    this.lift = 0;
    this.grounded = true;
  }

  private body(dt: number) {
    const ph = this.ph();
    if (this.sliding > 0) {
      this.slideT += dt;
      this.lift = 0;
      this.vy = 0;
      this.grounded = true;
      this.coyote = 0.1;
      const minDone = this.slideT >= this.slideLen();
      const holding = this.wantsSlide() && this.slideT < 2.3;
      const clearing = this.underBar() && this.slideT < this.slideLen() + 0.8;
      if (minDone && !holding && !clearing) {
        this.sliding = 0;
        if (this.jumpQueued) {
          this.jumpQueued = false;
          this.doJump();
        }
      }
      return;
    }
    if (!this.grounded) {
      this.vy += ph * GRAV * dt;
      if (this.vy > ph * 16) this.vy = ph * 16;
      this.lift -= this.vy * dt;
      this.coyote = Math.max(0, this.coyote - dt);
      if (this.lift <= 0) {
        this.lift = 0;
        this.vy = 0;
        this.grounded = true;
        this.coyote = 0.1;
        this.landT = 0.16;
        this.sfx.land();
        this.burst(this.px(), this.ground(), 10, "#8a7560", 90);
      }
    } else {
      this.coyote = 0.1;
    }
  }

  private scroll(dt: number, spd: number) {
    const dx = spd * dt;
    this.camera += dx;
    for (const o of this.obs) {
      if (!o.alive) continue;
      o.x -= dx;
      if (o.x + o.w < -40) o.alive = false;
    }
    for (const c of this.coins) {
      if (!c.alive) continue;
      c.x -= dx;
      if (c.x < -30) c.alive = false;
    }
    for (const b of this.bits) if (b.alive) b.x -= dx;
  }

  private collide() {
    const player = this.playerRect(true);
    const center = player.x + player.w * 0.5;
    for (const c of this.coins) {
      if (!c.alive) continue;
      const py = player.y + player.h * 0.5;
      if (Math.hypot(c.x - center, c.y - py) < c.r + player.h * (0.35 + this.save.upgrades.magnet * 0.22)) {
        c.alive = false;
        this.award(20, "coin");
        this.burst(c.x, c.y, 6, "#e8a317", 40);
      }
    }
    for (const o of this.obs) {
      if (!o.alive) continue;
      const box = this.obsRect(o);
      if (overlap(player, box)) {
        this.die();
        return;
      }
      if (!o.passed && o.x + o.w < player.x) {
        o.passed = true;
        const clearance = o.gap <= 0 ? box.y - (player.y + player.h) : player.y - (box.y + box.h);
        if (clearance > 0 && clearance < this.ph() * 0.24) this.award(40, "near");
      }
    }
  }

  private spawn() {
    if (this.elapsed < 1.05) return;
    const diff = this.diff();
    let kind = this.pick(diff);
    if (!this.lastKind && (kind === "beam" || kind === "drone")) kind = "crate";
    const gap = this.speed() * this.gapTime(this.lastKind, kind, diff);
    const right = this.rightmost();
    if (right > -1000 && right > this.w - gap) return;
    const slot = this.obs.find((o) => !o.alive);
    if (!slot) return;
    const ph = this.ph();
    slot.alive = true;
    slot.kind = kind;
    slot.passed = false;
    slot.bob = Math.random() * Math.PI * 2;
    if (kind === "crate") {
      slot.h = ph * 0.4;
      slot.w = slot.h * 0.8;
      slot.gap = 0;
    } else if (kind === "spikes") {
      slot.h = ph * 0.24;
      slot.w = ph * 0.32;
      slot.gap = 0;
    } else if (kind === "beam") {
      slot.h = ph * 0.34;
      slot.w = ph * 0.72;
      slot.gap = ph * 0.62;
    } else {
      slot.h = ph * 0.72;
      slot.w = ph * 0.58;
      slot.gap = ph * 0.62;
    }
    slot.x = this.w + 16;
    this.lastKind = kind;
    if (Math.random() < 0.7) this.spawnCoins(slot);
  }

  private spawnCoins(o: Obs) {
    const ph = this.ph();
    const n = 4;
    const overhead = o.kind === "beam" || o.kind === "drone";
    let x = o.x - ph * 0.55;
    for (let i = 0; i < n; i++) {
      const c = this.coins.find((coin) => !coin.alive);
      if (!c) return;
      const lane = this.coinSeq % 10;
      this.coinSeq += 1;
      c.alive = true;
      c.r = ph * 0.11;
      c.x = x;
      if (lane < 4) c.y = this.ground() - ph * 0.38;
      else if (overhead) c.y = this.ground() - ph * 0.16;
      else c.y = this.ground() - ph * 0.98;
      x -= ph * 0.42;
    }
  }

  private pick(diff: number): Kind {
    const r = Math.random();
    const beam = 0.16 + diff * 0.26;
    const drone = 0.08 + diff * 0.1;
    if (r < beam) return "beam";
    if (r < beam + drone) return "drone";
    return r < beam + drone + 0.24 ? "spikes" : "crate";
  }

  private gapTime(prev: Kind | null, next: Kind, diff: number) {
    let t = 1.5 - diff * 0.4;
    if (prev && (prev === "crate" || prev === "spikes") && (next === "beam" || next === "drone")) {
      t = Math.max(t, 1.2);
    }
    if ((prev === "beam" || prev === "drone") && (next === "crate" || next === "spikes")) {
      t = Math.max(t, 1.35);
    }
    return t;
  }

  private rightmost() {
    let m = -1e9;
    for (const o of this.obs) if (o.alive) m = Math.max(m, o.x + o.w);
    return m;
  }

  private award(base: number, kind: "coin" | "near") {
    this.chain += 1;
    this.peak = Math.max(this.peak, this.chain);
    this.chainT = 2.15;
    this.score += base * this.mult();
    if (kind === "coin") {
      this.runSats += 1;
      this.sfx.coin();
    } else this.sfx.near();
    const pop = this.pops.find((p) => !p.alive);
    if (pop) {
      pop.alive = true;
      pop.x = this.px();
      pop.y = this.ground() - this.lift - this.ph() * 0.9;
      pop.text = kind === "coin" ? `+${base * this.mult()}` : "CLOSE";
      pop.life = 0.7;
    }
  }

  private die() {
    if (this.phase !== "play") return;
    if (this.grace > 0) return;
    if (this.shield > 0) {
      this.shield -= 1;
      this.grace = 0.75;
      this.flash = 1;
      this.trauma = this.reduce ? 0 : 0.45;
      this.vy = -this.ph() * 3.4;
      this.grounded = false;
      this.sfx.crash();
      this.burst(this.px(), this.ground() - this.lift - 16, 10, "#e8a317", 140);
      return;
    }
    this.phase = "crash";
    this.hitstop = 0.08;
    this.trauma = this.reduce ? 0 : 0.82;
    this.flash = 1;
    this.vy = -this.ph() * 3.2;
    this.rot = 0;
    this.tumble = 0;
    this.sliding = 0;
    this.sfx.crash();
    this.burst(this.px(), this.ground() - this.lift - 20, 22, "#d4522a", 220);
    this.burst(this.px(), this.ground() - this.lift - 10, 12, "#f3efe6", 140);
    this.hooks.onPhase("crash");
  }

  private finish() {
    if (this.phase === "over") return;
    const shown = Math.floor(this.score);
    const record = shown > this.best;
    if (record) this.best = shown;
    if (this.peak > this.bestChain) this.bestChain = this.peak;
    const coins = this.runSats;
    this.bank(0);
    this.phase = "over";
    this.hooks.onPhase("over");
    this.hooks.onOver({
      score: shown,
      best: this.best,
      chain: this.peak,
      bestChain: this.bestChain,
      record,
      meters: showMeters(this.meters),
      coins,
      levelName: this.levelDef().name,
    });
  }

  private clearLevel() {
    if (this.phase !== "play") return;
    const level = this.levelDef();
    const coins = this.runSats;
    const reward = this.save.cleared >= level.id ? Math.round(level.reward * 0.4) : level.reward;
    if (level.id > this.save.cleared) this.save = { ...this.save, cleared: level.id };
    if (this.save.unlocked < Math.min(LEVELS.length, level.id + 1)) {
      this.save = { ...this.save, unlocked: Math.min(LEVELS.length, level.id + 1) };
    }
    const shown = Math.floor(this.score);
    if (shown > this.best) this.best = shown;
    if (this.peak > this.bestChain) this.bestChain = this.peak;
    this.bank(reward);
    this.phase = "clear";
    this.vy = 0;
    this.hooks.onPhase("clear");
    this.hooks.onClear({
      score: shown,
      meters: showMeters(this.meters),
      reward,
      coins,
      levelName: level.name,
      hasNext: this.save.level < this.save.unlocked,
    });
  }

  private bank(bonus: number) {
    this.save = { ...this.save, sats: this.save.sats + this.runSats + bonus };
    this.runSats = 0;
    this.commit();
  }

  private diff() {
    const pace = this.levelDef().pace;
    const t = clamp(this.meters / 90, 0, 1);
    const curve = t * t * (3 - 2 * t);
    return clamp(pace + curve * (1 - pace * 0.3), 0, 1);
  }

  private mult() {
    return 1 + Math.min(7, Math.floor(this.chain / 3));
  }

  private speed() {
    const distance = Math.max(160, this.w - this.px() + 20);
    return distance / (1.32 - this.diff() * 0.4);
  }

  private ph() {
    return clamp((this.h - 8) * 0.29, 84, 156);
  }

  private px() {
    return clamp(this.w * 0.28, 78, 220);
  }

  private ground() {
    return this.h - 18;
  }

  private wantsSlide() {
    if (this.slideHeld) return true;
    for (const code of SLIDE_KEYS) if (this.keys.has(code)) return true;
    return false;
  }

  private underBar() {
    const ph = this.ph();
    const upright: Rect = {
      x: this.px() - ph * 0.14,
      y: this.ground() - ph * 0.7,
      w: ph * 0.3,
      h: ph * 0.68,
    };
    for (const o of this.obs) {
      if (!o.alive || (o.kind !== "beam" && o.kind !== "drone")) continue;
      if (overlap(upright, this.obsRect(o))) return true;
    }
    return false;
  }

  private duck() {
    if (this.sliding <= 0) return 0;
    return clamp(this.slideT / 0.05, 0, 1);
  }

  private playerRect(forgiving: boolean): Rect {
    const ph = this.ph();
    const k = this.duck();
    let h = ph * (0.78 - k * 0.5);
    let w = ph * (0.3 + k * 0.08);
    const feet = this.ground() - this.lift;
    let x = this.px() - w * 0.4;
    let y = feet - h;
    if (forgiving) {
      x += w * 0.12;
      y += h * 0.08;
      w *= 0.76;
      h *= 0.84;
    }
    return { x, y, w, h };
  }

  private obsRect(o: Obs): Rect {
    const bob = o.kind === "drone" ? Math.sin(this.time * 4 + o.bob) * 3 : 0;
    const bottom = this.ground() - o.gap + bob;
    if (o.kind === "beam") {
      return { x: o.x + o.w * 0.1, y: 0, w: o.w * 0.8, h: bottom };
    }
    return { x: o.x + o.w * 0.08, y: bottom - o.h * 0.92, w: o.w * 0.84, h: o.h * 0.86 };
  }

  private burst(x: number, y: number, n: number, color: string, spread: number) {
    for (let i = 0; i < n; i++) {
      const b = this.bits.find((bit) => !bit.alive);
      if (!b) return;
      const a = Math.random() * Math.PI - Math.PI * 0.15;
      const s = 40 + Math.random() * spread;
      b.alive = true;
      b.x = x;
      b.y = y;
      b.vx = Math.cos(a) * s * (Math.random() > 0.5 ? 1 : -0.4);
      b.vy = -Math.abs(Math.sin(a)) * s - 20;
      b.life = 0.35 + Math.random() * 0.35;
      b.max = b.life;
      b.size = 2 + Math.random() * 3;
      b.color = color;
      b.g = 500;
    }
  }

  private stepBits(dt: number) {
    for (const b of this.bits) {
      if (!b.alive) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.alive = false;
        continue;
      }
      b.vy += b.g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
  }

  private stepPops(dt: number) {
    for (const p of this.pops) {
      if (!p.alive) continue;
      p.life -= dt;
      p.y -= 28 * dt;
      if (p.life <= 0) p.alive = false;
    }
  }

  private dustStep(dt: number) {
    if (!this.grounded || this.sliding > 0 || this.phase === "crash" || this.phase === "over") return;
    this.runT += dt * (this.phase === "menu" ? 1 : 1 + this.diff());
    const frame = Math.floor(this.runT * 8);
    if (frame !== this.lastFoot) {
      this.lastFoot = frame;
      if (this.phase === "play") this.sfx.foot();
      this.burst(this.px() - 10, this.ground(), 2, "#8a7560", 30);
    }
  }

  private render() {
    if (this.phase === "menu") {
      this.drawLobby();
      return;
    }
    const ctx = this.ctx;
    const { w, h } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const shake = this.trauma * this.trauma;
    const ox = (hash(this.time * 23) - 0.5) * 16 * shake;
    const oy = (hash(this.time * 19 + 4) - 0.5) * 10 * shake;
    ctx.save();
    ctx.translate(ox, oy);
    this.sky();
    this.ensureLayers();
    if (this.far) this.blit(this.far, 0.28);
    if (this.near) this.blit(this.near, 0.52);
    this.groundStrip();
    this.drawCoins();
    this.drawObs();
    this.drawPlayer();
    this.drawBits();
    this.drawPops();
    this.speedLines();
    ctx.restore();
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(243,239,230,${this.flash * 0.38})`;
      ctx.fillRect(0, 0, w, h);
    }
    const vignette = ctx.createRadialGradient(w * 0.5, h * 0.55, h * 0.2, w * 0.5, h * 0.5, h * 0.75);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, this.paint().vignette);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
  }

  private sky() {
    const ctx = this.ctx;
    const paint = this.paint();
    const g = ctx.createLinearGradient(0, 0, 0, this.ground());
    g.addColorStop(0, paint.sky[0]);
    g.addColorStop(0.58, paint.sky[1]);
    g.addColorStop(0.84, paint.sky[2]);
    g.addColorStop(1, paint.sky[3]);
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, this.w + 40, this.h + 40);
    ctx.fillStyle = paint.moon;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(this.w * 0.78, this.ground() * 0.2, Math.min(this.w, this.h) * 0.032, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  private drawLobby() {
    const ctx = this.ctx;
    const paint = this.paint();
    const g = ctx.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, paint.studioTop);
    g.addColorStop(1, paint.studioBot);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.w, this.h);
    const cx = this.w * 0.5;
    const feet = Math.min(this.h * 0.46, this.h - 220);
    const turn = this.reduce ? 0.65 : Math.sin(this.time * 0.7);
    const squash = 0.34 + 0.66 * Math.abs(turn);
    const flip = turn < 0 ? -1 : 1;
    ctx.save();
    ctx.translate(cx, feet + 10);
    ctx.scale(squash, 0.28);
    ctx.fillStyle = paint.pedestal;
    ctx.beginPath();
    ctx.ellipse(0, 0, this.ph() * 1.15, this.ph() * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(cx, feet + 18);
    ctx.scale(squash, 0.22);
    ctx.fillStyle = paint.pedestalEdge;
    ctx.beginPath();
    ctx.ellipse(0, 0, this.ph() * 1.15, this.ph() * 0.42, 0, 0, Math.PI);
    ctx.fill();
    ctx.restore();
    this.paintRunner(cx, feet, this.ph() * 1.35, flip * squash);
    ctx.fillStyle = paint.dash;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(cx - 18, 28, 36, 3);
    ctx.globalAlpha = 1;
  }

  private paintRunner(feetX: number, feetY: number, ph: number, sxSign: number) {
    const ctx = this.ctx;
    const sheet = "run";
    const img = this.sprite(sheet);
    const frames = this.frames[sheet];
    const n = frames?.length || 1;
    const index = Math.floor(this.time * 3) % n;
    ctx.save();
    ctx.translate(feetX, feetY);
    ctx.scale(sxSign, 1);
    if (img && frames?.[index] && frames[index].bw > 2) {
      const f = frames[index];
      const scale = (ph * 0.98) / this.refH;
      const dw = f.bw * scale;
      const dh = f.bh * scale;
      ctx.drawImage(img, f.bx, f.by, f.bw, f.bh, -dw / 2, -dh, dw, dh);
    } else {
      ctx.fillStyle = "#e8a317";
      ctx.fillRect(-ph * 0.16, -ph * 0.78, ph * 0.32, ph * 0.78);
    }
    ctx.restore();
  }

  private ensureLayers() {
    if (this.far && Math.abs(this.builtW - this.w) < 4 && Math.abs(this.builtH - this.h) < 4) return;
    this.builtW = this.w;
    this.builtH = this.h;
    this.far = this.makeCity(true, 3);
    this.near = this.makeCity(false, 9);
  }

  private makeCity(far: boolean, seed: number) {
    const cssW = Math.max(320, this.w * 2);
    const cssH = Math.max(200, this.h);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(cssW * this.dpr));
    canvas.height = Math.max(1, Math.floor(cssH * this.dpr));
    const g = canvas.getContext("2d");
    if (!g) return canvas;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    let s = seed;
    const rand = () => {
      s = (s * 16807 + 11) % 2147483647;
      return s / 2147483647;
    };
    const paint = this.paint();
    const ground = this.ground();
    let x = 0;
    while (x < cssW) {
      const bw = (far ? 36 : 48) + rand() * (far ? 70 : 120);
      const bh = ground * (far ? 0.16 + rand() * 0.22 : 0.28 + rand() * 0.42);
      g.fillStyle = far ? paint.far : paint.near;
      g.fillRect(x, ground - bh, bw, bh);
      if (!far) {
        g.fillStyle = paint.trim;
        g.fillRect(x, ground - 8, bw, 8);
        for (let wy = ground - bh + 12; wy < ground - 16; wy += 16) {
          for (let wx = x + 8; wx < x + bw - 10; wx += 14) {
            if (rand() > 0.45) {
              g.fillStyle = rand() > 0.82 ? paint.windowLit : paint.window;
              g.fillRect(wx, wy, 5, 8);
            }
          }
        }
        if (rand() > 0.72) {
          g.fillStyle = paint.near;
          g.fillRect(x + bw * 0.35, ground - bh - 16, 18, 16);
          g.beginPath();
          g.arc(x + bw * 0.35 + 9, ground - bh - 16, 9, Math.PI, 0);
          g.fill();
        }
      }
      x += bw + (far ? 10 : 2);
    }
    return canvas;
  }

  private blit(canvas: HTMLCanvasElement, factor: number) {
    const cssW = canvas.width / this.dpr;
    let x = -((this.camera * factor) % cssW);
    if (x > 0) x -= cssW;
    this.ctx.drawImage(canvas, x, 0, cssW, this.h);
    this.ctx.drawImage(canvas, x + cssW, 0, cssW, this.h);
  }

  private groundStrip() {
    const ctx = this.ctx;
    const paint = this.paint();
    const y = this.ground();
    ctx.fillStyle = paint.ground;
    ctx.fillRect(-20, y, this.w + 40, this.h - y + 30);
    ctx.fillStyle = paint.edge;
    ctx.fillRect(-20, y, this.w + 40, 3);
    ctx.fillStyle = paint.trim;
    const tile = 28;
    const offset = this.camera % tile;
    for (let x = -offset; x < this.w + tile; x += tile) {
      ctx.fillRect(x, y + 10, 14, 3);
    }
    ctx.strokeStyle = paint.dash;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const dash = 46;
    const shift = this.camera % dash;
    for (let x = -shift; x < this.w + dash; x += dash) {
      ctx.moveTo(x, y + 22);
      ctx.lineTo(x + 18, y + 22);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawCoins() {
    const img = this.imgs.coin;
    const frames = this.frames.coin;
    const ctx = this.ctx;
    for (const c of this.coins) {
      if (!c.alive) continue;
      if (img && frames?.length) {
        const n = frames.length;
        let i = Math.floor(this.time * 8) % n;
        if (i < 0) i += n;
        const f = frames[i];
        if (f && f.bw > 2) {
          const s = c.r * 2.4;
          ctx.drawImage(img, f.bx, f.by, f.bw, f.bh, c.x - s / 2, c.y - s / 2, s, s);
        }
      } else {
        ctx.fillStyle = "#e8a317";
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawObs() {
    const ctx = this.ctx;
    for (const o of this.obs) {
      if (!o.alive) continue;
      const bob = o.kind === "drone" ? Math.sin(this.time * 4 + o.bob) * 3 : 0;
      const bottom = this.ground() - o.gap + bob;
      const img = this.imgs[o.kind];
      if (o.kind === "beam") {
        ctx.fillStyle = "#100e0c";
        ctx.fillRect(o.x + o.w * 0.12, 0, o.w * 0.76, Math.max(0, bottom - o.h));
        ctx.fillStyle = "#e8a317";
        ctx.fillRect(o.x, bottom - 3, o.w, 3);
      }
      if (img) ctx.drawImage(img, o.x, bottom - o.h, o.w, o.h);
      else {
        ctx.fillStyle = o.kind === "beam" || o.kind === "drone" ? "#e8a317" : "#5c4328";
        ctx.fillRect(o.x, bottom - o.h, o.w, o.h);
      }
    }
  }

  private drawPlayer() {
    const ctx = this.ctx;
    const ph = this.ph();
    const feetX = this.px();
    const feetY = this.ground() - this.lift;
    const liftScale = 1 - clamp(this.lift / ph, 0, 1) * 0.45;
    ctx.save();
    ctx.translate(feetX, this.ground() + 2);
    ctx.scale(liftScale, 1);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(0, 0, ph * 0.22, ph * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    let sy = 1;
    let sx = 1;
    if (!this.grounded && this.sliding <= 0) {
      const stretch = clamp(-this.vy / (ph * this.jumpPower()), 0, 1);
      sy = 1 + stretch * 0.14;
      sx = 1 / sy;
    } else if (this.landT > 0) {
      const u = 1 - this.landT / 0.16;
      sy = 1 - 0.18 * (1 - u * u);
      sx = 1 / sy;
    }

    const sheet = this.sliding > 0 ? "slide" : !this.grounded || this.phase === "crash" ? "jump" : "run";
    const img = this.sprite(sheet);
    const frames = this.frames[sheet];
    const index = this.frameIndex(sheet);
    ctx.save();
    ctx.translate(feetX, feetY);
    if (this.phase === "crash") ctx.rotate(Math.min(this.rot, 1.35));
    if (this.grace > 0 && Math.floor(this.time * 14) % 2 === 0) ctx.globalAlpha = 0.35;
    if (img && frames?.[index] && frames[index].bw > 2) {
      const f = frames[index];
      const scale = (ph * 0.98) / this.refH;
      const dw = f.bw * scale * sx;
      const dh = f.bh * scale * sy;
      ctx.drawImage(img, f.bx, f.by, f.bw, f.bh, -dw / 2, -dh, dw, dh);
    } else {
      ctx.fillStyle = "#e8a317";
      ctx.fillRect(-ph * 0.16 * sx, -ph * 0.78 * sy, ph * 0.32 * sx, ph * 0.78 * sy);
    }
    if (this.shield > 0 && this.phase === "play") {
      ctx.strokeStyle = "#e8a317";
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -ph * 0.42, ph * 0.28, ph * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private frameIndex(sheet: string) {
    const frames = this.frames[sheet];
    const n = frames?.length || 4;
    if (sheet === "run") return Math.floor(this.runT * 8) % n;
    if (sheet === "slide") {
      if (this.slideT < 0.08) return 0;
      return 1 % n;
    }
    if (this.phase === "crash") return 3 % n;
    if (this.vy < -this.ph() * 2) return 1 % n;
    if (this.lift > this.ph() * 0.45 && this.vy < this.ph()) return 2 % n;
    if (this.vy > 0) return 3 % n;
    return 0;
  }

  private drawBits() {
    const ctx = this.ctx;
    for (const b of this.bits) {
      if (!b.alive) continue;
      ctx.globalAlpha = clamp(b.life / b.max, 0, 1);
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, b.y, b.size, b.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawPops() {
    const ctx = this.ctx;
    ctx.font = `680 ${Math.round(this.ph() * 0.2)}px Fraunces, Georgia, serif`;
    ctx.textAlign = "center";
    for (const p of this.pops) {
      if (!p.alive) continue;
      ctx.globalAlpha = clamp(p.life / 0.7, 0, 1);
      ctx.fillStyle = "#f3efe6";
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  private speedLines() {
    const d = this.diff();
    if (d < 0.35 || this.reduce || this.phase === "menu") return;
    const ctx = this.ctx;
    ctx.globalAlpha = (d - 0.35) * 0.45;
    ctx.strokeStyle = "#f3efe6";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const y = ((hash(i * 4.2 + Math.floor(this.time * 8)) * this.ground()) % this.ground()) * 0.85;
      const x = hash(i + this.time) * this.w;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 30 - d * 50, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, rect.width);
    this.h = Math.max(1, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(this.w * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.h * this.dpr));
    this.builtW = 0;
  }

  private pollPad() {
    const pads = navigator.getGamepads?.();
    if (!pads) return;
    let jump = false;
    let slide = false;
    for (const pad of pads) {
      if (!pad) continue;
      jump = jump || Boolean(pad.buttons[0]?.pressed || pad.buttons[12]?.pressed);
      slide = slide || Boolean(pad.buttons[1]?.pressed || pad.buttons[13]?.pressed);
    }
    if (jump && !this.padJump) this.pressJump();
    if (slide && !this.padSlide) this.pressSlide();
    this.padJump = jump;
    this.padSlide = slide;
  }

  private pressJump() {
    this.sfx.unlock();
    if (this.phase === "menu" || this.phase === "over" || this.phase === "clear") {
      this.startRun();
      return;
    }
    if (this.phase !== "play") return;
    this.jumpBuffer = 0.16;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const fromControl = e.target instanceof HTMLElement && Boolean(e.target.closest("button, a"));
    if (fromControl && (e.code === "Space" || e.code === "Enter")) return;
    if (JUMP_KEYS.has(e.code) || SLIDE_KEYS.has(e.code) || e.code === "Enter") e.preventDefault();
    this.keys.add(e.code);
    if (e.code === "Enter" && (this.phase === "menu" || this.phase === "over" || this.phase === "clear")) {
      this.startRun();
      return;
    }
    if (JUMP_KEYS.has(e.code)) this.pressJump();
    if (SLIDE_KEYS.has(e.code)) this.pressSlide();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
    this.gesture = null;
  };

  private onHide = () => {
    this.paused = document.hidden;
    if (document.hidden) {
      this.keys.clear();
      this.gesture = null;
    } else {
      this.last = performance.now();
      this.sfx.unlock();
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    this.sfx.unlock();
    if (this.phase !== "play") return;
    this.gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, used: false };
  };

  private onPointerMove = (e: PointerEvent) => {
    const g = this.gesture;
    if (!g || g.used || e.pointerId !== g.id || this.phase !== "play") return;
    const dy = e.clientY - g.y;
    const dx = e.clientX - g.x;
    if (dy > 32 && dy > Math.abs(dx) * 0.85) {
      g.used = true;
      this.pressSlide();
    } else if (dy < -32 && -dy > Math.abs(dx) * 0.85) {
      g.used = true;
      this.pressJump();
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const g = this.gesture;
    if (!g || e.pointerId !== g.id) return;
    this.gesture = null;
    if (g.used || this.phase !== "play") return;
    const dy = e.clientY - g.y;
    const dx = e.clientX - g.x;
    if (dy > 26 && dy > Math.abs(dx)) this.pressSlide();
    else if (dy < -26 && -dy > Math.abs(dx)) this.pressJump();
    else if (Math.hypot(dx, dy) < 52) this.pressJump();
  };
}
