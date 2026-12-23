import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { eq, sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { newsStreamSnapshots } from "@/db/schema";

// writeNewsStreamToD1과 같은 upsert 조건 — 늦게 긁은 사본을 앞서 긁은 사본이 덮지 않는다
it("앞서 긁은 사본은 더 늦게 긁은 사본을 덮지 않는다", () => {
  const raw = new Database(":memory:");
  raw.exec(`CREATE TABLE news_stream_snapshots (cache_key text PRIMARY KEY, packages text, lang text NOT NULL DEFAULT 'ko',
    payload_json text NOT NULL, item_count integer NOT NULL DEFAULT 0, tier1_count integer NOT NULL DEFAULT 0,
    tier2_count integer NOT NULL DEFAULT 0, tier3_count integer NOT NULL DEFAULT 0, fetched_at text NOT NULL, ingested_at text NOT NULL)`);
  const db = drizzle(raw);
  const put = (fetchedAt: string) =>
    db
      .insert(newsStreamSnapshots)
      .values({ cacheKey: "default:ko", lang: "ko", payloadJson: fetchedAt, fetchedAt, ingestedAt: fetchedAt })
      .onConflictDoUpdate({
        target: newsStreamSnapshots.cacheKey,
        set: { payloadJson: fetchedAt, fetchedAt, ingestedAt: fetchedAt },
        setWhere: sql`excluded.fetched_at >= ${newsStreamSnapshots.fetchedAt}`,
      })
      .run();
  put("2026-12-23T05:14:00.000Z");
  put("2026-12-22T19:25:00.000Z");
  const read = () => db.select().from(newsStreamSnapshots).where(eq(newsStreamSnapshots.cacheKey, "default:ko")).all()[0]!.fetchedAt;
  expect(read()).toBe("2026-12-23T05:14:00.000Z");
  put("2026-12-23T05:40:00.000Z");
  expect(read()).toBe("2026-12-23T05:40:00.000Z");
});
