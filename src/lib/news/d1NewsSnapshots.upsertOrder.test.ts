import { drizzle } from "drizzle-orm/sqlite-proxy";
import { expect, it } from "vitest";
import { newsStreamSnapshots } from "@/db/schema";
import { SNAPSHOT_NEWER_ONLY } from "@/lib/news/d1NewsSnapshots";

// 앞서 긁은 사본(뒤 번역 보정이 다시 쓰는 옛 사본)이 더 늦게 긁은 사본을 덮지 않게 upsert에 조건이 붙는다
it("스냅샷 upsert는 더 늦게 긁은 사본일 때만 갈아 끼운다", () => {
  const db = drizzle(async () => ({ rows: [] }));
  const query = db
    .insert(newsStreamSnapshots)
    .values({ cacheKey: "default:ko", lang: "ko", payloadJson: "{}", fetchedAt: "2026-12-22T19:25:00.000Z", ingestedAt: "x" })
    .onConflictDoUpdate({
      target: newsStreamSnapshots.cacheKey,
      set: { payloadJson: "{}", fetchedAt: "2026-12-22T19:25:00.000Z" },
      setWhere: SNAPSHOT_NEWER_ONLY,
    })
    .toSQL();
  expect(query.sql).toContain('do update set "payload_json" = ?, "fetched_at" = ? where excluded.fetched_at >= "news_stream_snapshots"."fetched_at"');
});
