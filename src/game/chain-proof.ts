export const GAME_WALLET = "qor1u5g24dhtu2uvck9wdgmsw7hxdgceuzhl4ehqdn";
export const CHAIN_REST = "https://api-testnet.qore.host";

const MEMO =
  /^satoshi score=(\d{1,7}) meters=(\d{1,7}) level=([A-Za-z0-9][A-Za-z0-9 -]{0,23})(?: name=([A-Za-z0-9][A-Za-z0-9 ._-]{0,15}))?$/;

export type ChainScore = {
  rank: number;
  hash: string;
  score: number;
  meters: number;
  levelName: string;
  name: string;
  quantum: boolean;
  algorithm: string;
  height: string;
};

export type VerifyResult = { ok: true; score: ChainScore } | { ok: false; reason: string };

type Extension = { "@type"?: string; algorithm_id?: number | string; pqc_signature?: string };
type ChainTx = {
  body?: {
    memo?: string;
    messages?: { from_address?: string }[];
    extension_options?: Extension[];
  };
  signatures?: string[];
};
type ChainResponse = { txhash?: string; code?: number | string; height?: string };

export function parseScoreMemo(memo: string) {
  const match = MEMO.exec(memo.trim());
  if (!match) return null;
  const score = Number(match[1]);
  const meters = Number(match[2]);
  if (score < 1 || score > 9_999_999 || meters < 0 || meters > 9_999_999) return null;
  const name = (match[4] ?? "").trim();
  return { score, meters, levelName: match[3].trim(), name: name.length >= 2 ? name : "Rider" };
}

export function hybridOf(tx: ChainTx) {
  const ext = (tx.body?.extension_options ?? []).find((item) => (item["@type"] ?? "").includes("PQCHybridSignature"));
  const pqc = (ext?.pqc_signature ?? "").length >= 1000;
  const secp = (tx.signatures ?? []).some((sig) => sig.length >= 40);
  const algorithm = Number(ext?.algorithm_id) === 1 ? "ML-DSA-87" : "ML-DSA";
  return { quantum: Boolean(ext) && pqc && secp, algorithm: pqc ? algorithm : "" };
}

function sender(tx: ChainTx) {
  return tx.body?.messages?.[0]?.from_address ?? "";
}

export function scoreFromPair(tx: ChainTx, response: ChainResponse, rank = 0): ChainScore | null {
  if (Number(response.code ?? 1) !== 0) return null;
  if (sender(tx) !== GAME_WALLET) return null;
  const parsed = parseScoreMemo(tx.body?.memo ?? "");
  if (!parsed) return null;
  const hash = (response.txhash ?? "").replace(/^0x/i, "").toUpperCase();
  if (!/^[0-9A-F]{64}$/.test(hash)) return null;
  const hybrid = hybridOf(tx);
  return { rank, hash, height: String(response.height ?? ""), ...parsed, quantum: hybrid.quantum, algorithm: hybrid.algorithm };
}

export function explainTx(tx: ChainTx, response: ChainResponse): VerifyResult {
  const hash = (response.txhash ?? "").replace(/^0x/i, "");
  if (!/^[0-9a-fA-F]{64}$/.test(hash)) return { ok: false, reason: "This is not a transaction hash." };
  if (Number(response.code ?? 1) !== 0) return { ok: false, reason: "The chain rejected this transaction." };
  const memo = (tx.body?.memo ?? "").trim();
  if (memo.startsWith("satoshi weekly")) return { ok: false, reason: "This is a prize payment, not a score." };
  const parsed = parseScoreMemo(memo);
  if (!parsed) return { ok: false, reason: "This transaction is not a Satoshi score." };
  if (sender(tx) !== GAME_WALLET) return { ok: false, reason: "This score was not stored by the game wallet." };
  const hybrid = hybridOf(tx);
  if (!hybrid.quantum) return { ok: false, reason: "The hybrid signature is missing. A valid score needs secp256k1 and ML-DSA." };
  return {
    ok: true,
    score: { rank: 0, hash: hash.toUpperCase(), height: String(response.height ?? ""), ...parsed, quantum: true, algorithm: hybrid.algorithm },
  };
}
