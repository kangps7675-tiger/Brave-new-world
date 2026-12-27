import { describe, it, expect } from "vitest";
import { classifyDomesticNonSecurityNoise } from "@/lib/news/domesticNonSecurityNoise";
import { isEconomySoftNoise } from "@/lib/news/economyGenres";
import { fixKoreanTranslation, isMeaningFlip, prepareEnglishForKoreanMt } from "@/lib/news/translationKoPostEdit";

// 26~28차 점검: 군사·시장 용어 오역, 뒤집힘, 잡기사
describe("26~28차 점검: 용어 오역", () => {
  it.each([
    ["Qatar LNG ship strike disrupts exports", "카타르 LNG선 파업으로 수출 차질", "카타르 LNG선 공격으로 수출 차질"],
    ["Mines or a Bluff? Iran's Hormuz threat", "광산인가 허세인가? 이란의 호르무즈 위협", "기뢰인가 허세인가? 이란의 호르무즈 위협"],
    ["Major Houthi Offensive in Marib", "Houthi 소령의 공세", "대규모 Houthi 공세"],
    ["Indonesia Denies It Is Receiving S-400", "인도네시아, S-400 인수 거부", "인도네시아, S-400 인수 부인"],
    ["The draw left inventories below average", "무승부 때문에 재고는 평균 이하", "감소 때문에 재고는 평균 이하"],
    ["F-35s or Jobs: U.S. Ambassador Accused of Pressuring Belgium", "F-35 아니면 일자리: 미국 대사, 벨기에에 압력을 가한 혐의로 기소", "F-35 아니면 일자리: 미국 대사, 벨기에에 압력을 가한 혐의를 받아"],
    ["Export controls create a glut of secondhand Nvidia AI chips", "수출 통제로 중고 Nvidia AI 칩이 과잉 생산됩니다", "수출 통제로 중고 Nvidia AI 칩이 공급 과잉"],
    ["Ukraine gets Archer howitzers", "우크라이나, 궁수 곡사포 확보", "우크라이나, 아처 자주포 확보"],
    ["Maldives eases curbs on imports", "몰디브, 수입 연석 완화", "몰디브, 수입 규제 완화"],
    ["Sanctions target Russian oligarchs", "제재, 러시아 과두제 겨냥", "제재, 러시아 올리가르히 겨냥"],
    ["Ministry Staff Cut", "사역 직원 감축", "부처 직원 감축"],
    ["China Hands Pricing Power to Refiners Outside China", "중국 밖 정유업체에 가격 결정력 넘겨", "중국 밖 정제업체에 가격 결정력 넘겨"],
    ["Drone shot down over Kharkiv – military", "하르키우 상공서 드론 격추 – 군사", "하르키우 상공서 드론 격추 – 군 당국"],
  ])("%s", (src, ko, want) => expect(fixKoreanTranslation(src, ko)).toBe(want));

  it("노조 파업·광물 광산·사람 이름 소령은 그대로", () => {
    expect(fixKoreanTranslation("Dockworkers strike at Port of Antwerp", "앤트워프항 부두 노동자 파업")).toBe("앤트워프항 부두 노동자 파업");
    expect(fixKoreanTranslation("Copper mines in Chile halt output", "칠레 구리 광산 생산 중단")).toBe("칠레 구리 광산 생산 중단");
    expect(fixKoreanTranslation("Major John Smith killed", "존 스미스 소령 사망")).toBe("존 스미스 소령 사망");
    expect(fixKoreanTranslation("Prosecutors charged and accused him", "검찰이 그를 기소")).toBe("검찰이 그를 기소");
  });
  it("회사 이름 없는 stock도 주식", () => {
    expect(fixKoreanTranslation("We're scooping up more of this unloved consumer staples stock", "우리는 사랑받지 못하는 필수 소비재 재고를 더 많이 사들이고 있습니다")).toBe("우리는 사랑받지 못하는 필수소비재 주식을 더 많이 사들이고 있습니다");
  });
  it("용어집", () => {
    expect(prepareEnglishForKoreanMt("Tanker Hit Off Jubail")).toBe("Tanker was Hit Off Jubail");
    expect(prepareEnglishForKoreanMt("I'm Staying Long Through The Chip Ban")).toContain("keeping a long (buy) position");
    expect(prepareEnglishForKoreanMt("U.S. Natural Gas Inventories Post 101 Bcf Weekly Draw")).toContain("show a 101 Bcf Weekly decline");
    expect(prepareEnglishForKoreanMt("Russia Hammers Kyiv")).toBe("Russia heavily bombards Kyiv");
  });
});

describe("26~28차 점검: 뜻 뒤집힘", () => {
  it("피격이 「공격했다」", () => {
    expect(isMeaningFlip("Tanker Hit Off Jubail", "유조선이 Jubail을 공격했습니다")).toBe(true);
    expect(isMeaningFlip("Tanker Hit Off Jubail", "유조선, 주바일 앞바다에서 피격")).toBe(false);
  });
  it("재고 draw가 「증가」", () => {
    expect(isMeaningFlip("U.S. Natural Gas Inventories Post 101 Bcf Weekly Draw", "미국 천연가스 재고량, 주간 101Bcf 증가 이후")).toBe(true);
    expect(isMeaningFlip("U.S. Natural Gas Inventories Post 101 Bcf Weekly Draw", "미국 천연가스 재고 주간 101Bcf 감소")).toBe(false);
  });
  it("히브리어 「참여하지 말라」가 「참여 촉구」", () => {
    const src = "אייזנקוט קרא לדרוזים לא להשתתף בהפגנת הימין";
    expect(isMeaningFlip(src, "아이젠코트, 드루즈족에게 우익 시위 참여할 것을 촉구")).toBe(true);
    expect(isMeaningFlip(src, "아이젠코트, 드루즈족에게 우익 시위에 참여하지 말라고 촉구")).toBe(false);
  });
});

describe("26~28차 점검: 트레이더판 잡기사", () => {
  it.each([
    "Portable Hair Straightener Market to Reach $1.2 Billion by 2032, CAGR 6.1%",
    "ASUS ROG gaming monitor gets 30% off on Amazon",
    "Letters to the editor: readers on the economy",
    "Are gas stations open on Christmas Day? Hours for Shell, BP",
    "Multifamily housing deal closes in Dallas",
    "Boxing Day sales start early as retailers slash prices",
    "Two killed in crash on Interstate 10 in Louisiana",
    "How much Oracle employees make: salaries revealed",
    "This Chevron dividend stock is one to buy and hold forever",
    "FedEx refunds couple after wedding dress delivery fails",
    "How to resell your unwanted Christmas gifts",
    "Germany's alcohol-free wine boom",
    "Hackers take over superyacht navigation",
    "The rise of AI memorial chatbots for dead relatives",
    "This consumer stock just went through a dramatic momentum shift. How to trade it from here",
    "XBRL: таксономия Банка России, справочник PL_Symbols",
  ])("거름: %s", (t) => expect(isEconomySoftNoise(t)).toBe(true));
  it.each([
    "Tesla robotaxi crash on highway prompts NHTSA probe",
    "Oligarch's superyacht seized under sanctions",
    "Oil rises as Hormuz tanker attacks escalate",
  ])("남김: %s", (t) => expect(isEconomySoftNoise(t)).toBe(false));
});

describe("26~28차 점검: 안보판 잡기사", () => {
  it.each([
    ["Veteran broadcaster dies at 84", "lifestyle"],
    ["Ashdod hotel development approved", "market"],
    ["Singer opens up in interview about new album", "lifestyle"],
    ["Nike opens pop-up store in Seoul", "lifestyle"],
    ["TV schedule: Harry Potter marathon tonight", "lifestyle"],
    ["Teen stowaway found on flight at Ben Gurion", "accident"],
    ["Sri Lanka navy rescues elephant stranded at sea", "lifestyle"],
    ["Samyang Foods opens new ramen factory", "market"],
  ])("%s → %s", (t, k) => expect(classifyDomesticNonSecurityNoise(t)).toBe(k));
  it("군 지휘관 부고는 남김", () => {
    expect(classifyDomesticNonSecurityNoise("Hezbollah commander killed in strike dies at 54")).toBeNull();
  });
});
