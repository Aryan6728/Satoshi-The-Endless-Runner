import { createServerFn } from "@tanstack/react-start";
import { LEVELS } from "@/game/meta";
import { currentWeek, isEmailKey, isWalletKey } from "@/game/rider";

export type BoardRow = {
  rank: number;
  name: string;
  score: number;
  meters: number;
  levelName: string;
  you: boolean;
  verified: boolean;
};

export type WeekPrize = {
  week: string;
  name: string;
  score: number;
  you: boolean;
  claimed: boolean;
  claimable: boolean;
  txHash: string;
};

const LEVEL_NAMES = new Set(LEVELS.map((level) => level.name));
const RIDER = "satoshi.rider";
const CALL = "satoshi.call";
const PRIZE = "1000000";

function cleanKey(value: string) {
  const key = value.trim();
  if (/^[a-zA-Z0-9]{8,32}$/.test(key) || isEmailKey(key) || isWalletKey(key)) return key;
  throw new Error("Bad rider");
}

function cleanName(value: string) {
  const name = value.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 16);
  if (name.length < 2) throw new Error("Name too short");
  return name;
}

function flagged(value: unknown) {
  return value === true || value === "t" || value === "true";
}

function deviceKeyOf(value: unknown) {
  if (typeof value !== "string") return "";
  const key = value.trim();
  if (!/^[a-zA-Z0-9]{8,32}$/.test(key) || isEmailKey(key) || isWalletKey(key)) return "";
  return key;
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

type Sql = Awaited<ReturnType<(typeof import("@/lib/db"))["getSql"]>>;

async function weekPrize(sql: Sql, playerKey: string): Promise<WeekPrize> {
  const week = currentWeek();
  const top = await sql<{ player_key: string; name: string; score: number }>`
    select player_key, name, score
    from runner_weeks
    where week_start = ${week}
    order by score desc, updated_at asc
    limit 1
  `;
  const claim = await sql<{ player_key: string; tx_hash: string }>`
    select player_key, tx_hash from runner_claims where week_start = ${week}
  `;
  const leader = top[0];
  const stamp = claim[0];
  const pendingMine = Boolean(stamp && stamp.tx_hash === "pending" && stamp.player_key === playerKey);
  const claimed = Boolean(stamp && stamp.tx_hash && stamp.tx_hash !== "pending");
  const you = leader?.player_key === playerKey;
  return {
    week,
    name: leader?.name ?? "",
    score: leader ? Number(leader.score) : 0,
    you,
    claimed,
    claimable: Boolean(leader) && you && isWalletKey(playerKey) && (!stamp || pendingMine),
    txHash: claimed && stamp ? stamp.tx_hash : "",
  };
}

export const listBoard = createServerFn({ method: "GET" })
  .validator((playerKey: string) => cleanKey(playerKey))
  .handler(async ({ data: playerKey }) => {
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    const rows = await sql<{ name: string; score: number; meters: number; level_name: string; player_key: string; verified: boolean }>`
      select name, score, meters, level_name, player_key, verified
      from runner_scores
      order by score desc, updated_at asc
      limit 20
    `;
    const mine = await sql<{ score: number }>`
      select score from runner_scores where player_key = ${playerKey}
    `;
    let youRank: number | null = null;
    const yourBest = mine[0] ? Number(mine[0].score) : 0;
    if (mine[0]) {
      const ahead = await sql<{ n: number }>`
        select count(*) as n from runner_scores where score > ${mine[0].score}
      `;
      youRank = Number(ahead[0].n) + 1;
    }
    return {
      rows: rows.map((row, index) => ({
        rank: index + 1,
        name: row.name,
        score: Number(row.score),
        meters: Number(row.meters),
        levelName: row.level_name,
        you: row.player_key === playerKey,
        verified: flagged(row.verified) || isEmailKey(row.player_key) || isWalletKey(row.player_key),
      })),
      youRank,
      yourBest,
      week: await weekPrize(sql, playerKey),
    };
  });

export const postScore = createServerFn({ method: "POST" })
  .validator((input: { playerKey: string; name: string; score: number; meters: number; levelName: string; verified?: boolean; deviceKey?: string }) => {
    const playerKey = cleanKey(input.playerKey);
    const verified = input.verified === true && (isWalletKey(playerKey) || isEmailKey(playerKey));
    const deviceKey = deviceKeyOf(input.deviceKey);
    return {
      playerKey,
      name: cleanName(input.name),
      score: cleanScore(input.score),
      meters: Math.max(0, Math.min(9_999_999, Math.floor(input.meters) || 0)),
      levelName: LEVEL_NAMES.has(input.levelName) ? input.levelName : "Genesis",
      verified,
      wallet: isWalletKey(playerKey) ? playerKey : "",
      deviceKey: verified && deviceKey && deviceKey !== playerKey ? deviceKey : "",
    };
  })
  .handler(async ({ data }) => {
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    const week = currentWeek();
    await sql`
      insert into runner_scores (player_key, name, score, meters, level_name, verified, wallet)
      values (${data.playerKey}, ${data.name}, ${data.score}, ${data.meters}, ${data.levelName}, ${data.verified}, ${data.wallet})
      on conflict (player_key) do update
      set name = excluded.name,
          score = excluded.score,
          meters = excluded.meters,
          level_name = excluded.level_name,
          verified = runner_scores.verified or excluded.verified,
          wallet = case when excluded.wallet <> '' then excluded.wallet else runner_scores.wallet end,
          updated_at = now()
      where runner_scores.score < excluded.score
    `;
    if (data.verified) {
      if (data.deviceKey) {
        const older = await sql<{ score: number; meters: number; level_name: string }>`
          select score, meters, level_name from runner_scores where player_key = ${data.deviceKey}
        `;
        const prior = older[0];
        if (prior && Number(prior.score) > data.score) {
          await sql`
            update runner_scores
            set score = ${Number(prior.score)},
                meters = ${Number(prior.meters)},
                level_name = ${prior.level_name}
            where player_key = ${data.playerKey}
          `;
        }
        await sql`delete from runner_scores where player_key = ${data.deviceKey}`;
        await sql`delete from runner_weeks where player_key = ${data.deviceKey} and week_start = ${week}`;
      }
      await sql`
        update runner_scores
        set verified = true,
            wallet = case when ${data.wallet} <> '' then ${data.wallet} else wallet end
        where player_key = ${data.playerKey}
      `;
    }
    await sql`
      insert into runner_weeks (week_start, player_key, name, score)
      values (${week}, ${data.playerKey}, ${data.name}, ${data.score})
      on conflict (week_start, player_key) do update
      set name = excluded.name,
          score = excluded.score,
          updated_at = now()
      where runner_weeks.score < excluded.score
    `;
    const mine = await sql<{ score: number }>`
      select score from runner_scores where player_key = ${data.playerKey}
    `;
    const best = mine[0] ? Number(mine[0].score) : data.score;
    const ahead = await sql<{ n: number }>`
      select count(*) as n from runner_scores where score > ${best}
    `;
    return { rank: Number(ahead[0].n) + 1, best, week: await weekPrize(sql, data.playerKey) };
  });

export const claimWeekly = createServerFn({ method: "POST" })
  .validator((playerKey: string) => cleanKey(playerKey))
  .handler(async ({ data: playerKey }) => {
    if (!isWalletKey(playerKey)) return { ok: false as const, error: "Sign in with QoreX or EVM to claim." };
    const { evmToQor, isValidBech32, isValidEvmAddress } = await import("@qorechain/sdk");
    const payout = playerKey.startsWith("qor1") ? playerKey : isValidEvmAddress(playerKey) ? evmToQor(playerKey) : "";
    if (!payout || !isValidBech32(payout)) return { ok: false as const, error: "That wallet cannot receive QOR." };

    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    const week = currentWeek();
    const top = await sql<{ player_key: string; score: number }>`
      select player_key, score
      from runner_weeks
      where week_start = ${week}
      order by score desc, updated_at asc
      limit 1
    `;
    if (!top[0] || top[0].player_key !== playerKey) {
      return { ok: false as const, error: "Only this week's top score can claim." };
    }
    const existing = await sql<{ player_key: string; tx_hash: string }>`
      select player_key, tx_hash from runner_claims where week_start = ${week}
    `;
    if (existing[0] && existing[0].tx_hash !== "pending") {
      return { ok: false as const, error: "This week's prize is already claimed." };
    }
    if (existing[0] && existing[0].player_key !== playerKey) {
      return { ok: false as const, error: "This week's prize is already claimed." };
    }
    if (!existing[0]) {
      try {
        await sql`
          insert into runner_claims (week_start, player_key, wallet, amount, tx_hash)
          values (${week}, ${playerKey}, ${payout}, ${PRIZE}, 'pending')
        `;
      } catch {
        return { ok: false as const, error: "This week's prize is already claimed." };
      }
    }

    const { sendPrize } = await import("@/game/chain-score.server");
    const paid = await sendPrize(payout, week, Number(top[0].score));
    if (!paid.ok) {
      await sql`delete from runner_claims where week_start = ${week} and tx_hash = 'pending' and player_key = ${playerKey}`;
      return { ok: false as const, error: paid.error };
    }
    await sql`
      update runner_claims
      set tx_hash = ${paid.txHash}, wallet = ${payout}, claimed_at = now()
      where week_start = ${week}
    `;
    return { ok: true as const, txHash: paid.txHash, amount: "1" };
  });
