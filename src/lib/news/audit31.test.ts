import { describe, expect, it } from "vitest";
import { classifyDomesticNonSecurityNoise } from "@/lib/news/domesticNonSecurityNoise";
import { isEconomySoftNoise } from "@/lib/news/economyGenres";
import { isDailyDigest } from "@/lib/news/newsDesk";
import { fixKoreanTranslation, prepareEnglishForKoreanMt } from "@/lib/news/translationKoPostEdit";

describe("31차: 번역", () => {
  it("물대포 조사·벤그비르·촉구", () => {
    expect(fixKoreanTranslation('דוברו של בן גביר נעצר בהפגנה; מכת"זית הופעלה באיילון', "벤그비르의 대변인 체포. 물대포이 Ayalon에서 활성화")).toBe("벤그비르의 대변인 체포. 물대포가 Ayalon에서 활성화");
    expect(fixKoreanTranslation("מפגינים ירו זיקוקים; בן גביר קרא לחסום את הכביש", "Ben Gvir가 길을 막으라고 전화했습니다")).toBe("벤그비르가 길을 막으라고 촉구했습니다");
    expect(fixKoreanTranslation("Ben Gvir aide arrested", "Itamar 벤그비르 대변인 체포")).toBe("벤그비르 대변인 체포");
  });
  it("전력·외무장관·LNG·통화 발행", () => {
    expect(fixKoreanTranslation("Dnipro loses power after Russian attack", "드니프로는 러시아의 공격으로 권력을 잃었고")).toBe("드니프로는 러시아의 공격으로 전력이 끊겼고");
    expect(fixKoreanTranslation("Iran FM says nuclear policy unchanged", "이란 FM, 핵 정책 변함없어")).toBe("이란 외무장관, 핵 정책 변함없어");
    expect(fixKoreanTranslation("Tankers carrying Russian liquefied natural gas rush to EU", "러시아 액화천연가스(LPG)를 운반하는 유조선")).toBe("러시아 액화천연가스(LNG)를 운반하는 유조선");
    expect(fixKoreanTranslation("spending gap points to money printing", "지출 격차는 돈 인쇄를 가리킨다")).toBe("지출 격차는 통화 발행을 가리킨다");
  });
  it("attributed 규칙이 문장을 깨지 않는다", () => {
    expect(fixKoreanTranslation("Officials attributed the crash to an engine shortage", "당국은 엔진 부족 때문이라고 생각했습니다")).toBe("당국은 엔진 부족 때문이라고 봤습니다");
  });
  it("트레이더 관용구", () => {
    expect(prepareEnglishForKoreanMt("Alphabet Stock Is a Screaming Buy")).toContain("strong buy");
    expect(prepareEnglishForKoreanMt("he's building a new position in this AI chip stock")).toContain("buying a new stake");
    expect(prepareEnglishForKoreanMt("Silver Price Today: Fed Minutes After Holiday Bounce")).toContain("Federal Reserve meeting minutes");
    expect(prepareEnglishForKoreanMt("Economist projects continued FDI growth")).toContain("Economist forecasts");
  });
});

describe("31차: 안보판 잡기사", () => {
  it("거를 것", () => {
    expect(classifyDomesticNonSecurityNoise("ילד בן 10 נפצע קשה מירי בכפר כנא")).toBe("court");
    expect(classifyDomesticNonSecurityNoise("Man killed, toddler wounded in separate shootings in small Negev Bedouin town")).toBe("court");
    expect(classifyDomesticNonSecurityNoise("Western Wall rabbi attacked with pepper spray near holy site on Shabbat - report")).toBe("court");
    expect(classifyDomesticNonSecurityNoise("רב הכותל שמואל רבינוביץ ובני משפחתו הותקפו בגז פלפל בירושלים")).toBe("court");
    expect(classifyDomesticNonSecurityNoise("Star Alliance opens new launge in South Korea")).toBe("lifestyle");
    expect(classifyDomesticNonSecurityNoise("Losing religion: America's new Congress is still far more religious than its voters")).toBe("domestic-politics");
    expect(classifyDomesticNonSecurityNoise("VIDEO: Sri Lanka navy saves elephant from drowning at sea")).toBe("lifestyle");
    expect(classifyDomesticNonSecurityNoise("'We Cannot Fail': Bernie Sanders Declares All-Out War On Trump")).toBe("domestic-politics");
    expect(classifyDomesticNonSecurityNoise("Over 14,000 Ukrainians receive medical care through barrier-free healthcare project")).toBe("health");
    expect(classifyDomesticNonSecurityNoise("NuScale Power (NYSE: SMR) Stock Trades Below Its Own Cash Pile")).toBe("market");
    expect(isDailyDigest({ title: "Ukraine War News Today - Top Stories and Breaking Updates" })).toBe(true);
  });
  it("남길 것", () => {
    expect(classifyDomesticNonSecurityNoise("Palestinian terrorist pepper-sprayed soldiers at checkpoint")).toBeNull();
    expect(classifyDomesticNonSecurityNoise("ילד בן 10 נפצע קשה מירי רקטות בקריית שמונה")).toBeNull();
  });
});

describe("31차: 트레이더 잡기사", () => {
  it("순위 목록·한 해 돌아보기", () => {
    expect(isEconomySoftNoise("Pipeline contractors: nine ranked firms laying the region's crude, gas and subsea lines")).toBe(true);
    expect(isEconomySoftNoise("Flock protests, data center bans, social media lawsuits: 2026 raised the temp in Silicon Valley")).toBe(true);
  });
});
