import { createFileRoute } from "@tanstack/react-router";
import { GameShell } from "@/components/game-shell";

export const Route = createFileRoute("/play")({ component: Play });

function Play() {
  return <GameShell />;
}
