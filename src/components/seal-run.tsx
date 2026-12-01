import { useEffect, useRef, useState } from "react";
import { proofUrl } from "@/game/qore-seal";
import { storeChainScore, verifyChainScore } from "@/game/chain-score";
import type { VerifyResult } from "@/game/chain-proof";

const started = new Set<string>();

export function SealRun({ score, meters, levelName, name }: { score: number; meters: number; levelName: string; name: string }) {
  const [stamp] = useState(() => `${score}:${meters}:${levelName}:${Date.now()}`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [address, setAddress] = useState("");
  const [txHash, setTxHash] = useState("");
  const [proof, setProof] = useState<VerifyResult | null>(null);
  const held = useRef(false);

  const write = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await storeChainScore({ data: { score, meters, levelName, name } });
      setAddress(result.address);
      if (result.ok) {
        setTxHash(result.txHash);
        const checked = await verifyChainScore({ data: { hash: result.txHash } }).catch(() => null);
        if (checked) setProof(checked);
      } else setError(result.error);
    } catch (err) {
      started.delete(stamp);
      setError(err instanceof Error ? err.message : "Could not store this score.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (held.current || started.has(stamp)) return;
    held.current = true;
    started.add(stamp);
    void write();
    // One store per finished score. Retry is explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp]);

  return (
    <div className="mt-4 rounded-xl border border-line bg-surface-2 p-3">
      <p className="text-xs tracking-[0.18em] text-primary">QORECHAIN</p>
      {txHash ? (
        <p className="mt-2 text-sm text-fg">
          Score stored.{" "}
          <a className="font-semibold text-primary underline" href={proofUrl(txHash)} target="_blank" rel="noreferrer">
            View on explorer
          </a>
          {proof?.ok ? (
            <span className="mt-2 inline-flex rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold tracking-wide text-primary-ink">
              Quantum-safe · {proof.score.algorithm} + secp256k1
            </span>
          ) : null}
          <span className="mt-1 block text-xs text-muted">On the explorer, switch the toggle to Testnet.</span>
        </p>
      ) : busy ? (
        <p className="mt-2 text-sm text-muted">Storing this score on QoreChain.</p>
      ) : (
        <p className="mt-2 text-sm text-muted">This score is not on chain yet.</p>
      )}
      {error ? <p className="mt-2 text-sm text-accent">{error}</p> : null}
      {address && !txHash ? <p className="mt-2 break-all text-xs text-muted">{address}</p> : null}
      {!txHash && !busy ? (
        <button type="button" onClick={() => void write()} className="mt-3 h-10 w-full rounded-xl border border-line text-sm font-semibold">
          Try again
        </button>
      ) : null}
    </div>
  );
}
