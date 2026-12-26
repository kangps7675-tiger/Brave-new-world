import { describe, expect, it } from "vitest";
import { classifyDomesticNonSecurityNoise } from "@/lib/news/domesticNonSecurityNoise";
import { isEconomySoftNoise } from "@/lib/news/economyGenres";
import { fixKoreanTranslation } from "@/lib/news/translationKoPostEdit";

describe("29차 2부: 번역", () => {
  it("Air Force tankers는 공중급유기, 겹침·조사도 고친다", () => {
    expect(fixKoreanTranslation("More Than Dozen Air Force Tankers Land in Florida", "공군 유조선 10여 대 플로리다 착륙")).toBe("공군 공중급유기 10여 대 플로리다 착륙");
    expect(fixKoreanTranslation("More than a dozen Air Force refueling tankers landed at MacDill", "공중급유 유조선이 맥딜에 착륙했다")).toBe("공중급유기가 맥딜에 착륙했다");
    expect(fixKoreanTranslation("Oil tankers wait off Florida", "유조선이 플로리다 앞바다에서 대기")).toBe("유조선이 플로리다 앞바다에서 대기");
  });
  it("물대포·벤그비르", () => {
    expect(fixKoreanTranslation('המשטרה הפעילה מכת"זית נגד המפגינים, בן גביר הגיב', "경찰이 시위대를 향해 올리브 가지를 작동했고 Ben Gabir가 반응했다")).toBe("경찰이 시위대를 향해 물대포를 작동했고 벤그비르가 반응했다");
  });
});

describe("29차 2부: 잡기사", () => {
  it("트레이더판", () => {
    expect(isEconomySoftNoise("How to resell unwanted Christmas presents")).toBe(true);
    expect(isEconomySoftNoise("RivCo average gas price climbs for third day")).toBe(true);
    expect(isEconomySoftNoise("Riverside County gas prices rise again")).toBe(true);
    expect(isEconomySoftNoise("North Texas veterans receive AI-powered glasses")).toBe(true);
    expect(isEconomySoftNoise("Suez Campaign veteran became beloved Torah teacher")).toBe(true);
    expect(isEconomySoftNoise("New London man sentenced for evading tariffs on imported goods")).toBe(true);
    expect(isEconomySoftNoise("Suez Canal traffic falls as Houthi attacks resume")).toBe(false);
    expect(isEconomySoftNoise("US average gas price falls below $3 as crude slides")).toBe(false);
  });
  it("안보판", () => {
    expect(classifyDomesticNonSecurityNoise("צעיר נדקר במהלך קטטה בחניה בבאר שבע")).toBe("court");
    expect(classifyDomesticNonSecurityNoise("נהג אוטובוס הותקף על ידי נוסע בירושלים")).toBe("court");
    expect(classifyDomesticNonSecurityNoise("מחבל דקר עובר אורח בירושלים")).toBeNull();
    expect(classifyDomesticNonSecurityNoise("Florida man kills his wife and children before turning gun on himself")).toBe("court");
    expect(classifyDomesticNonSecurityNoise("The hidden beauty of Iranian architecture")).toBe("lifestyle");
    expect(classifyDomesticNonSecurityNoise("Iranian nuclear site architecture revealed in satellite images")).toBeNull();
  });
});
