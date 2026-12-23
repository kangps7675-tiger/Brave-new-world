import { afterEach, describe, expect, it, vi } from "vitest";
import type { AnnouncementEvent } from "@/lib/announcementCalendar";
import { findAnnouncement, readReleaseResult } from "@/lib/macro/releaseResultFetch";

const ev = (kind: AnnouncementEvent["kind"], date: string): AnnouncementEvent => ({
  id: `${kind}-${date}-test`,
  kind,
  label: { ko: kind, en: kind },
  date,
});

function stubFetch(handler: (url: string) => { status: number; type?: string; body?: string }) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = String(input);
      calls.push(url);
      const r = handler(url);
      return new Response(r.body ?? "", { status: r.status, headers: { "content-type": r.type ?? "text/html" } });
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("거시 결과 읽기", () => {
  it("일정표에 있는 id만 찾는다", () => {
    expect(findAnnouncement("fomc-2026-12")?.kind).toBe("fomc");
    expect(findAnnouncement("nope")).toBeNull();
  });

  it("발표일 전에는 원문 서버에 묻지 않는다", async () => {
    const calls = stubFetch(() => ({ status: 200 }));
    const res = await readReleaseResult(ev("fomc", "2030-01-01"), new Date("2029-12-31T12:00:00Z"));
    expect(res).toEqual({ status: "pending" });
    expect(calls).toHaveLength(0);
  });

  it("FOMC: 성명 페이지가 아직 없으면 pending, 올라오면 결과", async () => {
    const event = ev("fomc", "2026-03-18");
    const now = new Date("2026-03-18T19:30:00Z");
    stubFetch(() => ({ status: 404 }));
    expect(await readReleaseResult(event, now)).toEqual({ status: "pending" });

    const event2 = ev("fomc", "2026-04-29");
    const calls = stubFetch(() => ({
      status: 200,
      body: "<p>approved the following statement for release by a 11-1 vote:</p><p>The Committee decided to maintain the target range for the federal funds rate at 3-1/2 to 3-3/4 percent.</p>",
    }));
    const res = await readReleaseResult(event2, new Date("2026-04-29T19:30:00Z"));
    expect(calls[0]).toBe("https://www.federalreserve.gov/newsevents/pressreleases/monetary20260429a.htm");
    expect(res.status).toBe("out");
    if (res.status === "out") expect(res.result.headline.ko).toBe("연준, 기준금리 동결 3.50~3.75%");
  });

  it("FOMC: 문장을 못 읽으면 unavailable이다", async () => {
    stubFetch(() => ({ status: 200, body: "<p>Federal Reserve issues FOMC statement</p>" }));
    const res = await readReleaseResult(ev("fomc", "2026-06-17"), new Date("2026-06-17T19:30:00Z"));
    expect(res).toEqual({ status: "unavailable" });
  });

  it("BOJ: 전망 보고서가 붙는 달은 지원하지 않는다", async () => {
    const calls = stubFetch(() => ({ status: 200 }));
    const res = await readReleaseResult(ev("boj", "2026-07-31"), new Date("2026-07-31T05:00:00Z"));
    expect(res).toEqual({ status: "unsupported" });
    expect(calls).toHaveLength(0);
  });

  it("CPI: FRED 마지막 관측월이 기준 월이면 결과, 아니면 pending", async () => {
    const csv = (lastMonth: string) =>
      [
        "observation_date,CPIAUCSL,CPIAUCNS,CPILFESL,CPILFENS",
        "2025-04-01,300,299,310,309",
        "2025-05-01,301,300,311,310",
        "2026-04-01,306,305,316,315",
        `${lastMonth},306.6,305.6,316.6,315.6`,
      ].join("\n");
    stubFetch(() => ({ status: 200, type: "text/csv", body: csv("2026-04-01") }));
    // 발표 2026-06-10의 기준 월은 5월 — 마지막 관측이 4월이면 아직이다
    const pending = await readReleaseResult(ev("cpi", "2026-06-10"), new Date("2026-06-10T13:00:00Z"));
    expect(pending).toEqual({ status: "pending" });
  });

  it("FRED가 HTML 오류 페이지를 주면 값이 아니라 실패다", async () => {
    stubFetch(() => ({ status: 200, type: "text/html", body: "<html>404</html>" }));
    const res = await readReleaseResult(ev("nfp", "2026-08-07"), new Date("2026-08-07T13:00:00Z"));
    expect(res).toEqual({ status: "unavailable" });
  });

  it("네트워크가 죽으면 unavailable이다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("down"))));
    const res = await readReleaseResult(ev("pce", "2026-09-25"), new Date("2026-09-25T13:00:00Z"));
    expect(res).toEqual({ status: "unavailable" });
  });

  it("ECB·OPEC+는 읽지 않는다", async () => {
    const calls = stubFetch(() => ({ status: 200 }));
    expect(await readReleaseResult(ev("ecb", "2026-12-17"), new Date("2026-12-17T13:00:00Z"))).toEqual({
      status: "unsupported",
    });
    expect(calls).toHaveLength(0);
  });
});
