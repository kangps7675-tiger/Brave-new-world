import { describe, expect, it } from "vitest";
import { LEADERS } from "@/data/leadership";
import type { Leader, LeaderMentions, LeadershipFeedItem } from "./types";
import { buildPersonDossier, josa, pickCounterparts, pickPeers, shortDay } from "./dossier";

describe("인물 정밀 보고서", () => {
  const now = Date.parse("2026-12-09T09:00:00Z");
  const leader = LEADERS.find((row) => row.id === "rubio")!;

  function item(overrides: Partial<LeadershipFeedItem>): LeadershipFeedItem {
    return {
      id: "n1",
      kind: "doc",
      title: "Statement on the Strait of Hormuz",
      url: "https://example.com/a",
      source: "U.S. Department of State",
      at: "2026-12-08T10:00:00Z",
      ...overrides,
    };
  }

  function mentionsOf(items: LeadershipFeedItem[]): LeaderMentions {
    return {
      leaderId: leader.id,
      mentions: items.map((row) => ({ item: row, via: "name" as const })),
      newsCount: items.filter((row) => row.kind === "news").length,
      docCount: items.filter((row) => row.kind === "doc").length,
      reportCount: 0,
      score: 4,
      latestAt: items[0]?.at ?? null,
    };
  }

  it("받침에 맞춰 조사를 고른다", () => {
    expect(josa("임웅순", "iga")).toBe("이");
    expect(josa("임웅순", "eunneun")).toBe("은");
    expect(josa("가지 아이젠코트", "iga")).toBe("가");
    expect(josa("블링컨", "eunneun")).toBe("은");
    expect(josa("Rubio", "iga")).toBe("가");
  });

  it("날짜를 짧게 적는다", () => {
    expect(shortDay("2026-12-08", "ko")).toBe("12월 8일");
    expect(shortDay("2026-12-08", "en")).toBe("8 Dec");
  });

  it("이름만 나온 기사는 발언·동향·문서에 넣지 않는다", () => {
    const dossier = buildPersonDossier({
      leader,
      mentions: mentionsOf([
        item({ kind: "news", title: "Iran hits back at Rubio over sanctions list", source: "Reuters" }),
        item({ id: "n2", kind: "news", title: "Analysts weigh Rubio's next move on Caracas", source: "AP" }),
      ]),
      leaders: LEADERS,
      now,
    });
    expect(dossier.records.statement).toHaveLength(0);
    expect(dossier.records.activity).toHaveLength(0);
    expect(dossier.records.document).toHaveLength(0);
    expect(dossier.unverified[0]?.ko).toContain("직접 한 발언·동향·문서는 확인된 것이 없다");
  });

  it("그 사람이 말한 기사는 발언, 한 행동은 동향, 그 나라 정부 문서는 문서로 나눈다", () => {
    const dossier = buildPersonDossier({
      leader,
      mentions: mentionsOf([
        item({ id: "s", kind: "news", title: "Rubio says Hormuz transit must stay open", source: "Reuters" }),
        item({ id: "a", kind: "news", title: "Rubio meets Gulf ministers in Riyadh", source: "AP" }),
        item({ id: "d", kind: "doc", title: "Secretary Rubio: Joint statement on Hormuz", issuerId: "us", docKind: "statement" }),
      ]),
      leaders: LEADERS,
      now,
    });
    expect(dossier.records.statement.map((row) => row.id)).toEqual(["news-s"]);
    expect(dossier.records.activity.map((row) => row.id)).toEqual(["news-a"]);
    expect(dossier.records.document.map((row) => row.id)).toEqual(["doc-d"]);
    expect(dossier.headline.map((row) => row.ko).join(" ")).toContain("발언 1건, 동향 1건, 문서 1건");
  });

  it("다른 나라가 낸 문서와 발행처를 모르는 문서는 문서에 넣지 않는다", () => {
    const dossier = buildPersonDossier({
      leader,
      mentions: mentionsOf([
        item({ id: "x", kind: "doc", title: "Rubio and Hormuz", issuerId: "ir", docKind: "statement" }),
        item({ id: "y", kind: "doc", title: "Rubio and Hormuz" }),
      ]),
      leaders: LEADERS,
      now,
    });
    expect(dossier.records.document).toHaveLength(0);
  });

  it("동향을 받지 못해도 보고서는 만들어진다", () => {
    const dossier = buildPersonDossier({ leader, mentions: null, leaders: LEADERS, now });
    expect(dossier.unverified[0]?.ko).toContain("직접 한 발언·동향·문서는 확인된 것이 없다");
  });

  it("속보를 못 받았으면 언급이 없다고 단정하지 않는다", () => {
    const dossier = buildPersonDossier({
      leader,
      mentions: null,
      leaders: LEADERS,
      feedState: "failed",
      now,
    });
    const text = dossier.headline.map((row) => row.ko).join(" ");
    expect(text).toContain("받지 못해");
    expect(text).not.toContain("잡히지 않았다");
    expect(dossier.unverified.some((row) => row.ko.includes("받지 못해"))).toBe(true);
  });

  it("30일 밖 언급은 대조표에 넣지 않는다", () => {
    const dossier = buildPersonDossier({
      leader,
      mentions: mentionsOf([item({ at: "2026-09-01T10:00:00Z" })]),
      leaders: LEADERS,
      now,
    });
    expect(dossier.records.statement).toHaveLength(0);
  });

  it("전임자와 취임일을 직전 인사 칸에 적는다", () => {
    const dossier = buildPersonDossier({
      leader,
      mentions: null,
      leaders: LEADERS,
      now,
    });
    const labels = dossier.change.rows.map((row) => row.label.ko);
    expect(labels).toContain("전임");
    expect(labels).toContain("취임");
    expect(labels).toContain("조직 위치");
    expect(dossier.change.rows[0]?.value.ko).toContain("앤서니 블링컨");
    expect(dossier.change.note.ko).toContain("성향");
  });

  it("전임자 기록이 없으면 비교를 붙이지 않았다고 적는다", () => {
    const vance = LEADERS.find((row) => row.id === "vance")!;
    const dossier = buildPersonDossier({ leader: vance, mentions: null, leaders: LEADERS, now });
    expect(dossier.change.note.ko).toContain("전임자 기록이 없어");
  });

  it("연결 인물에서 상대국 카운터파트를 고른다", () => {
    const dossier = buildPersonDossier({ leader, mentions: null, leaders: LEADERS, now });
    expect(dossier.counterpart?.country).toBe("cn");
    expect(dossier.counterpart?.leaders.length).toBeGreaterThan(0);
    expect(dossier.counterpart?.leaders[0]?.id).toBe(
      pickCounterparts(leader, LEADERS, "cn")[0]!.id,
    );
  });

  it("같은 나라 동료를 위 사람부터 고른다", () => {
    const peers = pickPeers(leader, LEADERS);
    expect(peers[0]?.id).toBe("trump");
    expect(peers.some((row) => row.country !== "us")).toBe(false);
  });

  it("영어 문장에는 한글이 섞이지 않는다", () => {
    const dossier = buildPersonDossier({
      leader,
      mentions: mentionsOf([item({ issuerId: "us", docKind: "statement", title: "Secretary Rubio statement on Hormuz" })]),
      leaders: LEADERS,
      now,
    });
    const text = [
      ...dossier.headline.map((row) => row.en),
      ...dossier.unverified.map((row) => row.en),
      ...dossier.change.rows.flatMap((row) => [row.label.en, row.value.en]),
      dossier.change.note.en,
    ].join(" ");
    expect(text).not.toMatch(/[가-힣]/);
  });

  it("엠대시를 쓰지 않는다", () => {
    const leaderRows: Leader[] = LEADERS.slice(0, 40);
    const text = leaderRows
      .map((row) =>
        buildPersonDossier({ leader: row, mentions: null, leaders: LEADERS, now }).headline.map(
          (line) => `${line.ko} ${line.en}`,
        ),
      )
      .flat()
      .join(" ");
    expect(text).not.toContain("—");
  });
});
