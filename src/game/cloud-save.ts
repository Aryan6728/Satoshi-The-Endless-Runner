import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { normalize, type SaveData } from "@/game/save";

export const loadCloudSave = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    const rows = await sql<{ payload: string }>`
      select payload from runner_saves where user_id = ${context.userId}
    `;
    const row = rows[0];
    if (!row?.payload) return null;
    try {
      return normalize(JSON.parse(row.payload) as Partial<SaveData>);
    } catch {
      return null;
    }
  });

export const pushCloudSave = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: SaveData) => normalize(data))
  .handler(async ({ context, data }) => {
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    const payload = JSON.stringify(data);
    await sql`
      insert into runner_saves (user_id, payload, updated_at)
      values (${context.userId}, ${payload}, now())
      on conflict (user_id) do update
      set payload = excluded.payload, updated_at = now()
    `;
    return { ok: true as const };
  });
