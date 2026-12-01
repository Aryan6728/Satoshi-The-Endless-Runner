/** One Quantum Pass action: a hybrid-signed testnet transfer whose memo is the run. */

export const QORE_CHAIN_ID = "qorechain-diana";
export const QOREX_INSTALL = "https://chromewebstore.google.com/detail/qorex/cflpnggbnnifibblifgbeobogdpfjpcg";
export const QORE_FAUCET = "https://dashboard.qorechain.io/faucet";

export type SealResult = {
  txHash: string;
  code: number;
  shield?: string;
  address: string;
};

type QoreKey = { bech32Address: string };
type QoreNative = {
  capabilities?: string[];
  enable: (chainId: string) => Promise<void>;
  getKey: (chainId: string) => Promise<QoreKey>;
  signAndBroadcast: (tx: {
    chainId: string;
    messages: { typeUrl: string; value: string }[];
    memo?: string;
    gasLimit?: number;
  }) => Promise<{ txHash: string; code: number; shield?: string }>;
};

type QoreWindow = Window & { qorex?: { native?: QoreNative } };

function native(): QoreNative | null {
  if (typeof window === "undefined") return null;
  return (window as QoreWindow).qorex?.native ?? null;
}

export function qorexInstalled(): boolean {
  return native() != null;
}

function varint(value: number): number[] {
  const out: number[] = [];
  let n = value >>> 0;
  while (n > 127) {
    out.push((n & 0x7f) | 0x80);
    n >>>= 7;
  }
  out.push(n);
  return out;
}

function fieldBytes(field: number, bytes: Uint8Array): Uint8Array {
  const tag = varint((field << 3) | 2);
  const len = varint(bytes.length);
  const out = new Uint8Array(tag.length + len.length + bytes.length);
  out.set(tag, 0);
  out.set(len, tag.length);
  out.set(bytes, tag.length + len.length);
  return out;
}

function fieldString(field: number, value: string): Uint8Array {
  return fieldBytes(field, new TextEncoder().encode(value));
}

function concat(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** Cosmos `MsgSend` protobuf. Field 3 is one `Coin`. */
export function encodeMsgSend(from: string, to: string, denom: string, amount: string): Uint8Array {
  const coin = concat([fieldString(1, denom), fieldString(2, amount)]);
  return concat([fieldString(1, from), fieldString(2, to), fieldBytes(3, coin)]);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let raw = "";
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw);
}

export function memoForRun(score: number, meters: number, levelName: string, name = ""): string {
  const level = levelName.replace(/[^a-zA-Z0-9 -]/g, "").slice(0, 24).trim() || "run";
  const rider = name.replace(/[^a-zA-Z0-9 ._-]/g, "").trim().slice(0, 16);
  const named = rider.length >= 2 ? ` name=${rider}` : "";
  return `satoshi score=${Math.floor(score)} meters=${Math.floor(meters)} level=${level}${named}`.slice(0, 256);
}

export function proofUrl(txHash: string): string {
  const hash = txHash.replace(/^0x/i, "").toUpperCase();
  return `https://explore.qore.network/tx/${hash}`;
}

export async function connectQorex(): Promise<string> {
  const provider = native();
  if (!provider) throw new Error("QoreX is not installed.");
  await provider.enable(QORE_CHAIN_ID);
  const key = await provider.getKey(QORE_CHAIN_ID);
  if (!key.bech32Address.startsWith("qor1")) throw new Error("QoreX did not return a testnet address.");
  return key.bech32Address;
}

/** Sends 1 uqor back to the player. The memo is the score. QoreX adds the hybrid signature. */
export async function sealRun(score: number, meters: number, levelName: string): Promise<SealResult> {
  const provider = native();
  if (!provider) throw new Error("QoreX is not installed.");
  if (provider.capabilities && !provider.capabilities.includes("signAndBroadcast")) {
    throw new Error("Update QoreX, then try again.");
  }
  await provider.enable(QORE_CHAIN_ID);
  const key = await provider.getKey(QORE_CHAIN_ID);
  const address = key.bech32Address;
  const memo = memoForRun(score, meters, levelName);
  const value = bytesToBase64(encodeMsgSend(address, address, "uqor", "1"));
  const result = await provider.signAndBroadcast({
    chainId: QORE_CHAIN_ID,
    messages: [{ typeUrl: "/cosmos.bank.v1beta1.MsgSend", value }],
    memo,
    gasLimit: 250000,
  });
  if (!result.txHash) throw new Error("QoreX did not return a transaction.");
  if (result.code !== 0) throw new Error(`Chain rejected the seal (code ${result.code}).`);
  return { txHash: result.txHash, code: result.code, shield: result.shield, address };
}
