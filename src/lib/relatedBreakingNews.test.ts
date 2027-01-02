import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  RELATED_NEWS_WINDOW_MS,
  anchorFromStackItem,
  candidateFromNewsStream,
  rankRelatedBreakingNews,
  relatedBreakingNewsFromStream,
  relatedNewsReason,
  tokenizeNewsText,
  type RelatedNewsCandidate,
} from "@/lib/relatedBreakingNews";
import type { NewsStreamItem } from "@/lib/news/types";
import type { StackItem } from "@/lib/incidentStack/build";

const HOUR = 3_600_000;
const AT = Date.parse("2027-01-02T09:00:00Z");

function cand(over: Partial<RelatedNewsCandidate> & { id: string }): RelatedNewsCandidate {
  return {
    title: "Missile attack reported",
    publisher: "Wire",
    url: `https://example.com/${over.id}`,
    at: AT,
    ...over,
  };
}

describe("relatedBreakingNews — 규칙 기반 관련 속보 매처", () => {
  it("같은 고유 낱말(지명·시설)이 겹치는 기사만 관련으로 고른다", () => {
    const anchor = {
      id: "a",
      title: "Missile strikes Al Udeid air base in Qatar",
      detail: "A barrage hit the base overnight.",
      at: AT,
    };
    const pool: NewsStreamItem[] = [
      {
        id: "n1",
        title: "Al Udeid air base hit by missile barrage",
        titleKo: "알우데이드 공군기지 미사일 피격",
        link: "https://example.com/n1",
        source: "Reuters",
        pubDate: new Date(AT + 30 * 60_000).toUTCString(),
        theater: "middle-east",
        trustTier: 1,
      },
      {
        id: "n2",
        title: "Missile attack kills 12 in another region",
        link: "https://example.com/n2",
        source: "AP",
        pubDate: new Date(AT + 20 * 60_000).toUTCString(),
        theater: "africa",
        trustTier: 1,
      },
    ];
    const hits = relatedBreakingNewsFromStream(anchor, pool);
    expect(hits.map((h) => h.item.id)).toEqual(["n1"]);
    expect(hits[0]!.sharedTokens.join(" ")).toMatch(/al|udeid|base/);
  });

  it("«미사일·공격» 같은 흔한 주제 낱말만 겹치면 관련으로 치지 않는다", () => {
    const anchor = { title: "Missile attack reported near port", at: AT };
    const pool: NewsStreamItem[] = [
      {
        id: "generic",
        title: "Missile attack reported in distant city",
        link: "https://example.com/g",
        source: "Wire",
        pubDate: new Date(AT + HOUR).toUTCString(),
        theater: "global",
        trustTier: 2,
      },
    ];
    expect(relatedBreakingNewsFromStream(anchor, pool)).toEqual([]);
  });

  it("한국어 제목은 조사를 떼고 같은 낱말을 맞춘다", () => {
    expect(tokenizeNewsText("이란이 호르무즈의 유조선을 공격")).toEqual(
      expect.arrayContaining(["이란", "호르무즈", "유조선"]),
    );
    const anchor = { title: "이란, 호르무즈 해협 유조선 통항 봉쇄", at: AT };
    const pool: NewsStreamItem[] = [
      {
        id: "ko1",
        title: "Iran closes Hormuz shipping lane",
        titleKo: "이란이 호르무즈 해협 유조선 통항을 막았다",
        link: "https://example.com/ko1",
        source: "연합뉴스",
        pubDate: new Date(AT + 10 * 60_000).toUTCString(),
        theater: "middle-east",
        trustTier: 2,
      },
    ];
    expect(relatedBreakingNewsFromStream(anchor, pool)[0]?.item.id).toBe("ko1");
  });

  it("좌표가 둘 다 있으면 하버사인 거리로 가까운 신호를 관련으로 본다", () => {
    const anchor = { title: "Alpha site incident", lat: 35.0, lng: 51.0, at: AT };
    const near = cand({ id: "near", title: "Bravo activity", lat: 35.05, lng: 51.05, at: AT + 30 * 60_000 });
    const far = cand({ id: "far", title: "Charlie activity", lat: 40.0, lng: 60.0, at: AT + 30 * 60_000 });
    const hits = rankRelatedBreakingNews(anchor, [near, far]);
    expect(hits.map((h) => h.item.id)).toEqual(["near"]);
    expect(hits[0]!.distanceKm).toBeLessThan(60);
    expect(hits[0]!.basis).toBe("geo");
  });

  it("낱말이 겹칠 때는 가까운 곳이 점수도 높고 근거에 거리가 붙는다", () => {
    const anchor = { title: "Natanz enrichment site hit", lat: 33.72, lng: 51.73, at: AT };
    const close = cand({ id: "close", title: "Natanz site strike confirmed", lat: 33.75, lng: 51.75, at: AT + HOUR });
    const distant = cand({ id: "distant", title: "Natanz site statement issued", lat: 50.0, lng: 30.0, at: AT + HOUR });
    const hits = rankRelatedBreakingNews(anchor, [distant, close]);
    expect(hits.map((h) => h.item.id)).toEqual(["close", "distant"]);
    expect(hits[0]!.basis).toBe("token+geo");
    expect(relatedNewsReason(hits[0]!, false)).toContain("같은 낱말");
    expect(relatedNewsReason(hits[0]!, false)).toContain("인근");
  });

  it("점수가 비슷하면 기준 시각에 더 가까운 기사를 앞에 둔다(최신 우선)", () => {
    const anchor = { title: "Kerch bridge strike reported", at: AT };
    const older = cand({ id: "older", title: "Kerch bridge strike update", at: AT - 30 * HOUR });
    const newer = cand({ id: "newer", title: "Kerch bridge strike update", at: AT + 20 * 60_000 });
    const hits = rankRelatedBreakingNews(anchor, [older, newer]);
    expect(hits.map((h) => h.item.id)).toEqual(["newer", "older"]);
  });

  it("창 밖의 오래된 기사와 자기 자신(같은 id·주소)은 뺀다", () => {
    const anchor = { id: "self", url: "https://www.example.com/self/", title: "Kerch bridge strike", at: AT };
    const pool: NewsStreamItem[] = [
      {
        id: "self",
        title: "Kerch bridge strike",
        link: "https://example.com/self",
        source: "Wire",
        pubDate: new Date(AT).toUTCString(),
        theater: "global",
        trustTier: 1,
      },
      {
        id: "old",
        title: "Kerch bridge strike aftermath",
        link: "https://example.com/old",
        source: "Wire",
        pubDate: new Date(AT - RELATED_NEWS_WINDOW_MS - HOUR).toUTCString(),
        theater: "global",
        trustTier: 1,
      },
    ];
    expect(relatedBreakingNewsFromStream(anchor, pool)).toEqual([]);
  });

  it("맞는 기사가 없거나 후보가 비면 빈 배열 — 화면은 «관련 속보 없음»을 그대로 보여 준다", () => {
    expect(rankRelatedBreakingNews({ title: "Something happened", at: AT }, [])).toEqual([]);
    expect(
      rankRelatedBreakingNews(
        { title: "Something happened", at: AT },
        [cand({ id: "x", title: "Completely separate market story", at: AT + HOUR })],
      ),
    ).toEqual([]);
  });

  it("같은 규칙이 어느 지역에도 똑같이 적용된다 — 코드에 특정 국가 목록이 없다", () => {
    const src = readFileSync(new URL("./relatedBreakingNews.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/\b(iraq|iran|israel|ukraine|russia|taiwan|korea|hormuz|gaza)\b/i);
    const a = rankRelatedBreakingNews(
      { title: "Reykjavik harbor closure reported", at: AT },
      [cand({ id: "1", title: "Reykjavik harbor closure disrupts shipping", at: AT })],
    );
    const b = rankRelatedBreakingNews(
      { title: "Nairobi rail depot fire reported", at: AT },
      [cand({ id: "2", title: "Nairobi rail depot fire under investigation", at: AT })],
    );
    expect(a.length).toBe(1);
    expect(b.length).toBe(1);
  });

  it("StackItem 기준 사건을 그대로 매처에 넣을 수 있다", () => {
    const item: StackItem = {
      id: "stack-1",
      source: "rss",
      at: AT,
      title: "알우데이드 공군기지 피격",
      titleEn: "Al Udeid air base struck",
      place: "Al Udeid",
      lat: 25.1173,
      lng: 51.315,
      sea: null,
      url: "https://example.com/stack-1",
    };
    const anchor = anchorFromStackItem(item);
    expect(anchor.title).toBe("Al Udeid air base struck");
    const hit = rankRelatedBreakingNews(anchor, [
      candidateFromNewsStream({
        id: "c1",
        title: "Al Udeid base struck overnight",
        link: "https://example.com/c1",
        source: "Reuters",
        pubDate: new Date(AT + HOUR).toUTCString(),
        theater: "middle-east",
        trustTier: 1,
      })!,
    ]);
    expect(hit[0]?.item.id).toBe("c1");
  });
});
