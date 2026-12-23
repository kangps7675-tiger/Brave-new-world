import { describe, expect, it } from "vitest";
import type { HeroBreakingItem, NewsStreamPayload } from "@/lib/news/types";
import {
  coreLine,
  distinctLine,
  exampleLandingCase,
  formatCaseTime,
  kstDateKey,
  landingCaseFor,
  pickLandingCase,
  stripDateline,
  stripMarkup,
  isConflictRelevant,
} from "@/lib/landingLiveCase";

/** 지금 = 2026-12-08 02:00 한국 시간 */
const NOW = Date.parse("2026-12-08T02:00:00+09:00");

function item(over: Partial<HeroBreakingItem> & { verdict?: HeroBreakingItem["verdict"] }): HeroBreakingItem {
  return {
    id: "liveua-1",
    title: "Strike reported on a tanker near Hormuz",
    titleKo: "호르무즈 해협 인근 유조선 피격 보도",
    link: "https://example.com/a",
    source: "Liveuamap",
    publisher: "Liveuamap",
    pubDate: "2026-12-07T16:30:00.000Z", // 2026-12-08 01:30 KST
    theater: "middle-east",
    trustTier: 1,
    heroStatus: "breaking",
    urgencyScore: 80,
    breakingGrade: 8,
    breakingRank: "A",
    ageMinutes: 30,
    bodyKo: "해협을 지나던 유조선에서 폭발음이 들렸고, 영국 해상무역기구가 항해 경보를 냈습니다.",
    ...over,
  };
}

function payload(over: Partial<NewsStreamPayload> = {}): NewsStreamPayload {
  return {
    fetchedAt: "2026-12-08T01:55:00.000Z",
    hero: null,
    flashHeroes: [],
    verified: [],
    stateMedia: [],
    stats: { total: 0, tier1: 0, tier2: 0, tier3: 0, theaters: {} as NewsStreamPayload["stats"]["theaters"] },
    ...over,
  };
}

const confirmed = {
  verdict: "confirmed" as const,
  independentCount: 3,
  sources: ["Reuters", "AP", "AFP"],
  partyOnly: false,
};

const likely = {
  verdict: "likely" as const,
  independentCount: 1,
  sources: ["Reuters"],
  partyOnly: false,
};

describe("pickLandingCase", () => {
  it("판정이 붙은 속보가 없으면 null이다 (카드가 예시로 떨어진다)", () => {
    const p = payload({ hero: item({ verdict: undefined }) });
    expect(pickLandingCase(p, "ko", NOW)).toBeNull();
    expect(landingCaseFor(p, "ko", NOW).kind).toBe("example");
  });

  it("비어 있거나 실패한 응답도 예시로 떨어진다", () => {
    expect(pickLandingCase(null, "ko", NOW)).toBeNull();
    expect(
      pickLandingCase(payload({ error: "뉴스 스트림 로드 실패" }), "ko", NOW),
    ).toBeNull();
    expect(exampleLandingCase("ko", NOW).kind).toBe("example");
  });

  it("최신이어도 유력보다 확인을 먼저 고른다", () => {
    const older = item({
      id: "old-confirmed",
      pubDate: "2026-12-07T10:00:00.000Z",
      titleKo: "가스관 폭발, 통신사 세 곳이 같은 시각 보도",
      verdict: confirmed,
    });
    const fresh = item({ id: "fresh-likely", pubDate: "2026-12-07T16:50:00.000Z", verdict: likely });
    const picked = pickLandingCase(payload({ hero: fresh, flashHeroes: [older] }), "ko", NOW);
    expect(picked?.title).toContain("가스관");
    expect(picked?.verdict).toBe("confirmed");
    expect(picked?.independentCount).toBe(3);
  });

  it("같은 판정이면 최신을 고른다", () => {
    const a = item({ id: "a", pubDate: "2026-12-07T12:00:00.000Z", verdict: likely });
    const b = item({
      id: "b",
      pubDate: "2026-12-07T16:00:00.000Z",
      titleKo: "더 새로운 사건",
      verdict: { ...likely, independentCount: 1 },
    });
    expect(pickLandingCase(payload({ hero: a, flashHeroes: [b] }), "ko", NOW)?.title).toBe("더 새로운 사건");
  });

  it("자료 없음 건은 다른 후보가 있으면 빼고, 그것뿐이면 마지막 수단으로 쓴다", () => {
    const nodata = item({
      id: "nodata",
      titleKo: "국영 매체만 보도한 훈련",
      verdict: { verdict: "nodata", independentCount: 0, sources: [], partyOnly: true },
    });
    const withOther = pickLandingCase(payload({ hero: nodata, flashHeroes: [item({ id: "c", verdict: confirmed })] }), "ko", NOW);
    expect(withOther?.verdict).toBe("confirmed");

    const onlyNodata = pickLandingCase(payload({ hero: nodata }), "ko", NOW);
    expect(onlyNodata?.verdict).toBe("nodata");
    expect(onlyNodata?.kind).toBe("live");
  });

  it("hero와 flashHeroes에 같은 사건이 겹쳐도 한 번만 세고, 판정은 그대로 옮긴다", () => {
    const dup = item({ id: "same", clusterId: "cluster-9", verdict: confirmed });
    const picked = pickLandingCase(payload({ hero: dup, flashHeroes: [dup] }), "ko", NOW);
    expect(picked?.sourceNames).toEqual(["Reuters", "AP", "AFP"]);
  });

  it("제목은 화면 언어의 칸을 쓴다 — KO는 번역, EN은 원문", () => {
    const ko = pickLandingCase(payload({ hero: item({ verdict: confirmed }) }), "ko", NOW);
    expect(ko?.title).toBe("호르무즈 해협 인근 유조선 피격 보도");

    // EN 응답에도 titleKo(한국어)가 남아 있을 수 있다 — 그래도 영문 원문을 쓴다
    const en = pickLandingCase(payload({ hero: item({ verdict: confirmed }) }), "en", NOW);
    expect(en?.title).toBe("Strike reported on a tanker near Hormuz");

    const enNoKo = pickLandingCase(
      payload({ hero: item({ verdict: confirmed, titleKo: undefined }) }),
      "en",
      NOW,
    );
    expect(enNoKo?.title).toBe("Strike reported on a tanker near Hormuz");
  });

  it("EN 화면에는 한국어만 남은 속보를 걸지 않고 다음 후보로 넘긴다", () => {
    const koreanOnly = item({
      id: "yonhap",
      verdict: confirmed,
      title: "[북한단신] 북한, 동해상으로 미사일 발사",
      titleKo: undefined,
      bodyKo: undefined,
      summary: undefined,
      source: "연합뉴스 북한",
    });
    const english = item({ id: "reuters", verdict: likely });

    const picked = pickLandingCase(
      payload({ hero: koreanOnly, flashHeroes: [english] }),
      "en",
      NOW,
    );
    expect(picked?.title).toBe("Strike reported on a tanker near Hormuz");

    // 영문 후보가 하나도 없으면 예시로 떨어진다 — 한국어 제목을 영문 화면에 걸지 않는다
    expect(pickLandingCase(payload({ hero: koreanOnly }), "en", NOW)).toBeNull();

    // 한국어 화면에서는 그대로 쓴다
    expect(pickLandingCase(payload({ hero: koreanOnly }), "ko", NOW)?.title).toBe(
      "[북한단신] 북한, 동해상으로 미사일 발사",
    );
  });

  it("EN 화면의 핵심 한 줄은 영문 요약을 쓴다", () => {
    const picked = pickLandingCase(
      payload({
        hero: item({
          verdict: confirmed,
          title: "Ukraine hits back on the battlefield",
          titleKo: "우크라이나는 전장에서 반격한다",
          summary: "Ukrainian forces struck back while Russian strikes continued.",
          bodyKo: "우크라이나군이 반격했고 러시아 공습은 이어졌습니다.",
        }),
      }),
      "en",
      NOW,
    );
    expect(picked?.title).toBe("Ukraine hits back on the battlefield");
    expect(picked?.line).toBe("Ukrainian forces struck back while Russian strikes continued.");
  });

  it("요약을 핵심 한 줄로 다듬는다", () => {
    const picked = pickLandingCase(payload({ hero: item({ verdict: confirmed }) }), "ko", NOW);
    expect(picked?.line).toBe(
      "해협을 지나던 유조선에서 폭발음이 들렸고, 영국 해상무역기구가 항해 경보를 냈습니다.",
    );
  });

  it("한국 시간 기준 오늘 사건인지 가른다", () => {
    const today = pickLandingCase(payload({ hero: item({ verdict: confirmed }) }), "ko", NOW);
    expect(today?.todayKst).toBe(true);

    // 2026-12-06 23:30 UTC = 2026-12-07 08:30 KST (어제)
    const yesterday = pickLandingCase(
      payload({ hero: item({ pubDate: "2026-12-06T23:30:00.000Z", verdict: confirmed }) }),
      "ko",
      NOW,
    );
    expect(yesterday?.todayKst).toBe(false);
  });

  it("시각을 못 읽어도 카드는 만든다 (시각 없이)", () => {
    const picked = pickLandingCase(payload({ hero: item({ pubDate: "not a date", verdict: confirmed }) }), "ko", NOW);
    expect(picked).not.toBeNull();
    expect(picked?.at).toBeNull();
    expect(picked?.todayKst).toBe(false);
    expect(formatCaseTime(picked?.at, "ko")).toBeNull();
  });
});

describe("stripMarkup / coreLine", () => {
  it("태그와 대표 엔티티를 지운다", () => {
    expect(stripMarkup("<p>배가&nbsp;<b>피격</b> &amp; 침몰</p>")).toBe("배가 피격 & 침몰");
  });

  it("줄표(엠대시·엔대시)는 쉼표로 바꾼다", () => {
    expect(coreLine("폭발이 있었습니다 — 두 번째 폭발은 없었습니다.", "ko")).toBe(
      "폭발이 있었습니다, 두 번째 폭발은 없었습니다.",
    );
    expect(coreLine("Blast reported — no second blast seen.", "en")).toBe(
      "Blast reported, no second blast seen.",
    );
  });

  it("긴 요약은 단어 경계에서 자르고 말줄임표를 붙인다", () => {
    const long = "가".repeat(20) + " " + "나".repeat(200);
    const out = coreLine(long, "ko");
    expect(out).not.toBeNull();
    expect(out!.length).toBeLessThanOrEqual(79);
    expect(out!.endsWith("…")).toBe(true);
  });

  it("두 문장이면 첫 문장을 쓴다", () => {
    expect(
      coreLine("유조선에서 불이 났습니다. 선원은 모두 구조됐다고 합니다.", "ko"),
    ).toBe("유조선에서 불이 났습니다.");
  });

  it("요약이 없으면 null이다", () => {
    expect(coreLine(undefined, "ko")).toBeNull();
    expect(coreLine("   ", "ko")).toBeNull();
  });

  it("기자·발신지 머리표를 떼고 사건부터 읽힌다", () => {
    // 실제 RSS 요약에서 흔한 모양 (연합뉴스)
    expect(stripDateline("(워싱턴=연합뉴스) 박성민 특파원 = 오는 14일 정상회의가 열립니다.")).toBe(
      "오는 14일 정상회의가 열립니다.",
    );
    expect(stripDateline("김철수 기자 = 전날 밤 폭발이 있었습니다.")).toBe("전날 밤 폭발이 있었습니다.");
    expect(stripDateline("WASHINGTON (Reuters) - NATO ministers met on Monday.")).toBe(
      "NATO ministers met on Monday.",
    );
    expect(coreLine("(서울=연합뉴스) 박성민 특파원 = 오는 14일 정상회의가 열립니다.", "ko")).toBe(
      "오는 14일 정상회의가 열립니다.",
    );
    // 머리표가 없으면 건드리지 않는다
    expect(stripDateline("오는 14일 정상회의가 열립니다.")).toBe("오는 14일 정상회의가 열립니다.");
  });
});

describe("formatCaseTime / kstDateKey", () => {
  it("한국 시간으로 적는다", () => {
    // 2026-12-07 16:40 UTC = 2026-12-08 01:40 KST
    expect(formatCaseTime(Date.parse("2026-12-07T16:40:00.000Z"), "ko")).toBe("12월 8일 01:40 KST");
    expect(formatCaseTime(Date.parse("2026-12-07T16:40:00.000Z"), "en")).toBe("Dec 8, 01:40 KST");
  });

  it("자정은 24시가 아니라 00시로 적는다", () => {
    // 2026-12-07 15:00 UTC = 2026-12-08 00:00 KST
    expect(formatCaseTime(Date.parse("2026-12-07T15:00:00.000Z"), "ko")).toBe("12월 8일 00:00 KST");
    expect(kstDateKey(Date.parse("2026-12-07T15:00:00.000Z"))).toBe("2026-12-08");
  });
});

describe("distinctLine", () => {
  it("제목 + 매체 이름뿐인 요약은 버린다", () => {
    const title = "Car bomb kills three senior Ukrainian military figures in Kyiv";
    expect(distinctLine(title, `${title} BBC`, ["BBC"])).toBeNull();
    expect(distinctLine(title, title, [])).toBeNull();
  });

  it("제목에 없는 내용이 있으면 남긴다", () => {
    const title = "호르무즈 인근 유조선 피격";
    const line = "영국 해사무역기구는 승무원이 모두 무사하다고 밝혔다.";
    expect(distinctLine(title, line, ["UKMTO"])).toBe(line);
  });

  it("빈 요약은 null", () => {
    expect(distinctLine("제목", null)).toBeNull();
  });
});

describe("지정학 사건만 대표 후보가 된다", () => {
  const titles: Array<[string, boolean]> = [
    ["Moscow film school instructor resigns after hacker posts harassment allegations against him on the school's website", false],
    ["Russia almost certainly launched cyber-attack on UK energy sector", true],
    ["Taiwan defends its military ties with the US before the G20", true],
    ["South Koreans Turn to China for Cheaper Mounjaro After Japan", false],
    ["Somalia's national airline takes off again 35 years after it stopped flying", false],
    ["Myanmar Junta sends over 1,000 reinforcements to southern Chin", true],
    ["Colombia: Armed attack leaves 22 casualties.", true],
    ["Oil Price Forecast — WTI ($78.33, +1.5%) $81.90", false],
    ["Iranian Army Says Three Tankers Hit Mines, Catch Fire East Of Hormuz", true],
    ["우크라이나 야간 공습, 드론 52대 요격", true],
  ];
  for (const [title, expected] of titles) {
    it(`${expected ? "통과" : "제외"}: ${title.slice(0, 40)}`, () => {
      expect(isConflictRelevant({ title })).toBe(expected);
    });
  }
});
