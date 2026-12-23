import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NOT_SUBSCRIBED, SOURCE_LIMITS, SOURCE_LIMITS_CHECKED_ON } from "@/data/sourceLimits";
import { DATABENTO_FUTURES_YAHOO_SYMBOLS } from "@/lib/databento/symbolMap";

const root = join(__dirname, "..", "..");

describe("출처와 한계 목록", () => {
  it("id가 겹치지 않고 모든 칸에 한국어·영어가 있다", () => {
    const ids = SOURCE_LIMITS.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of SOURCE_LIMITS) {
      expect(e.id).toMatch(/^[a-z0-9-]+$/);
      for (const field of [e.name, e.origin, e.cadence, ...e.limits]) {
        expect(field.ko.trim(), e.id).not.toBe("");
        expect(field.en.trim(), e.id).not.toBe("");
      }
      expect(e.limits.length, e.id).toBeGreaterThan(0);
    }
    for (const item of NOT_SUBSCRIBED) {
      expect(item.ko.trim()).not.toBe("");
      expect(item.en.trim()).not.toBe("");
    }
    expect(SOURCE_LIMITS_CHECKED_ON).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("통신사 피드·실시간 선물·위성 AIS가 없다는 것을 맨 위에 밝힌다", () => {
    const ko = NOT_SUBSCRIBED.map((i) => i.ko).join(" ");
    expect(ko).toContain("통신사");
    expect(ko).toContain("실시간 선물");
    expect(ko).toContain("위성 AIS");
  });

  it("선물 실시간은 유료 원천이 기본으로 꺼져 있어 «꺼짐»으로 적는다", () => {
    const env = readFileSync(join(root, "src/lib/databento/env.ts"), "utf8");
    expect(env).toContain('DATABENTO_ENABLED?.trim() === "1"');
    const futures = SOURCE_LIMITS.find((e) => e.id === "futures-live");
    expect(futures?.status).toBe("off");
    expect(DATABENTO_FUTURES_YAHOO_SYMBOLS).toHaveLength(8);
    expect(futures?.origin.ko).toContain("8종");
  });

  it("주기 숫자가 코드 값과 맞는다", () => {
    const toml = readFileSync(join(root, "wrangler.ingest.toml"), "utf8");
    expect(toml).toContain('"*/10 * * * *"');
    expect(toml).toContain('FIRMS_DAY_RANGE = "2"');
    const byId = Object.fromEntries(SOURCE_LIMITS.map((e) => [e.id, e]));
    expect(byId.news.cadence.ko).toContain("10분");
    expect(byId.firms.cadence.ko).toContain("2일");
    const ukmto = readFileSync(join(root, "workers/cron-ingest/src/ukmto.ts"), "utf8");
    expect(ukmto).toContain('"UKMTO_POLL_MIN_INTERVAL_MINUTES", 5');
    expect(byId.ukmto.cadence.ko).toContain("5분");
    const stock = readFileSync(join(root, "src/lib/stockTickersCache.ts"), "utf8");
    expect(stock).toContain("12 * 60 * 1000");
    expect(byId.quotes.cadence.ko).toContain("12분");
  });

  it("화면 문구에 AI 문체 금지어가 없다", () => {
    const banned = ["혁신적", "압도적", "완벽한", "차세대", "강력한", "를 통해", "에 있어서", "seamless", "robust", "leverage", "unlock"];
    for (const e of SOURCE_LIMITS) {
      const text = [e.name, e.origin, e.cadence, ...e.limits].flatMap((f) => [f.ko, f.en]).join(" ");
      for (const word of banned) expect(text, `${e.id}: ${word}`).not.toContain(word);
    }
  });
});
