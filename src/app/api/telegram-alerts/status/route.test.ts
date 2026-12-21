import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/d1LiveSnapshots", () => ({
  readTelegramAlertsFromD1: vi.fn(async () => null),
}));
vi.mock("@/lib/telegramAlertStore", () => ({
  getTelegramAlertStore: vi.fn(() => ({ alerts: [] })),
}));

import { GET } from "@/app/api/telegram-alerts/status/route";

describe("GET /api/telegram-alerts/status — ETag 304", () => {
  it("내용이 같으면 If-None-Match에 304로 답한다", async () => {
    const first = await GET(new Request("https://example.test/api/telegram-alerts/status"));
    expect(first.status).toBe(200);
    const etag = first.headers.get("etag");
    expect(etag).toBeTruthy();
    expect(first.headers.get("cache-control")).toContain("s-maxage=60");

    const second = await GET(
      new Request("https://example.test/api/telegram-alerts/status", {
        headers: { "If-None-Match": etag! },
      }),
    );
    expect(second.status).toBe(304);
    expect(second.headers.get("etag")).toBe(etag);
    expect(await second.text()).toBe("");
  });
});
