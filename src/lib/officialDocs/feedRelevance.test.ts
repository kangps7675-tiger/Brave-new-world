import { describe, expect, it } from "vitest";
import { securityRelevant } from "./feedRelevance";

describe("의회·정부·기구 일반 피드 관련성 필터", () => {
  it("국방·외교·안보·제재·수출통제·관세·통상·대외원조·핵·에너지·거시 항목을 남긴다", () => {
    // 영어
    expect(securityRelevant("National Defense Authorization Act for Fiscal Year 2027")).toBe(true);
    expect(securityRelevant("Council adopts new sanctions package against Russia")).toBe(true);
    expect(securityRelevant("Commission proposes export controls on advanced computing chips")).toBe(true);
    expect(securityRelevant("United States imposes tariffs on steel imports under Section 232")).toBe(true);
    expect(securityRelevant("Ukraine Security Supplemental Appropriations Act")).toBe(true);
    expect(securityRelevant("IAEA Director General Statement on Situation in Ukraine")).toBe(true);
    expect(securityRelevant("Inflation, households, and central banks around the world")).toBe(true);
    expect(securityRelevant("Global Nuclear Power Development Outlook")).toBe(true);
    // 한국어
    expect(securityRelevant("[보도자료] 국회의장, 외교안보 국책연구기관 공동학술회의 참석")).toBe(true);
    expect(securityRelevant("「2027년도 예산안 심의결과」 발간")).toBe(true);
    expect(securityRelevant("국회예산정책처 경제동향 & 이슈")).toBe(true);
    // 일본어
    expect(securityRelevant("防衛政策｜防衛産業基盤戦略についてを掲載")).toBe(true);
    expect(securityRelevant("日米関税合意に基づく対米投資 : その現状と課題")).toBe(true);
    // 독일어
    expect(securityRelevant("Verteidigungsetat: Bundeswehr erhält neue Munition")).toBe(true);
    expect(securityRelevant("Sanktionen gegen Russland verlängert")).toBe(true);
    // 프랑스어
    expect(securityRelevant("Commission de la défense nationale et des forces armées")).toBe(true);
    expect(securityRelevant("Projet de loi autorisant la ratification d'une convention")).toBe(true);
    // 스페인어
    expect(securityRelevant("Comunicado de condena de los ataques rusos contra objetivos civiles en Ucrania")).toBe(true);
    // 이탈리아어
    expect(securityRelevant("Conversazione telefonica con il Primo Ministro dello Stato di Israele")).toBe(true);
    // 스웨덴어·노르웨이어
    expect(securityRelevant("Ukraina och Moldavien är ett steg närmare EU-medlemskap")).toBe(true);
    expect(securityRelevant("Norway provides NOK 200 million to strengthen nuclear safety and security in Ukraine")).toBe(true);
  });

  it("일반 민생·지역 잡무·행사 안내는 버린다", () => {
    expect(securityRelevant("주간식단표(2026. 12. 21 ~ 12. 27)")).toBe(false);
    expect(securityRelevant("기자회견 일정(21일, 월)")).toBe(false);
    expect(securityRelevant("[보도참고자료] 금주의 세미나 소개(26.12.21.~26.12.25.)")).toBe(false);
    expect(securityRelevant("국민의 희망이 담긴 국민동의청원 소개")).toBe(false);
    expect(securityRelevant("Parking FAQs")).toBe(false);
    expect(securityRelevant("Hospice Funding Bill")).toBe(false);
    expect(securityRelevant("Highways (Financing) Bill")).toBe(false);
    expect(securityRelevant("SBA Disaster Loans: Rule Change Was Associated with Higher Approval Rates")).toBe(false);
    expect(securityRelevant("Intercity Passenger Rail: Some Lessons from the Northeast Corridor Commission")).toBe(false);
    expect(securityRelevant("Akkreditierungsstelle vom 24. bis 31. Dezember 2026 geschlossen")).toBe(false);
    expect(securityRelevant("Medienöffentlicher Termin von Bundestagspräsidentin Julia Klöckner")).toBe(false);
    expect(securityRelevant("Rinnovato il Comitato nazionale per la bioetica", "Con Decreto del Presidente del Consiglio dei Ministri.")).toBe(false);
    expect(securityRelevant("Il Sottosegretario Mantovano a Palermo per la riapertura dell'Aula liturgica")).toBe(false);
    expect(securityRelevant("Compte rendu de réunion n° 21 - Commission des affaires sociales")).toBe(false);
    expect(securityRelevant("Statsministern håller jultal")).toBe(false);
    expect(securityRelevant("")).toBe(false);
  });

  it("줄바꿈·HTML 조각·HTML 엔티티가 섞여도 같은 판정을 낸다", () => {
    expect(securityRelevant("Council approves <b>sanctions</b>\nagainst&nbsp;Russia")).toBe(true);
    expect(securityRelevant("&lt;tag&gt; only markup")).toBe(false);
  });
});
