import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  createClient,
  deriveNativeAccount,
  derivePqcCanonical,
  directSignerFromPrivateKey,
  ensurePqcRegistered,
} from "@qorechain/sdk";
import { CHAIN_REST, GAME_WALLET, explainTx, scoreFromPair, type ChainScore, type VerifyResult } from "@/game/chain-proof";
import { memoForRun } from "@/game/qore-seal";

const REST = CHAIN_REST;
const MIN_UQOR = 100_000n;
const PRIZE_UQOR = 1_000_000n;
const KEEP_UQOR = 2_000_000n;

type Ready = {
  tx: Awaited<ReturnType<Awaited<ReturnType<typeof createClient>["connectTx"]>>>;
  address: string;
  pqcKeypair: ReturnType<typeof derivePqcCanonical>;
  rest: string;
  registered: boolean;
};

export type ChainScoreResult =
  | { ok: true; txHash: string; address: string }
  | { ok: false; address: string; error: string };

let ready: Promise<Ready> | null = null;
let queue: Promise<unknown> = Promise.resolve();

function relayerMnemonic() {
  const fromEnv = process.env.RELAYER_MNEMONIC?.trim();
  if (fromEnv) return fromEnv;
  try {
    const text = readFileSync(join(process.cwd(), ".env"), "utf8");
    const line = text.split("\n").find((row) => row.startsWith("RELAYER_MNEMONIC="));
    if (!line) return "";
    const raw = line.slice("RELAYER_MNEMONIC=".length).trim();
    return raw.startsWith('"') ? (JSON.parse(raw) as string) : raw;
  } catch {
    return "";
  }
}

async function wallet(): Promise<Ready> {
  if (!ready) {
    ready = (async () => {
      const phrase = relayerMnemonic();
      if (!phrase) throw new Error("Relayer wallet is not configured.");
      const account = await deriveNativeAccount(phrase);
      const signer = await directSignerFromPrivateKey(account.privateKey, "qor");
      const pqcKeypair = derivePqcCanonical(account.address, phrase);
      const sdk = createClient();
      const tx = await sdk.connectTx(signer, { pqcKeypair });
      return { tx, address: account.address, pqcKeypair, rest: sdk.network.endpoints.rest || REST, registered: false };
    })();
  }
  return ready;
}

async function balanceOf(address: string) {
  const response = await fetch(`${REST}/cosmos/bank/v1beta1/balances/${address}/by_denom?denom=uqor`);
  if (!response.ok) return 0n;
  const body = (await response.json()) as { balance?: { amount?: string } };
  try {
    return BigInt(body.balance?.amount ?? "0");
  } catch {
    return 0n;
  }
}

async function writeScore(input: { score: number; meters: number; levelName: string; name: string }): Promise<ChainScoreResult> {
  const account = await wallet();
  const balance = await balanceOf(account.address);
  if (balance < MIN_UQOR) {
    return {
      ok: false,
      address: account.address,
      error: "Game wallet has no test QOR yet. Send 50 QOR on diana, then scores store themselves.",
    };
  }
  if (!account.registered) {
    await ensurePqcRegistered(account.tx, { pqcKeypair: account.pqcKeypair, rest: account.rest });
    account.registered = true;
  }
  const result = await account.tx.bankSend(account.address, [{ denom: "uqor", amount: "1" }], {
    memo: memoForRun(input.score, input.meters, input.levelName, input.name),
  });
  if (!result.transactionHash || result.code !== 0) {
    return { ok: false, address: account.address, error: "QoreChain rejected the score." };
  }
  return { ok: true, txHash: result.transactionHash, address: account.address };
}

export function publishScore(input: { score: number; meters: number; levelName: string; name: string }) {
  const run = queue.then(() => writeScore(input), () => writeScore(input));
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function writePrize(to: string, week: string, score: number): Promise<ChainScoreResult> {
  const account = await wallet();
  const balance = await balanceOf(account.address);
  if (balance < PRIZE_UQOR + KEEP_UQOR) {
    return { ok: false, address: account.address, error: "Game wallet is low on test QOR. The weekly prize is paused." };
  }
  if (!account.registered) {
    await ensurePqcRegistered(account.tx, { pqcKeypair: account.pqcKeypair, rest: account.rest });
    account.registered = true;
  }
  const result = await account.tx.bankSend(to, [{ denom: "uqor", amount: PRIZE_UQOR.toString() }], {
    memo: `satoshi weekly prize week=${week} score=${score}`.slice(0, 256),
  });
  if (!result.transactionHash || result.code !== 0) {
    return { ok: false, address: account.address, error: "QoreChain rejected the prize." };
  }
  return { ok: true, txHash: result.transactionHash, address: account.address };
}

export function sendPrize(to: string, week: string, score: number) {
  const run = queue.then(() => writePrize(to, week, score), () => writePrize(to, week, score));
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

const CHAIN_HEADERS = { accept: "application/json", "user-agent": "Satoshi/1.0" };

async function chainJson(url: string) {
  const response = await fetch(url, { headers: CHAIN_HEADERS });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("QoreChain did not answer.");
  return (await response.json()) as {
    txs?: Parameters<typeof scoreFromPair>[0][];
    tx_responses?: Parameters<typeof scoreFromPair>[1][];
    tx?: Parameters<typeof scoreFromPair>[0];
    tx_response?: Parameters<typeof scoreFromPair>[1];
    total?: string | number;
  };
}

export async function listChainScores(): Promise<ChainScore[]> {
  const query = encodeURIComponent(`message.sender='${GAME_WALLET}'`);
  const found: ChainScore[] = [];
  let total = 1;
  for (let page = 1; page <= 3 && found.length < total; page += 1) {
    const body = await chainJson(`${REST}/cosmos/tx/v1beta1/txs?query=${query}&order_by=ORDER_BY_DESC&page=${page}&limit=40`);
    const txs = body?.txs ?? [];
    const responses = body?.tx_responses ?? [];
    total = Number(body?.total ?? txs.length);
    if (txs.length === 0) break;
    for (let i = 0; i < txs.length; i += 1) {
      const row = scoreFromPair(txs[i], responses[i] ?? {});
      if (row) found.push(row);
    }
  }
  found.sort((a, b) => b.score - a.score || Number(b.height) - Number(a.height));
  return found.slice(0, 20).map((row, index) => ({ ...row, rank: index + 1 }));
}

export async function checkChainScore(hash: string): Promise<VerifyResult> {
  const body = await chainJson(`${REST}/cosmos/tx/v1beta1/txs/${hash}`);
  if (!body?.tx || !body.tx_response) return { ok: false, reason: "No transaction with that hash on the diana testnet." };
  return explainTx(body.tx, body.tx_response);
}
