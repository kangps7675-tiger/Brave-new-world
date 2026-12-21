import { describe, expect, it } from "vitest";
import type { OfficialDocMeta } from "@/data/officialDocs";
import { MAX_ARTICLES, articlesForFlash, docsForFlash } from "@/lib/officialDocs/match";
import type { NewsStreamItem } from "@/lib/news/types";
import { sameEventText } from "@/lib/news/eventScenarios";

const doc = (
  id: string,
  tags: string[],
  at = "2026-11-01",
  title = id,
): OfficialDocMeta => ({
  id, issuerIds: ["us"], kind: "factsheet", weight: "unilateral", title, publishedAt: at,
  sourceUrl: "https://x.gov/" + id, fetchedAt: "2026-11-12", sha256: "a".repeat(64), language: "en", relatedTags: tags, terms: "t",
});

describe("속보에 붙는 근거 문서", () => {
  const AT = Date.parse("2026-11-12T00:00:00Z");
  it("희귀 지명과 핵심어가 함께 겹칠 때 붙고, 나라 이름만으로는 안 붙는다", () => {
    const docs = [
      doc("a", ["hormuz"], "2026-11-05", "Statement on attacks on tankers near the Strait of Hormuz"),
      doc("b", ["gaza"], "2026-11-05", "Statement on strikes in Gaza"),
    ];
    expect(docsForFlash("Tanker attacked near the Strait of Hormuz", docs, AT).map((d) => d.id)).toEqual(["a"]);
    expect(docsForFlash("United States announces new sanctions", docs, AT)).toEqual([]);
  });

  it("지명 태그만 겹치고 본문 핵심어가 모자라면 붙지 않는다", () => {
    const onlyTag = doc("only-tag", ["hormuz"], "2026-11-05", "Press release on upcoming travel");
    expect(docsForFlash("Tanker attacked near the Strait of Hormuz", [onlyTag], AT)).toEqual([]);
    // 범용 낱말만 겹치는 문서도 붙지 않는다
    const generic = doc("generic", ["hormuz"], "2026-11-05", "Report on international security and military policy");
    expect(docsForFlash("Military report on global security and defense policy near Hormuz", [generic], AT)).toEqual([]);
  });

  it("지역이 다른 전선을 가리키는 문서는 낱말이 겹쳐도 붙지 않는다", () => {
    const odesa = doc("odesa", ["hormuz"], "2026-11-05", "Missile strike damaged tanker insurance market at Odesa port");
    const flash = "Missile strike damaged tanker insurance market near the Strait of Hormuz";
    expect(docsForFlash(flash, [odesa], AT)).toEqual([]);
    const gulf = doc("gulf", ["hormuz"], "2026-11-05", "Missile strike damaged tanker insurance market near the Strait of Hormuz");
    expect(docsForFlash(flash, [gulf], AT).map((d) => d.id)).toEqual(["gulf"]);
  });

  it("사건 시각 앞뒤 30일 밖의 문서는 조약·관보가 아니면 붙지 않는다", () => {
    const title = "Statement on attacks on tankers near the Strait of Hormuz";
    const old = doc("old", ["hormuz"], "2019-05-01", title);
    expect(docsForFlash("Tanker attacked near the Strait of Hormuz", [old], AT)).toEqual([]);
    const stale = doc("stale", ["hormuz"], "2026-09-01", title);
    expect(docsForFlash("Tanker attacked near the Strait of Hormuz", [stale], AT)).toEqual([]);
    // 조약은 몇 해 전 것이어도 오늘 사건의 배경 규범으로 붙는다
    const treaty: OfficialDocMeta = {
      ...doc(
        "treaty",
        ["hormuz"],
        "1982-12-10",
        "Convention on transit passage through the Strait of Hormuz for merchant ships and tankers",
      ),
      kind: "treaty",
    };
    const flash =
      "Iran threatens to shut the Strait of Hormuz to international shipping, warning that tanker traffic could halt";
    expect(docsForFlash(flash, [treaty], AT).map((d) => d.id)).toEqual(["treaty"]);
  });

  it("keywords 구절이 글에 있으면 붙는다", () => {
    const d = { ...doc("start", []), keywords: ["new start"] };
    expect(docsForFlash("Russia and the New START treaty: what next", [d], AT).map((x) => x.id)).toEqual(["start"]);
    expect(docsForFlash("Unrelated story", [d], AT)).toEqual([]);
  });

  it("둘 이상이 낸 문서는 낸 당사자가 모두 글에 나올 때만 붙는다", () => {
    const joint = { ...doc("joint", []), issuerIds: ["us", "ru"] };
    expect(docsForFlash("Russia and the United States trade accusations", [joint], AT).map((x) => x.id)).toEqual(["joint"]);
    expect(docsForFlash("Russia strikes Kharkiv", [joint], AT)).toEqual([]);
  });

  it("한국어 단신도 한-영 브릿지로 같은 사안의 문서가 붙고, 다른 전선 문서는 막힌다", () => {
    const hormuz = doc("h", ["hormuz"], "2026-11-05", "Statement on the seizure of a tanker in the Strait of Hormuz");
    const odesa = doc("o", ["hormuz"], "2026-11-05", "Missile strike damaged tanker insurance market at Odesa port");
    // 원문 영어가 없는 한국어 단신
    const flash = "이란, 호르무즈 해협 인근에서 유조선 나포";
    expect(docsForFlash(flash, [hormuz], AT).map((d) => d.id)).toEqual(["h"]);
    // 한국어 글에 이란·호르무즈가 읽혀도 우크라이나 전선 문서는 붙지 않는다
    expect(docsForFlash(flash, [odesa], AT)).toEqual([]);
    // 한국어 글에 맞는 핵심어가 없으면 빈 자리로 남는다
    expect(docsForFlash("제주 시내 버스 노선이 새로 바뀌었다", [hormuz], AT)).toEqual([]);
  });

  it("최신 문서부터 최대 3건", () => {
    const docs = [1, 2, 3, 4].map((n) =>
      doc(`d${n}`, ["gaza"], `2026-11-0${n}`, `Statement on strikes in Gaza and tanker traffic ${n}`),
    );
    expect(docsForFlash("Strike in Gaza", docs, AT).map((d) => d.id)).toEqual(["d4", "d3", "d2"]);
  });
});

describe("속보에 붙는 관련 기사", () => {
  const now = Date.parse("2026-11-12T00:00:00Z");
  const row = (title: string, link: string, hoursAgo: number, trustTier: 1 | 2 | 3): NewsStreamItem =>
    ({ title, link, pubDate: new Date(now - hoursAgo * 3_600_000).toISOString(), source: "S", publisher: "Outlet", trustTier }) as NewsStreamItem;

  it("같은 사건·72시간 안만, 일반 매체를 먼저, 자기 주소는 뺀다", () => {
    const pool = [
      row("Iran says it seized a ship in the Strait of Hormuz", "https://a.com/1", 2, 3),
      row("Hormuz ship seizure condemned by allies", "https://b.com/2", 3, 1),
      row("Hormuz tanker story from last month", "https://c.com/3", 24 * 30, 1),
      row("Unrelated football news", "https://d.com/4", 1, 1),
      row("Hormuz own report", "https://own.com/5", 1, 1),
    ];
    const out = articlesForFlash("Tanker seized in Hormuz", now, pool, "https://own.com/5");
    expect(out.map((r) => r.url)).toEqual(["https://b.com/2", "https://a.com/1"]);
    expect(out[1].tier).toBe(3);
    expect(out[0].label).toBeNull();
  });
});

describe("속보에 붙는 관련 기사 — 넓힌 상한", () => {
  const now = Date.parse("2026-11-12T00:00:00Z");
  it("같은 사건 기사는 최대 12건까지 모은다(판정과 화면이 같은 목록을 쓴다)", () => {
    const pool = Array.from({ length: 20 }, (_, i) => ({
      title: `Hormuz tanker seizure report ${i}`,
      link: `https://a.com/${i}`,
      pubDate: new Date(now - (i + 1) * 600_000).toISOString(),
      source: "S",
      publisher: `Outlet ${i}`,
      trustTier: 1 as const,
    })) as NewsStreamItem[];
    const out = articlesForFlash("Tanker seized in Hormuz", now, pool);
    expect(out).toHaveLength(MAX_ARTICLES);
    expect(MAX_ARTICLES).toBe(12);
  });
});


describe("articlesForFlash — 뉴스풀 색인이 기존 선형 순회와 같은 기사를 고른다", () => {
  const now = Date.parse("2026-11-12T00:00:00Z");
  const row = (
    title: string,
    link: string,
    hoursAgo: number,
    trustTier: 1 | 2 | 3 = 1,
    source = "S",
    publisher?: string,
  ): NewsStreamItem =>
    ({
      id: link,
      title,
      link,
      pubDate: new Date(now - hoursAgo * 3_600_000).toISOString(),
      source,
      publisher,
      trustTier,
      summary: `summary ${title}`,
    }) as NewsStreamItem;

  const pool: NewsStreamItem[] = [
    row("Iran says it seized a ship in the Strait of Hormuz", "https://a.com/1", 2, 3, "IRNA"),
    row("Hormuz ship seizure condemned by allies", "https://b.com/2", 3, 1, "Reuters"),
    row("Hormuz ship seizure condemned by allies", "https://b.com/2", 3, 1, "Reuters"), // 중복 링크
    row("Russia and Ukraine trade strikes near Kharkiv", "https://c.com/3", 5, 2, "AP"),
    row("Drone strike reported in Kharkiv", "https://d.com/4", 1, 1, "AFP"),
    row("Unrelated football news", "https://e.com/5", 1, 1),
    row("Hormuz report from last month", "https://f.com/6", 24 * 30, 1),
    row("Hormuz own report", "https://own.com/7", 1, 1),
    row("Bad link", "ftp://g.com/8", 1, 1),
    row("", "https://h.com/9", 1, 1),
    row("Strait of Hormuz tanker attacked", "https://i.com/10", 10, 2, "BBC"),
    row("Gaza strike kills several", "https://j.com/11", 4, 1, "Al Jazeera"),
    row("Gaza ceasefire talks resume", "https://k.com/12", 6, 3, "Xinhua"),
  ];

  function naiveArticles(text: string, at: number, poolArg: readonly NewsStreamItem[], ownUrl?: string) {
    const seen = new Set<string>();
    const out: Array<{ title: string; url: string; source: string; at: number; tier: number; label: string | null; labelEn?: string | null; summary?: string }> = [];
    for (const item of poolArg) {
      if (!item.title?.trim() || !/^https?:\/\//i.test(item.link) || item.link === ownUrl || seen.has(item.link)) continue;
      const rowAt = Date.parse(item.pubDate);
      if (!Number.isFinite(rowAt) || Math.abs(rowAt - at) > 72 * 3_600_000) continue;
      if (!sameEventText(text, item.title)) continue;
      seen.add(item.link);
      // 화면에 쓰는 필드만 비교한다(describeMedia 라벨 포함)
      out.push({
        title: item.title.trim(),
        url: item.link,
        source: (item.publisher || item.source).trim(),
        at: rowAt,
        tier: item.trustTier,
        label: null,
        summary: item.summary,
      });
    }
    return out.sort((a, b) => a.tier - b.tier || b.at - a.at).slice(0, MAX_ARTICLES);
  }

  const queries = [
    "Tanker seized in Hormuz",
    "Iran says it seized a ship in the Strait of Hormuz",
    "Drone strike reported in Kharkiv",
    "Russia and Ukraine trade strikes near Kharkiv",
    "Gaza strike kills several",
    "Gaza ceasefire talks resume",
    "Football match result",
    "Iran and Israel trade threats",
  ];

  for (const q of queries) {
    it(`질의 "${q}" 결과가 기존 방식과 같다`, () => {
      const got = articlesForFlash(q, now, pool, "https://own.com/7");
      const naive = naiveArticles(q, now, pool, "https://own.com/7");
      expect(got.map((r) => r.url)).toEqual(naive.map((r) => r.url));
      expect(got.map((r) => ({ title: r.title, source: r.source, at: r.at, tier: r.tier, summary: r.summary })))
        .toEqual(naive.map((r) => ({ title: r.title, source: r.source, at: r.at, tier: r.tier, summary: r.summary })));
    });
  }

  it("한국어 질의도 한-영 브릿지로 같은 사건 영어 기사를 찾는다", () => {
    const pool = [
      row("Iran says it seized a ship in the Strait of Hormuz", "https://a.com/1", 2, 3),
      row("Russia strikes Kharkiv with drones", "https://x.com/9", 2, 1),
      row("Unrelated football news", "https://d.com/4", 1, 1),
    ];
    expect(articlesForFlash("이란, 호르무즈 해협에서 유조선 나포", now, pool).map((r) => r.url)).toEqual(["https://a.com/1"]);
    expect(articlesForFlash("우크라이나 하르키우 미사일 공격", now, pool).map((r) => r.url)).toEqual(["https://x.com/9"]);
    expect(articlesForFlash("제주 시내 버스 노선 변경", now, pool)).toEqual([]);
  });

  it("한국어 기사 제목도 브릿지로 영어 질의와 만난다", () => {
    const pool = [row("이란, 호르무즈 해협에서 유조선 나포", "https://ko.com/1", 2, 1)];
    expect(articlesForFlash("Tanker seized in Hormuz", now, pool).map((r) => r.url)).toEqual(["https://ko.com/1"]);
  });

  it("같은 풀을 여러 번 조회해도 색인 캐시가 결과를 바꾸지 않는다", () => {
    const first = articlesForFlash("Tanker seized in Hormuz", now, pool).map((r) => r.url);
    const second = articlesForFlash("Tanker seized in Hormuz", now, pool).map((r) => r.url);
    expect(second).toEqual(first);
    expect(second).toEqual(articlesForFlash("Tanker seized in Hormuz", now, [...pool]).map((r) => r.url));
  });
});
