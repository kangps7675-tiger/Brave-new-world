import { describe, expect, it } from "vitest";
import {
  hasCyrillicMilitaryTerm,
  normalizeKoMilitaryTerms,
  normalizeSourceMilitaryTerms,
} from "@/lib/militaryTerms";

/**
 * 실측 근거: 실서버 번역 API에 @kpszsu 실제 글을 넣으면
 *   "🏍 Реактивні БпЛА в напрямку Чорноморська…" → "…방향으로 제트 UAV."
 *   "🚀КАБи на Донеччину…" → "KAB에서 도네츠크 지역…까지"  (지명 KAB으로 오역)
 * 가 나왔다. 약어를 번역 전에 풀어 쓰면 같은 번역기가 "제트 드론", "…에 대한 유도 폭탄"으로 옮긴다.
 */
describe("번역 전 원문 약어 풀어쓰기", () => {
  it("БпЛА를 безпілотник으로 바꾼다", () => {
    expect(normalizeSourceMilitaryTerms("🏍 Реактивні БпЛА в напрямку Чорноморська")).toBe(
      "🏍 Реактивні безпілотник в напрямку Чорноморська",
    );
    expect(normalizeSourceMilitaryTerms("1738 БПЛА типу «Шахед»")).toContain("1738 безпілотник");
    expect(normalizeSourceMilitaryTerms("BpLA over Odesa")).toContain("безпілотник over Odesa");
  });

  it("КАБи/КАБ를 유도폭탄의 풀말로 바꾼다", () => {
    expect(normalizeSourceMilitaryTerms("🚀КАБи на Донеччину та Запорізьку область.")).toBe(
      "🚀керовані авіабомби на Донеччину та Запорізьку область.",
    );
    expect(normalizeSourceMilitaryTerms("КАБ на Харків")).toBe("керована авіабомба на Харків");
  });

  it("키릴 문자가 섞였는지 빠르게 알아본다", () => {
    expect(hasCyrillicMilitaryTerm("БпЛА над містом")).toBe(true);
    expect(hasCyrillicMilitaryTerm("UAV over Odesa")).toBe(false);
    expect(hasCyrillicMilitaryTerm("제트 UAV")).toBe(false);
  });
});

describe("번역 뒤 한국어에 남은 약어 정리", () => {
  it("UAV를 무인기로", () => {
    expect(normalizeKoMilitaryTerms("🏍 초르노모르스크 방향으로 제트 UAV.")).toBe(
      "🏍 초르노모르스크 방향으로 제트 무인기.",
    );
    expect(normalizeKoMilitaryTerms("UAVs spotted near Odesa")).toBe("무인기 spotted near Odesa");
  });

  it("KAB·БпЛА·BpLA를 군사 용어로", () => {
    expect(normalizeKoMilitaryTerms("KAB에서 도네츠크 지역까지")).toBe("유도폭탄에서 도네츠크 지역까지");
    expect(normalizeKoMilitaryTerms("БпЛА 두 대")).toBe("무인기 두 대");
    expect(normalizeKoMilitaryTerms("BpLA 접근")).toBe("무인기 접근");
  });

  it("어색한 역어 '유도 공중 폭탄'을 '유도폭탄'으로", () => {
    expect(normalizeKoMilitaryTerms("드론 619대 · 미사일 32발 · 유도 공중 폭탄 70발")).toBe(
      "드론 619대 · 미사일 32발 · 유도폭탄 70발",
    );
  });

  it("이미 한국어인 문장은 그대로 둔다", () => {
    const text = "우크라이나 공군, 오데사 방향으로 드론 접근 발표";
    expect(normalizeKoMilitaryTerms(text)).toBe(text);
  });
});
