import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  TRAVEL_ADVISORY_SOURCES,
  parseUsStateTravelAdvisories,
  type TravelAdvisoryFeedResult,
  type TravelAdvisoryPayload,
} from "@/lib/travelAdvisorySignal";

/**
 * GET /api/travel-advisories
 *  - 급상향만 200 · CDN 5분(s-maxage=300, swr=600) · 10분 메모리 기억.
 *  - 한 소스가 죽어도 200 · unavailableSources 에 적는다. 모두 죽으면 503 · no-store · 캐시 안 함.
 *  - 한 IP 분당 30회 초과는 429.
 */

const fetchFeeds = vi.fn<() => Promise<TravelAdvisoryFeedResult>>();

vi.mock("@/lib/travelAdvisorySignal", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/travelAdvisorySignal")>();
  return {
    ...actual,
    fetchTravelAdvisoryFeeds: (...args: unknown[]) => fetchFeeds(...(args as [])),
  };
});

function usItem(title: string, pubDate: string, desc: string): string {
  return `<item><title>${title}</title><link>https://travel.state.gov/content/tsg_aem/us/en/home/international-travel/travel-advisories/destination.are.html</link><pubDate>${pubDate}</pubDate><description><![CDATA[${desc}]]></description></item>`;
}

const US_XML = `<?xml version="1.0"?><rss version="2.0"><channel>${usItem(
  "United Arab Emirates - Level 3: Reconsider Travel",
  "Mon, 21 Dec 2026",
  "Reconsider travel to the United Arab Emirates due to terrorism.",
)}${usItem(
  "Afghanistan - Level 4: Do Not Travel",
  "Sun, 20 Dec 2026",
  "Do not travel. We urge U.S. citizens to leave immediately.",
)}${usItem(
  "Trinidad and Tobago - Level 2: Exercise Increased Caution",
  "Fri, 18 Dec 2026",
  "Exercise increased caution.",
)}</channel></rss>`;

function statusFor(id: (typeof TRAVEL_ADVISORY_SOURCES)[number]["id"], ok: boolean, parsed: number, escalated: number) {
  const def = TRAVEL_ADVISORY_SOURCES.find((s) => s.id === id)!;
  return { id, nameKo: def.nameKo, nameEn: def.nameEn, url: def.url, ok, parsed, escalated, error: ok ? null : "http_500" };
}

function liveFeeds(): TravelAdvisoryFeedResult {
  const us = parseUsStateTravelAdvisories(US_XML);
  return {
    items: us,
    statuses: [
      statusFor("us-state", true, us.length, us.filter((i) => i.escalated).length),
      statusFor("uk-fcdo", true, 0, 0),
      statusFor("kr-mofa", true, 0, 0),
    ],
    unavailableSources: [],
  };
}

function downFeeds(): TravelAdvisoryFeedResult {
  return {
    items: [],
    statuses: [
      statusFor("us-state", false, 0, 0),
      statusFor("uk-fcdo", false, 0, 0),
      statusFor("kr-mofa", false, 0, 0),
    ],
    unavailableSources: ["us-state", "uk-fcdo", "kr-mofa"],
  };
}

function get(ip = "203.0.113.10"): Request {
  return new Request("https://crosscheckglobe.com/api/travel-advisories", {
    headers: { "x-forwarded-for": ip },
  });
}

async function freshRoute() {
  vi.resetModules();
  const rate = await import("@/lib/apiRateLimit");
  rate.__resetRateLimitBucketsForTests();
  // vi.resetModules() 뒤 새로 import 하면 라우트 모듈의 메모리 캐시도 빈 상태로 시작한다
  return import("./route");
}

/** 라우트의 Date.now() 를 고정해 신선도 창(7일)을 결정적으로 만든다 */
const ROUTE_NOW = new Date("2026-12-26T12:00:00Z");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(ROUTE_NOW);
  fetchFeeds.mockReset();
  fetchFeeds.mockResolvedValue(liveFeeds());
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/travel-advisories", () => {
  it("급상향만 최신순으로 200 · CDN 5분 캐시", async () => {
    const { GET } = await freshRoute();
    const res = await GET(get());
    expect(res.status).toBe(200);
    const cacheControl = res.headers.get("Cache-Control") ?? "";
    expect(cacheControl).toContain("public");
    expect(cacheControl).toContain("s-maxage=300");
    expect(cacheControl).toContain("stale-while-revalidate=600");
    const body = (await res.json()) as TravelAdvisoryPayload;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("live");
    expect(body.items.map((i) => i.country)).toEqual(["United Arab Emirates", "Afghanistan"]);
    expect(body.items[1]!.severity).toBe("evacuation_or_departure");
    expect(body.unavailableSources).toEqual([]);
    expect(body.counts.parsed).toBe(3);
  });

  it("오래된 긴급·하향된 국가는 응답에서 빠진다 — 활성·최신만 200", async () => {
    const staleAndDowngraded = `<?xml version="1.0"?><rss version="2.0"><channel>${usItem(
      "Afghanistan - Level 4: Do Not Travel",
      "Tue, 24 Nov 2026",
      "Do not travel. We urge U.S. citizens to leave immediately.",
    )}${usItem("Iran - Level 4: Do Not Travel", "Thu, 24 Dec 2026", "Do not travel to Iran.")}${usItem(
      "Iran - Level 3: Reconsider Travel",
      "Fri, 25 Dec 2026",
      "Reconsider travel to Iran.",
    )}</channel></rss>`;
    const us = parseUsStateTravelAdvisories(staleAndDowngraded);
    fetchFeeds.mockResolvedValue({
      items: us,
      statuses: [
        statusFor("us-state", true, us.length, us.filter((i) => i.escalated).length),
        statusFor("uk-fcdo", true, 0, 0),
        statusFor("kr-mofa", true, 0, 0),
      ],
      unavailableSources: [],
    });
    const { GET } = await freshRoute();
    const res = await GET(get("203.0.113.17"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as TravelAdvisoryPayload;
    // 아프가니스탄은 7일 창을 넘겼고, 이란은 최신 기록이 Level 3 이라 긴급(Level 4)이 아니다
    expect(body.items.map((i) => i.country)).toEqual(["Iran"]);
    expect(body.items[0]!.severity).toBe("level_3_elevated");
    expect(body.counts.escalated).toBe(1);
  });

  it("두 번째 요청은 10분 메모리 기억으로 답하고 피드를 다시 부르지 않는다", async () => {
    const { GET } = await freshRoute();
    await GET(get("203.0.113.11"));
    await GET(get("203.0.113.12"));
    expect(fetchFeeds).toHaveBeenCalledTimes(1);
  });

  it("한 소스가 죽어도 200 — unavailableSources 에 정직하게 적는다", async () => {
    const feeds = liveFeeds();
    feeds.statuses[1] = statusFor("uk-fcdo", false, 0, 0);
    feeds.unavailableSources = ["uk-fcdo"];
    fetchFeeds.mockResolvedValue(feeds);
    const { GET } = await freshRoute();
    const res = await GET(get("203.0.113.13"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as TravelAdvisoryPayload;
    expect(body.ok).toBe(true);
    expect(body.unavailableSources).toEqual(["uk-fcdo"]);
    expect(body.sources.find((s) => s.id === "uk-fcdo")?.ok).toBe(false);
  });

  it("세 소스가 모두 실패하면 503 · ok:false · unavailable · no-store, 실패는 캐시하지 않는다", async () => {
    fetchFeeds.mockResolvedValue(downFeeds());
    const { GET } = await freshRoute();
    const res = await GET(get("203.0.113.14"));
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control") ?? "").toContain("no-store");
    const body = (await res.json()) as TravelAdvisoryPayload;
    expect(body.ok).toBe(false);
    expect(body.status).toBe("unavailable");
    expect(body.items).toEqual([]);

    // 실패는 기억하지 않는다 — 다음 요청은 다시 부른다
    fetchFeeds.mockResolvedValue(liveFeeds());
    const again = await GET(get("203.0.113.15"));
    expect(again.status).toBe(200);
    expect(fetchFeeds).toHaveBeenCalledTimes(2);
  });

  it("예외가 나도 503 unavailable(no-store)로 답한다", async () => {
    fetchFeeds.mockRejectedValue(new Error("boom"));
    const { GET } = await freshRoute();
    const res = await GET(get("203.0.113.16"));
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control") ?? "").toContain("no-store");
    const body = (await res.json()) as TravelAdvisoryPayload;
    expect(body.status).toBe("unavailable");
  });

  it("한 IP 분당 30회를 넘기면 429", async () => {
    const { GET } = await freshRoute();
    for (let i = 0; i < 30; i += 1) {
      const res = await GET(get("203.0.113.99"));
      expect(res.status).toBe(200);
    }
    const limited = await GET(get("203.0.113.99"));
    expect(limited.status).toBe(429);
  });
});
