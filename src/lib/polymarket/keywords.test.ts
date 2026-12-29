import { describe, expect, it } from "vitest";
import {
  classifyTopic,
  hasVariant,
  isEvidenceMatch,
  matchKeywordIds,
  matchMarketFallback,
  matchMarketSignal,
  matchesCountry,
  resolveMarketKeywords,
  theaterSubjectsPresent,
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

describe("한국어 동음이의 국가 표기 — 수단(수법)·가자(가다)·인도(인도적)", () => {
  it("보통 명사·동사로 쓰인 표기는 나라로 세지 않는다", () => {
    expect(hasVariant("외교적 수단을 동원", "수단")).toBe(false);
    expect(hasVariant("이란, 외교적 수단으로 휴전 협상 재개 모색", "수단")).toBe(false);
    expect(hasVariant("모든 수단으로 압박", "수단")).toBe(false);
    expect(hasVariant("수단이 없다", "수단")).toBe(false);
    expect(hasVariant("이란으로 가자", "가자")).toBe(false);
    expect(hasVariant("회담에 가자", "가자")).toBe(false);
    expect(hasVariant("인도적 지원 확대", "인도")).toBe(false);
    expect(hasVariant("인도주의 위기", "인도")).toBe(false);
    expect(hasVariant("구호품을 인도하다", "인도")).toBe(false);
    expect(hasVariant("인도네시아 자카르타", "인도")).toBe(false);
    expect(hasVariant("인도양 해역", "인도")).toBe(false);
    expect(hasVariant("가자미 구이", "가자")).toBe(false);
  });

  it("실제 나라를 가리키는 문맥은 그대로 잡는다", () => {
    expect(hasVariant("수단 내전 격화", "수단")).toBe(true);
    expect(hasVariant("수단이 휴전에 합의", "수단")).toBe(true);
    expect(hasVariant("가자 지구 휴전 협상", "가자")).toBe(true);
    expect(hasVariant("이스라엘-가자 전쟁", "가자")).toBe(true);
    expect(hasVariant("인도 정부, 관세 인하", "인도")).toBe(true);
    expect(hasVariant("인도를 압박하는 미국", "인도")).toBe(true);
  });

  it("이란 기사의 「외교적 수단」이 수단(Sudan) 휴전 마켓에 붙지 않는다", () => {
    const text = "이란, 외교적 수단으로 휴전 협상 재개 모색";
    const ids = matchKeywordIds(text);
    expect(ids).not.toContain("sudan");
    expect(ids).toContain("iran");
    const sudanMarket = {
      ids: ["sudan", "ceasefire"],
      subjectIds: ["sudan"],
      entityIds: ["sudan"],
      actionIds: ["ceasefire"],
      topic: "conflict" as const,
    };
    expect(matchMarketSignal(text, sudanMarket).ok).toBe(false);
    expect(matchMarketSignal("수단 내전 휴전 협상 재개", sudanMarket).ok).toBe(true);
  });

  it("「…로 가자」·「인도적 지원」도 해당 마켓에 붙지 않는다", () => {
    expect(matchKeywordIds("이란으로 가자")).not.toContain("gaza");
    expect(matchKeywordIds("가자 지구 휴전")).toContain("gaza");
    expect(matchKeywordIds("인도적 지원 확대")).not.toContain("india");
    expect(matchKeywordIds("인도 정부, 미사일 시험")).toContain("india");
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

describe("주체·별칭 사전 — 실제 기사·문서 표기", () => {
  it("공식문서가 쓰는 정식 나라 이름을 같은 주체로 본다", () => {
    expect(matchKeywordIds("Statement on the Islamic Republic of Iran")).toContain("iran");
    expect(matchKeywordIds("The Russian Federation rejected the proposal")).toContain("russia");
    expect(matchKeywordIds("PRC Coast Guard patrols near Kinmen")).toContain("china");
    expect(matchKeywordIds("The Republic of Korea and Japan held talks")).toContain("south-korea");
  });

  it("약칭을 주체로 잡는다 — 미국·영국·유럽연합", () => {
    expect(matchKeywordIds("UK and EU weigh new sanctions")).toEqual(
      expect.arrayContaining(["united-kingdom", "europe"]),
    );
    expect(matchKeywordIds("Washington and London coordinate on tariffs")).toContain("united-states");
  });

  it("짧은 약칭이 다른 글 안에 우연히 들어가면 잡지 않는다", () => {
    // «us»는 대명사라 주체로 쓰지 않는다 — 미국은 U.S.·USA·Washington으로만 잡는다
    expect(matchKeywordIds("He told us the talks would resume")).not.toContain("united-states");
    // «EU»가 «Europe» 안에서 걸리면 안 된다(둘 다 같은 주체라 결과는 같지만 규칙은 지킨다)
    expect(hasVariant("europe", "eu")).toBe(false);
    // «mbs»가 다른 단어 안에서 걸리면 안 된다
    expect(matchKeywordIds("the new lambs arrived")).not.toContain("mbs");
  });

  it("마켓에 자주 나오는데 사전에 없던 나라·인물을 잡는다", () => {
    expect(matchKeywordIds("Vietnam and the United States signed a trade deal")).toEqual(
      expect.arrayContaining(["vietnam", "united-states"]),
    );
    expect(matchKeywordIds("Khamenei names a new commander")).toContain("khamenei");
    expect(matchKeywordIds("Netanyahu meets Trump in Washington")).toEqual(
      expect.arrayContaining(["netanyahu", "trump", "united-states"]),
    );
  });

  it("해협 이름이 바꿔 쓰인 기사도 같은 사안으로 본다", () => {
    const kw = resolveMarketKeywords(["Strait of Hormuz closed by December 31?"]);
    const signalMarket = { ids: kw.ids, subjectIds: kw.subjectIds, entityIds: kw.questionSubjectIds, actionIds: kw.actionIds };
    expect(matchKeywordIds("Tankers wait off Bandar Abbas as transits stop")).toContain("hormuz");
    expect(
      matchMarketFallback("Tankers wait off Bandar Abbas as transits stop", { ...signalMarket, topic: kw.topic }).ok,
    ).toBe(true);
  });
});

describe("theaterSubjectsPresent", () => {
  it("글에 그 무대 주체가 없으면 무대 표기를 믿지 않는다", () => {
    // 실데이터에서 middle-east로 분류된 기사
    expect(
      theaterSubjectsPresent("Trump: I talked to Putin, I want to see a permanent ceasefire in Ukraine", "middle-east"),
    ).toBe(false);
    // 실데이터에서 china-taiwan으로 분류된 기사
    expect(theaterSubjectsPresent("Wheat Extends Drop on Argentina Outlook, Ukraine 'Holiday' Truce", "china-taiwan")).toBe(
      false,
    );
  });

  it("자기 무대 주체가 나오면 표기를 믿는다", () => {
    expect(theaterSubjectsPresent("Exhibition on Japan's invasion of Northeast China opens in Liaoning", "japan")).toBe(true);
    expect(theaterSubjectsPresent("Taiwan drills simulate blocking the strait", "china-taiwan")).toBe(true);
    expect(theaterSubjectsPresent("Anything at all", null)).toBe(false);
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
