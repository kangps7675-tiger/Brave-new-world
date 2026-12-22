import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { CompanyNewsResult } from "@/lib/companyNews";
import type { CoreCompany } from "@/lib/companyNewsCore";
import {
  CORE_NEWS_CONCURRENCY,
  CORE_NEWS_MAX_ITEMS,
  fetchCoreCompanyNews,
} from "@/lib/companyNewsCoreFeed";

const companies: CoreCompany[] = [
  { ticker: "LMT", name: "Lockheed Martin Corp", sector: "defense" },
  { ticker: "RTX", name: "RTX Corp", sector: "defense" },
  { ticker: "NVDA", name: "NVIDIA Corp", sector: "semis" },
  { ticker: "XOM", name: "ExxonMobil Holdings Corp", sector: "energy" },
  { ticker: "ZIM", name: "ZIM Integrated Shipping Services Ltd.", sector: "shipping" },
];

function result(ticker: string, publishedAt: string, link = `https://example.com/${ticker}`): CompanyNewsResult {
  return {
    items: [
      {
        id: link,
        title: `${ticker} contract update`,
        source: "Reuters",
        tier: 1,
        publishedAt,
        link,
      },
    ],
    provider: "google",
    sources: [{ id: "google", ok: true, count: 1 }],
  };
}

describe("핵심 섹터 기업 뉴스 묶음 — 동시 요청·병합", () => {
  it("동시에 부르는 회사 수를 CORE_NEWS_CONCURRENCY 안으로 묶는다", async () => {
    let active = 0;
    let peak = 0;
    const loader = vi.fn(async (ticker: string) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return result(ticker, "2026-12-21T09:00:00.000Z");
    });
    const out = await fetchCoreCompanyNews(companies, { loader });
    expect(loader).toHaveBeenCalledTimes(companies.length);
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(CORE_NEWS_CONCURRENCY);
    expect(out.ok).toBe(true);
  });

  it("회사별 기사에 티커·섹터를 붙이고 최신순으로 합치며 같은 링크는 한 번만 싣는다", async () => {
    const dates: Record<string, string> = {
      LMT: "2026-12-21T08:00:00.000Z",
      RTX: "2026-12-21T10:00:00.000Z",
      NVDA: "2026-12-21T11:00:00.000Z",
      XOM: "2026-12-20T10:00:00.000Z",
      ZIM: "2026-12-21T09:00:00.000Z",
    };
    const loader = vi.fn(async (ticker: string) => {
      // LMT과 ZIM이 같은 기사 링크를 돌려줘도 한 번만 실려야 한다
      if (ticker === "ZIM") return result(ticker, dates[ticker]!, "https://example.com/LMT");
      return result(ticker, dates[ticker]!);
    });
    const out = await fetchCoreCompanyNews(companies, { loader });
    // ZIM의 기사 링크가 LMT 것과 같아 중복으로 빠진다 → 최신순 NVDA · RTX · LMT · XOM
    expect(out.items.map((item) => item.ticker)).toEqual(["NVDA", "RTX", "LMT", "XOM"]);
    expect(out.items[0]).toMatchObject({ ticker: "NVDA", sector: "semis", companyName: "NVIDIA Corp" });
    expect(out.items[2]).toMatchObject({ ticker: "LMT", sector: "defense" });
    expect(out.items[3]).toMatchObject({ ticker: "XOM", sector: "energy" });
    expect(out.sectors.find((sector) => sector.id === "shipping")).toMatchObject({
      companies: 1,
      ok: 1,
      failed: 0,
      count: 0,
    });
  });

  it("한 회사가 실패해도 나머지는 싣고, 실패 사실을 sources·sectors에 남긴다", async () => {
    const loader = vi.fn(async (ticker: string) => {
      if (ticker === "NVDA") throw new Error("rss down");
      return result(ticker, "2026-12-21T09:00:00.000Z");
    });
    const out = await fetchCoreCompanyNews(companies, { loader });
    expect(out.ok).toBe(true);
    expect(out.items.some((item) => item.ticker === "NVDA")).toBe(false);
    expect(out.sources.find((source) => source.ticker === "NVDA")).toMatchObject({
      ok: false,
      count: 0,
      sector: "semis",
    });
    expect(out.sectors.find((sector) => sector.id === "semis")).toMatchObject({
      companies: 1,
      ok: 0,
      failed: 1,
    });
  });

  it("모두 실패하면 ok:false이고 기사는 비운다", async () => {
    const loader = vi.fn(async () => {
      throw new Error("rss down");
    });
    const out = await fetchCoreCompanyNews(companies, { loader });
    expect(out.ok).toBe(false);
    expect(out.items).toEqual([]);
    expect(out.sources.every((source) => source.ok === false)).toBe(true);
    expect(out.sectors.find((sector) => sector.id === "defense")).toMatchObject({
      companies: 2,
      failed: 2,
    });
  });

  it("상한(limit)을 넘는 기사는 최신순 상위만 싣고, 기본 상한은 CORE_NEWS_MAX_ITEMS다", async () => {
    const many: CoreCompany[] = [
      { ticker: "LMT", name: "Lockheed Martin Corp", sector: "defense" },
      { ticker: "NVDA", name: "NVIDIA Corp", sector: "semis" },
    ];
    const loader = vi.fn(async (ticker: string) => ({
      items: Array.from({ length: 4 }, (_, index) => ({
        id: `https://example.com/${ticker}/${index}`,
        title: `${ticker} story ${index}`,
        source: "Reuters",
        tier: 1 as const,
        publishedAt: `2026-12-21T0${index}:00:00.000Z`,
        link: `https://example.com/${ticker}/${index}`,
      })),
      provider: "google" as const,
      sources: [{ id: "google" as const, ok: true, count: 4 }],
    }));
    const out = await fetchCoreCompanyNews(many, { loader, limit: 3 });
    expect(out.items).toHaveLength(3);
    expect(out.items.map((item) => item.publishedAt)).toEqual([
      "2026-12-21T03:00:00.000Z",
      "2026-12-21T03:00:00.000Z",
      "2026-12-21T02:00:00.000Z",
    ]);
    expect(CORE_NEWS_MAX_ITEMS).toBe(40);
  });

  it("시간 상한이 지나면 남은 회사는 부르지 않고 실패로 남긴다", async () => {
    const loader = vi.fn(async (ticker: string) => {
      await new Promise((resolve) => setTimeout(resolve, 15));
      return result(ticker, "2026-12-21T09:00:00.000Z");
    });
    const out = await fetchCoreCompanyNews(companies, {
      loader,
      concurrency: 1,
      deadlineMs: 5,
    });
    expect(loader.mock.calls.length).toBeLessThan(companies.length);
    expect(out.ok).toBe(true);
    expect(out.sources.filter((source) => !source.ok).length).toBeGreaterThan(0);
  });

  it("무료 RSS 파이프라인(loadCompanyNews)만 쓰고 유료 API·키를 부르지 않는다", () => {
    const source = readFileSync(join(__dirname, "companyNewsCoreFeed.ts"), "utf8");
    expect(source).toContain("loadCompanyNews");
    expect(source).not.toMatch(/api[_-]?key|API_KEY|paid/i);
  });
});
