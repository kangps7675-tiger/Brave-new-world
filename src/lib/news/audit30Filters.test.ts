import { describe, expect, it } from "vitest";
import { classifyDomesticNonSecurityNoise } from "@/lib/news/domesticNonSecurityNoise";
import { isEconomySoftNoise } from "@/lib/news/economyGenres";

describe("30차: 트레이더 잡기사(실제 제목)", () => {
  it("남은 것과 새로 들어온 것", () => {
    expect(isEconomySoftNoise("From combat at the Suez Canal to a life of Torah teaching")).toBe(true);
    expect(isEconomySoftNoise("New London man faces sentencing after admitting to tariff fraud")).toBe(true);
    expect(isEconomySoftNoise("What to expect in the oil and gas market in 2020")).toBe(true);
    expect(isEconomySoftNoise("Meta AI White Paper: Why Faster Marketing Output Is Not Enough")).toBe(true);
  });
  it("남길 것", () => {
    expect(isEconomySoftNoise("Natural Gas Price Forecast 2027: Storage Surplus Keeps Sellers in Control")).toBe(false);
    expect(isEconomySoftNoise("Persistent inflation keeps Fed on track for further rate hikes in 2027")).toBe(false);
    expect(isEconomySoftNoise("Suez Canal traffic falls as Houthi attacks resume")).toBe(false);
    expect(isEconomySoftNoise("US imposes tariffs on Chinese steel over customs fraud concerns")).toBe(false);
  });
});

describe("30차: 안보 잡기사(실제 제목)", () => {
  it("지역 흉기·부상, 가족 살해, 마약 반대 서약", () => {
    expect(classifyDomesticNonSecurityNoise("צעיר כבן 20 נדקר למוות בעילוט")).toBe("court");
    expect(classifyDomesticNonSecurityNoise("גבר בן 27 נפצע קשה סמוך לבאר שבע")).toBe("court");
    expect(classifyDomesticNonSecurityNoise("Florida man calls police on himself after allegedly killing his family")).toBe("court");
    expect(classifyDomesticNonSecurityNoise("5K youngsters take anti-drug pledge at Punjabi agriculture varsity summit")).toBe("lifestyle");
  });
  it("남길 것", () => {
    expect(classifyDomesticNonSecurityNoise("צעיר כבן 20 נדקר בפיגוע בירושלים")).toBeNull();
    expect(classifyDomesticNonSecurityNoise("BSF seizes drone-dropped heroin on Punjab border")).toBeNull();
  });
});
