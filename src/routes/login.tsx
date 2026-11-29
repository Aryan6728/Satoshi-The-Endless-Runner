import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { EntryScreen } from "@/components/entry-screen";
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
      onGuest={() => void navigate({ to: "/" })}
      onAccount={() => void navigate({ to: "/" })}
    />
  );
}
