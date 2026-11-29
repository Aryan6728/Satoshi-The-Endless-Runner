import { useState } from "react";
import { authClient } from "@/lib/auth/client";
import { UserButton } from "@/lib/auth/gates";
import type { AppUser } from "@/lib/auth/use-current-user";

type Mode = "in" | "up";

export function EntryScreen({
  user,
  busy,
  onGuest,
  onAccount,
}: {
  user: AppUser | null;
  busy: boolean;
  onGuest: () => void;
  onAccount: () => void;
}) {
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async () => {
    const mail = email.trim().toLowerCase();
    if (!mail.includes("@") || !mail.includes(".")) {
      setError("Enter a real email.");
      return;
    }
    if (password.length < 8) {
      setError("Password needs at least 8 characters.");
      return;
    }
    setPending(true);
    setError("");
    const result =
      mode === "up"
        ? await authClient.signUp.email({
            email: mail,
            password,
            name: mail.split("@")[0] || "Runner",
          })
        : await authClient.signIn.email({ email: mail, password });
    setPending(false);
    if (result.error) {
      setError(result.error.message || (mode === "up" ? "Could not create the account." : "Email or password is wrong."));
      return;
    }
    onAccount();
  };

  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-end px-5 pb-8">
        <p className="text-xs tracking-[0.22em] text-primary">THE ENDLESS RUNNER</p>
        <h1 className="mt-2 font-display text-5xl leading-none">Satoshi</h1>
        <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">
          Play as a guest, or keep your sats and levels on an email account.
        </p>

        <div className="ash-rise mt-8 rounded-3xl border border-line bg-surface p-4">
          {user ? (
            <div className="space-y-3">
              <p className="text-sm text-muted">Signed in</p>
              <UserButton />
              <button
                type="button"
                disabled={busy}
                onClick={onAccount}
                className="h-12 w-full rounded-xl bg-primary text-base font-semibold text-primary-ink disabled:opacity-50"
              >
                {busy ? "Loading save…" : "Continue"}
              </button>
            </div>
          ) : (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-2 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode("in");
                    setError("");
                  }}
                  className={`h-11 rounded-lg text-sm font-semibold ${mode === "in" ? "bg-primary text-primary-ink" : "text-muted"}`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("up");
                    setError("");
                  }}
                  className={`h-11 rounded-lg text-sm font-semibold ${mode === "up" ? "bg-primary text-primary-ink" : "text-muted"}`}
                >
                  Create account
                </button>
              </div>
              <label className="block text-sm">
                <span className="mb-1 block text-muted">Email</span>
                <input
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-fg outline-none"
                  required
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-muted">Password</span>
                <input
                  type="password"
                  autoComplete={mode === "up" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-fg outline-none"
                  required
                  minLength={8}
                />
              </label>
              {error ? <p className="text-sm text-accent">{error}</p> : null}
              <button
                type="submit"
                disabled={pending || busy}
                className="h-12 w-full rounded-xl bg-primary text-base font-semibold text-primary-ink disabled:opacity-50"
              >
                {pending ? "Please wait…" : mode === "up" ? "Create account" : "Sign in"}
              </button>
            </form>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={onGuest}
            className="mt-3 h-12 w-full rounded-xl border border-line text-sm font-semibold disabled:opacity-50"
          >
            Play as guest
          </button>
          <p className="mt-2 text-center text-xs text-muted">Guest progress stays on this device.</p>
        </div>
      </div>
    </main>
  );
}
