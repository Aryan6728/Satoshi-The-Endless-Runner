import { useEffect, useMemo, useState } from "react";
import { AshlineGame } from "@/components/ashline-game";
import { EntryScreen } from "@/components/entry-screen";
import { loadCloudSave, pushCloudSave } from "@/game/cloud-save";
import { emailRiderKey, walletRiderKey } from "@/game/rider";
import { riderKey } from "@/game/leaderboard";
import { loadSave, restoreGuestSave, stashGuestSave, writeSave } from "@/game/save";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

const ENTRY = "satoshi.entry";
const WALLET = "satoshi.wallet";

type Choice = "guest" | "account" | "wallet";

function readChoice(): Choice | null {
  try {
    const value = sessionStorage.getItem(ENTRY);
    return value === "guest" || value === "account" || value === "wallet" ? value : null;
  } catch {
    return null;
  }
}

function readWallet(): string {
  try {
    return sessionStorage.getItem(WALLET) ?? "";
  } catch {
    return "";
  }
}

function storeChoice(choice: Choice | null) {
  try {
    if (choice) sessionStorage.setItem(ENTRY, choice);
    else sessionStorage.removeItem(ENTRY);
  } catch {
    /* ignore */
  }
}

function storeWallet(address: string) {
  try {
    if (address) sessionStorage.setItem(WALLET, address);
    else sessionStorage.removeItem(WALLET);
  } catch {
    /* ignore */
  }
}

function shortAddress(address: string) {
  if (address.length < 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function rememberWallet(address: string) {
  storeWallet(address);
  storeChoice("wallet");
}

export function GameShell() {
  const { user, isPending } = useCurrentUserState();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [wallet, setWallet] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setChoice(readChoice());
    setWallet(readWallet());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || isPending) return;
    if (choice === "account" && !user) {
      storeChoice(null);
      setChoice(null);
    }
  }, [ready, isPending, choice, user]);

  const enterGuest = () => {
    restoreGuestSave();
    storeChoice("guest");
    setChoice("guest");
  };

  const enterAccount = async () => {
    setBusy(true);
    try {
      stashGuestSave();
      const cloud = await loadCloudSave();
      if (cloud) writeSave(cloud);
      else await pushCloudSave({ data: loadSave() });
      storeChoice("account");
      setChoice("account");
    } catch {
      storeChoice(null);
      setChoice(null);
    } finally {
      setBusy(false);
    }
  };

  const enterWallet = (address: string) => {
    storeWallet(address);
    storeChoice("wallet");
    setWallet(address);
    setChoice("wallet");
  };

  const leave = () => {
    storeChoice(null);
    storeWallet("");
    setWallet("");
    setChoice(null);
  };

  const playerKey = useMemo(() => {
    if (choice === "wallet" && wallet) {
      try {
        return walletRiderKey(wallet);
      } catch {
        return riderKey();
      }
    }
    if (choice === "account" && user?.primaryEmail) return emailRiderKey(user.primaryEmail);
    return riderKey();
  }, [choice, wallet, user?.primaryEmail]);

  if (!ready || isPending) {
    return (
      <main className="grid h-dvh place-items-center bg-bg text-fg">
        <p className="font-display text-4xl">Satoshi</p>
      </main>
    );
  }

  if (!choice || (choice === "account" && !user) || (choice === "wallet" && !wallet)) {
    return (
      <EntryScreen user={user} busy={busy} onGuest={enterGuest} onAccount={() => void enterAccount()} onWallet={enterWallet} />
    );
  }

  const identity = choice === "account" ? (user?.primaryEmail ?? "Account") : choice === "wallet" ? shortAddress(wallet) : "Guest";
  const verified = choice === "account" || choice === "wallet";

  return <AshlineGame syncCloud={choice === "account"} identity={identity} playerKey={playerKey} verified={verified} onAccount={leave} />;
}
