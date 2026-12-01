/** EVM sign-in through QoreX. The dApp cannot switch networks; diana must already be selected. */

export const QORE_EVM_TESTNET = 9800;

type Eip1193 = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

type Eip6963Detail = {
  info: { rdns: string };
  provider: Eip1193;
};

export function parseEvmChainId(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string" || value.length === 0) return null;
  const parsed = value.startsWith("0x") || value.startsWith("0X") ? Number.parseInt(value, 16) : Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function evmFromWindow(): Eip1193 | null {
  const injected = (window as Window & { qorex?: { evm?: Eip1193 } }).qorex?.evm;
  return injected ?? null;
}

function findAnnouncedQorex(): Promise<Eip1193 | null> {
  return new Promise((resolve) => {
    let found: Eip1193 | null = null;
    const onAnnounce = (event: Event) => {
      const detail = (event as CustomEvent<Eip6963Detail>).detail;
      if (detail?.info?.rdns === "network.qore.qorex" && detail.provider) found = detail.provider;
    };
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    window.setTimeout(() => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      resolve(found ?? evmFromWindow());
    }, 250);
  });
}

/** Asks QoreX for the EVM account on chain 9800 and a personal_sign. Returns the 0x address. */
export async function signInWithEvm(): Promise<string> {
  const provider = (await findAnnouncedQorex()) ?? evmFromWindow();
  if (!provider) throw new Error("Install QoreX, then sign in with EVM.");

  const accounts = await provider.request({ method: "eth_requestAccounts" });
  const account = Array.isArray(accounts) ? String(accounts[0] ?? "") : "";
  if (!/^0x[0-9a-fA-F]{40}$/.test(account)) throw new Error("QoreX did not return an EVM account.");

  const chain = parseEvmChainId(await provider.request({ method: "eth_chainId" }));
  if (chain !== QORE_EVM_TESTNET) {
    throw new Error("Switch QoreX to the diana testnet, then try EVM sign-in again.");
  }

  const signature = await provider.request({
    method: "personal_sign",
    params: [`Sign in to Satoshi\n${account}`, account],
  });
  if (typeof signature !== "string" || !signature.startsWith("0x")) throw new Error("EVM sign-in was not approved.");
  return account;
}
