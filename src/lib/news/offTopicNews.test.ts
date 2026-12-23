import { describe, expect, it } from "vitest";
import { classifyDomesticNonSecurityNoise, isOffTopicNewsItem } from "@/lib/news/domesticNonSecurityNoise";

/** 2026-12-20 2차 점검에서 「검증됨」 목록에 앉아 있던 주제 밖 기사 꼴 */
describe("주제 밖 기사", () => {
  it("발행처 칸이 review인 맛집 기사를 뺀다", () => {
    expect(
      isOffTopicNewsItem({ title: "This Tel Aviv spot serves the city's juiciest burger", publisher: "review" }),
    ).toBe(true);
  });

  it("카테고리가 없어도 버거집 리뷰 꼴이면 뺀다", () => {
    expect(classifyDomesticNonSecurityNoise("Restaurant review: we tried the new kosher burger joint in Jerusalem")).toBe(
      "review",
    );
  });

  it("인도 크리켓 기사는 속보 후보뿐 아니라 목록에서도 빠진다", () => {
    expect(isOffTopicNewsItem({ title: "India beat South Africa by 7 wickets in second T20I" })).toBe(true);
  });

  it("유타 데이터센터 세금 감면 기사를 뺀다", () => {
    expect(
      classifyDomesticNonSecurityNoise("Utah lawmakers weigh new tax breaks for data centers as power demand grows"),
    ).toBe("local-tax");
  });

  it("라마트간 전기자전거 부상 기사를 뺀다", () => {
    expect(classifyDomesticNonSecurityNoise("E-bike rider seriously injured in Ramat Gan")).toBe("accident");
  });

  it("전쟁 낱말이 있으면 남긴다", () => {
    expect(isOffTopicNewsItem({ title: "Drone strike hits restaurant in Kharkiv, 4 killed" })).toBe(false);
    expect(isOffTopicNewsItem({ title: "Russia raises taxes to fund war effort" })).toBe(false);
    expect(isOffTopicNewsItem({ title: "Iran sanctions bill passes as lawmakers weigh tax credits" })).toBe(false);
  });
});

/** 2026-12-23 5차 점검에서 실서버 `verified`에 남아 있던 주제 밖 기사(구글 뉴스 요약에 발행처 이름이 붙는다) */
describe("5차 점검의 주제 밖 기사", () => {
  it("데이터센터 개발·업계 기사를 뺀다", () => {
    for (const [title, publisher] of [
      ["Toronto halts large AI and cloud data center projects for two years", "TechRadar"],
      ["Cash amassed for data centers makes it harder to build anything else", "The Business Journals"],
      ["Jonathan Kraft says family will respect local wishes on Sutton data center proposal", "The Boston Globe"],
      ["Chastened by the US midterms, data center industry tries to win over wary Americans", "Reuters"],
    ]) {
      expect(isOffTopicNewsItem({ title, publisher, summary: `${title} ${publisher}` })).toBe(true);
    }
  });

  it("데이터센터가 공격·제재 기사에 나오면 남긴다", () => {
    expect(isOffTopicNewsItem({ title: "Iranian drone strike hits Gulf data center, knocking cloud services offline" })).toBe(
      false,
    );
    expect(isOffTopicNewsItem({ title: "US tightens export controls on AI chips bound for Gulf data centers" })).toBe(false);
  });

  it("스포츠 매체의 선수 기록 기사는 종목 이름이 없어도 뺀다", () => {
    expect(
      isOffTopicNewsItem({
        title: "Vaibhav Sooryavanshi Breaks 15-Year-Old Record With Debut In India",
        publisher: "NDTV Sports",
        summary: "Vaibhav Sooryavanshi Breaks 15-Year-Old Record With Debut In India NDTV Sports",
      }),
    ).toBe(true);
  });

  it("스포츠 매체라도 전장 낱말이 있으면 남긴다", () => {
    expect(
      isOffTopicNewsItem({ title: "Missile strike near Kharkiv stadium kills two", publisher: "Sky Sports" }),
    ).toBe(false);
  });

  it("교통·여권 같은 이름은 스포츠 매체가 아니다", () => {
    expect(isOffTopicNewsItem({ title: "Russia bans foreign passports for officials", publisher: "Transport Weekly" })).toBe(
      false,
    );
  });

  it("대기오염 기사를 뺀다", () => {
    expect(
      isOffTopicNewsItem({
        title: "Pollution knows no borders: T bears South India’s highest cross-border burden",
        publisher: "The Times of India",
      }),
    ).toBe(true);
  });

  it("전쟁 피해로 생긴 오염 기사는 남긴다", () => {
    expect(isOffTopicNewsItem({ title: "Oil spill pollution spreads after tanker struck off Yemen" })).toBe(false);
  });

  it("같은 점검에서 본 안보 기사는 남긴다", () => {
    for (const title of [
      "55 out of 62 roads along India-China border completed with 100% connectivity: PAC report",
      "Alberta government portals, digital systems go offline in wake of cyberattack",
      "Nvidia chips found in Iranian drone that attacked US soldiers",
      "North Korea’s biggest steel plant can’t run without China",
    ]) {
      expect(isOffTopicNewsItem({ title })).toBe(false);
    }
  });
});

describe("전략 투자 데이터센터 기사는 남긴다", () => {
  it("국부펀드·국영 자본이 데이터센터에 돈을 넣는 기사", () => {
    expect(
      isOffTopicNewsItem({ title: "Saudi PIF takes stake in Asian data center operator" }),
    ).toBe(false);
  });
});

describe("데이터센터 기업 투자는 경제 칸에 남긴다 (2026-12-23 필성 지적)", () => {
  const title = "Toronto halts large AI and cloud data center projects for two years";

  it("경제 피드 글은 빼지 않는다", () => {
    expect(isOffTopicNewsItem({ title, feedTopic: "economy" })).toBe(false);
  });

  it("지정학(defense) 피드 글은 여전히 뺀다", () => {
    expect(isOffTopicNewsItem({ title, feedTopic: "defense" })).toBe(true);
    expect(isOffTopicNewsItem({ title })).toBe(true);
  });

  it("경제 피드라도 다른 갈래의 소음은 그대로 뺀다", () => {
    expect(isOffTopicNewsItem({ title: "Pollution knows no borders: T bears South India’s highest cross-border burden", feedTopic: "economy" })).toBe(true);
  });
});

describe("재점검에서 본 생활·연예·광고 기사 (2026-12-23)", () => {
  const off = (title: string, extra: Record<string, string> = {}) =>
    isOffTopicNewsItem({ title, feedTopic: "defense", ...extra });

  it("연말 쇼핑 사기 주의보는 요약에 security가 있어도 뺀다", () => {
    expect(
      off("UAE shoppers warned about festive scams targeting late rush to buy Christmas gifts", {
        summary:
          "A request to pay Dh5 to have a Christmas present redelivered could lead to criminals gaining access to your bank details, cyber security experts have warned.",
      }),
    ).toBe(true);
  });

  it("배우 부고는 번역 제목으로도 뺀다", () => {
    expect(
      off("השחקן והבמאי זוכה האוסקר קלינט איסטווד הלך לעולמו בגיל 96", {
        titleKo: "오스카상을 수상한 배우이자 감독인 클린트 이스트우드가 96세의 나이로 세상을 떠났습니다.",
      }),
    ).toBe(true);
  });

  it("브랜드 광고 영상, 올해의 한자, 와인 수출, 휴머노이드 공개를 뺀다", () => {
    expect(off('China Moutai Unveils Global Brand Campaign Film "The Art of Nature"')).toBe(true);
    expect(off("China unveils domestic, int'l characters, words for year 2026")).toBe(true);
    expect(off("Japan's Mercian to export affordable domestically-produced wine to Taiwan")).toBe(true);
    expect(off("South Korea's KNR System Unveils Full-Body 'Super Humanoid' Robot That Lifts 600kg")).toBe(true);
  });

  it("국장·장관 사망이나 무기 수출은 남긴다", () => {
    expect(off("Former CIA director dies at 81")).toBe(false);
    expect(off("North Korea to export ballistic missiles to Russia, officials say")).toBe(false);
    expect(off("Ukraine unveils combat robots for front-line logistics")).toBe(false);
  });

  it("경제 피드의 연말 소비 기사는 남긴다", () => {
    expect(isOffTopicNewsItem({ title: "US holiday shopping season sales rise 4%", feedTopic: "economy" })).toBe(false);
  });
});

describe("번역이 빠진 히브리어 부고 (2026-12-23)", () => {
  it("원문 제목만 있어도 배우 부고는 뺀다", () => {
    expect(
      isOffTopicNewsItem({ title: "השחקן והבמאי זוכה האוסקר קלינט איסטווד הלך לעולמו בגיל 96", feedTopic: "defense" }),
    ).toBe(true);
  });
});

describe("기업 제휴·기록 기사·제도 안내문 (2026-12-23 재점검)", () => {
  const off = (title: string, feedTopic = "defense") => isOffTopicNewsItem({ title, feedTopic });
  it("안보 목록에서 뺀다", () => {
    expect(off("South Korea's SK Telecom and Singtel Extend 6G Alliance for 3 Years... Joint Autonomous Network Trials Through 2029")).toBe(true);
    expect(off("K-SURE Backs Doosan Enerbility’s 86.6 Billion-Won AI Factory Upgrade")).toBe(true);
    expect(off('Japan business group says China visit key step despite "tough" demands')).toBe(true);
    expect(off("Japan PM Murayama resolved to visit bridge where China war began during 1995 trip: archive")).toBe(true);
    expect(off("Условия предоставления кредитов постоянного действия")).toBe(true);
  });
  it("안보 기사와 경제 피드는 건드리지 않는다", () => {
    expect(off("Hanwha extends alliance with Lockheed on missile production")).toBe(false);
    expect(off("K-SURE Backs Doosan Enerbility’s 86.6 Billion-Won AI Factory Upgrade", "economy")).toBe(false);
    expect(off("Банк России принял решение снизить ключевую ставку")).toBe(false);
    expect(off("Taiwan tracks 17 Chinese military aircraft, 6 naval ships")).toBe(false);
  });
});
