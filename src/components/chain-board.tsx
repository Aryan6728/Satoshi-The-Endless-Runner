import { useEffect, useState } from "react";
import { listChainBoard, verifyChainScore } from "@/game/chain-score";
import type { ChainScore, VerifyResult } from "@/game/chain-proof";
import { proofUrl } from "@/game/qore-seal";

function fmt(n: number) {
  return Math.floor(n).toLocaleString("en-US");
}

function shortHash(hash: string) {
  return `${hash.slice(0, 6)}…${hash.slice(-4)}`;
}

function QuantumBadge({ algorithm }: { algorithm: string }) {
  return (
    <span className="mt-1 inline-flex rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold tracking-wide text-primary-ink">
      Quantum-safe{algorithm ? ` · ${algorithm}` : ""}
    </span>
  );
}

export function ChainBoard() {
  const [rows, setRows] = useState<ChainScore[]>([]);
  const [note, setNote] = useState("Reading QoreChain…");
  const [hash, setHash] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    void listChainBoard()
      .then((next) => {
        if (!live) return;
        setRows(next);
        setNote(next.length ? "" : "No scores on chain yet.");
      })
      .catch(() => {
        if (live) setNote("Chain board is unavailable.");
      });
    return () => {
      live = false;
    };
  }, []);

  const check = () => {
    setBusy(true);
    setError("");
    setResult(null);
    void verifyChainScore({ data: { hash } })
      .then((next) => setResult(next))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not check that hash."))
      .finally(() => setBusy(false));
  };

  return (
    <div className="mt-3 flex min-h-0 flex-1 flex-col">
      <form
        className="rounded-xl border border-line bg-surface p-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) check();
        }}
      >
        <p className="text-xs tracking-[0.18em] text-primary">CHECK A SCORE</p>
        <input
          value={hash}
          onChange={(event) => setHash(event.target.value)}
          placeholder="Paste a transaction hash"
          spellCheck={false}
          className="mt-2 h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm text-fg"
        />
        <button type="submit" disabled={busy || hash.trim().length < 64} className="mt-2 h-10 w-full rounded-xl bg-primary text-sm font-semibold text-primary-ink disabled:opacity-50">
          {busy ? "Checking…" : "Verify score"}
        </button>
        {error ? <p className="mt-2 text-sm text-accent">{error}</p> : null}
        {result?.ok ? (
          <div className="mt-2 text-sm">
            <p className="font-semibold">Valid score · {fmt(result.score.score)}</p>
            <p className="text-muted">
              {result.score.name} · {result.score.levelName} · {fmt(result.score.meters)}m
            </p>
            <QuantumBadge algorithm={result.score.algorithm} />
            <a className="mt-2 block font-semibold text-primary underline" href={proofUrl(result.score.hash)} target="_blank" rel="noreferrer">
              View on explorer
            </a>
          </div>
        ) : result ? (
          <p className="mt-2 text-sm text-accent">{result.reason}</p>
        ) : null}
      </form>
      <ol className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto">
        {rows.length === 0 ? <li className="text-sm text-muted">{note}</li> : null}
        {rows.map((row) => (
          <li key={row.hash} className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 px-3 py-2">
            <span className="w-6 font-display text-lg text-primary">{row.rank}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{row.name}</span>
              {row.quantum ? <QuantumBadge algorithm={row.algorithm} /> : <span className="mt-1 block text-[10px] text-muted">Signature missing</span>}
              <a className="mt-1 block text-xs text-primary underline" href={proofUrl(row.hash)} target="_blank" rel="noreferrer">
                {row.levelName} · {fmt(row.meters)}m · {shortHash(row.hash)}
              </a>
            </span>
            <span className="font-display text-xl">{fmt(row.score)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
