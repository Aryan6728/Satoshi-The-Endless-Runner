import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, ChevronsDown, Moon, RotateCcw, Sun, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { Ashline, type ClearInfo, type OverInfo, type Phase } from "@/game/ashline";
import { CHARACTERS, LEVELS, UPGRADES, levelById, showMeters, type UpgradeKey } from "@/game/meta";
import type { SaveData } from "@/game/save";
import { pushCloudSave } from "@/game/cloud-save";
import { listBoard, postScore, claimWeekly, readCallSign, riderKey, writeCallSign, type BoardRow, type WeekPrize } from "@/game/leaderboard";
import { proofUrl } from "@/game/qore-seal";
import { SealRun } from "@/components/seal-run";
import { ChainBoard } from "@/components/chain-board";
import { ScoreShare } from "@/components/score-share";

function fmt(n: number) {
  return Math.floor(n).toLocaleString("en-US");
}

export function AshlineGame({
  syncCloud,
  identity,
  playerKey,
  verified,
  onAccount,
}: {
  syncCloud: boolean;
  identity: string;
  playerKey: string;
  verified: boolean;
  onAccount: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Ashline | null>(null);
  const scoreRef = useRef<HTMLSpanElement>(null);
  const bestRef = useRef<HTMLSpanElement>(null);
  const chainRef = useRef<HTMLSpanElement>(null);
  const chainWrapRef = useRef<HTMLDivElement>(null);
  const paceRef = useRef<HTMLSpanElement>(null);
  const levelRef = useRef<HTMLParagraphElement>(null);
  const chainSeen = useRef(0);
  const cloudTimer = useRef(0);
  const [phase, setPhase] = useState<Phase>("menu");
  const [save, setSave] = useState<SaveData | null>(null);
  const [muted, setMuted] = useState(false);
  const [preview, setPreview] = useState("courier");
  const [card, setCard] = useState<OverInfo | null>(null);
  const [cleared, setCleared] = useState<ClearInfo | null>(null);
  const [board, setBoard] = useState(false);
  const [lane, setLane] = useState<"chain" | "saved">("chain");
  const [rows, setRows] = useState<BoardRow[]>([]);
  const [youRank, setYouRank] = useState<number | null>(null);
  const [call, setCall] = useState("");
  const [boardNote, setBoardNote] = useState("");
  const [yourBest, setYourBest] = useState(0);
  const [week, setWeek] = useState<WeekPrize | null>(null);
  const [claimNote, setClaimNote] = useState("");
  const [claimBusy, setClaimBusy] = useState(false);
  const publishRef = useRef<(score: number, meters: number, levelName: string) => void>(() => {});
  const riderRef = useRef(playerKey);
  const verifiedRef = useRef(verified);
  riderRef.current = playerKey;
  verifiedRef.current = verified;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = new Ashline(canvas, {
      onBoot: (data) => {
        setSave(data);
        setPreview(data.character);
        setMuted(data.muted);
        if (bestRef.current) bestRef.current.textContent = fmt(data.best);
      },
      onMeta: (data) => {
        setSave(data);
        if (!syncCloud) return;
        window.clearTimeout(cloudTimer.current);
        cloudTimer.current = window.setTimeout(() => {
          void pushCloudSave({ data }).catch(() => {});
        }, 600);
      },
      onPhase: (next) => setPhase(next),
      onHud: (hud) => {
        if (scoreRef.current) scoreRef.current.textContent = fmt(hud.score);
        if (bestRef.current) bestRef.current.textContent = fmt(hud.best);
        if (paceRef.current) paceRef.current.style.width = `${Math.round(hud.pace * 100)}%`;
        if (levelRef.current) {
          levelRef.current.textContent =
            hud.goal > 0 ? `${hud.levelName}  ${fmt(hud.meters)} / ${fmt(hud.goal)}m` : `${hud.levelName}  ${fmt(hud.meters)}m`;
        }
        const wrap = chainWrapRef.current;
        if (wrap) wrap.hidden = hud.chain < 1;
        if (chainRef.current) {
          chainRef.current.textContent = `${hud.mult}×  ${hud.chain}`;
          if (hud.chain !== chainSeen.current) {
            chainSeen.current = hud.chain;
            chainRef.current.classList.remove("ash-pop");
            void chainRef.current.offsetWidth;
            chainRef.current.classList.add("ash-pop");
          }
        }
      },
      onOver: (info) => {
        setCard(info);
        publishRef.current(info.score, info.meters, info.levelName);
      },
      onClear: (info) => {
        setCleared(info);
        publishRef.current(info.score, info.meters, info.levelName);
      },
    });
    gameRef.current = game;
    game.start();
    return () => {
      window.clearTimeout(cloudTimer.current);
      game.destroy();
    };
  }, [syncCloud]);

  useEffect(() => {
    setCall(readCallSign(identity));
  }, [identity]);

  publishRef.current = (score, meters, levelName) => {
    const name = call.trim().length >= 2 ? call.trim() : readCallSign(identity);
    const deviceKey = riderKey();
    void postScore({
      data: {
        playerKey: riderRef.current,
        name,
        score,
        meters,
        levelName,
        verified: verifiedRef.current,
        deviceKey: deviceKey === riderRef.current ? "" : deviceKey,
      },
    })
      .then((result) => {
        setYouRank(result.rank);
        setYourBest(result.best);
        setWeek(result.week);
      })
      .catch(() => {});
  };

  const applyBoard = (data: { rows: BoardRow[]; youRank: number | null; yourBest: number; week: WeekPrize }) => {
    setRows(data.rows);
    setYouRank(data.youRank);
    setYourBest(data.yourBest);
    setWeek(data.week);
  };

  useEffect(() => {
    void listBoard({ data: playerKey })
      .then(applyBoard)
      .catch(() => {});
  }, [playerKey]);

  const openBoard = () => {
    setBoard(true);
    setBoardNote("");
    setClaimNote("");
    void listBoard({ data: playerKey })
      .then(applyBoard)
      .catch(() => setBoardNote("Board is unavailable"));
  };

  const claimPrize = () => {
    setClaimBusy(true);
    setClaimNote("");
    void claimWeekly({ data: playerKey })
      .then((result) => {
        if (!result.ok) {
          setClaimNote(result.error);
          return;
        }
        setClaimNote("1 QOR sent.");
        setWeek((current) => (current ? { ...current, claimed: true, claimable: false, txHash: result.txHash } : current));
      })
      .catch(() => setClaimNote("Could not send the prize."))
      .finally(() => setClaimBusy(false));
  };
  const run = () => gameRef.current?.startRun();
  const slide = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    gameRef.current?.setSlideHold(true);
  };
  const releaseSlide = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    gameRef.current?.setSlideHold(false);
  };

  const showHud = phase === "play" || phase === "crash";
  const looking = CHARACTERS.find((c) => c.id === preview) ?? CHARACTERS[0];
  const owned = save?.owned.includes(looking.id) ?? false;
  const equipped = save?.character === looking.id;
  const level = levelById(save?.level ?? 1);
  const previewIndex = Math.max(0, CHARACTERS.findIndex((c) => c.id === preview));

  const cycle = (dir: number) => {
    const next = CHARACTERS[(previewIndex + dir + CHARACTERS.length) % CHARACTERS.length];
    setPreview(next.id);
    gameRef.current?.setPreview(next.id);
  };

  const takeCharacter = () => {
    if (!save) return;
    gameRef.current?.buyCharacter(looking.id);
  };

  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="relative min-h-0 flex-1">
        <canvas ref={canvasRef} tabIndex={0} className="absolute inset-0 h-full w-full touch-none outline-none" aria-label="Satoshi runner" />

        {showHud ? (
          <>
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
              <div>
                <p className="text-xs tracking-[0.18em] text-muted">SCORE</p>
                <p className="font-display text-4xl leading-none text-fg">
                  <span ref={scoreRef}>0</span>
                </p>
                <p ref={levelRef} className="mt-1 text-sm text-muted" />
                <div ref={chainWrapRef} hidden className="mt-2">
                  <span ref={chainRef} className="inline-block rounded-full bg-surface px-3 py-1 text-sm font-semibold text-primary">
                    1×  0
                  </span>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs tracking-[0.18em] text-muted">BEST</p>
                <p className="font-display text-2xl leading-none">
                  <span ref={bestRef}>{fmt(save?.best ?? 0)}</span>
                </p>
                <button
                  type="button"
                  className="pointer-events-auto mt-3 inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-fg"
                  aria-label={muted ? "Unmute" : "Mute"}
                  onClick={() => {
                    const next = !muted;
                    setMuted(next);
                    gameRef.current?.setMuted(next);
                  }}
                >
                  {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                </button>
              </div>
            </div>
            <div className="pointer-events-none absolute inset-x-4 top-28 h-1 overflow-hidden rounded-full bg-surface-2">
              <span ref={paceRef} className="block h-full w-0 rounded-full bg-primary" />
            </div>
          </>
        ) : null}

        {phase === "play" ? (
          <button
            type="button"
            className="absolute bottom-4 right-4 z-10 flex h-16 w-16 touch-none items-center justify-center rounded-full bg-primary text-primary-ink"
            aria-label="Slide"
            onPointerDown={slide}
            onPointerUp={releaseSlide}
            onPointerCancel={releaseSlide}
            onPointerLeave={releaseSlide}
          >
            <ChevronsDown size={26} />
          </button>
        ) : null}

        {phase === "menu" && save ? (
          <section className="pointer-events-none absolute inset-0 flex flex-col">
            <header className="flex items-start justify-between gap-3 p-4">
              <div>
                <p className="text-xs tracking-[0.22em] text-primary">THE ENDLESS RUNNER</p>
                <h1 className="font-display text-4xl leading-none text-fg">Satoshi</h1>
                {yourBest > 0 ? <p className="mt-1 text-xs text-muted">Best {fmt(yourBest)}</p> : null}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="pointer-events-auto max-w-28 truncate rounded-full border border-line bg-surface px-3 py-2 text-sm font-semibold"
                  onClick={onAccount}
                >
                  {identity}
                </button>
                {verified ? <p className="rounded-full bg-primary/15 px-3 py-2 text-xs font-semibold text-primary">Verified</p> : null}
                <p className="rounded-full bg-surface px-3 py-2 text-sm font-semibold text-primary">{fmt(save.sats)} sats</p>
                <button
                  type="button"
                  className="pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-fg"
                  aria-label="Leaderboard"
                  onClick={openBoard}
                >
                  <Trophy size={18} />
                </button>
                <button
                  type="button"
                  className="pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-fg"
                  aria-label={save.theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                  onClick={() => gameRef.current?.toggleTheme()}
                >
                  {save.theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
                </button>
              </div>
            </header>
            <div className="min-h-0 flex-1" />
            <div className="pointer-events-auto max-h-[58%] overflow-y-auto rounded-t-3xl border border-line bg-surface/95 px-4 pt-4 pb-3 backdrop-blur-md">
              <div className="flex items-center justify-between gap-2">
                <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line" aria-label="Previous runner" onClick={() => cycle(-1)}>
                  <ChevronLeft size={20} />
                </button>
                <div className="min-w-0 text-center">
                  <p className="truncate font-display text-2xl leading-none">{looking.name}</p>
                  <p className="mt-1 text-sm text-muted">
                    {equipped ? "On the pad" : owned ? "Owned" : `${looking.cost} sats`}
                  </p>
                </div>
                <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line" aria-label="Next runner" onClick={() => cycle(1)}>
                  <ChevronRight size={20} />
                </button>
              </div>
              {!equipped ? (
                <button
                  type="button"
                  className="mt-3 h-11 w-full rounded-xl border border-line text-sm font-semibold disabled:opacity-40"
                  disabled={!owned && save.sats < looking.cost}
                  onClick={takeCharacter}
                >
                  {owned ? "Equip" : save.sats >= looking.cost ? `Unlock ${looking.name}` : `Need ${looking.cost - save.sats} more sats`}
                </button>
              ) : null}

              <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
                {LEVELS.map((item) => {
                  const locked = item.id > save.unlocked;
                  const on = item.id === save.level;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={locked}
                      onClick={() => gameRef.current?.setLevel(item.id)}
                      className={`h-11 shrink-0 rounded-full px-3 text-sm font-semibold disabled:opacity-35 ${on ? "bg-primary text-primary-ink" : "border border-line bg-surface-2 text-fg"}`}
                    >
                      {item.id} {item.name}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-sm text-muted">
                {level.goal > 0 ? `${showMeters(level.goal)}m · ${level.reward} sats on a first clear` : "No finish line · 20 sats every 180m"}
              </p>

              <div className="mt-3 grid grid-cols-4 gap-2">
                {UPGRADES.map((up) => {
                  const rank = save.upgrades[up.key];
                  const cost = up.costs[rank];
                  const maxed = cost == null;
                  return (
                    <button
                      key={up.key}
                      type="button"
                      disabled={maxed || save.sats < cost}
                      onClick={() => gameRef.current?.buyUpgrade(up.key as UpgradeKey)}
                      className="rounded-xl border border-line bg-surface-2 px-1 py-2 text-center disabled:opacity-40"
                    >
                      <span className="block text-xs font-semibold">{up.name}</span>
                      <span className="mt-1 block text-[11px] text-muted">{maxed ? "Max" : `${cost}`}</span>
                    </button>
                  );
                })}
              </div>

              <button type="button" className="mt-3 h-12 w-full rounded-xl bg-primary text-base font-semibold text-primary-ink" onClick={run}>
                Play {level.name}
              </button>
              <button type="button" className="mt-2 h-11 w-full rounded-xl border border-line text-sm font-semibold" onClick={openBoard}>
                Leaderboard
              </button>
              <p className="mt-2 text-center text-xs text-muted">Swipe up or tap to jump. Swipe down to slide.</p>
            </div>
          </section>
        ) : null}

        {phase === "clear" && cleared ? (
          <section className="ash-rise pointer-events-none absolute inset-0 flex items-center justify-center p-5">
            <div className="pointer-events-auto max-h-[92%] w-full max-w-sm overflow-y-auto rounded-2xl border border-line bg-surface/95 p-6 backdrop-blur-md">
              <p className="text-xs tracking-[0.22em] text-primary">BLOCK SEALED</p>
              <h2 className="mt-2 font-display text-4xl leading-none">{cleared.levelName}</h2>
              <p className="mt-3 text-sm text-fg">
                +{fmt(cleared.reward)} sats
                <span className="text-muted"> · coins {fmt(cleared.coins)}</span>
              </p>
              <p className="mt-1 text-sm text-muted">{fmt(cleared.meters)}m · score {fmt(cleared.score)}</p>
              <ScoreShare
                name={call.trim() || "Guest"}
                score={cleared.score}
                meters={cleared.meters}
                coins={cleared.coins}
                levelName={cleared.levelName}
                best={save?.best ?? cleared.score}
                record={false}
                sealed
              />
              <SealRun key={`clear-${cleared.score}-${cleared.meters}`} score={cleared.score} meters={cleared.meters} levelName={cleared.levelName} name={call.trim() || "Guest"} />
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button type="button" className="h-12 rounded-xl border border-line text-sm font-semibold" onClick={() => gameRef.current?.toMenu()}>
                  Hangar
                </button>
                {cleared.hasNext ? (
                  <button type="button" className="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-ink" onClick={() => gameRef.current?.nextLevel()}>
                    Next block
                  </button>
                ) : (
                  <button type="button" className="h-12 rounded-xl bg-primary text-sm font-semibold text-primary-ink" onClick={run}>
                    Run again
                  </button>
                )}
                <button type="button" className="col-span-2 h-11 rounded-xl border border-line text-sm font-semibold" onClick={openBoard}>
                  Leaderboard{youRank ? ` · #${youRank}` : ""}
                </button>
              </div>
            </div>
          </section>
        ) : null}

        {phase === "over" && card ? (
          <section className="ash-rise pointer-events-none absolute inset-0 flex items-center justify-center p-5">
            <div className="pointer-events-auto max-h-[92%] w-full max-w-sm overflow-y-auto rounded-2xl border border-line bg-surface/95 p-6 backdrop-blur-md">
              <p className="text-xs tracking-[0.22em] text-accent">DERAILED</p>
              <ScoreShare
                name={call.trim() || "Guest"}
                score={card.score}
                meters={card.meters}
                coins={card.coins}
                levelName={card.levelName}
                best={card.best}
                record={card.record}
                sealed={false}
              />
              <SealRun key={`over-${card.score}-${card.meters}`} score={card.score} meters={card.meters} levelName={card.levelName} name={call.trim() || "Guest"} />
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button type="button" className="h-12 rounded-xl border border-line text-sm font-semibold" onClick={() => gameRef.current?.toMenu()}>
                  Hangar
                </button>
                <button type="button" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-ink" onClick={run}>
                  <RotateCcw size={16} />
                  Retry
                </button>
                <button type="button" className="col-span-2 h-11 rounded-xl border border-line text-sm font-semibold" onClick={openBoard}>
                  Leaderboard{youRank ? ` · #${youRank}` : ""}
                </button>
              </div>
            </div>
          </section>
        ) : null}

        {board ? (
          <section className="absolute inset-0 z-20 flex flex-col bg-bg/95 p-4 backdrop-blur-md">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs tracking-[0.22em] text-primary">TOP RIDERS</p>
                <h2 className="font-display text-3xl leading-none">Leaderboard</h2>
              </div>
              <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line" aria-label="Close leaderboard" onClick={() => setBoard(false)}>
                <X size={18} />
              </button>
            </div>
            <label className="mt-4 block text-xs text-muted">
              Your name
              <input
                value={call}
                maxLength={16}
                onChange={(event) => setCall(event.target.value)}
                onBlur={() => {
                  try {
                    setCall(writeCallSign(call));
                  } catch {
                    setCall(readCallSign(identity));
                  }
                }}
                className="mt-1 h-11 w-full rounded-xl border border-line bg-surface px-3 text-base text-fg"
              />
            </label>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setLane("chain")} className={`h-10 rounded-xl text-sm font-semibold ${lane === "chain" ? "bg-primary text-primary-ink" : "border border-line"}`}>
                On chain
              </button>
              <button type="button" onClick={() => setLane("saved")} className={`h-10 rounded-xl text-sm font-semibold ${lane === "saved" ? "bg-primary text-primary-ink" : "border border-line"}`}>
                Saved
              </button>
            </div>
            {lane === "chain" ? (
              <ChainBoard />
            ) : (
              <>
            <p className="mt-2 text-sm text-muted">{youRank ? `Your best is #${youRank}` : "Finish a run to post a score"}</p>
            {week ? (
              <div className="mt-3 rounded-xl border border-line bg-surface p-3">
                <p className="text-xs tracking-[0.18em] text-primary">WEEK OF {week.week}</p>
                <p className="mt-1 text-sm text-fg">
                  {week.score > 0 ? (
                    <>
                      Top {fmt(week.score)} · {week.name}
                    </>
                  ) : (
                    "No score this week yet."
                  )}
                </p>
                {week.claimed ? (
                  <a className="mt-2 inline-block text-sm font-semibold text-primary underline" href={proofUrl(week.txHash)} target="_blank" rel="noreferrer">
                    1 QOR claimed
                  </a>
                ) : week.claimable ? (
                  <button type="button" disabled={claimBusy} onClick={claimPrize} className="mt-2 h-10 w-full rounded-xl bg-primary text-sm font-semibold text-primary-ink disabled:opacity-50">
                    {claimBusy ? "Sending…" : "Claim 1 QOR"}
                  </button>
                ) : week.you ? (
                  <p className="mt-2 text-xs text-muted">You lead this week. Sign in with QoreX or EVM to claim 1 test QOR.</p>
                ) : (
                  <p className="mt-2 text-xs text-muted">The weekly top wallet claims 1 test QOR.</p>
                )}
                {claimNote ? <p className="mt-2 text-xs text-muted">{claimNote}</p> : null}
              </div>
            ) : null}
            <ol className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto">
              {rows.length === 0 ? <li className="text-sm text-muted">{boardNote || "No scores yet"}</li> : null}
              {rows.map((row) => (
                <li key={row.rank} className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${row.you ? "border-primary bg-surface" : "border-line bg-surface-2"}`}>
                  <span className="w-6 font-display text-lg text-primary">{row.rank}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{row.name}</span>
                    {row.verified ? (
                      <span className="mt-1 inline-flex rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold tracking-wide text-primary-ink">VERIFIED</span>
                    ) : null}
                    <span className="block text-xs text-muted">{row.levelName} · {fmt(row.meters)}m</span>
                  </span>
                  <span className="font-display text-xl">{fmt(row.score)}</span>
                </li>
              ))}
            </ol>
              </>
            )}
          </section>
        ) : null}
      </div>

      <a
        href="https://x.com/mahakal95"
        target="_blank"
        rel="noreferrer"
        className="ash-dock flex shrink-0 items-center gap-3 border-t border-line bg-surface px-4 py-2"
      >
        <img src="/creator.jpg" alt="" width={40} height={40} className="h-10 w-10 rounded-full object-cover" />
        <span className="min-w-0">
          <span className="block text-xs tracking-wide text-muted">Built by</span>
          <span className="block truncate font-semibold text-fg">
            0xMahesh
            <span className="ml-2 font-medium text-primary">@Mahakal95</span>
          </span>
        </span>
      </a>
    </main>
  );
}
