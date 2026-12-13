import { describe, expect, it } from "vitest";
import { belongsToOtherTheater, isBriefWorthyDoc, isOffTopicStory, keepsInBrief } from "./koreaBriefScope";

describe("/korea 전선 안 걸러 내기 — 실서버에서 확인된 사례", () => {
  it("중동 칸에 들어온 미국 국내 기사를 뺀다", () => {
    expect(
      keepsInBrief(
        {
          title: "Cyberattacks target US unemployment insurance systems in at least 17 states",
          titleKo: "사이버 공격은 최소 17개 주에서 미국 실업 보험 시스템을 표적으로 삼습니다.",
        },
        "middle-east",
      ),
    ).toBe(false);
    expect(
      keepsInBrief(
        {
          title: "Immigration judges say DOJ pushed them to deport migrants, deny due process",
          titleKo: "이민 판사들은 법무부가 이민자들을 추방하라고 압력을 가하고 정당한 절차를 거부했다고 말했습니다.",
        },
        "middle-east",
      ),
    ).toBe(false);
    expect(
      keepsInBrief(
        {
          title: "Think tank warns Trump's immigration crackdown could shrink US population",
          titleKo: "트럼프의 이민 단속으로 미국 인구와 노동력이 줄어들 수 있다고 싱크탱크가 경고",
        },
        "middle-east",
      ),
    ).toBe(false);
  });

  it("대외 파장이 있는 미국 기사는 남긴다", () => {
    expect(
      keepsInBrief(
        {
          title: "US indicts IRGC hackers over cyberattacks on American banks",
          titleKo: "미국, 이란 IRGC 해커들을 미국 은행 사이버 공격 혐의로 기소",
        },
        "middle-east",
      ),
    ).toBe(true);
  });

  it("한반도·일본 칸의 관광·소비재·지방 정치 기사를 뺀다", () => {
    const cases = [
      { title: "Bohol targets Japan, China chartered flights in 2027", titleKo: "보홀은 2027년 일본, 중국 전세기를 목표로 하고 있다." },
      { title: "Tesla FSD South Korea: 183,407 China-Made Cars Wait", titleKo: "Tesla FSD 한국: 중국산 자동차 183,407대 대기" },
      {
        title: "Seoul Mayor Oh Se-hoon Holds One-Person Protest Against Impeachment",
        titleKo: "오세훈 서울시장 탄핵 반대 1인 시위",
      },
    ];
    for (const c of cases) expect(keepsInBrief(c, "korea"), c.title).toBe(false);
  });

  it("한반도·일본 칸의 안보 기사는 그대로 둔다", () => {
    const cases = [
      { title: "North Korea warns it will target Japan's long-range missile bases", titleKo: "북한, 일본의 장거리 무기 기지를 표적으로 삼을 것이라고 경고" },
      { title: "Kim Jong Un visits food equipment factory", titleKo: "김정은, 식료설비공장 현지지도" },
      { title: "CGTN poll: over 80% wary of Japan's defense budget surge", titleKo: "CGTN 여론조사: 일본의 국방비 급증에 대해 80% 이상이 경계를 촉구" },
    ];
    for (const c of cases) expect(keepsInBrief(c, "korea"), c.title).toBe(true);
  });

  it("일본 신문의 우크라이나 기사가 한반도·일본 칸에 오면 뺀다(발행처 이름은 단서로 치지 않는다)", () => {
    const item = {
      title: "Trump, on eve of G20 summit, urges Zelenskiy to agree to peace deal",
      titleKo: "트럼프, G20 정상회담 전날 젤렌스키에게 평화협정 합의 촉구",
      summary: "Trump, on eve of G20 summit, urges Zelenskiy to agree to peace deal The Japan Times",
      source: "The Japan Times",
    };
    expect(belongsToOtherTheater("japan", `${item.title} ${item.summary}`)).toBe(false);
    expect(keepsInBrief(item, "japan")).toBe(false);
  });

  it("날씨·교통 단신은 뺀다", () => {
    expect(isOffTopicStory("일기예보: 비가 다시 내리고, 홍수와 침수 우려가 있습니다.")).toBe(true);
    expect(isOffTopicStory("5시간 후: Ayalon 차선이 양방향으로 개방되었습니다.")).toBe(true);
  });

  it("폭우·홍수 보도라도 사건 단서가 있으면 남긴다", () => {
    expect(isOffTopicStory("Flooding in Gaza displaces thousands as ceasefire holds")).toBe(false);
  });

  it("해협·항로 이야기에 붙은 교통·날씨 낱말은 사건을 삼키지 않는다", () => {
    expect(isOffTopicStory("Red Sea traffic falls as Houthi attacks continue")).toBe(false);
    expect(isOffTopicStory("Hormuz shipping lanes reopened after tanker seizure")).toBe(false);
    expect(isOffTopicStory("홍해 통항량 감소, 선박 공격 이어져")).toBe(false);
  });

  it("사건 보도는 건드리지 않는다", () => {
    const cases = [
      "이라크 알 자이디, 주르프 알 사카르 철수 마감 시한으로 민병대의 결의 시험",
      "IRGC는 Bushehr 상공을 비행하는 미국 MQ-9 드론이 격추되었다고 주장합니다.",
      "베이루트 극장에서 이스라엘의 헤즈볼라 장치 폭발 생존자들이 자신의 이야기를 들려줍니다.",
    ];
    for (const t of cases) expect(isOffTopicStory(t), t).toBe(false);
  });
});

describe("공식 문서 — 스포츠·문화 단신 제외", () => {
  it("이란 국영통신의 역도 단신을 뺀다", () => {
    expect(
      isBriefWorthyDoc({
        title: "Iranian female weightlifter sets three records at Qatar Cup",
        titleKo: "이란 여자 역도 선수, 카타르컵에서 3개의 기록을 세웠습니다.",
        summary: "Tehran, IRNA – An Iranian female weightlifter has delivered an impressive performance at the 11th Qatar International Weightlifting Cup.",
      }),
    ).toBe(false);
  });

  it("외교·안보 문서는 남긴다", () => {
    expect(
      isBriefWorthyDoc({
        title: "Joint Statement by the State of Qatar and the Kingdom of the Netherlands",
        titleKo: "카타르 국가와 네덜란드 왕국의 공동 성명",
      }),
    ).toBe(true);
    expect(
      isBriefWorthyDoc({
        title: "Ukraine: WHO delivers trauma kits as casualties surge",
        titleKo: "우크라이나: 사상자 급증에 WHO, 외상 키트 제공",
      }),
    ).toBe(true);
  });
});
