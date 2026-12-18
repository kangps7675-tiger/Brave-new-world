import { describe, expect, it } from "vitest";
import {
  EMPTY,
  dedupeContent,
  emptyArray,
  nextFreshExpiry,
  reuseEmpty,
  sameContent,
  sameContentIgnoringKeys,
  sameLiveuaFeedContent,
  sameNewsStreamPayload,
  stableStringify,
} from "@/lib/pollingDedupe";
import type { LiveuamapFeedPayload } from "@/lib/liveuamap/types";
import type { NewsStreamPayload } from "@/lib/news/types";

describe("stableStringify / sameContent — 폴링 응답 내용 비교", () => {
  it("객체 키 순서가 달라도 같은 문자열", () => {
    expect(stableStringify({ a: 1, b: { c: 2, d: 3 } })).toBe(
      stableStringify({ b: { d: 3, c: 2 }, a: 1 }),
    );
  });

  it("배열 순서는 내용의 일부로 본다", () => {
    expect(sameContent([1, 2], [1, 2])).toBe(true);
    expect(sameContent([1, 2], [2, 1])).toBe(false);
  });

  it("undefined 키는 JSON처럼 빠진 것으로 본다", () => {
    expect(sameContent({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(sameContent({ a: 1 }, { a: 1, b: null })).toBe(false);
  });

  it("참조가 같으면 바로 참", () => {
    const a = { x: 1 };
    expect(sameContent(a, a)).toBe(true);
  });

  it("같은 내용의 새 객체는 참 — setState 생략 판단에 쓴다", () => {
    const prev = [{ id: "1", lat: 1.2, tags: ["a"] }];
    const next = [{ tags: ["a"], lat: 1.2, id: "1" }];
    expect(prev).not.toBe(next);
    expect(sameContent(prev, next)).toBe(true);
    expect(dedupeContent(prev, next)).toBe(prev);
  });
});

describe("sameContentIgnoringKeys — fetchedAt 같은 껍데기 제외", () => {
  it("fetchedAt만 다르면 같다고 본다", () => {
    const a = { fetchedAt: "2026-12-18T00:00:00Z", items: [1, 2] };
    const b = { fetchedAt: "2026-12-18T00:02:30Z", items: [1, 2] };
    expect(sameContent(a, b)).toBe(false);
    expect(sameContentIgnoringKeys(a, b, ["fetchedAt"])).toBe(true);
  });

  it("items 내용이 바뀌면 다르다고 본다", () => {
    expect(
      sameContentIgnoringKeys(
        { fetchedAt: "a", items: [1, 2] },
        { fetchedAt: "b", items: [1, 3] },
        ["fetchedAt"],
      ),
    ).toBe(false);
  });
});

describe("EMPTY / reuseEmpty — 빈 배열 상수 재사용", () => {
  it("빈 응답은 모두 같은 EMPTY 참조", () => {
    expect(reuseEmpty([])).toBe(EMPTY);
    expect(reuseEmpty(null)).toBe(EMPTY);
    expect(reuseEmpty(undefined)).toBe(EMPTY);
    expect(reuseEmpty<string>([])).toBe(EMPTY);
    expect(emptyArray<number>()).toBe(EMPTY);
  });

  it("내용이 있으면 원본 배열을 그대로 쓴다", () => {
    const list = [{ id: "a" }];
    expect(reuseEmpty(list)).toBe(list);
  });
});

describe("sameLiveuaFeedContent — fetchedAt·budget 제외", () => {
  const base: LiveuamapFeedPayload = {
    fetchedAt: "2026-12-18T09:00:00Z",
    events: [
      {
        id: "e1",
        regionId: "ukraine",
        resid: 1,
        theater: "russia-ukraine",
        lat: 50,
        lng: 30,
        title: "t",
        body: "b",
        sourceUrl: "https://example.com",
        publishedAt: "2026-12-18T08:55:00Z",
        tags: [],
      },
    ],
    status: "ok",
    source: "liveuamap",
  };

  it("fetchedAt·budget만 다르면 같은 내용", () => {
    const next: LiveuamapFeedPayload = {
      ...base,
      fetchedAt: "2026-12-18T09:00:15Z",
      budget: { dayUtc: "2026-12-18", used: 3, cap: 1000 },
    };
    expect(sameLiveuaFeedContent(base, next)).toBe(true);
  });

  it("events·status·source가 바뀌면 다른 내용", () => {
    expect(sameLiveuaFeedContent(base, { ...base, events: [] })).toBe(false);
    expect(sameLiveuaFeedContent(base, { ...base, status: "error" })).toBe(false);
    expect(sameLiveuaFeedContent(base, { ...base, source: "fallback" })).toBe(false);
    expect(sameLiveuaFeedContent(null, base)).toBe(false);
  });
});

describe("sameNewsStreamPayload — fetchedAt 제외 + pending 재시도는 통과", () => {
  const base: NewsStreamPayload = {
    fetchedAt: "2026-12-18T09:00:00Z",
    hero: null,
    flashHeroes: [],
    verified: [],
    stateMedia: [],
    stats: {
      total: 0,
      tier1: 0,
      tier2: 0,
      tier3: 0,
      theaters: {} as NewsStreamPayload["stats"]["theaters"],
      genres: {},
    },
  };

  it("fetchedAt만 다르면 같다", () => {
    expect(sameNewsStreamPayload(base, { ...base, fetchedAt: "later" })).toBe(true);
  });

  it("기사 목록이 바뀌면 다르다", () => {
    expect(
      sameNewsStreamPayload(base, {
        ...base,
        stats: { ...base.stats, total: 1 },
      }),
    ).toBe(false);
  });

  it("pending 응답은 내용이 같아도 새 값으로 올려 재시도 타이머가 이어지게 한다", () => {
    const pending: NewsStreamPayload = { ...base, pending: true };
    expect(sameNewsStreamPayload(pending, { ...pending, fetchedAt: "later" })).toBe(false);
    expect(sameNewsStreamPayload(base, pending)).toBe(false);
  });
});

describe("nextFreshExpiry — 수신함 30분 창 경계", () => {
  const WINDOW = 30 * 60_000;

  it("아직 살아 있는 항목 가운데 가장 이른 만료 시각을 돌려준다", () => {
    const now = 1_000_000;
    const items = [{ at: now - 20 * 60_000 }, { at: now - 10 * 60_000 }, { at: now - 40 * 60_000 }];
    expect(nextFreshExpiry(items, now, WINDOW)).toBe(now - 20 * 60_000 + WINDOW);
  });

  it("모두 지났거나 목록이 비면 null", () => {
    const now = 1_000_000;
    expect(nextFreshExpiry([{ at: now - 40 * 60_000 }], now, WINDOW)).toBeNull();
    expect(nextFreshExpiry([], now, WINDOW)).toBeNull();
  });
});
