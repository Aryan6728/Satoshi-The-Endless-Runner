import { createServerFn } from "@tanstack/react-start";

function cleanRun(input: { score: number; meters: number; levelName: string; name?: string }) {
  const score = Math.floor(Number(input?.score));
  const meters = Math.floor(Number(input?.meters));
  const levelName = String(input?.levelName ?? "")
    .replace(/[^a-zA-Z0-9 -]/g, "")
    .slice(0, 24)
    .trim();
  const name = String(input?.name ?? "")
    .replace(/[^a-zA-Z0-9 ._-]/g, "")
    .trim()
    .slice(0, 16);
  if (!Number.isFinite(score) || score < 0 || score > 9_999_999) throw new Error("Bad score");
  if (!Number.isFinite(meters) || meters < 0 || meters > 9_999_999) throw new Error("Bad meters");
  return { score, meters, levelName: levelName || "run", name };
}

export const storeChainScore = createServerFn({ method: "POST" })
  .validator(cleanRun)
  .handler(async ({ data }) => {
    const { publishScore } = await import("./chain-score.server");
    return publishScore(data);
  });

export const listChainBoard = createServerFn({ method: "GET" }).handler(async () => {
  const { listChainScores } = await import("./chain-score.server");
  return listChainScores();
});

export const verifyChainScore = createServerFn({ method: "POST" })
  .validator((input: { hash: string }) => {
    const hash = String(input?.hash ?? "")
      .trim()
      .replace(/^0x/i, "");
    if (!/^[0-9a-fA-F]{64}$/.test(hash)) throw new Error("Paste a 64-character transaction hash.");
    return { hash: hash.toUpperCase() };
  })
  .handler(async ({ data }) => {
    const { checkChainScore } = await import("./chain-score.server");
    return checkChainScore(data.hash);
  });
