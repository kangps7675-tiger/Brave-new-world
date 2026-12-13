import { describe, expect, it } from "vitest";
import type { ExpertVoice, Leader, LeadershipFeedItem } from "./types";
import {
  badgeOf,
  buildExpertMentions,
  buildLeaderIndex,
  buildLeaderMentions,
  groupOfRole,
  leadersInText,
  matchLeaderText,
  rankMoving,
  recentChanges,
} from "./trends";

/** 2026-12-09 09:00 UTC 기준 */
const NOW = Date.parse("2026-12-09T09:00:00Z");

function leader(overrides: Partial<Leader>): Leader {
  return {
    id: "x",
    country: "us",
    nameKo: "시험 인물",
    nameEn: "Test Person",
    titleKo: "시험 직책",
    titleEn: "Test post",
    tier: 2,
    reportsTo: null,
    role: "defense",
    since: "2025-01-01",
    summaryKo: "요약",
    summaryEn: "summary",
    aliases: ["시험 인물", "Test Person"],
    ...overrides,
  };
}

function news(id: string, title: string, at: string, extra: Partial<LeadershipFeedItem> = {}): LeadershipFeedItem {
  return { id, kind: "news", title, url: `https://example.com/${id}`, source: "Example", at, ...extra };
}

describe("이름·직책 매칭", () => {
  const rubio = leader({
    id: "rubio",
    nameEn: "Marco Rubio",
    aliases: ["루비오", "Marco Rubio", "Rubio"],
    postKeywords: ["국무장관", "Secretary of State"],
  });

  it("한국어 별칭을 찾는다", () => {
    expect(matchLeaderText("루비오 장관이 브뤼셀에서 말했다", rubio)).toBe("name");
  });

  it("영어 이름은 단어 경계로 찾는다", () => {
    expect(matchLeaderText("Secretary Marco Rubio arrived", rubio)).toBe("name");
    expect(matchLeaderText("RuBIOS are not people", rubio)).toBeNull();
  });

  it("이름이 없고 직책만 있으면 post로 표시한다", () => {
    expect(matchLeaderText("미국 국무장관이 성명을 냈다", rubio)).toBe("post");
  });

  it("관계없는 기사는 붙지 않는다", () => {
    expect(matchLeaderText("호르무즈 해협 통항량이 줄었다", rubio)).toBeNull();
  });
});

describe("동향 줄 세우기", () => {
  const a = leader({ id: "a", aliases: ["알파", "Alpha"] });
  const b = leader({ id: "b", aliases: ["베타", "Beta"] });
  const items = [
    news("1", "알파 사령관 발언", "2026-12-09T08:00:00Z"),
    news("2", "알파 관련 속보", "2026-12-08T12:00:00Z"),
    news("3", "베타 관련 속보", "2026-12-09T07:00:00Z"),
    news("4", "호르무즈 통항량 기사", "2026-12-09T06:00:00Z"),
  ];

  it("최근 것에 더 높은 점수를 준다", () => {
    const rows = buildLeaderMentions([a, b], items, NOW);
    const alpha = rows.find((r) => r.leaderId === "a")!;
    const beta = rows.find((r) => r.leaderId === "b")!;
    expect(alpha.mentions).toHaveLength(2);
    expect(alpha.newsCount).toBe(2);
    expect(alpha.score).toBeGreaterThan(beta.score);
  });

  it("본문에만 이름이 있으면 카드에 붙이지 않는다", () => {
    const rows = buildLeaderMentions(
      [a],
      [news("5", "다른 사건 제목", "2026-12-09T08:00:00Z", { text: "알파가 회견에서 말했다" })],
      NOW,
    );
    expect(rows[0].mentions).toHaveLength(0);
  });

  it("언급이 없는 사람은 순위에서 뺀다", () => {
    const rows = buildLeaderMentions([a, b], [news("9", "알파", "2026-12-09T08:00:00Z")], NOW);
    expect(rankMoving(rows).map((r) => r.leaderId)).toEqual(["a"]);
  });

  it("갈래는 국방·정보·안보를 군·정보로 묶는다", () => {
    expect(groupOfRole("defense")).toBe("command");
    expect(groupOfRole("intel")).toBe("command");
    expect(groupOfRole("security")).toBe("command");
    expect(groupOfRole("foreign")).toBe("admin");
    expect(groupOfRole("deputy")).toBe("admin");
  });
});

describe("기관 보고서", () => {
  const csis: ExpertVoice = {
    id: "crs",
    nameKo: "CRS",
    nameEn: "CRS",
    orgKo: "미 의회조사국",
    orgEn: "Congressional Research Service",
    keywords: ["CRS"],
    focusKo: "정부 조직",
    focusEn: "Government structure",
  };
  const other: ExpertVoice = { ...csis, id: "other", nameKo: "Jamestown", nameEn: "Jamestown" };

  function report(id: string, sourceId: string, at: string): LeadershipFeedItem {
    return { id, kind: "report", title: `Report ${id}`, url: `https://x/${id}`, source: sourceId, at, sourceId };
  }

  it("낸 기관의 카드에만 묶고, 기사·문서는 넣지 않는다", () => {
    const rows = buildExpertMentions(
      [csis, other],
      [report("1", "crs", "2026-12-09T01:00:00Z"), report("2", "other", "2026-12-08T01:00:00Z"), news("3", "RUSI says", "2026-12-09T01:00:00Z", { source: "RUSI" })],
      NOW,
    );
    expect(rows.find((r) => r.leaderId === "crs")!.mentions).toHaveLength(1);
    expect(rows.find((r) => r.leaderId === "crs")!.reportCount).toBe(1);
    expect(rows.find((r) => r.leaderId === "other")!.mentions).toHaveLength(1);
  });
});

describe("카드 뱃지 — 한 줄에서 이름 찾기", () => {
  const rubio = leader({
    id: "rubio",
    nameEn: "Marco Rubio",
    aliases: ["루비오", "Marco Rubio", "Rubio"],
    postKeywords: ["국무장관", "Secretary of State"],
  });
  const putin = leader({
    id: "putin",
    country: "ru",
    nameKo: "블라디미르 푸틴",
    nameEn: "Vladimir Putin",
    aliases: ["푸틴", "Vladimir Putin", "Putin"],
  });
  const index = buildLeaderIndex([rubio, putin]);

  it("제목에 이름이 나오면 그 사람을 돌려준다", () => {
    const hits = leadersInText("루비오 장관, 중동 순방 마쳐", index);
    expect(hits.map((h) => h.leader.id)).toEqual(["rubio"]);
    expect(hits[0]!.via).toBe("name");
  });

  it("여러 명이 나오면 최대 둘까지만 붙인다", () => {
    const hits = leadersInText("푸틴과 루비오가 만났다", index);
    expect(hits).toHaveLength(2);
  });

  it("이름이 잠겼으면 직책만으로도 찾는다", () => {
    expect(leadersInText("미 국무장관이 성명을 냈다", index)[0]!.leader.id).toBe("rubio");
  });

  it("이름이 하나라도 잠겼으면 직책만 닿은 사람은 버린다 — 엉뚱한 뱃지를 달지 않는다", () => {
    const hits = leadersInText("푸틴 회견 뒤 미 국무장관이 반응했다", index);
    expect(hits.map((h) => h.leader.id)).toEqual(["putin"]);
  });

  it("영어 이름은 낱말 안에서 걸리지 않는다", () => {
    expect(leadersInText("Putins are not people", index)).toHaveLength(0);
    expect(leadersInText("Vladimir Putin met Marco Rubio", index)).toHaveLength(2);
  });

  it("공석 자리는 뱃지에 올리지 않는다", () => {
    const vacant = leader({ id: "v", vacant: true, aliases: ["빈 자리"] });
    expect(leadersInText("빈 자리 소식", buildLeaderIndex([vacant]))).toHaveLength(0);
  });

  it("한글 두 글자 이름은 낱말 꼬리에서 걸리지 않는다 — 「복수하라」에 「하라」가 붙지 않게", () => {
    const hara = leader({ id: "hara", nameKo: "하라 가즈야", nameEn: "Kazuya Hara", aliases: ["하라", "하라 가즈야", "Kazuya Hara"] });
    const haraIndex = buildLeaderIndex([hara]);
    expect(leadersInText("순교자의 피를 복수하라", haraIndex)).toHaveLength(0);
    expect(leadersInText("하라 장관이 기자회견을 열었다", haraIndex)[0]!.leader.id).toBe("hara");
  });
});

describe("최근 교체", () => {
  it("180일 안에 취임한 사람과 그 전 사람을 가른다", () => {
    const recent = leader({ id: "new", since: "2026-08-03" });
    const old = leader({ id: "old", since: "2025-01-25" });
    expect(badgeOf(recent, "2026-12-09", 180)).toBe("new");
    expect(badgeOf(old, "2026-12-09", 180)).toBeNull();
  });

  it("후임 내정은 교체 예정으로 표시한다", () => {
    const pending = leader({
      id: "p",
      since: "2025-07-18",
      pending: { nameKo: "후임", nameEn: "Successor", noteKo: "지명", noteEn: "nominated", hearingAt: "2026-12-10" },
    });
    expect(badgeOf(pending, "2026-12-09", 180)).toBe("pending");
  });

  it("공석 카드에는 신임 배지를 달지 않는다", () => {
    const vacant = leader({ id: "v", since: "2026-03-18", vacant: true });
    expect(badgeOf(vacant, "2026-12-09", 180)).toBeNull();
  });

  it("목록은 날짜 내림차순이고 신임·변동·내정을 함께 담는다", () => {
    const rows = recentChanges(
      [
        leader({ id: "a", since: "2026-11-29" }),
        leader({ id: "b", since: "2024-01-01", update: { date: "2026-12-07", ko: "겸임", en: "also" } }),
        leader({
          id: "c",
          since: "2024-01-01",
          pending: { nameKo: "후임", nameEn: "S", noteKo: "지명", noteEn: "n", hearingAt: "2026-12-10" },
        }),
        leader({ id: "d", since: "2024-01-01" }),
      ],
      "2026-12-09",
      180,
    );
    expect(rows.map((r) => r.leader.id)).toEqual(["c", "b", "a"]);
    expect(rows.map((r) => r.kind)).toEqual(["pending", "update", "new"]);
  });

  it("내정 날짜는 지명일을 쓰고, 청문회 예정일(미래)은 쓰지 않는다", () => {
    const rows = recentChanges(
      [
        leader({
          id: "chung",
          since: "2025-07-25",
          pending: {
            nameKo: "홍익표",
            nameEn: "Hong Ihk-pyo",
            noteKo: "2026년 11월 23일 지명됐다. 인사청문회는 12월 14일이다.",
            noteEn: "Nominated on November 23, 2026. Confirmation hearing on December 14.",
            hearingAt: "2026-12-14",
            nominatedAt: "2026-11-23",
          },
        }),
      ],
      "2026-12-12",
      180,
    );
    expect(rows[0].date).toBe("2026-11-23");
    expect(rows.every((r) => r.date <= "2026-12-12")).toBe(true);
  });
});
