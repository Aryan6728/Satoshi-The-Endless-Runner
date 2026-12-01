import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  createClient,
  deriveNativeAccount,
  derivePqcCanonical,
  directSignerFromPrivateKey,
  ensurePqcRegistered,
} from "@qorechain/sdk";
import { memoForRun } from "@/game/qore-seal";

const REST = "https://api-testnet.qore.host";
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

async function writeScore(input: { score: number; meters: number; levelName: string }): Promise<ChainScoreResult> {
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
    memo: memoForRun(input.score, input.meters, input.levelName),
  });
  if (!result.transactionHash || result.code !== 0) {
    return { ok: false, address: account.address, error: "QoreChain rejected the score." };
  }
  return { ok: true, txHash: result.transactionHash, address: account.address };
}

export function publishScore(input: { score: number; meters: number; levelName: string }) {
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
