import { describe, expect, it } from "vitest";
import { fixKoreanTranslation, isKnownMistranslation, isMeaningFlip, prepareEnglishForKoreanMt } from "@/lib/news/translationKoPostEdit";

/** 뜻이 뒤집히는 오역 정답지 — 2026-12-23 15차 점검 실서버 제목 */
const FLIPPED: Array<[string, string]> = [
  ["Oil retreats from high as Trump rules out Iran strike", "트럼프가 이란 공격을 명령하면서 유가가 최고치 경신"],
  ["Watch Trump Says No Immediate Iran Strike Plan as Tanker Attacks Push Oil Higher", "트럼프, 즉각적인 이란 공격 계획 발표"],
  ["Gold Futures Fall To Rs 1.23 Lakh/10 Grams", "금 선물 1.23라크로 상승"],
  ["Italy Rejects Reports of Eurofighter Transfers to Ukraine", "이탈리아, 유로파이터의 우크라이나 이전 보도"],
];

const CORRECT: Array<[string, string]> = [
  ["European Gas Fluctuates as US Rules Out Immediate Strike on Iran", "미국이 이란에 대한 즉각적인 공격을 배제함에 따라 유럽 가스가 변동합니다"],
  ["Oil Prices Fall as Trump Plays Down Prospect of Imminent Military Action Against Iran", "트럼프가 이란에 대한 임박한 군사 행동 가능성을 무시하면서 유가 하락"],
  ["Watch Trump Says No Immediate Iran Strike Plan as Tanker Attacks Push Oil Higher", "트럼프가 유조선 공격으로 유가가 상승함에 따라 즉각적인이란 공격 계획은 없다고 말한 것을 지켜보십시오."],
  ["Simkus does not think this is the end of ECB rate hikes", "Simkus는 이것이 ECB 금리 인상의 끝이라고 생각하지 않습니다"],
  ["European Stocks Rise for a Fifth Day With Boost From Lower Oil", "유럽 증시는 유가 하락으로 5일 연속 상승"],
  ["Italy Rejects Reports of Eurofighter Transfers to Ukraine", "이탈리아, 유로파이터의 우크라이나 이전 보도 거부"],
  ["Tokyo stocks sag on concerns over US-China chip dispute, oil price rise", "도쿄 증시는 미중 칩 분쟁, 유가 상승 우려로 하락"],
  ["Gold Futures Fall To Rs 1.23 Lakh/10 Grams; Silver Prices Decline", "금 선물은 Rs 1.23 Lakh/10그램으로 하락했습니다. 은 가격 하락"],
  ["Asian Shares Are Mixed After Chip Stocks Sank on Wall Street", "월스트리트에서 칩 주식이 침몰한 후 아시아 주식이 엇갈리고 있습니다"],
  ["Russia Reports 852 Drones Intercepted Overnight", "러시아, 밤새 852대의 드론이 적발됐다고 보고"],
  ["IMF Clears $1.6 Billion for Ukraine, Greenlighting Second, Third Reviews", "IMF, 우크라이나에 16억 달러 승인"],
];

describe("뜻이 뒤집힌 번역 정답지 (15차 점검)", () => {
  it("부정·배제가 빠지거나 오르내림이 거꾸로면 잡는다", () => {
    expect(FLIPPED.filter(([en, ko]) => !isMeaningFlip(en, ko)).map(([en]) => en)).toEqual([]);
  });
  it("제대로 옮긴 번역은 건드리지 않는다", () => {
    expect(CORRECT.filter(([en, ko]) => isMeaningFlip(en, ko)).map(([en]) => en)).toEqual([]);
  });
  it("「Risks Return」은 번역기 전에 「resurface」로 풀고, 캐시된 「회복」은 고친다", () => {
    expect(prepareEnglishForKoreanMt("Rare Earth Shares In Focus As China Supply Risks Return")).toBe(
      "Rare Earth Shares In Focus As China Supply Risks resurface",
    );
    expect(
      fixKoreanTranslation(
        "MP Materials Stock And Other Rare Earth Shares In Focus As China Supply Risks Return",
        "중국 공급 위험이 회복됨에 따라 MP 재료 주식 및 기타 희토류 주식에 집중",
      ),
    ).toBe("중국 공급 위험이 다시 커지면서 MP머티리얼즈 주식 및 기타 희토류 주식에 집중");
    expect(prepareEnglishForKoreanMt("US rules out strike; oil retreats from high")).toBe("US excludes strike; oil falls back from high");
  });
});

describe("17차 점검 — 뜻이 뒤집히거나 망가진 번역", () => {
  it("규제를 말하는 원문이 「허용」으로 옮겨지면 원문을 둔다", () => {
    const src = "Japan moves to bring overseas cloud access to AI computing under export controls";
    expect(isMeaningFlip(src, "일본, 수출 통제 하에 AI 컴퓨팅에 대한 해외 클라우드 액세스 허용")).toBe(true);
    expect(isMeaningFlip(src, "일본, AI 컴퓨팅 해외 클라우드 접속을 수출 통제 대상에 포함")).toBe(false);
    expect(prepareEnglishForKoreanMt(src)).toBe("Japan moves to subject overseas cloud access to AI computing to export controls");
  });

  it("허락하는 말이 원문에 있으면 「허용」은 맞는 번역이다", () => {
    expect(isMeaningFlip("US eases curbs, allows Nvidia H20 sales to China", "미국, 규제 완화해 엔비디아 H20 대중 판매 허용")).toBe(false);
  });

  it("같은 구절을 되풀이한 제목 번역은 버린다", () => {
    expect(isMeaningFlip("Oil Holds Surge as Pick-Up in Vessel Attacks Endangers Supplies", "선박 공격으로 인한 석유 공급 급증으로 석유 공급 급증")).toBe(true);
    expect(prepareEnglishForKoreanMt("Oil Holds Surge as Pick-Up in Vessel Attacks Endangers Supplies")).toBe(
      "Oil keeps its Surge as rise in Vessel Attacks Endangers Supplies",
    );
  });

  it("긴 본문은 같은 이름이 두 번 나와도 버리지 않는다", () => {
    const body =
      "우크라이나 국방부는 러시아군의 공세가 이어지고 있다고 밝혔다. 우크라이나 국방부는 동부 전선에서 방어선을 유지하고 있으며 추가 지원을 요청했다고 덧붙였다.";
    expect(isMeaningFlip("Ukraine's defence ministry said Russian attacks continue and asked for more aid.", body)).toBe(false);
  });

  it("「rules out」을 「제외」로 옮긴 번역은 부정으로 본다", () => {
    expect(isMeaningFlip("Shafaq News..Oil slides after Trump rules out Iran strike", "샤팍 뉴스..트럼프가 이란 공격을 제외한 후 유가 하락")).toBe(false);
  });

  it("바다의 mine은 기뢰, 끊긴 power는 전력, 회사 이름은 그대로, 들끓은 쥐는 없던 게 아니다", () => {
    expect(fixKoreanTranslation("Third oil tanker hits mine, burns in Strait of Hormuz", "호르무즈 해협에서 세 번째 유조선이 지뢰로 손상되어 불탔습니다.")).toContain("기뢰");
    expect(fixKoreanTranslation("Landmine kills two farmers in Kharkiv region", "하르키우 지역에서 지뢰로 농민 2명 사망")).toContain("지뢰");
    expect(
      fixKoreanTranslation(
        "Those killed include a mother and two daughters, as a sustained attack on Kyiv cut power to thousands.",
        "키이우에 대한 지속적인 공격으로 권력이 수천 명으로 줄어들면서 어머니와 두 딸이 사망했습니다.",
      ),
    ).toContain("전력이");
    expect(fixKoreanTranslation("Opposition seeks power in snap vote", "야당, 조기 선거에서 권력 노려")).toContain("권력");
    expect(fixKoreanTranslation("MP Materials Stock In Focus As China Supply Risks Return", "MP 재료 주식에 집중")).toContain("MP머티리얼즈");
    expect(
      fixKoreanTranslation(
        "BYD Hungary Plant Workers Cite No Heat, No Hot Water and Rodents Before Halt",
        "BYD 헝가리 공장 근로자들은 가동 중단 전에 난방도, 온수도 없고 설치류도 없다고 언급",
      ),
    ).toBe("BYD 헝가리 공장 근로자들은 가동 중단 전에 난방도, 온수도 없고 설치류까지 나왔다고 언급");
  });

  it("「cut power to」·「Jolt」는 번역기에 넣기 전에 풀어 둔다", () => {
    expect(prepareEnglishForKoreanMt("Two LNG Tanker Attacks Near Hormuz Jolt European Gas Market")).toBe(
      "Two LNG Tanker Attacks Near Hormuz shake European Gas Market",
    );
    expect(prepareEnglishForKoreanMt("a sustained attack on Kyiv cut power to thousands.")).toBe("a sustained attack on Kyiv cut electricity to thousands.");
  });

  it("18차 점검: 병합된 크림·칩 법안·공급 위협·가스 하락·자금 승인·공중급유기·큰 대가·상호 결제", () => {
    expect(isMeaningFlip("Ukrainian drones intercepted overnight over Russia-annexed Crimea", "우크라이나 드론이 밤새 크림 반도를 합병했다")).toBe(true);
    expect(isMeaningFlip("Russia annexed Crimea in 2014, Kyiv recalls", "러시아는 2014년 크림 반도를 합병했다고 키이우가 회고")).toBe(false);
    expect(prepareEnglishForKoreanMt("Drones intercepted over Russia-annexed Crimea")).toBe("Drones intercepted over Crimea (annexed by Russia)");
    expect(prepareEnglishForKoreanMt("Senate Advances Chip Export Bill")).toBe("Senate Advances Chip Export legislation");
    expect(prepareEnglishForKoreanMt("Until the bill is paid, grief waits")).toBe("Until the bill is paid, grief waits");
    expect(fixKoreanTranslation("Senate Advances Chip Export Bill", "상원, 칩 수출 비용 진전")).toBe("상원, 칩 수출 법안 진전");
    expect(fixKoreanTranslation("Until the bill is paid, grief waits behind closed doors", "청구서가 지불될 때까지 슬픔은 기다린다")).toContain("청구서");
    expect(isMeaningFlip("Oil Holds Surge as Pick-Up in Vessel Attacks Endangers Supplies", "선박 공격 증가로 석유 공급 급증 유지")).toBe(true);
    expect(isMeaningFlip("OPEC+ agrees to boost supply as prices surge", "OPEC+, 가격 급등에 공급 증가 합의")).toBe(false);
    expect(prepareEnglishForKoreanMt("European Gas Drops as US Rules Out Immediate Strike on Iran")).toContain("Gas falls");
    expect(fixKoreanTranslation("European Gas Drops as US Rules Out Immediate Strike on Iran", "미국이 이란에 대한 즉각 공격을 제외함에 따라 유럽 가스 투하")).toContain("가스 하락");
    expect(fixKoreanTranslation("Israel drops leaflets over Gaza", "이스라엘, 가자에 전단 투하")).toContain("투하");
    expect(fixKoreanTranslation("IMF Clears $1.6 Billion for Ukraine, Greenlighting Second, Third Reviews", "IMF, 우크라이나에 16억 달러 청산")).toContain("16억 달러 승인");
    expect(fixKoreanTranslation("China orders Russian Il-78MK-90A tankers, industry source says", "중국, 러시아 Il-78MK-90A 유조선 주문")).toContain("공중급유기");
    expect(fixKoreanTranslation("Two oil tankers hit mines near Hormuz", "유조선 2척 기뢰 피격")).toContain("유조선");
    expect(fixKoreanTranslation('Eisenkot threatened "heavy price": what is known about Iran\'s chemical weapons', 'Eisenkot는 "비싼 가격"을 위협했습니다')).toContain("큰 대가");
    expect(fixKoreanTranslation("Russia, India progress in mutual settlements — Indian exporters federation", "러시아, 인도 상호 합의 진전")).toContain("상호 결제");
    expect(prepareEnglishForKoreanMt("Cost of living crisis deepens in Iran, year on from protests")).toContain("one year after protests");
  });

  it("19차 점검: 러시아 중앙은행 지표 이름·궐석·analyst calls·ahead of", () => {
    expect(fixKoreanTranslation("Ставка RUONIA", "루오니아 평가하기")).toBe("RUONIA 금리");
    expect(fixKoreanTranslation("Ставки группы MIACR", "MIACR 단체 요금")).toBe("MIACR 금리");
    expect(fixKoreanTranslation("Индекс и срочная версия RUONIA", "색인 및 긴급 버전 RUONIA")).toBe("지수 및 기간물 RUONIA");
    expect(fixKoreanTranslation("Russian court sentences journalist in absentia to 8 years", "러시아 법원, 언론인에게 부재중에 징역 8년 선고")).toContain("궐석으로");
    expect(prepareEnglishForKoreanMt("Stock Futures Largely Steady Ahead of U.S. Inflation Data")).toBe("Stock Futures Largely Steady in the run-up to U.S. Inflation Data");
    expect(prepareEnglishForKoreanMt("Analyst calls: Nvidia, Tesla, Apple")).toBe("analyst forecasts: Nvidia, Tesla, Apple");
    expect(prepareEnglishForKoreanMt("Analyst calls Nvidia a buy")).toBe("Analyst calls Nvidia a buy");
    expect(isKnownMistranslation("Stock Futures Largely Steady Ahead of U.S. Inflation Data", "주식 선물은 미국 인플레이션 데이터보다 대체로 안정적입니다.")).toBe(true);
    expect(isKnownMistranslation("Gold is ahead of silver, more than doubling", "금은 은보다 두 배 이상")).toBe(false);
  });

  it("20차 점검: 반도체주·발표치·기업 사냥꾼·부스터 회수·1~3분기·궐석(러시아어)·left open", () => {
    expect(fixKoreanTranslation("Chip stocks slide after Nvidia downgrade", "엔비디아 하향 조정 후 칩 재고 하락")).toContain("칩주 하락");
    expect(prepareEnglishForKoreanMt("Chip stocks slide")).toBe("Chip shares slide");
    expect(fixKoreanTranslation("Treasuries steady before inflation print", "인플레이션 인쇄를 앞두고 국채 안정")).toContain("인플레이션 발표치");
    expect(fixKoreanTranslation("Corporate raider Carl Icahn", "기업 침입자 칼 아이칸")).toBe("기업 사냥꾼 칼 아이칸");
    expect(fixKoreanTranslation("SpaceX plans Starship booster catch", "스페이스X, 스타십 부스터 포획 계획")).toContain("부스터 회수");
    expect(fixKoreanTranslation("Ta Ya Electric posts record profit in first three quarters", "다산전선, 1분기 사상 최대 이익")).toContain("1~3분기");
    expect(fixKoreanTranslation("Свердлина арестовали заочно", "스베르들린, 결석으로 체포")).toBe("스베르들린, 궐석으로 체포");
    expect(isMeaningFlip("Trump left open how long he would give Hamas to disarm", "트럼프는 하마스에게 무장해제를 허용할 기간을 공개했다")).toBe(true);
  });
});
