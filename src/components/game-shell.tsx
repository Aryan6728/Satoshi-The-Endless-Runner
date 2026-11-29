import { useEffect, useState } from "react";
import { AshlineGame } from "@/components/ashline-game";
import { EntryScreen } from "@/components/entry-screen";
import { loadCloudSave, pushCloudSave } from "@/game/cloud-save";
import { loadSave, restoreGuestSave, stashGuestSave, writeSave } from "@/game/save";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

const ENTRY = "satoshi.entry";

type Choice = "guest" | "account";

function readChoice(): Choice | null {
  try {
    const value = sessionStorage.getItem(ENTRY);
    return value === "guest" || value === "account" ? value : null;
  } catch {
    return null;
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

export function GameShell() {
  const { user, isPending } = useCurrentUserState();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setChoice(readChoice());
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

  const leave = () => {
    storeChoice(null);
    setChoice(null);
  };

  if (!ready || isPending) {
    return (
      <main className="grid h-dvh place-items-center bg-bg text-fg">
        <p className="font-display text-4xl">Satoshi</p>
      </main>
    );
  }

  if (!choice || (choice === "account" && !user)) {
    return <EntryScreen user={user} busy={busy} onGuest={enterGuest} onAccount={() => void enterAccount()} />;
  }

  return (
    <AshlineGame
      syncCloud={choice === "account"}
      identity={choice === "account" ? (user?.primaryEmail ?? "Account") : "Guest"}
      onAccount={leave}
    />
  );
}
