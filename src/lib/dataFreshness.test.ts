import { describe, expect, it } from "vitest";
import {
  AIS_FRESH_MINUTES,
  CORE_QUOTES,
  CORE_STRAITS,
  assessQuoteFreshness,
  assessStraitFreshness,
  readDataFreshness,
  summarizeFreshness,
} from "./dataFreshness";
import { CHOKEPOINT_BOXES } from "./aisSampling";

const NOW = Date.parse("2026-12-20T01:20:00Z");
const iso = (minAgo: number) => new Date(NOW - minAgo * 60_000).toISOString();
const hormuz = CORE_STRAITS[0]!;

describe("assessStraitFreshness", () => {
  it("최근 한 시간 위치가 있으면 정상, 척수와 가장 새 위치를 적는다", () => {
    const check = assessStraitFreshness(
      hormuz,
      [
        { timestamp: iso(4), ingestedAt: iso(3) },
        { timestamp: iso(30), ingestedAt: iso(3) },
        { timestamp: iso(200), ingestedAt: iso(3) },
      ],
      NOW,
    );
    expect(check).toMatchObject({ id: "ais-hormuz", status: "ok", count: 2 });
    expect(check.detailKo).toBe("2척 · 가장 새 위치 4분 전");
  });

  it("점검에서 본 값 — 0척이면 중단, 11시간 전 위치뿐이면 중단", () => {
    expect(assessStraitFreshness(hormuz, [], NOW)).toMatchObject({ status: "down", count: 0 });
    const taiwan = assessStraitFreshness(CORE_STRAITS[2]!, [{ timestamp: iso(660), ingestedAt: iso(650) }], NOW);
    expect(taiwan).toMatchObject({ status: "down", count: 0 });
    expect(taiwan.detailKo).toBe("0척 · 가장 새 위치 11시간 전");
  });

  it("0척이면 배가 없다는 뜻이 아니라는 이유를 같이 적는다", () => {
    const check = assessStraitFreshness(hormuz, [], NOW);
    expect(check.detailKo).toContain("AISHub 출처는 재배포 금지로 뺌");
    expect(check.detailKo).toContain("배가 없다는 뜻 아님");
    expect(check.detailEn).toContain("not proof of no ships");
    // 위치가 있는 해역에는 붙이지 않는다
    const ok = assessStraitFreshness(hormuz, [{ timestamp: iso(4), ingestedAt: iso(3) }], NOW);
    expect(ok.detailKo).not.toContain("AISHub");
  });

  it("한 시간은 넘었지만 여섯 시간 안이면 저하", () => {
    const check = assessStraitFreshness(hormuz, [{ timestamp: iso(AIS_FRESH_MINUTES + 30), ingestedAt: iso(5) }], NOW);
    expect(check.status).toBe("degraded");
  });

  it("원천 시각이 없으면 받아 둔 시각으로 본다", () => {
    expect(assessStraitFreshness(hormuz, [{ timestamp: null, ingestedAt: iso(2) }], NOW).status).toBe("ok");
  });

  it("상태 점검의 해역은 웹 표본 상자에 모두 있다", () => {
    for (const strait of CORE_STRAITS) {
      expect(CHOKEPOINT_BOXES.some((box) => box.id === strait.boxId)).toBe(true);
    }
  });
});

describe("assessQuoteFreshness", () => {
  const gas = CORE_QUOTES[2]!;
  const base = { symbol: "NG=F", label: "Natural Gas", sparkline: [] as number[] };

  it("12/08 값이면 묵은 값으로 중단", () => {
    const check = assessQuoteFreshness(
      gas,
      { ...base, price: 3.09, changePercent: null, asOf: "2026-12-08", stale: true, quoteSource: "fred" },
      NOW,
    );
    expect(check).toMatchObject({ status: "down", newestAt: "2026-12-08" });
    expect(check.detailKo).toBe("12/08 기준 · 묵은 값 · FRED");
  });

  it("금요일 값은 일요일에 정상", () => {
    const check = assessQuoteFreshness(gas, { ...base, price: 3.4, changePercent: -1, asOf: "2026-12-18", quoteSource: "yahoo" }, NOW);
    expect(check.status).toBe("ok");
  });

  it("값이 없거나 날짜를 모르면 확인 불가로 남긴다", () => {
    expect(assessQuoteFreshness(gas, undefined, NOW).status).toBe("unknown");
    expect(assessQuoteFreshness(gas, { ...base, price: 3, changePercent: 1, asOf: null }, NOW).status).toBe("unknown");
  });
});

describe("readDataFreshness", () => {
  it("해역 세 곳과 시세 세 개를 잰다. 읽기가 터지면 그 줄만 확인 불가", async () => {
    const checks = await readDataFreshness(NOW, {
      readRows: async (box) => {
        if (box.id === "taiwan-strait") throw new Error("d1");
        return box.id === "hormuz" ? [{ timestamp: iso(5), ingestedAt: iso(5) }] : [];
      },
      loadQuotes: async () => [
        { symbol: "CL=F", label: "WTI", price: 70, changePercent: 1, asOf: "2026-12-18", sparkline: [] },
      ],
    });
    expect(checks.map((c) => [c.id, c.status])).toEqual([
      ["ais-hormuz", "ok"],
      ["ais-bab-el-mandeb", "down"],
      ["ais-taiwan-strait", "unknown"],
      ["quote-CL=F", "ok"],
      ["quote-BZ=F", "unknown"],
      ["quote-NG=F", "unknown"],
    ]);
    expect(summarizeFreshness(checks)).toEqual({ total: 6, ok: 2, degraded: 0, down: 1, unknown: 3 });
  });

  it("시세 읽기가 시간을 넘기면 「받지 못함」이 아니라 「확인 못함」으로 적는다 (2026-12-20 점검)", async () => {
    const checks = await readDataFreshness(NOW, {
      readRows: async () => [],
      loadQuotes: () => new Promise(() => {}),
      quoteTimeoutMs: 5,
    });
    const quote = checks.find((c) => c.id === "quote-CL=F");
    expect(quote?.status).toBe("unknown");
    expect(quote?.detailKo).toContain("확인 못함");
  });
});
