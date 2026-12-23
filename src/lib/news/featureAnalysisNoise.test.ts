import { describe, expect, it } from "vitest";
import {
  classifyLongformNews,
  demoteLongformNews,
  isLongformNews,
} from "@/lib/news/featureAnalysisNoise";

/**
 * 2026-12-15 실서버 `?lang=en`의 `verified`에서 그대로 가져온 제목들.
 * 1번은 장문 특집(The Star), 2번은 인물 기획(연합뉴스 북한)이었다.
 */
const LIVE_FEATURE = "The hunt for Russia’s shadow fleet";
const LIVE_PROFILE = "김정은의 '무한신뢰' 강경호는 누구?…\"北핵무기 개발총괄 박사\"";

const BREAKING = [
  "Russian Strikes Kill 4, Injure 21 in Dnipro Region",
  "Iran's armed forces say 3 more oilers ablaze in Strait of Hormuz after hitting mines",
  "IDF says air force bombed Hezbollah sites in east Lebanon, including missile factory",
  "North Korea to revise nuclear posture over threats from South Korea and Japan",
  "Western leaders denounce Putin over Ukraine at G20 summit",
  "At least 23 taken to hospital after major blaze in 20-story central Jerusalem building",
  "Von der Leyen urges Putin to end war: “Why not today?”",
  "Putin tells G20 Ukraine war is not an invasion as Burnham urges him to 'end killing now'",
  "WATCH: U.S. and India sign trade deal at G20 summit, but details are scarce",
  "北, 한미NCG회의 거론…\"핵활동에 가속력 부가·필요성 부각\"",
  "미사일 발사에 한미일 공동 대응…북한 규탄 성명",
];

describe("기획·해설 기사 판정", () => {
  it("실서버에서 문제가 된 장문 특집과 인물 기획을 잡는다", () => {
    expect(classifyLongformNews({ title: LIVE_FEATURE })).toBe("feature");
    expect(classifyLongformNews({ title: LIVE_PROFILE })).toBe("feature");
  });

  it("매체가 붙인 표지(Opinion·Analysis)는 그대로 읽는다", () => {
    expect(
      classifyLongformNews({
        title: "Opinion | Ukraine turned the battlefield into a marketplace. Russia is paying the price.",
      }),
    ).toBe("opinion");
    expect(classifyLongformNews({ title: "Analysis: What the G20 truce means for Ukraine" })).toBe(
      "analysis",
    );
    expect(classifyLongformNews({ title: "[사설] 미사일 방어망, 이대로 두나" })).toBe("opinion");
    expect(classifyLongformNews({ title: "［분석］북한 핵전력의 다음 수" })).toBe("analysis");
  });

  it("RSS 카테고리와 주소 칸도 표지로 본다", () => {
    expect(classifyLongformNews({ title: "The war meant to isolate Iran", category: "Analysis" })).toBe(
      "analysis",
    );
    expect(classifyLongformNews({ title: "A new Middle East", category: "Features" })).toBe("feature");
    expect(
      classifyLongformNews({
        title: "A new Middle East",
        link: "https://www.jpost.com/opinion/a-new-middle-east-123456",
      }),
    ).toBe("opinion");
  });

  it("설명·되짚기 꼴 제목을 잡는다", () => {
    expect(classifyLongformNews({ title: "Who is Kang Kyong-ho, Kim Jong Un’s missile man?" })).not.toBeNull();
    expect(classifyLongformNews({ title: "Why is the World Racing for the Arctic?" })).not.toBeNull();
    expect(classifyLongformNews({ title: "Five Takeaways From the First Day of the G-20 Summit" })).not.toBeNull();
    expect(
      classifyLongformNews({ title: "Lebanon judge acts on Beirut port blast: Who could be held responsible?" }),
    ).not.toBeNull();
  });

  it("실제 속보는 건드리지 않는다", () => {
    for (const title of BREAKING) {
      expect(isLongformNews({ title }), title).toBe(false);
    }
  });

  it("기획재정부처럼 다른 낱말의 앞부분은 표지로 보지 않는다", () => {
    expect(isLongformNews({ title: "기획재정부, 내년 예산안 확정" })).toBe(false);
    expect(isLongformNews({ title: "Analysis of the strike shows three waves" })).toBe(false);
  });
});

describe("목록에서 미루기", () => {
  const items = [
    { title: LIVE_FEATURE, pubDate: "2026-12-15T00:41:00Z" },
    { title: "Russian Strikes Kill 4, Injure 21 in Dnipro Region", pubDate: "2026-12-15T00:30:00Z" },
    { title: "Opinion | U.N. Out of Lebanon", pubDate: "2026-12-15T00:24:00Z" },
    { title: "Iran's armed forces say 3 more oilers ablaze in Strait of Hormuz", pubDate: "2026-12-15T00:09:00Z" },
  ];

  it("속보를 앞에 두고 기획 기사는 지우지 않고 뒤로 보낸다", () => {
    const out = demoteLongformNews(items);
    expect(out.map((i) => i.title)).toEqual([
      "Russian Strikes Kill 4, Injure 21 in Dnipro Region",
      "Iran's armed forces say 3 more oilers ablaze in Strait of Hormuz",
      LIVE_FEATURE,
      "Opinion | U.N. Out of Lebanon",
    ]);
    expect(out).toHaveLength(items.length);
  });

  it("미룰 기사가 없으면 받은 배열을 그대로 돌려준다", () => {
    const breakingOnly = items.filter((i) => !isLongformNews(i));
    expect(demoteLongformNews(breakingOnly)).toBe(breakingOnly);
  });
});

describe("2026-12-23 점검에서 본 기획·전망 제목", () => {
  it("사건 동사가 없는 관사 시작 제목은 기획이다", () => {
    expect(classifyLongformNews({ title: "The Costly Fleets of Retired Nuclear Submarines Clogging Up Docks" })).toBe(
      "feature",
    );
  });

  it("사건 동사가 있거나 콜론·인용이 있으면 기획으로 보지 않는다", () => {
    expect(isLongformNews({ title: "The Pentagon says it will send more destroyers to the Gulf" })).toBe(false);
    expect(isLongformNews({ title: "The IDF: Hezbollah fired 40 rockets at the Galilee" })).toBe(false);
    expect(isLongformNews({ title: "A drone attacked a tanker off Fujairah overnight" })).toBe(false);
    expect(isLongformNews({ title: "The death toll from the Odesa strike rises to 12" })).toBe(false);
  });

  it("「What X means for Y」와 연도 전망은 해설이다", () => {
    expect(classifyLongformNews({ title: "What North Korea’s nuclear pledge means for a 2027 Trump summit" })).toBe(
      "analysis",
    );
    expect(classifyLongformNews({ title: "Middle East 2027 outlook: five risks for oil" })).toBe("analysis");
  });

  it("한국어 대괄호 전망·결산 표지를 읽는다", () => {
    expect(classifyLongformNews({ title: "[2027전망] 北핵무력 강화·남북단절 고착 속 북미대화 돌파구 찾을까" })).toBe(
      "analysis",
    );
    expect(classifyLongformNews({ title: "[연말결산] 올해 중동 전쟁 10대 장면" })).toBe("analysis");
    expect(isLongformNews({ title: "전망대 포격 피해 복구 시작" })).toBe(false);
  });
});
