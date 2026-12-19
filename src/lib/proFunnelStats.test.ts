import { describe, expect, it } from "vitest";
import {
  PRO_FUNNEL_EVENTS,
  aggregateProFunnelStats,
  isProFunnelEvent,
  parseUiEventTime,
  sanitizeProFunnelMeta,
  type ProFunnelUiEventRow,
} from "@/lib/proFunnelStats";

const NOW = Date.parse("2026-12-19T13:00:00Z");

const hash = (ch: string) => ch.repeat(64);

const ROWS: ProFunnelUiEventRow[] = [
  // 3시간 전 · 같은 방문자(aaaa)가 같은 게이트를 두 번
  { id: 1, event: "pro_gate_click", metaJson: JSON.stringify({ feature: "macro-desk-x", visitorHash: hash("a") }), createdAt: "2026-12-19 10:00:00" },
  { id: 2, event: "pro_gate_click", metaJson: JSON.stringify({ feature: "macro-desk-x", visitorHash: hash("a") }), createdAt: "2026-12-19 11:00:00" },
  // 25시간 전 — 24h 밖, 7d 안
  { id: 3, event: "pro_gate_click", metaJson: JSON.stringify({ feature: "liquidity-cot", visitorHash: hash("b") }), createdAt: "2026-12-18 12:00:00" },
  // 무료 열기 — aaaa가 다시
  { id: 4, event: "pro_free_preview_click", metaJson: JSON.stringify({ feature: "macro-desk-x", visitorHash: hash("a") }), createdAt: "2026-12-19 09:00:00" },
  // 9일 전 모달 오픈 — 전체에만
  { id: 5, event: "pro_earlybird_modal_open", metaJson: JSON.stringify({ mode: "waitlist", visitorHash: hash("c") }), createdAt: "2026-12-10 09:00:00" },
  // 옛 행(해시 없음) — 행마다 한 명으로 센다
  { id: 77, event: "pro_checkout_click", metaJson: JSON.stringify({ mode: "checkout" }), createdAt: "2026-12-19 12:00:00" },
  // ISO(UTC) 표기도 읽는다
  { id: 8, event: "pro_waitlist_submit", metaJson: JSON.stringify({ mode: "waitlist", visitorHash: hash("d") }), createdAt: "2026-12-19T12:30:00Z" },
  // 다른 이벤트는 무시
  { id: 9, event: "share_view_click", metaJson: JSON.stringify({ visitorHash: hash("e") }), createdAt: "2026-12-19 12:00:00" },
  // 깨진 meta — feature 없음 → (unknown)
  { id: 99, event: "pro_gate_click", metaJson: "{not json", createdAt: "2026-12-19 12:10:00" },
];

describe("Pro 퍼널 집계 — 고유 인원(uniqueVisitors)과 총 횟수(totalEvents)", () => {
  const stats = aggregateProFunnelStats(ROWS, NOW);

  it("5종 이벤트 이름이 정의돼 있다", () => {
    expect([...PRO_FUNNEL_EVENTS]).toEqual([
      "pro_gate_click",
      "pro_free_preview_click",
      "pro_earlybird_modal_open",
      "pro_checkout_click",
      "pro_waitlist_submit",
    ]);
    expect(isProFunnelEvent("pro_gate_click")).toBe(true);
    expect(isProFunnelEvent("share_view_click")).toBe(false);
  });

  it("24h — 같은 사람이 두 번 눌러도 고유 인원은 한 명", () => {
    const w = stats.windows["24h"];
    expect(w.totalEvents).toBe(6);
    // aaaa · b? 아님(25h 밖) · row:77 · dddd · row:99 = 4
    expect(w.uniqueVisitors).toBe(4);
    expect(w.events.pro_gate_click).toMatchObject({ totalEvents: 3, uniqueVisitors: 2 });
    expect(w.events.pro_free_preview_click).toMatchObject({ totalEvents: 1, uniqueVisitors: 1 });
    expect(w.events.pro_earlybird_modal_open).toMatchObject({ totalEvents: 0, uniqueVisitors: 0 });
    expect(w.events.pro_checkout_click).toMatchObject({ totalEvents: 1, uniqueVisitors: 1 });
    expect(w.events.pro_waitlist_submit).toMatchObject({ totalEvents: 1, uniqueVisitors: 1 });
  });

  it("24h feature별 클릭 분포 — 게이트·무료 열기를 합쳐 센다", () => {
    const clicks = stats.windows["24h"].featureClicks;
    expect(clicks[0]).toEqual({
      feature: "macro-desk-x",
      totalEvents: 3,
      uniqueVisitors: 1,
      proGateClicks: 2,
      proFreePreviewClicks: 1,
    });
    expect(clicks.find((c) => c.feature === "(unknown)")).toMatchObject({
      totalEvents: 1,
      uniqueVisitors: 1,
      proGateClicks: 1,
      proFreePreviewClicks: 0,
    });
    expect(clicks.find((c) => c.feature === "liquidity-cot")).toBeUndefined();
    expect(stats.windows["24h"].events.pro_gate_click.features).toEqual([
      { feature: "macro-desk-x", totalEvents: 2, uniqueVisitors: 1 },
      { feature: "(unknown)", totalEvents: 1, uniqueVisitors: 1 },
    ]);
  });

  it("7d — 25시간 전 클릭이 들어오고 다른 게이트(feature)가 하나 더 보인다", () => {
    const w = stats.windows["7d"];
    expect(w.totalEvents).toBe(7);
    expect(w.uniqueVisitors).toBe(5);
    expect(w.events.pro_gate_click).toMatchObject({ totalEvents: 4, uniqueVisitors: 3 });
    expect(w.featureClicks.find((c) => c.feature === "liquidity-cot")).toEqual({
      feature: "liquidity-cot",
      totalEvents: 1,
      uniqueVisitors: 1,
      proGateClicks: 1,
      proFreePreviewClicks: 0,
    });
    expect(w.events.pro_earlybird_modal_open.totalEvents).toBe(0);
  });

  it("전체 — 9일 전 모달 오픈까지 포함, 창마다 같은 5종 키가 있다", () => {
    const w = stats.windows.all;
    expect(w.totalEvents).toBe(8);
    expect(w.uniqueVisitors).toBe(6);
    expect(w.events.pro_earlybird_modal_open).toMatchObject({ totalEvents: 1, uniqueVisitors: 1 });
    expect(Object.keys(w.events).sort()).toEqual([...PRO_FUNNEL_EVENTS].sort());
    expect(stats.generatedAt).toBe("2026-12-19T13:00:00.000Z");
  });

  it("행이 없으면 전부 0", () => {
    const empty = aggregateProFunnelStats([], NOW);
    expect(empty.windows["24h"].totalEvents).toBe(0);
    expect(empty.windows.all.uniqueVisitors).toBe(0);
    expect(empty.windows.all.events.pro_gate_click).toEqual({
      totalEvents: 0,
      uniqueVisitors: 0,
      features: [],
    });
  });

  it("같은 해시라도 창 밖 행은 해당 창에서 빠진다", () => {
    const one = aggregateProFunnelStats(
      [
        { id: 1, event: "pro_gate_click", metaJson: JSON.stringify({ visitorHash: hash("f") }), createdAt: "2026-12-01 00:00:00" },
        { id: 2, event: "pro_gate_click", metaJson: JSON.stringify({ visitorHash: hash("f") }), createdAt: "2026-12-19 12:00:00" },
      ],
      NOW,
    );
    expect(one.windows["24h"].events.pro_gate_click).toMatchObject({ totalEvents: 1, uniqueVisitors: 1 });
    expect(one.windows.all.events.pro_gate_click).toMatchObject({ totalEvents: 2, uniqueVisitors: 1 });
  });
});

describe("Pro 퍼널 meta 정리", () => {
  it("클라이언트가 보낸 visitorHash는 버린다 — 해시는 서버가 헤더로만 만든다", () => {
    const out = sanitizeProFunnelMeta({ feature: "macro-desk-x", visitorHash: "spoofed" });
    expect(out).toEqual({ feature: "macro-desk-x" });
  });

  it("스칼라 값만, 길이·개수 상한 안에서 남긴다", () => {
    const out = sanitizeProFunnelMeta({
      "1bad": "x",
      nested: { a: 1 },
      arr: ["x"],
      long: "가".repeat(500),
      n: 3,
      b: true,
      empty: "   ",
    });
    expect(out).toEqual({ long: "가".repeat(120), n: 3, b: true });
    expect(sanitizeProFunnelMeta(null)).toEqual({});
    expect(sanitizeProFunnelMeta("x")).toEqual({});
  });
});

describe("ui_events 생성 시각 파싱", () => {
  it("SQLite datetime('now')는 UTC로 읽는다", () => {
    expect(parseUiEventTime("2026-12-19 13:00:00")).toBe(Date.parse("2026-12-19T13:00:00Z"));
    expect(parseUiEventTime("2026-12-19T13:00:00Z")).toBe(Date.parse("2026-12-19T13:00:00Z"));
    expect(parseUiEventTime("2026-12-19T22:00:00+09:00")).toBe(Date.parse("2026-12-19T13:00:00Z"));
    expect(parseUiEventTime("")).toBeNull();
    expect(parseUiEventTime("garbage")).toBeNull();
  });
});
