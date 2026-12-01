import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { EntryScreen } from "@/components/entry-screen";
import { rememberWallet } from "@/components/game-shell";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/login")({ component: Login });

function Login() {
  const navigate = useNavigate();
  const { user, isPending } = useCurrentUserState();
  if (isPending) {
    return (
      <main className="grid h-dvh place-items-center bg-bg text-fg">
        <p className="font-display text-4xl">Satoshi</p>
      </main>
    );
  }
  return (
    <EntryScreen
      user={user}
      busy={false}
      onGuest={() => void navigate({ to: "/play" })}
      onAccount={() => void navigate({ to: "/play" })}
      onWallet={(address) => {
        rememberWallet(address);
        void navigate({ to: "/play" });
      }}
    />
  );
}
