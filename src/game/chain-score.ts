import { createServerFn } from "@tanstack/react-start";

export const storeChainScore = createServerFn({ method: "POST" })
  .validator((input: { score: number; meters: number; levelName: string }) => {
    const score = Math.floor(Number(input?.score));
    const meters = Math.floor(Number(input?.meters));
    const levelName = String(input?.levelName ?? "")
      .replace(/[^a-zA-Z0-9 -]/g, "")
      .slice(0, 24)
      .trim();
    if (!Number.isFinite(score) || score < 0 || score > 9_999_999) throw new Error("Bad score");
    if (!Number.isFinite(meters) || meters < 0 || meters > 9_999_999) throw new Error("Bad meters");
    return { score, meters, levelName: levelName || "run" };
  })
  .handler(async ({ data }) => {
    const { publishScore } = await import("./chain-score.server");
    return publishScore(data);
  });
