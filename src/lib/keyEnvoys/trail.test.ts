import { describe, expect, it } from "vitest";
import { KEY_ENVOYS, keyEnvoyById } from "@/data/keyEnvoys";
import { docsToFeedItems, newsToFeedItems } from "@/lib/leadership/feed";
import type { LeadershipFeedItem } from "@/lib/leadership/types";
import type { NewsStreamPayload } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import {
  ENVOY_TRAIL_EMPTY_LABEL,
  buildEnvoyTrails,
  envoyDateLabel,
  envoyTrailFromItems,
  matchEnvoyText,
  termInEnvoyText,
} from "./trail";

/**
 * 특사 이름 매칭과 최근 보도 묶음 검사.
 *
 * 새 수집기 없이 이미 받는 속보·공식문서의 제목에서 영·한 이름과 별칭을 결정론적으로 찾는다.
 * 매칭이 없으면 빈 목록이어야 하고, 빈 상태 문구는 "최근 수신된 공개 보도 없음"이어야 한다.
 */

const witkoff = keyEnvoyById("witkoff")!;
const kushner = keyEnvoyById("kushner")!;
const umerov = keyEnvoyById("umerov")!;

function newsRow(over: {
  id: string;
  title: string;
  titleKo?: string;
  link: string;
  source: string;
  pubDate: string;
}): NewsStreamPayload {
  return {
    fetchedAt: "2026-12-22T00:00:00Z",
    hero: null,
    verified: [
      {
        id: over.id,
        title: over.title,
        ...(over.titleKo ? { titleKo: over.titleKo } : {}),
        link: over.link,
        source: over.source,
        pubDate: over.pubDate,
        theater: "russia-ukraine",
        trustTier: 1,
      },
    ],
    stateMedia: [],
    stats: { total: 1, tier1: 1, tier2: 0, tier3: 0, theaters: {} as never },
  } as unknown as NewsStreamPayload;
}

function docRow(over: { id: string; title: string; titleEn?: string; titleKo?: string; url: string; publishedAt: string }): PolledDoc {
  return {
    id: over.id,
    issuerId: "us",
    kind: "statement",
    weight: "normal",
    title: over.title,
    ...(over.titleEn ? { titleEn: over.titleEn } : {}),
    ...(over.titleKo ? { titleKo: over.titleKo } : {}),
    url: over.url,
    publishedAt: over.publishedAt,
    summary: "",
    tags: "",
    feed: "",
    agency: "U.S. Department of State",
  };
}

describe("별칭 매칭", () => {
  it("영어·한글 이름을 대소문자와 표기 변형까지 찾는다", () => {
    expect(matchEnvoyText("Witkoff and Kushner land in Belarus", witkoff)).toBe(true);
    expect(matchEnvoyText("위트코프·쿠슈너, 벨라루스 접경 도착", kushner)).toBe(true);
    expect(matchEnvoyText("Rustem Umierov leads Ukraine's delegation", umerov)).toBe(true);
    expect(matchEnvoyText("우메로우 대외정보국장, 3자 회담 이끌어", umerov)).toBe(true);
  });

  it("영어 낱말은 단어 경계를 본다", () => {
    expect(termInEnvoyText("the witkoffson report", "Witkoff")).toBe(false);
    expect(termInEnvoyText("fidant agreement", "Fidan")).toBe(false);
    expect(termInEnvoyText("witkoff's trip", "Witkoff")).toBe(true);
  });

  it("한글 두 글자 별칭은 다른 낱말 꼬리에서 걸리지 않는다", () => {
    expect(termInEnvoyText("선피단", "피단")).toBe(false);
    expect(termInEnvoyText("하칸 피단 외교장관", "피단")).toBe(true);
    expect(termInEnvoyText("피단 장관", "피단")).toBe(true);
  });

  it("관계없는 글은 걸리지 않는다", () => {
    expect(matchEnvoyText("Ukraine and Russia exchange prisoners in Belarus", witkoff)).toBe(false);
    expect(matchEnvoyText("", witkoff)).toBe(false);
  });
});

describe("최근 보도 묶음", () => {
  const items: LeadershipFeedItem[] = [
    ...newsToFeedItems(
      newsRow({
        id: "n-old",
        title: "Kushner briefs senators on Russia-Ukraine talks",
        titleKo: "쿠슈너, 상원에 우크라이나 협상 보고",
        link: "https://news.example/a",
        source: "AP News",
        pubDate: "2026-12-02T10:00:00Z",
      }),
      "ko",
    ),
    ...newsToFeedItems(
      newsRow({
        id: "n-new",
        title: "Witkoff and Kushner attend prisoner swap on Belarus border",
        titleKo: "벨라루스 접경 포로 교환 현장에 미 특사 파견",
        link: "https://news.example/b",
        source: "BBC News",
        pubDate: "2026-12-16T11:30:00Z",
      }),
      "ko",
    ),
    // 번역 제목에 이름이 없어도 원문 제목(originalTitle)의 이름을 본다
    ...newsToFeedItems(
      newsRow({
        id: "n-orig",
        title: "Ukraine delegation meets Witkoff and U.S. envoys",
        titleKo: "우크라이나 대표단, 미측과 접촉",
        link: "https://news.example/c",
        source: "Kyiv Independent",
        pubDate: "2026-12-15T08:00:00Z",
      }),
      "ko",
    ),
    ...docsToFeedItems(
      [
        docRow({
          id: "d-1",
          title: "우크라이나 평화 협상 공동성명",
          titleEn: "Joint statement on Ukraine peace talks",
          titleKo: "우크라이나 평화 협상 공동성명",
          url: "https://docs.example/1",
          publishedAt: "2026-12-09T12:00:00Z",
        }),
      ],
      "ko",
    ),
  ];

  it("제목에 이름이 나온 기록만 최신순으로 모은다", () => {
    const rows = envoyTrailFromItems(witkoff, items);
    expect(rows.map((row) => row.url)).toEqual(["https://news.example/b", "https://news.example/c"]);
    expect(rows[0]!.source).toBe("BBC News");
    expect(rows[0]!.kind).toBe("news");
  });

  it("같은 원문 주소는 한 번만 싣고 상한을 지킨다", () => {
    const dup = [
      ...items,
      { id: "dup", kind: "news" as const, title: "Kushner again", originalTitle: "Kushner again", url: "https://news.example/a", source: "AP News", at: "2026-12-01T00:00:00Z" },
    ];
    const rows = envoyTrailFromItems(kushner, dup);
    expect(rows.map((row) => row.url)).toEqual(["https://news.example/b", "https://news.example/a"]);
    const limited = envoyTrailFromItems(kushner, dup, 1);
    expect(limited).toHaveLength(1);
  });

  it("원문 링크가 없는 항목은 넣지 않는다", () => {
    const noUrl: LeadershipFeedItem[] = [
      { id: "x", kind: "news", title: "Witkoff visits Kyiv", originalTitle: "Witkoff visits Kyiv", url: "", source: "Wire", at: "2026-12-20T00:00:00Z" },
      { id: "y", kind: "news", title: "Witkoff visits Kyiv", originalTitle: "Witkoff visits Kyiv", url: "javascript:alert(1)", source: "Wire", at: "2026-12-20T00:00:00Z" },
    ];
    expect(envoyTrailFromItems(witkoff, noUrl)).toEqual([]);
  });

  it("공식문서 제목(번역·원문)도 맞춘다", () => {
    const docs = docsToFeedItems(
      [
        docRow({
          id: "d-2",
          title: "Україна: спільна заява",
          titleEn: "Joint statement after talks with Rustem Umerov",
          titleKo: "공동성명",
          url: "https://docs.example/2",
          publishedAt: "2026-12-10T09:00:00Z",
        }),
      ],
      "ko",
    );
    const rows = envoyTrailFromItems(umerov, docs);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.kind).toBe("doc");
    expect(rows[0]!.title).toBe("공동성명");
  });

  it("매칭이 0건이면 지어내지 않고 빈 목록을 돌려준다", () => {
    const rows = envoyTrailFromItems(witkoff, []);
    expect(rows).toEqual([]);
    expect(ENVOY_TRAIL_EMPTY_LABEL.ko).toBe("최근 수신된 공개 보도 없음");
    expect(ENVOY_TRAIL_EMPTY_LABEL.en).toBe("No recent public reporting received");
  });

  it("모든 특사의 목록을 만들고, 글에 없는 사람은 빈 배열로 둔다", () => {
    const trails = buildEnvoyTrails(KEY_ENVOYS, items);
    expect(Object.keys(trails).sort()).toEqual(KEY_ENVOYS.map((envoy) => envoy.id).sort());
    expect(trails.witkoff).toHaveLength(2);
    expect(trails.fidan).toEqual([]);
  });

  it("날짜 표기는 한국어·영어 모두 같은 날짜를 가리킨다", () => {
    expect(envoyDateLabel("2026-12-16T11:30:00Z", "ko")).toBe("2026. 12. 16.");
    expect(envoyDateLabel("2026-12-16T11:30:00Z", "en")).toBe("16 Dec 2026");
    expect(envoyDateLabel("not-a-date", "ko")).toBe("not-a-date");
  });
});
