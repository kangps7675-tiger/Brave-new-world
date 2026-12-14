import { describe, expect, it } from "vitest";
import {
  classifyTopic,
  hasVariant,
  isEvidenceMatch,
  matchKeywordIds,
  matchMarketFallback,
  matchesCountry,
  resolveMarketKeywords,
} from "@/lib/polymarket/keywords";

describe("hasVariant", () => {
  it("한국어 조사가 붙어도 잡는다", () => {
    expect(hasVariant("이란의 공역 폐쇄", "이란")).toBe(true);
    expect(hasVariant("우크라이나가 거부했다", "우크라이나")).toBe(true);
  });

  it("다른 단어 안에 우연히 들어간 표기는 버린다", () => {
    expect(hasVariant("무엇이란 말인가", "이란")).toBe(false);
    expect(hasVariant("tirana talks stalled", "iran")).toBe(false);
    expect(hasVariant("Israel strikes Iran", "strike")).toBe(true);
    expect(hasVariant("new sanctions on Iran", "sanction")).toBe(true);
    expect(hasVariant("meetup downtown", "meet")).toBe(false);
    // 영어 활용형은 살린다
    expect(hasVariant("leaders meet in Doha", "meet")).toBe(true);
  });
});

describe("resolveMarketKeywords", () => {
  it("호르무즈 질문에서 주체·행위·무대·좌표를 뽑는다", () => {
    const kw = resolveMarketKeywords(["Strait of Hormuz closed by December 31?"]);
    expect(kw.subjectIds).toContain("hormuz");
    expect(kw.actionIds).toContain("closure");
    expect(kw.theater).toBe("middle-east");
    expect(kw.focus?.lat).toBeCloseTo(26.6, 1);
    expect(kw.subjects.ko).toContain("호르무즈 해협");
  });

  it("질문에 나온 지명을 사건 제목보다 먼저 본다", () => {
    const kw = resolveMarketKeywords([
      "Will Oman join the Abraham Accords before 2028?",
      "Israel x Iran ceasefire continues through 2027?",
    ]);
    expect(kw.focus?.labelEn).toContain("Oman");
    expect(kw.theater).toBe("middle-east");
  });

  it("미국 문서가 섞여도 대통령 이름만으로 무대를 정하지 않는다", () => {
    const kw = resolveMarketKeywords(["Trump out as President before 2027?"]);
    expect(kw.subjectIds).toContain("trump");
    expect(kw.theater).toBe("global");
  });
});

describe("isEvidenceMatch", () => {
  const market = { ids: ["israel", "iran", "ceasefire"], subjectIds: ["israel", "iran"] };

  it("주체 둘과 행위가 맞으면 근거로 본다", () => {
    const r = isEvidenceMatch("이스라엘과 이란, 휴전 협상 재개", market);
    expect(r.ok).toBe(true);
    expect(r.matched).toEqual(["israel", "iran", "ceasefire"]);
  });

  it("주체 하나만 맞으면 근거로 보지 않는다", () => {
    expect(isEvidenceMatch("이란 대통령이 연설했다", market).ok).toBe(false);
  });

  it("핵심어가 하나뿐인 마켓은 그 하나로 본다", () => {
    const single = { ids: ["sudan"], subjectIds: ["sudan"] };
    // 호출 쪽에서 need를 줄이는 규칙은 matchPins·press에서 쓴다. 여기서는 2개 규칙 그대로다.
    expect(isEvidenceMatch("수단 내전", single).ok).toBe(false);
  });
});

describe("classifyTopic", () => {
  it("해협·공역은 해협으로", () => {
    expect(classifyTopic(["Will Iran close its airspace in 2026?"])).toBe("maritime");
    expect(classifyTopic(["Strait of Hormuz traffic returns to normal?"])).toBe("maritime");
  });
  it("휴전·침공은 전선으로", () => {
    expect(classifyTopic(["Russia x Ukraine ceasefire by March 31?"])).toBe("conflict");
  });
  it("지도부·선거는 지도부로", () => {
    expect(classifyTopic(["Will the Iranian regime fall before 2027?"])).toBe("leadership");
    expect(classifyTopic(["Iran leader end of 2026?"])).toBe("leadership");
  });
  it("아무 단서도 없으면 기타", () => {
    expect(classifyTopic(["Will the sky be blue?"])).toBe("other");
  });
});

describe("matchesCountry", () => {
  it("주체의 나라 이름으로 중대 일정을 붙인다", () => {
    expect(matchesCountry(["iran"], "이란", "Iran")).toBe(true);
    expect(matchesCountry(["iran"], "러시아", "Russia")).toBe(false);
  });
});

describe("matchKeywordIds", () => {
  it("한 기사에서 여러 주체와 행위를 잡는다", () => {
    const ids = matchKeywordIds("후티, 홍해에서 선박 공격… 미군 타격");
    expect(ids).toContain("houthi");
    expect(ids).toContain("red-sea");
    expect(ids).toContain("attack");
    expect(ids).toContain("strike");
  });
});

describe("matchMarketFallback", () => {
  const market = resolveMarketKeywords(["Will the Iranian regime fall by June 30, 2027?"]);
  const signalMarket = {
    ids: market.ids,
    subjectIds: market.subjectIds,
    entityIds: market.questionSubjectIds,
    topic: market.topic,
  };

  it("질문의 행위어가 아니어도 주체와 사안어가 있으면 넓혀 센다", () => {
    const result = matchMarketFallback("이란 핵시설 공격 이후 대피령", signalMarket);
    expect(result.ok).toBe(true);
    expect(result.entity).toBe("subject");
  });

  it("주체가 없으면 넓혀도 붙이지 않는다", () => {
    expect(matchMarketFallback("이스라엘, 가자 공습 이어져", signalMarket).ok).toBe(false);
  });

  it("주체만 있고 사안어가 없으면 붙이지 않는다", () => {
    expect(matchMarketFallback("이란 축구 대표팀이 결승에 올랐습니다", signalMarket).ok).toBe(false);
  });

  it("곁지명만 걸린 기사는 같은 해협·항로 얘기인지 한 번 더 본다", () => {
    const hormuz = resolveMarketKeywords(["Strait of Hormuz closed by December 31?"]);
    const base = { ids: hormuz.ids, subjectIds: hormuz.subjectIds, entityIds: hormuz.questionSubjectIds, topic: hormuz.topic };
    expect(matchMarketFallback("호르무즈 해협 통항 중단", base).ok).toBe(true);
    expect(matchMarketFallback("이란 핵 프로그램 관련 성명", base).ok).toBe(false);
  });
});
