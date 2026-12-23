import { describe, expect, it, vi } from "vitest";
import { buildTraderTerminalIntel, type TraderTerminalRaw } from "./traderTerminalMail";
import {
  buildTraderSummaryPrompt,
  d1TraderSummaryStore,
  generateTraderSummary,
  memoryTraderSummaryStore,
  sanitizeTraderSummary,
  traderSummaryKeyOf,
} from "./traderTerminalSummary";

const NOW = Date.parse("2026-12-20T07:30:00+09:00");

const RAW: TraderTerminalRaw = {
  polymarket: {
    ok: true,
    markets: [
      {
        id: "m2",
        eventId: "e2",
        eventSlug: "s2",
        eventTitle: "Iran and the Strait of Hormuz",
        question: "Will Iran close the Strait of Hormuz by December 31, 2026?",
        tags: "Geopolitics",
        topic: "conflict",
        probability: 0.12,
        change24h: 0.011,
        volume24h: 400_000,
        liquidity: 120_000,
        endDate: "2027-02-01T00:00:00.000Z",
        daysToClose: 28,
        tokenId: "3",
        noTokenId: "4",
        conditionId: "0xm2",
        url: "https://polymarket.com/event/iran-close-hormuz",
        focus: null,
        theater: null,
        keywordIds: ["hormuz", "iran"],
        subjects: { ko: [], en: [] },
        evidence: null,
        resolution: null,
      },
    ],
  },
  kalshi: { ok: true, matches: [] },
  evidence: {},
  topWhales: {},
  portwatch: {
    transits: { "choke-hormuz": { recentAvg: 3.7, baselineAvg: 2.6, changePct: 41.05, latestDate: "2026-12-19" } },
  },
  euGas: { ok: false },
  powerGrid: { ok: false },
  treasury: { ok: false },
  dollarLiquidity: { ok: false },
  macroDesk: { ok: false },
  officialRecords: { ok: true, records: [] },
  stockTickers: null,
};

const intel = (lang: "ko" | "en" = "ko") =>
  buildTraderTerminalIntel(RAW, { lang, now: NOW, publicBase: "https://site.test" });

describe("AI 1줄 교차 인사이트 — 플랜·언어별 공용 캐시 1회 생성", () => {
  it("같은 날·플랜·언어는 모델을 한 번만 부르고 두 번째는 캐시를 쓴다", async () => {
    const writer = vi.fn(async () => "호르무즈 통항 급증과 마켓은 아직 잠잠하다. 직접 인과 미확인.");
    const store = memoryTraderSummaryStore();
    const first = await generateTraderSummary({ intel: intel(), plan: "pro", lang: "ko", now: NOW, writer, store });
    const second = await generateTraderSummary({ intel: intel(), plan: "pro", lang: "ko", now: NOW, writer, store });
    expect(first.source).toBe("ai");
    expect(second.source).toBe("cache");
    expect(second.text).toBe(first.text);
    expect(writer).toHaveBeenCalledTimes(1);
    expect(store.keys()).toEqual(["2026-12-20|pro|ko"]);
  });

  it("플랜이 다르거나 언어가 다르면 키가 다르다 — 플랜별로 한 번씩", async () => {
    const writer = vi.fn(async (req: { system: string; user: string }) =>
      req.system.includes("English") ? "Hormuz signal vs market. No direct causation verified." : "호르무즈 신호. 직접 인과 미확인.",
    );
    const store = memoryTraderSummaryStore();
    await generateTraderSummary({ intel: intel("ko"), plan: "pro", lang: "ko", now: NOW, writer, store });
    await generateTraderSummary({ intel: intel("en"), plan: "pro", lang: "en", now: NOW, writer, store });
    await generateTraderSummary({ intel: intel("ko"), plan: "desk", lang: "ko", now: NOW, writer, store });
    await generateTraderSummary({ intel: intel("ko"), plan: "pro", lang: "ko", now: NOW, writer, store });
    expect(writer).toHaveBeenCalledTimes(3);
    expect(store.keys().sort()).toEqual(["2026-12-20|desk|ko", "2026-12-20|pro|en", "2026-12-20|pro|ko"]);
  });

  it("다음 날이면 같은 플랜·언어라도 새로 만든다", async () => {
    const writer = vi.fn(async () => "호르무즈 신호. 직접 인과 미확인.");
    const store = memoryTraderSummaryStore();
    await generateTraderSummary({ intel: intel(), plan: "pro", lang: "ko", now: NOW, writer, store });
    await generateTraderSummary({
      intel: intel(),
      plan: "pro",
      lang: "ko",
      now: NOW + 24 * 3_600_000,
      writer,
      store,
    });
    expect(writer).toHaveBeenCalledTimes(2);
    expect(store.keys()).toHaveLength(2);
  });

  it("모델 글은 근거 밖 매매 권유·목표가·URL을 거르고, 거르면 규칙 1줄로 내려간다", () => {
    expect(sanitizeTraderSummary("호르무즈 급등, 지금 매수하세요")).toBeNull();
    expect(sanitizeTraderSummary("Target: TSMC 목표가 300달러")).toBeNull();
    expect(sanitizeTraderSummary("Buy now before the open")).toBeNull();
    expect(sanitizeTraderSummary("호르무즈 통항이 급증했습니다. 자세히 https://example.com 참고하세요")).not.toContain("http");
    expect(sanitizeTraderSummary("호르무즈 통항이 급증했습니다. 자세히 https://example.com 참고하세요")).toContain("호르무즈");
    expect(sanitizeTraderSummary("짧음")).toBeNull();
    expect(sanitizeTraderSummary("<b>호르무즈 통항이 급증했습니다.</b>")).toContain("호르무즈");
  });

  it("작성자가 없거나 모델이 실패하면 규칙 1줄로 내려가고 저장하지 않는다", async () => {
    const store = memoryTraderSummaryStore();
    const rule = await generateTraderSummary({ intel: intel(), plan: "pro", lang: "ko", now: NOW, store });
    expect(rule.source).toBe("rule");
    expect(rule.text).toContain("직접 인과 미확인");
    expect(store.keys()).toHaveLength(0);

    const failing = vi.fn(async () => null);
    const rejected = await generateTraderSummary({ intel: intel(), plan: "pro", lang: "ko", now: NOW, writer: failing, store });
    expect(rejected.source).toBe("rule");
    expect(store.keys()).toHaveLength(0);
  });

  it("프롬프트에는 주어진 사실(숫자)만 넘기고 인과 단정 금지를 박는다", () => {
    const prompt = buildTraderSummaryPrompt(intel(), "pro", "ko");
    expect(prompt.system).toContain("직접 인과 미확인");
    expect(prompt.system).toContain("매수·매도 추천");
    const facts = JSON.parse(prompt.user) as { facts: { leadLag: Array<{ signal: string; deltaPp: number }> } };
    expect(facts.facts.leadLag[0]!.signal).toContain("호르무즈");
    expect(facts.facts.leadLag[0]!.deltaPp).toBeCloseTo(1.1, 5);
  });

  it("D1 저장소가 없거나(가짜 DB가 모르는 표) 실패해도 예외를 삼킨다", async () => {
    const throwingDb = {
      prepare() {
        return {
          bind() {
            return this;
          },
          async first() {
            throw new Error("no such table: trader_mail_summaries");
          },
          async run() {
            throw new Error("no such table: trader_mail_summaries");
          },
          async all() {
            return { results: [] };
          },
        };
      },
    };
    const store = d1TraderSummaryStore(throwingDb as never);
    expect(await store.get(traderSummaryKeyOf(NOW, "pro", "ko"))).toBeNull();
    await expect(store.put(traderSummaryKeyOf(NOW, "pro", "ko"), "호르무즈 신호. 직접 인과 미확인.")).resolves.toBeUndefined();
  });
});
