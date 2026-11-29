import { createServerFn } from "@tanstack/react-start";
import { LEVELS } from "@/game/meta";

export type BoardRow = {
  rank: number;
  name: string;
  score: number;
  meters: number;
  levelName: string;
  you: boolean;
};

const LEVEL_NAMES = new Set(LEVELS.map((level) => level.name));
const RIDER = "satoshi.rider";
const CALL = "satoshi.call";

function cleanKey(value: string) {
  const key = value.trim();
  if (!/^[a-zA-Z0-9]{8,32}$/.test(key)) throw new Error("Bad rider");
  return key;
}

function cleanName(value: string) {
  const name = value.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 16);
  if (name.length < 2) throw new Error("Name too short");
  return name;
}

function cleanScore(value: number) {
  const score = Math.floor(value);
  if (!Number.isFinite(score) || score < 1 || score > 9_999_999) throw new Error("Bad score");
  return score;
}

export function riderKey() {
  try {
    const saved = localStorage.getItem(RIDER);
    if (saved && /^[a-zA-Z0-9]{8,32}$/.test(saved)) return saved;
    const next = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    localStorage.setItem(RIDER, next);
    return next;
  } catch {
    return "localrider";
  }
}

export function readCallSign(fallback: string) {
  try {
    const saved = localStorage.getItem(CALL);
    if (saved && saved.trim().length >= 2) return cleanName(saved);
  } catch {
    /* ignore */
  }
  const fromIdentity = fallback.includes("@") ? fallback.split("@")[0] : fallback;
  const rough = fromIdentity.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 16);
  return rough.length >= 2 ? rough : "Rider";
}

export function writeCallSign(name: string) {
  const next = cleanName(name);
  localStorage.setItem(CALL, next);
  return next;
}

export const listBoard = createServerFn({ method: "GET" })
  .validator((playerKey: string) => cleanKey(playerKey))
  .handler(async ({ data: playerKey }) => {
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    const rows = await sql<{ name: string; score: number; meters: number; level_name: string; player_key: string }>`
      select name, score, meters, level_name, player_key
      from runner_scores
      order by score desc, updated_at asc
      limit 20
    `;
    const mine = await sql<{ score: number }>`
      select score from runner_scores where player_key = ${playerKey}
    `;
    let youRank: number | null = null;
    if (mine[0]) {
      const ahead = await sql<{ n: number }>`
        select count(*) as n from runner_scores where score > ${mine[0].score}
      `;
      youRank = ahead[0].n + 1;
    }
    return {
      rows: rows.map((row, index) => ({
        rank: index + 1,
        name: row.name,
        score: row.score,
        meters: row.meters,
        levelName: row.level_name,
        you: row.player_key === playerKey,
      })),
      youRank,
    };
  });

export const postScore = createServerFn({ method: "POST" })
  .validator((input: { playerKey: string; name: string; score: number; meters: number; levelName: string }) => ({
    playerKey: cleanKey(input.playerKey),
    name: cleanName(input.name),
    score: cleanScore(input.score),
    meters: Math.max(0, Math.min(9_999_999, Math.floor(input.meters) || 0)),
    levelName: LEVEL_NAMES.has(input.levelName) ? input.levelName : "Genesis",
  }))
  .handler(async ({ data }) => {
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await sql`
      insert into runner_scores (player_key, name, score, meters, level_name)
      values (${data.playerKey}, ${data.name}, ${data.score}, ${data.meters}, ${data.levelName})
      on conflict (player_key) do update
      set name = excluded.name,
          score = excluded.score,
          meters = excluded.meters,
          level_name = excluded.level_name,
          updated_at = now()
      where runner_scores.score < excluded.score
    `;
    const mine = await sql<{ score: number }>`
      select score from runner_scores where player_key = ${data.playerKey}
    `;
    const best = mine[0]?.score ?? data.score;
    const ahead = await sql<{ n: number }>`
      select count(*) as n from runner_scores where score > ${best}
    `;
    return { rank: ahead[0].n + 1 };
  });
