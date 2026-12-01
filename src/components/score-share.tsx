import { useEffect, useState } from "react";
import { Download, Share2 } from "lucide-react";

const PLAY_URL = "https://satoshi-the-endless-runner.vercel.app";

export type ScoreCardInput = {
  name: string;
  score: number;
  meters: number;
  coins: number;
  levelName: string;
  best: number;
  record: boolean;
  sealed: boolean;
};

function fmt(n: number) {
  return Math.floor(n).toLocaleString("en-US");
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shareText(card: ScoreCardInput) {
  const mark = card.sealed ? "Block sealed" : card.record ? "New mark" : "Run over";
  return `${mark} on Satoshi — ${fmt(card.score)} · ${fmt(card.meters)}m · ${card.levelName}. ${PLAY_URL}`;
}

export async function paintScoreCard(card: ScoreCardInput): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 1200;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not draw the score card.");
  try {
    await document.fonts.load("680 168px Fraunces");
    await document.fonts.load("700 28px Figtree");
  } catch {
    /* system fonts still draw the card */
  }

  ctx.fillStyle = "#12110e";
  ctx.fillRect(0, 0, 900, 1200);
  const glow = ctx.createLinearGradient(0, 0, 900, 420);
  glow.addColorStop(0, "#3a2a10");
  glow.addColorStop(1, "#12110e");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 900, 460);
  ctx.fillStyle = "#e8a317";
  ctx.fillRect(0, 0, 900, 14);

  ctx.fillStyle = "#e8a317";
  ctx.font = "700 22px Figtree, sans-serif";
  ctx.letterSpacing = "6px";
  ctx.fillText("SATOSHI", 64, 92);
  ctx.letterSpacing = "0px";
  ctx.fillStyle = "#a89c8c";
  ctx.font = "600 18px Figtree, sans-serif";
  ctx.fillText("THE ENDLESS RUNNER", 64, 124);

  const chip = card.levelName.toUpperCase();
  ctx.font = "700 20px Figtree, sans-serif";
  const chipW = ctx.measureText(chip).width + 36;
  roundRect(ctx, 64, 156, chipW, 40, 20);
  ctx.fillStyle = "#262219";
  ctx.fill();
  ctx.strokeStyle = "#e8a317";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#f3efe6";
  ctx.fillText(chip, 82, 183);

  ctx.fillStyle = "#a89c8c";
  ctx.font = "600 20px Figtree, sans-serif";
  ctx.fillText("SCORE", 64, 280);
  const scoreText = fmt(card.score);
  let scoreSize = 168;
  if (scoreText.length > 7) scoreSize = 124;
  if (scoreText.length > 10) scoreSize = 96;
  ctx.fillStyle = "#f3efe6";
  ctx.font = `680 ${scoreSize}px Fraunces, Georgia, serif`;
  ctx.fillText(scoreText, 64, 300 + scoreSize * 0.82);

  const status = card.sealed ? "BLOCK SEALED" : card.record ? "NEW MARK" : "RUN OVER";
  ctx.fillStyle = card.record || card.sealed ? "#e8a317" : "#d4522a";
  ctx.font = "700 22px Figtree, sans-serif";
  ctx.letterSpacing = "4px";
  ctx.fillText(status, 64, 560);
  ctx.letterSpacing = "0px";

  const stats = [
    ["METERS", `${fmt(card.meters)}m`],
    ["COINS", fmt(card.coins)],
    ["BEST", fmt(card.best)],
  ];
  stats.forEach((pair, i) => {
    const x = 64 + i * 270;
    roundRect(ctx, x, 600, 250, 140, 22);
    ctx.fillStyle = "#1c1914";
    ctx.fill();
    ctx.strokeStyle = "#3a342c";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#a89c8c";
    ctx.font = "600 16px Figtree, sans-serif";
    ctx.fillText(pair[0], x + 22, 650);
    ctx.fillStyle = "#f3efe6";
    ctx.font = "680 40px Fraunces, Georgia, serif";
    ctx.fillText(pair[1], x + 22, 706);
  });

  ctx.fillStyle = "#a89c8c";
  ctx.font = "600 22px Figtree, sans-serif";
  ctx.fillText("RIDER", 64, 820);
  ctx.fillStyle = "#f3efe6";
  ctx.font = "680 48px Fraunces, Georgia, serif";
  const rider = card.name.trim().slice(0, 16) || "Guest";
  ctx.fillText(rider, 64, 878);

  ctx.strokeStyle = "#3a342c";
  ctx.beginPath();
  ctx.moveTo(64, 980);
  ctx.lineTo(836, 980);
  ctx.stroke();

  ctx.fillStyle = "#e8a317";
  ctx.font = "700 22px Figtree, sans-serif";
  ctx.fillText("QORECHAIN  ·  DIANA TESTNET", 64, 1040);
  ctx.fillStyle = "#a89c8c";
  ctx.font = "600 20px Figtree, sans-serif";
  ctx.fillText("A score that is signed, not just saved.", 64, 1078);
  ctx.fillStyle = "#f3efe6";
  ctx.fillText("@Mahakal95", 64, 1140);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not export the score card.");
  return blob;
}

export function ScoreShare(card: ScoreCardInput) {
  const [preview, setPreview] = useState("");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    let dead = false;
    let objectUrl = "";
    void paintScoreCard(card)
      .then((next) => {
        if (dead) return;
        objectUrl = URL.createObjectURL(next);
        setPreview(objectUrl);
        setBlob(next);
      })
      .catch(() => {
        if (!dead) setNote("Score card could not be drawn.");
      });
    return () => {
      dead = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // The card fields are the paint inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.name, card.score, card.meters, card.coins, card.levelName, card.best, card.record, card.sealed]);

  const save = () => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `satoshi-${Math.floor(card.score)}.png`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const share = async () => {
    if (!blob) return;
    const text = shareText(card);
    const file = new File([blob], `satoshi-${Math.floor(card.score)}.png`, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Satoshi", text });
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: "Satoshi", text });
        save();
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
    }
    save();
    setNote("Card saved. Post the image with your score.");
  };

  return (
    <div className="mt-3">
      {preview ? (
        <img src={preview} alt={`${fmt(card.score)} score card`} className="max-h-[42vh] w-full rounded-xl object-contain object-top" />
      ) : (
        <div className="flex h-40 items-center justify-center rounded-xl border border-line text-sm text-muted">Drawing score card</div>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" disabled={!blob} onClick={() => void share()} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-ink disabled:opacity-40">
          <Share2 size={16} />
          Share
        </button>
        <button type="button" disabled={!blob} onClick={save} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line text-sm font-semibold disabled:opacity-40">
          <Download size={16} />
          Save
        </button>
      </div>
      {note ? <p className="mt-2 text-xs text-muted">{note}</p> : null}
    </div>
  );
}
