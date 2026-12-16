import { describe, expect, it } from "vitest";
import type { AnnouncementKind } from "@/lib/announcementCalendar";
import {
  flattenNewsStreamPayload,
  formatNewsTimestamp,
  selectMacroNews,
} from "@/lib/macroNews";
import type { NewsStreamItem } from "@/lib/news/types";

function news(over: Partial<NewsStreamItem> & { id: string; title: string }): NewsStreamItem {
  return {
    link: `https://example.com/${over.id}`,
    source: "Reuters",
    pubDate: "2026-12-16T03:00:00Z",
    theater: "global",
    trustTier: 1,
    ...over,
  };
}

const pool: NewsStreamItem[] = [
  news({ id: "fed-1", title: "Fed officials signal a pause in January", pubDate: "2026-12-16T05:00:00Z" }),
  news({ id: "boj-1", title: "Bank of Japan expected to raise rates", pubDate: "2026-12-16T04:00:00Z" }),
  news({ id: "hormuz", title: "Tankers rerouted near Hormuz", pubDate: "2026-12-16T06:00:00Z" }),
  news({ id: "inflation-ko", title: "US CPI", titleKo: "미국 물가 둔화", pubDate: "2026-12-16T02:00:00Z" }),
  news({ id: "fed-2", title: "Powell press conference preview", pubDate: "2026-12-15T22:00:00Z" }),
  news({ id: "fed-dupe", title: "Fed officials signal a pause in January", pubDate: "2026-12-16T05:00:00Z" }),
];

describe("selectMacroNews · 일정 종류에 맞는 소식만 고른다", () => {
  it("FOMC는 연준 기사만 최신순으로 고르고, 호르무즈 기사와 CPI 기사는 뺀다", () => {
    const picked = selectMacroNews({ kind: "fomc" }, pool, 3);
    expect(picked.map((n) => n.id)).toEqual(["fed-1", "fed-dupe", "fed-2"]);
  });

  it("BOJ는 일본은행 기사만, CPI는 한국어 제목의 물가 기사도 잡는다", () => {
    expect(selectMacroNews({ kind: "boj" }, pool).map((n) => n.id)).toEqual(["boj-1"]);
    expect(selectMacroNews({ kind: "cpi" }, pool).map((n) => n.id)).toEqual(["inflation-ko"]);
  });

  it("맞는 기사가 없으면 빈 배열 — 지어내지 않는다", () => {
    const empty: AnnouncementKind[] = ["pce", "ecb", "nfp", "opec"];
    for (const kind of empty) {
      expect(selectMacroNews({ kind }, pool)).toEqual([]);
    }
    expect(selectMacroNews({ kind: "fomc" }, [])).toEqual([]);
  });

  it("같은 id는 한 번만, limit을 넘지 않는다", () => {
    const sameId = [news({ id: "a", title: "Fed decision" }), news({ id: "a", title: "Fed decision" })];
    expect(selectMacroNews({ kind: "fomc" }, sameId, 3)).toHaveLength(1);
    expect(selectMacroNews({ kind: "fomc" }, pool, 1)).toHaveLength(1);
  });

  it("OPEC·ECB·NFP·PCE도 각자 말이 맞는 기사만 잡는다", () => {
    const more: NewsStreamItem[] = [
      news({ id: "opec", title: "OPEC+ weighs output cut" }),
      news({ id: "ecb", title: "ECB holds rates steady" }),
      news({ id: "nfp", title: "US nonfarm payrolls beat forecasts" }),
      news({ id: "pce", title: "Core PCE inflation eases" }),
    ];
    expect(selectMacroNews({ kind: "opec" }, more).map((n) => n.id)).toEqual(["opec"]);
    expect(selectMacroNews({ kind: "ecb" }, more).map((n) => n.id)).toEqual(["ecb"]);
    expect(selectMacroNews({ kind: "nfp" }, more).map((n) => n.id)).toEqual(["nfp"]);
    expect(selectMacroNews({ kind: "pce" }, more).map((n) => n.id)).toEqual(["pce"]);
  });
});

describe("소식 창 응답 정리", () => {
  it("hero·flashHeroes·verified·stateMedia를 차례대로 한 줄로 편다", () => {
    const hero = news({ id: "h", title: "Hero" });
    const flash = news({ id: "f", title: "Flash" });
    const verified = news({ id: "v", title: "Verified" });
    const stateMedia = news({ id: "s", title: "State" });
    const flat = flattenNewsStreamPayload({ hero, flashHeroes: [flash], verified: [verified], stateMedia: [stateMedia] });
    expect(flat.map((n) => n.id)).toEqual(["h", "f", "v", "s"]);
    expect(flattenNewsStreamPayload(null)).toEqual([]);
  });

  it("시각 표시는 못 읽는 값이면 빈 문자열이다", () => {
    expect(formatNewsTimestamp("2026-12-16T03:05:00Z", "ko")).toBe("12.16 03:05 UTC");
    expect(formatNewsTimestamp("2026-12-16T03:05:00Z", "en")).toBe("12.16 03:05 UTC");
    expect(formatNewsTimestamp("not-a-date", "ko")).toBe("");
    expect(formatNewsTimestamp(null, "ko")).toBe("");
  });
});
