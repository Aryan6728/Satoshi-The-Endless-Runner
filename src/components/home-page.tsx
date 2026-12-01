import { useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { ChainBoard } from "@/components/chain-board";
import { QOREX_INSTALL } from "@/game/qore-seal";

const NAV = [
  { href: "#how", label: "How to use" },
  { href: "#why", label: "Why QoreChain" },
  { href: "#features", label: "Features" },
  { href: "#board", label: "Leaderboard" },
];

const FEATURES = [
  { title: "Jump and slide", body: "Tap or swipe up to jump. Swipe down to slide under a beam." },
  { title: "Six blocks", body: "The track gets denser each level, from the first block to the last." },
  { title: "Coins and upgrades", body: "Bank coins, then spend them on jump, slide, magnet, or a shield." },
  { title: "Guest, email, or wallet", body: "Play as a guest, sign in with email, or approve QoreX or an EVM signature." },
  { title: "Leaderboard", body: "Top runs are read from QoreChain. Paste a tx hash to check the hybrid signature." },
  { title: "QoreChain seal", body: "A finished run is stored on diana with secp256k1 and an ML-DSA-87 signature." },
];

function HeroRunner() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let alive = true;
    const pointer = { x: 0.62, y: 0.55, on: false };
    const pos = { x: 0.5, y: 0.7 };
    let face = 1;
    let runT = 0;
    let last = performance.now();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const img = new Image();
    img.src = "/sprites/run.png";

    const place = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = (event.clientX - box.left) / box.width;
      pointer.y = (event.clientY - box.top) / box.height;
      pointer.on = true;
    };
    canvas.addEventListener("pointermove", place);
    canvas.addEventListener("pointerdown", place);

    const frame = (now: number) => {
      if (!alive) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const pw = Math.floor(w * dpr);
      const ph = Math.floor(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#241e16");
      sky.addColorStop(0.62, "#16130f");
      sky.addColorStop(1, "#12110e");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#f3efe6";
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(w * 0.82, h * 0.16, Math.min(w, h) * 0.035, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      const aimX = pointer.on ? pointer.x : 0.5 + Math.sin(now / 1600) * (reduce ? 0 : 0.16);
      const aimY = pointer.on ? 0.38 + pointer.y * 0.42 : 0.7;
      const dx = aimX - pos.x;
      const dy = aimY - pos.y;
      const follow = reduce ? 1 : Math.min(1, dt * 3.4);
      pos.x += dx * follow;
      pos.y += dy * follow;
      if (Math.abs(dx) > 0.012) face = dx > 0 ? 1 : -1;
      const speed = Math.min(1, Math.hypot(dx, dy) * 7);
      runT += dt * (reduce ? 2 : 4 + speed * 12);

      const ground = h * 0.88;
      ctx.fillStyle = "#1c1914";
      ctx.fillRect(0, ground, w, h - ground);
      ctx.fillStyle = "#e8a317";
      ctx.fillRect(0, ground, w, 3);
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = "#a89c8c";
      for (let i = 0; i < 7; i++) {
        const x = ((i * 160 - pos.x * w) % (w + 100) + w + 100) % (w + 100) - 50;
        ctx.fillRect(x, ground - 40 - (i % 3) * 48, 54, 10);
      }
      ctx.globalAlpha = 1;

      const feetX = pos.x * w;
      const feetY = Math.min(ground - 2, pos.y * h);
      const size = Math.min(w, h) * 0.46;
      if (img.complete && img.naturalWidth > 0) {
        const cw = img.naturalWidth / 2;
        const ch = img.naturalHeight / 2;
        const index = Math.floor(runT * (speed > 0.08 ? 10 : 3)) % 4;
        const scale = (size * 0.92) / ch;
        const dw = cw * scale;
        const dh = ch * scale;
        ctx.save();
        ctx.translate(feetX, feetY);
        ctx.scale(face, 1);
        ctx.drawImage(img, (index % 2) * cw, Math.floor(index / 2) * ch, cw, ch, -dw / 2, -dh, dw, dh);
        ctx.restore();
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointermove", place);
      canvas.removeEventListener("pointerdown", place);
    };
  }, []);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full touch-none" aria-hidden />;
}

export function HomePage() {
  return (
    <div id="top" className="fixed inset-0 scroll-smooth overflow-y-auto bg-bg text-fg">
      <header className="absolute inset-x-0 top-0 z-20 border-b border-line/70 bg-bg/85 backdrop-blur-md">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <a href="#top" className="font-display text-2xl">
            Satoshi
          </a>
          <Link to="/play" className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-ink">
            Play
          </Link>
        </div>
        <nav aria-label="Features" className="flex gap-2 overflow-x-auto px-4 pb-3">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-semibold text-fg"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </header>

      <section className="relative h-dvh min-h-[640px]">
        <HeroRunner />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 p-6 pb-10 sm:p-10">
          <p className="text-xs tracking-[0.22em] text-primary">THE ENDLESS RUNNER</p>
          <h1 className="mt-2 max-w-xl font-display text-6xl leading-none sm:text-8xl">Satoshi</h1>
          <p className="mt-4 max-w-md text-sm text-fg/80">An endless runner. Clear the blocks. Keep the run.</p>
          <Link
            to="/play"
            className="pointer-events-auto mt-6 inline-flex h-12 items-center rounded-xl bg-primary px-6 text-base font-semibold text-primary-ink"
          >
            Play Satoshi
          </Link>
        </div>
      </section>

      <main className="mx-auto max-w-3xl space-y-16 px-6 py-16">
        <section id="how" className="scroll-mt-28">
          <p className="text-xs tracking-[0.22em] text-primary">HOW TO USE</p>
          <h2 className="mt-2 font-display text-4xl">Three steps, then you are running.</h2>
          <ol className="mt-6 space-y-4 text-sm leading-relaxed">
            <li>
              <span className="font-semibold text-fg">1. Enter.</span>{" "}
              <span className="text-muted">Play as a guest, or create an email account so sats and levels stay with you.</span>
            </li>
            <li>
              <span className="font-semibold text-fg">2. Run.</span>{" "}
              <span className="text-muted">Space or tap jumps. Swipe up jumps. Swipe down slides. Coins on the ground count too.</span>
            </li>
            <li>
              <span className="font-semibold text-fg">3. Optional wallet.</span>{" "}
              <span className="text-muted">
                New here? Install{" "}
                <a className="font-semibold text-primary underline" href={QOREX_INSTALL} target="_blank" rel="noreferrer">
                  QoreX
                </a>
                , switch it to the diana testnet, and take test QOR from the{" "}
                <a className="font-semibold text-primary underline" href="https://dashboard.qorechain.io/faucet" target="_blank" rel="noreferrer">
                  faucet
                </a>
                . After a crash you can seal that run on QoreChain.
              </span>
            </li>
          </ol>
        </section>

        <section id="why" className="scroll-mt-28">
          <p className="text-xs tracking-[0.22em] text-primary">WHY QORECHAIN</p>
          <h2 className="mt-2 font-display text-4xl">A score that is signed, not just saved.</h2>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted">
            QoreChain checks a hybrid signature: the usual key, plus a post-quantum ML-DSA-87 key. Satoshi uses that on the
            diana testnet, so a run can be proven on chain instead of living only in the browser. The game still plays with
            no wallet. Guest mode stays.
          </p>
        </section>

        <section id="features" className="scroll-mt-28">
          <p className="text-xs tracking-[0.22em] text-primary">FEATURES</p>
          <h2 className="mt-2 font-display text-4xl">What the run actually does.</h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {FEATURES.map((item) => (
              <li key={item.title} className="rounded-2xl border border-line bg-surface p-4">
                <p className="font-semibold">{item.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">{item.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="board" className="scroll-mt-28">
          <p className="text-xs tracking-[0.22em] text-primary">LEADERBOARD</p>
          <h2 className="mt-2 font-display text-4xl">Scores from the chain.</h2>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted">
            These runs were stored by the game wallet on diana. A quantum-safe row has both signatures. Paste a hash to check one.
          </p>
          <div className="mt-6 flex h-[36rem] flex-col overflow-hidden rounded-2xl border border-line bg-surface p-2">
            <ChainBoard />
          </div>
        </section>
      </main>

      <footer className="border-t border-line px-6 py-6 text-sm text-muted">
        <a href="https://x.com/mahakal95" target="_blank" rel="noreferrer" className="font-semibold text-fg">
          Built by 0xMahesh · @Mahakal95
        </a>
      </footer>
    </div>
  );
}
