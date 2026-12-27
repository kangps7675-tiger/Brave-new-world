import { describe, expect, it } from "vitest";
import type { EventCallout } from "@/lib/eventCallout";
import {
  BREAKING_FRESH_MS,
  BREAKING_QUEUE_MAX,
  BREAKING_QUIET_MS,
  BREAKING_SHOW_MS,
  breakingCandidates,
  createBreakingTracker,
  isCityFallNewsItem,
  distanceKm,
  type BreakingCandidate,
} from "./breakingCallout";
import type { LiveuamapEvent } from "@/lib/liveuamap/types";
import type { StackItem } from "@/lib/incidentStack/build";

const T0 = Date.parse("2026-12-07T00:00:00Z");
const callout = (id: string): EventCallout => ({ id, lat: 0, lng: 0, title: id, body: "", meta: "방금", source: "x" });
const cand = (id: string, lat: number, lng: number, at = T0): BreakingCandidate => ({ id, at, lat, lng, callout: callout(id) });
const free = { foreign: false };

describe("새 속보 콜아웃 규칙", () => {
  it("처음 받은 목록은 기준선이라 띄우지 않고, 그 뒤 새로 온 것만 띄운다", () => {
    const t = createBreakingTracker();
    t.ingest([cand("old", 10, 10)], T0);
    expect(t.tick(T0, free)).toBeNull();
    t.ingest([cand("old", 10, 10), cand("new", 30, 40)], T0 + 1000);
    const a = t.tick(T0 + 1000, free);
    expect(a).toMatchObject({ type: "show", callout: { id: "new" } });
  });

  it("동시에 하나만 띄우고 15초 뒤 숨긴 다음 대기 중인 것을 띄운다", () => {
    const t = createBreakingTracker();
    t.ingest([], T0);
    t.ingest([cand("a", 0, 0), cand("b", 50, 100)], T0);
    expect(t.tick(T0, free)).toMatchObject({ type: "show", callout: { id: "a" } });
    expect(t.tick(T0 + 1000, free)).toBeNull();
    expect(t.tick(T0 + BREAKING_SHOW_MS, free)).toEqual({ type: "hide", id: "a" });
    expect(t.tick(T0 + BREAKING_SHOW_MS + 1, free)).toMatchObject({ type: "show", callout: { id: "b" } });
  });

  it("가까운 곳의 속보는 새 콜아웃 대신 '같은 지역 N건 더'로 합친다", () => {
    const t = createBreakingTracker();
    t.ingest([], T0);
    t.ingest([cand("a", 26.0, 56.0)], T0);
    expect(t.tick(T0, free)).toMatchObject({ type: "show" });
    t.ingest([cand("a", 26.0, 56.0), cand("b", 26.5, 56.5), cand("c", 25.9, 56.2)], T0 + 2000);
    const upd = t.tick(T0 + 2000, free);
    expect(upd).toMatchObject({ type: "show", callout: { id: "a" } });
    expect((upd as { callout: EventCallout }).callout.meta).toContain("같은 지역 2건 더");
    expect(t.state().queued).toEqual([]);
  });

  it("대기는 3개까지, 오래된 속보는 띄우지 않는다", () => {
    const t = createBreakingTracker();
    t.ingest([], T0);
    t.ingest([cand("stale", 0, 0, T0 - BREAKING_FRESH_MS - 1)], T0);
    expect(t.state().queued).toEqual([]);
    const far = [cand("q1", 0, 0), cand("q2", 0, 60), cand("q3", 0, 120), cand("q4", 0, 180), cand("q5", 0, -120)];
    t.ingest(far, T0);
    expect(t.state().queued).toHaveLength(BREAKING_QUEUE_MAX);
  });

  it("사용자가 지구본을 만지는 동안과 직후, 직접 연 콜아웃이 있는 동안에는 미룬다", () => {
    const t = createBreakingTracker();
    t.ingest([], T0);
    t.ingest([cand("a", 0, 0)], T0);
    t.touched(T0);
    expect(t.tick(T0 + 1000, free)).toBeNull();
    expect(t.tick(T0 + BREAKING_QUIET_MS + 1, { foreign: true })).toBeNull();
    expect(t.tick(T0 + BREAKING_QUIET_MS + 1, free)).toMatchObject({ type: "show" });
  });

  it("사용자가 닫으면 그 콜아웃은 끝나고 다음 것이 이어진다", () => {
    const t = createBreakingTracker();
    t.ingest([], T0);
    t.ingest([cand("a", 0, 0), cand("b", 0, 90)], T0);
    expect(t.tick(T0, free)).toMatchObject({ callout: { id: "a" } });
    t.closed("a");
    expect(t.tick(T0 + 500, free)).toMatchObject({ callout: { id: "b" } });
  });

  it("거리 계산이 맞고, 후보는 큰 타격·선박 피격만 담는다", () => {
    expect(Math.round(distanceKm(0, 0, 0, 1))).toBe(111);
    const minor = { id: "m", regionId: "ukraine", resid: 1, theater: "russia-ukraine", lat: 50, lng: 30, title: "Drone attack, no damage", body: "", sourceUrl: "https://x.test", publishedAt: new Date(T0).toISOString(), tags: [] } as LiveuamapEvent;
    expect(breakingCandidates([minor], [], "ko")).toEqual([]);
  });
});

describe("도시 함락 뉴스 콜아웃 후보", () => {
  const rss = (over: Partial<StackItem>): StackItem =>
    ({
      id: "rss:1",
      source: "rss",
      at: T0,
      title: "Pokrovsk falls to Russian forces",
      place: "Pokrovsk",
      lat: 48.28,
      lng: 37.18,
      sea: null,
      ...over,
    }) as StackItem;

  it("뉴스 속보가 도시 함락이면 후보가 되고 콜아웃은 그 좌표에 붙는다", () => {
    const out = breakingCandidates([], [], "ko", [rss({})]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: "rss:1", lat: 48.28, lng: 37.18 });
    expect(out[0]!.callout.title).toContain("Pokrovsk");
  });

  it("번역 제목만 한국어여도 원문 제목이 함락이면 후보다", () => {
    expect(isCityFallNewsItem(rss({ title: "포크로우스크, 러시아군에 넘어가", titleEn: "Pokrovsk falls to Russian forces" }))).toBe(true);
  });

  it("함락이 아닌 뉴스·좌표 없는 뉴스·RSS가 아닌 항목은 후보가 아니다", () => {
    expect(breakingCandidates([], [], "ko", [rss({ title: "Oil falls to $60 as war fears ease" })])).toHaveLength(0);
    expect(breakingCandidates([], [], "ko", [rss({ lat: Number.NaN })])).toHaveLength(0);
    expect(breakingCandidates([], [], "ko", [rss({ source: "ukmto" })])).toHaveLength(0);
  });

  it("처음 목록은 기준선이라 이미 있던 함락 속보는 띄우지 않고, 새로 온 것만 띄운다", () => {
    const t = createBreakingTracker();
    const old = breakingCandidates([], [], "ko", [rss({ id: "rss:old" })]);
    t.ingest(old, T0);
    expect(t.tick(T0, free)).toBeNull();
    const next = breakingCandidates([], [], "ko", [rss({ id: "rss:old" }), rss({ id: "rss:new", title: "Kupiansk falls to Russian forces", lat: 49.7, lng: 37.6 })]);
    t.ingest(next, T0 + 1000);
    expect(t.tick(T0 + 1000, free)).toMatchObject({ type: "show", callout: { id: "rss:new" } });
  });
});

