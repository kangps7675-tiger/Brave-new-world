import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BREAKING_FEED_PULSE_MS,
  BREAKING_FEED_TITLE,
  EMPTY_BREAKING_FEED_UNREAD,
  INTEL_DRAWER_TITLE,
  SIGNAL_DESK_TITLE,
  advanceBreakingFeedUnread,
  breakingFeedCategoryLabel,
  breakingFeedEntriesFromPayload,
  breakingFeedEntriesFromStackItems,
  breakingFeedPulseMs,
  breakingFeedTranslationEntries,
  formatFeedAge,
  formatFeedClock,
  formatUnreadBadge,
  localizeBreakingFeedEntries,
  markBreakingFeedRead,
  mergeBreakingFeedEntries,
  pickBreakingHeadline,
} from "@/lib/news/breakingFeed";
import type { HeroBreakingItem, NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";
import type { StackItem } from "@/lib/incidentStack/build";

const NOW = Date.parse("2026-12-21T09:00:00Z");
const iso = (minAgo: number) => new Date(NOW - minAgo * 60_000).toISOString();

function news(over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id: "n1",
    title: "Strait of Hormuz closed after tanker seizure",
    link: "https://example.com/n1",
    source: "Reuters",
    pubDate: iso(5),
    theater: "middle-east",
    trustTier: 1,
    ...over,
  } as NewsStreamItem;
}

function hero(over: Partial<HeroBreakingItem> = {}): HeroBreakingItem {
  return {
    ...news({ id: "hero-1", title: "Hero headline" }),
    heroStatus: "breaking",
    urgencyScore: 90,
    breakingGrade: 9,
    breakingRank: "S",
    ageMinutes: 2,
    ...over,
  } as HeroBreakingItem;
}

function payload(over: Partial<NewsStreamPayload> = {}): NewsStreamPayload {
  return {
    fetchedAt: iso(0),
    hero: null,
    flashHeroes: [],
    verified: [],
    stateMedia: [],
    stats: { total: 0, tier1: 0, tier2: 0, tier3: 0, theaters: {} as NewsStreamPayload["stats"]["theaters"], genres: {} },
    ...over,
  };
}

function stack(over: Partial<StackItem> = {}): StackItem {
  return {
    id: "s1",
    source: "rss",
    at: NOW - 60_000,
    title: "RSS 속보 제목",
    titleEn: "RSS flash title",
    place: "호르무즈",
    lat: Number.NaN,
    lng: Number.NaN,
    sea: null,
    ...over,
  };
}

describe("속보 피드 · 시그널 데스크 이름", () => {
  it("하단 서랍 손잡이는 「시그널 · 원문」, 우측 창은 「속보」/FLASHES", () => {
    // 2026-12-26 대개편: 우측은 속보 카드만 남기고 이름을 「속보」로 되돌렸다
    expect(BREAKING_FEED_TITLE).toEqual({ ko: "속보 피드", en: "BREAKING FEED" });
    expect(SIGNAL_DESK_TITLE).toEqual({ ko: "속보", en: "FLASHES" });
    expect(INTEL_DRAWER_TITLE).toEqual({ ko: "시그널 · 원문", en: "SIGNAL · ORIGINAL" });
  });

  it("오른쪽 속보 창은 속보 카드 목록만 두고 데이터 키를 그대로 둔다 — 시그널 보드는 하단 서랍으로 갔다", () => {
    const desk = readFileSync(join(__dirname, "../../components/globe/LiveFlashDesk.tsx"), "utf8");
    const drawer = readFileSync(join(__dirname, "../../components/globe/desk/SignalDrawerSections.tsx"), "utf8");
    expect(desk).toContain("SIGNAL_DESK_TITLE");
    expect(desk).not.toContain('{en ? "Live flashes" : "실시간 속보"}');
    // 기존 테스트·배선이 기대는 데이터 키는 유지한다
    expect(desk).toContain("data-live-flash-desk");
    expect(desk).toContain("data-desk-signal-tabs");
    expect(desk).toContain("data-flash-card");
    expect(desk).toContain("data-desk-total");
    // 시그널 보드·1차 원문은 하단 서랍 시그널 탭으로 옮겼다
    expect(desk).not.toContain("<FlashDeskSignalBoard");
    expect(desk).not.toContain("data-flash-inbox-primary-feed");
    expect(drawer).toContain("<FlashDeskSignalBoard");
    expect(drawer).toContain("data-flash-inbox-primary-feed");
  });
});

describe("안읽음 배지", () => {
  it("0은 배지 없음, 1~99는 +N, 99 초과는 99+", () => {
    expect(formatUnreadBadge(0)).toBe("");
    expect(formatUnreadBadge(-3)).toBe("");
    expect(formatUnreadBadge(1)).toBe("+1");
    expect(formatUnreadBadge(7)).toBe("+7");
    expect(formatUnreadBadge(99)).toBe("+99");
    expect(formatUnreadBadge(100)).toBe("99+");
    expect(formatUnreadBadge(4321)).toBe("99+");
  });

  it("첫 목록은 안읽음으로 쌓지 않고, 그 뒤 새로 들어온 id만 안읽음이 된다", () => {
    const first = advanceBreakingFeedUnread(EMPTY_BREAKING_FEED_UNREAD, ["a", "b", "c"]);
    expect(first.added).toEqual([]);
    expect(first.state.unread).toEqual([]);
    expect(first.state.hydrated).toBe(true);

    const second = advanceBreakingFeedUnread(first.state, ["a", "b", "c", "d", "e"]);
    expect(second.added).toEqual(["d", "e"]);
    expect(second.state.unread).toEqual(["d", "e"]);

    // 같은 id가 다시 와도 중복으로 세지 않는다
    const third = advanceBreakingFeedUnread(second.state, ["a", "b", "c", "d", "e"]);
    expect(third.added).toEqual([]);
    expect(third.state.unread).toEqual(["d", "e"]);
  });

  it("하단 창을 펼쳐 읽으면 안읽음이 0으로 초기화되고, 이후 새 속보는 다시 쌓인다", () => {
    const first = advanceBreakingFeedUnread(EMPTY_BREAKING_FEED_UNREAD, ["a"]);
    const second = advanceBreakingFeedUnread(first.state, ["a", "b", "c"]);
    expect(second.state.unread).toHaveLength(2);
    const read = markBreakingFeedRead(second.state);
    expect(read.unread).toEqual([]);
    expect(read.known).toEqual(["a", "b", "c"]);
    const after = advanceBreakingFeedUnread(read, ["a", "b", "c", "d"]);
    expect(after.added).toEqual(["d"]);
    expect(after.state.unread).toEqual(["d"]);
  });
});

describe("새 속보 점멸 — 0.6초, 모션 줄이기면 없음", () => {
  it("기본 600ms, prefers-reduced-motion이면 0ms", () => {
    expect(BREAKING_FEED_PULSE_MS).toBe(600);
    expect(breakingFeedPulseMs(false)).toBe(600);
    expect(breakingFeedPulseMs(true)).toBe(0);
  });

  it("점멸 CSS는 0.6초 1회 애니메이션이고 모션 줄이기에서 animation:none으로 끈다", () => {
    const css = readFileSync(join(__dirname, "../../app/globals.css"), "utf8");
    expect(css).toContain("@keyframes breaking-feed-pulse-keyframes");
    expect(css).toMatch(/\.breaking-feed-pulse\s*\{[^}]*animation:\s*breaking-feed-pulse-keyframes\s+0\.6s/);
    const rmStart = css.indexOf("@media (prefers-reduced-motion: reduce)");
    const rm = css.slice(rmStart);
    expect(rm).toMatch(/\.breaking-feed-pulse[^{]*\{[^}]*animation:\s*none\s*!important/);
  });
});

describe("속보 피드 항목 만들기", () => {
  it("뉴스 스트림 — 히어로·확인·보완·관영을 한 목록으로 합치고 중복 id는 한 번만", () => {
    const entries = breakingFeedEntriesFromPayload(
      payload({
        hero: hero({ id: "hero-1" }),
        flashHeroes: [hero({ id: "flash-2", pubDate: iso(1) })],
        verified: [
          news({ id: "v1", trustTier: 1 }),
          news({ id: "v2", trustTier: 2 }),
        ],
        stateMedia: [news({ id: "s1", trustTier: 3, source: "KCNA" }), news({ id: "v1" })],
      }),
      { lang: "ko", now: NOW },
    );
    const ids = entries.map((e) => e.id);
    expect(ids).toContain("hero-1");
    expect(ids).toContain("flash-2");
    expect(ids).toContain("v1");
    expect(ids).toContain("v2");
    expect(ids).toContain("s1");
    expect(ids.filter((id) => id === "v1")).toHaveLength(1);
    const byId = new Map(entries.map((e) => [e.id, e]));
    expect(byId.get("hero-1")!.kind).toBe("breaking");
    expect(byId.get("v1")!.kind).toBe("verified");
    expect(byId.get("v2")!.kind).toBe("secondary");
    expect(byId.get("s1")!.kind).toBe("state");
    expect(breakingFeedCategoryLabel(byId.get("v1")!.kind, "ko")).toBe("확인");
  });

  it("우측 기사 목록(StackItem) — 전선·해운·물리·시장을 구분해 하단 피드로 내린다", () => {
    const entries = breakingFeedEntriesFromStackItems(
      [
        stack({ id: "front-1", source: "liveua", title: "Explosions in Kharkiv" }),
        stack({ id: "ship-1", source: "ukmto", title: "Vessel attacked off Aden" }),
        stack({ id: "phys-1", source: "newfeeds", title: "Thermal anomaly", baseline: { status: "ok", multiple: 3.4 } as never }),
        stack({ id: "eco-1", feedTopic: "economy", marketMacroUrgent: true, title: "BOK cuts rates" }),
        stack({ id: "rss-1", title: "Hormuz closed" }),
      ],
      { lang: "ko" },
    );
    const kind = new Map(entries.map((e) => [e.id, e.kind]));
    expect(kind.get("front-1")).toBe("field");
    expect(kind.get("ship-1")).toBe("shipping");
    expect(kind.get("phys-1")).toBe("physical");
    expect(kind.get("eco-1")).toBe("economy");
    expect(kind.get("rss-1")).toBe("breaking");
    expect(breakingFeedCategoryLabel("field", "ko")).toBe("전선");
    expect(breakingFeedCategoryLabel("field", "en")).toBe("Front");
  });

  it("영문 화면은 영문 제목·카테고리를 쓴다", () => {
    const entries = breakingFeedEntriesFromStackItems(
      [stack({ id: "s1", title: "한국어 제목", titleEn: "English title", source: "ukmto" })],
      { lang: "en" },
    );
    expect(entries[0]!.title).toBe("English title");
    expect(breakingFeedCategoryLabel(entries[0]!.kind, "en")).toBe("Shipping");
  });

  it("합칠 때 먼저 온 목록을 남기고 최신순으로 정렬한다", () => {
    const merged = mergeBreakingFeedEntries(
      breakingFeedEntriesFromPayload(payload({ verified: [news({ id: "a", pubDate: iso(10) })] }), { lang: "ko", now: NOW }),
      breakingFeedEntriesFromStackItems([stack({ id: "a", at: NOW }), stack({ id: "b", at: NOW - 30_000 })], { lang: "ko" }),
    );
    expect(merged.map((e) => e.id)).toEqual(["b", "a"]);
    expect(merged.find((e) => e.id === "a")!.kind).toBe("verified");
  });
});

describe("속보 피드 한국어 번역", () => {
  it("뉴스 스트림 항목은 localizeSummary로 부연 설명(요약)을 번역한다 — 없으면 bodyKo·원문 순", () => {
    const entries = breakingFeedEntriesFromPayload(
      payload({ hero: hero({ id: "hero-1", summary: "Tanker traffic halted." }) }),
      {
        lang: "ko",
        now: NOW,
        localize: () => "호르무즈 해협 봉쇄",
        localizeSummary: (item) => (item.summary ? `번역: ${item.summary}` : undefined),
      },
    );
    expect(entries[0]!.title).toBe("호르무즈 해협 봉쇄");
    expect(entries[0]!.summary).toBe("번역: Tanker traffic halted.");
    // 번역 콜백이 없으면 기존처럼 bodyKo·원문 순
    const fallback = breakingFeedEntriesFromPayload(
      payload({ verified: [news({ id: "v1", summary: "Tanker traffic halted." })] }),
      { lang: "ko", now: NOW },
    );
    expect(fallback[0]!.summary).toBe("Tanker traffic halted.");
  });

  it("우측에서 내려온 기사(StackItem)의 영문 제목·요약을 번역 항목으로 모은다 — 스트림 id는 건너뛴다", () => {
    const entries = breakingFeedEntriesFromStackItems(
      [
        stack({ id: "s1", source: "liveua", title: "Explosions in Kharkiv", detail: "Blasts reported in the city." }),
        stack({ id: "dup", title: "same id as stream" }),
      ],
      { lang: "ko" },
    );
    expect(breakingFeedTranslationEntries(entries, new Set(["dup"]))).toEqual([
      { key: "t:s1", text: "Explosions in Kharkiv" },
      { key: "s:s1", text: "Blasts reported in the city." },
    ]);
  });

  it("번역 맵이 비어 있으면 원문을 그대로 두고, 번역이 오면 제목·요약을 바꾼다", () => {
    const base = breakingFeedEntriesFromStackItems(
      [stack({ id: "s1", source: "liveua", title: "Explosions in Kharkiv", detail: "Blasts reported in the city." })],
      { lang: "ko" },
    );
    const pending = localizeBreakingFeedEntries(base, "ko", () => ({}));
    expect(pending[0]!.title).toBe("Explosions in Kharkiv");
    expect(pending[0]!.summary).toBe("Blasts reported in the city.");
    const done = localizeBreakingFeedEntries(base, "ko", () => ({
      title: "하르키우에서 폭발",
      summary: "시내 여러 곳에서 폭발이 보고됐다.",
    }));
    expect(done[0]!.title).toBe("하르키우에서 폭발");
    expect(done[0]!.summary).toBe("시내 여러 곳에서 폭발이 보고됐다.");
    // 영문 모드는 원문 그대로
    expect(localizeBreakingFeedEntries(base, "en", () => ({ title: "x" }))[0]!.title).toBe("Explosions in Kharkiv");
  });
});

describe("접힌 바 정지 1줄 헤드라인", () => {
  it("우선순위가 높은 속보를 세우고, 같으면 최신을 고른다", () => {
    const entries = mergeBreakingFeedEntries(
      breakingFeedEntriesFromPayload(
        payload({
          verified: [news({ id: "v-new", pubDate: iso(1) }), news({ id: "v-old", pubDate: iso(50) })],
        }),
        { lang: "ko", now: NOW },
      ),
    );
    expect(pickBreakingHeadline(entries)!.id).toBe("v-new");
    const withHero = mergeBreakingFeedEntries(
      entries,
      breakingFeedEntriesFromPayload(payload({ hero: hero({ id: "hero-x", pubDate: iso(30) }) }), { lang: "ko", now: NOW }),
    );
    expect(pickBreakingHeadline(withHero)!.id).toBe("hero-x");
    expect(pickBreakingHeadline([])).toBeNull();
  });

  it("시각은 HH:MM, 경과 시간은 한국어/영문으로 적는다", () => {
    expect(formatFeedClock(Date.parse("2026-12-21T09:05:00Z"))).toBe("18:05");
    expect(formatFeedAge(NOW - 20_000, NOW, "ko")).toBe("방금");
    expect(formatFeedAge(NOW - 5 * 60_000, NOW, "ko")).toBe("5분 전");
    expect(formatFeedAge(NOW - 5 * 60_000, NOW, "en")).toBe("5m ago");
    expect(formatFeedAge(NOW - 26 * 3_600_000, NOW, "ko")).toBe("1일 전");
  });
});
