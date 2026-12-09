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

  it("발언과 움직임이 같은 시기면 겹침으로 적는다", () => {
    const dossier = buildPersonDossier({
      leader,
      mentions: mentionsOf([item({})]),
      leaders: LEADERS,
      signals: {
        country: "us",
        fetchedAt: "2026-12-09T06:00:00Z",
        aircraft: { total: 4, core: 2 },
        exercises: [],
        strikes: [],
        drone: null,
      },
      signalState: "ok",
      now,
    });
    expect(dossier.contrast.status).toBe("aligned");
    expect(dossier.contrast.verdict.ko).toContain("12월 8일");
    expect(dossier.actions.length).toBeGreaterThan(0);
  });

  it("움직임이 없으면 말만 남았다고 적고 미확인에 넣는다", () => {
    const dossier = buildPersonDossier({
      leader,
      mentions: mentionsOf([item({})]),
      leaders: LEADERS,
      signals: { country: "us", fetchedAt: "2026-12-09T06:00:00Z", aircraft: { total: 0, core: 0 }, exercises: [], strikes: [], drone: null },
      signalState: "ok",
      now,
    });
    expect(dossier.contrast.status).toBe("statement-only");
    expect(dossier.unverified.some((row) => row.ko.includes("대조할 움직임이 없다"))).toBe(true);
  });

  it("동향을 못 받으면 미확인에 그 사실을 적는다", () => {
    const dossier = buildPersonDossier({
      leader,
      mentions: null,
      leaders: LEADERS,
      signals: null,
      signalState: "failed",
      now,
    });
    expect(dossier.contrast.status).toBe("none");
    expect(dossier.unverified[0]?.ko).toContain("직접 한 발언은 확인된 것이 없다");
    expect(dossier.unverified.some((row) => row.ko.includes("받지 못해"))).toBe(true);
  });

  it("속보를 못 받았으면 언급이 없다고 단정하지 않는다", () => {
    const dossier = buildPersonDossier({
      leader,
      mentions: null,
      leaders: LEADERS,
      signals: null,
      signalState: "failed",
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
      signals: null,
      signalState: "failed",
      now,
    });
    expect(dossier.statements).toHaveLength(0);
  });

  it("전임자와 취임일을 직전 인사 칸에 적는다", () => {
    const dossier = buildPersonDossier({
      leader,
      mentions: null,
      leaders: LEADERS,
      signals: null,
      signalState: "failed",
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
    const dossier = buildPersonDossier({ leader: vance, mentions: null, leaders: LEADERS, signals: null, signalState: "failed", now });
    expect(dossier.change.note.ko).toContain("전임자 기록이 없어");
  });

  it("연결 인물에서 상대국 카운터파트를 고른다", () => {
    const dossier = buildPersonDossier({ leader, mentions: null, leaders: LEADERS, signals: null, signalState: "failed", now });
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
      mentions: mentionsOf([item({})]),
      leaders: LEADERS,
      signals: {
        country: "us",
        fetchedAt: "2026-12-09T06:00:00Z",
        aircraft: { total: 4, core: 2 },
        exercises: [],
        strikes: [],
        drone: null,
      },
      signalState: "ok",
      now,
    });
    const text = [
      ...dossier.headline.map((row) => row.en),
      ...dossier.unverified.map((row) => row.en),
      dossier.contrast.verdict.en,
      ...dossier.change.rows.flatMap((row) => [row.label.en, row.value.en]),
      dossier.change.note.en,
    ].join(" ");
    expect(text).not.toMatch(/[가-힣]/);
  });

  it("엠대시를 쓰지 않는다", () => {
    const leaderRows: Leader[] = LEADERS.slice(0, 40);
    const text = leaderRows
      .map((row) =>
        buildPersonDossier({ leader: row, mentions: null, leaders: LEADERS, signals: null, signalState: "failed", now }).headline.map(
          (line) => `${line.ko} ${line.en}`,
        ),
      )
      .flat()
      .join(" ");
    expect(text).not.toContain("—");
  });
});
