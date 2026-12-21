import { afterEach, describe, expect, it, vi } from "vitest";

const store = { alerts: [] as unknown[], lastIngestAt: null as string | null };

vi.mock("@/lib/telegramAlertStore", () => ({
  getTelegramAlertStore: vi.fn(() => store),
  hydrateTelegramAlerts: vi.fn(),
  replaceTelegramAlerts: vi.fn(),
}));
vi.mock("@/lib/d1LiveSnapshots", () => ({
  readTelegramAlertsFromD1: vi.fn(async () => null),
}));

import { GET } from "@/app/api/telegram-alerts/route";

describe("GET /api/telegram-alerts — 내용이 같으면 304", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("seed 응답에 ETag를 싣고, 같은 ETag면 304로 본문을 뺀다", async () => {
    // 공유 소스(워커 HTTP)가 비어 있는 상황 — 시드로 떨어진다
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ alerts: [] }), { status: 200 })),
    );
    const first = await GET(new Request("https://example.test/api/telegram-alerts"));
    expect(first.status).toBe(200);
    const etag = first.headers.get("etag");
    expect(etag).toBeTruthy();
    expect(first.headers.get("cache-control")).toContain("s-maxage=12");

    const second = await GET(
      new Request("https://example.test/api/telegram-alerts", {
        headers: { "If-None-Match": etag! },
      }),
    );
    expect(second.status).toBe(304);
    expect(second.headers.get("etag")).toBe(etag);
    expect(await second.text()).toBe("");
  });
});
