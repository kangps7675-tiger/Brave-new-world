import { describe, expect, it } from "vitest";
import {
  MATCH_WINDOW_DAYS,
  MIN_SHARED_CORE_FLOOR,
  MIN_SHARED_CORE_TERMS,
  coreOverlapNeeded,
  coreOverlapPasses,
  coreTerms,
  isGenericTerm,
  isStandingMeta,
  regionMismatch,
  sharedCoreTerms,
  withinMatchWindow,
} from "./strictMatch";

const AT = Date.parse("2026-12-09T10:00:00Z");

describe("공통 매칭 기준", () => {
  it("범용 낱말은 핵심어로 세지 않는다", () => {
    for (const word of ["military", "defense", "security", "report", "war", "conflict", "government", "statement", "maritime", "forces", "attack", "global", "crisis", "policy", "national", "world", "news", "update", "brief"]) {
      expect(isGenericTerm(word)).toBe(true);
    }
    expect(isGenericTerm("hormuz")).toBe(false);
    const terms = coreTerms("Military report on global security and defense policy near the Strait of Hormuz");
    expect([...terms].sort()).toEqual(["hormuz", "near", "strait"]);
  });

  it("복수형은 같은 낱말로 맞춘다", () => {
    expect(sharedCoreTerms("Hormuz tanker strikes insurance", "Hormuz tankers strike again")).toEqual([
      "hormuz",
      "tanker",
      "strike",
    ]);
  });

  it("핵심어가 모자라면 붙이지 않고, 범용 낱말뿐인 글은 어떤 자료와도 맞물리지 않는다", () => {
    expect(coreOverlapPasses("Hormuz tanker strike insurance premiums", "Hormuz tanker traffic slows")).toBe(false);
    expect(
      coreOverlapPasses("Hormuz tanker strike insurance premiums", "Hormuz tanker strike insurance costs rise"),
    ).toBe(true);
    expect(coreOverlapPasses("Military report on global security", "Military report on global security")).toBe(false);
    // 짧은 제목은 있는 핵심어가 모두 겹쳐야 한다
    expect(coreOverlapPasses("Strike in Gaza", "Statement on strikes in Gaza")).toBe(true);
    expect(coreOverlapPasses("Strike in Gaza", "Statement on strikes in Lebanon")).toBe(false);
    expect(MIN_SHARED_CORE_TERMS).toBe(3);
  });

  it("번역문에 영어 고유명사가 하나만 남은 속보는 어떤 문서와도 맞물리지 않는다", () => {
    // 한국어 속보에 영어 고유명사(iran)가 하나만 섞인 실제 모양 — 예전에는 이 한 낱말로 모든 문서가 붙었다
    const korean = "트럼프 대통령이 이란을 겨냥해 경고했다. Iran";
    expect([...coreTerms(korean)]).toEqual(["iran"]);
    expect(coreOverlapNeeded(korean)).toBe(MIN_SHARED_CORE_FLOOR);
    expect(coreOverlapPasses(korean, "Statement on Iran sanctions")).toBe(false);
    expect(coreOverlapPasses(korean, "Iran")).toBe(false);
    // 원문 영어 제목·본문을 함께 넘기면 다시 맞물린다(화면은 번역문, 매칭은 원문)
    const withOriginal = [korean, "Trump warns Iran over its nuclear program"].join(" ");
    expect(coreOverlapPasses(withOriginal, "Statement on Iran nuclear program talks")).toBe(true);
  });

  it("문턱은 아무리 짧은 글이라도 1개로 내리지 않는다", () => {
    expect(MIN_SHARED_CORE_FLOOR).toBe(2);
    expect(coreOverlapNeeded("")).toBe(0);
    expect(coreOverlapNeeded("Iran")).toBe(MIN_SHARED_CORE_FLOOR);
    expect(coreOverlapNeeded("Strike in Gaza")).toBe(MIN_SHARED_CORE_FLOOR);
    expect(coreOverlapNeeded("Hormuz tanker strike")).toBe(MIN_SHARED_CORE_TERMS);
  });

  it("지역·주체가 다른 전선이면 낱말이 겹쳐도 다른 사안으로 본다", () => {
    expect(regionMismatch("Tanker damaged near the Strait of Hormuz", "Tanker damaged at Odesa port in Ukraine")).toBe(true);
    expect(regionMismatch("Tanker damaged near the Strait of Hormuz", "Iran condemns tanker attack near Hormuz")).toBe(false);
    // 한쪽에 지역 신호가 없으면 단정하지 않는다
    expect(regionMismatch("Tanker damaged near the Strait of Hormuz", "Tanker insurance premiums rise")).toBe(false);
    // 같은 전선 안의 다른 사안은 지역 기준으로 막지 않는다(핵심어·날짜 기준이 따로 있다)
    expect(regionMismatch("Iran nuclear talks resume", "Iran seizes tanker near Hormuz")).toBe(false);
  });

  it("사건 시각 앞뒤 30일 밖의 자료는 붙이지 않는다", () => {
    expect(MATCH_WINDOW_DAYS).toBe(30);
    expect(withinMatchWindow("2026-11-09T10:00:00Z", AT)).toBe(true);
    expect(withinMatchWindow("2026-11-08T10:00:00Z", AT)).toBe(false);
    expect(withinMatchWindow("2027-01-08T10:00:00Z", AT)).toBe(true);
    expect(withinMatchWindow("2027-01-09T10:00:00Z", AT)).toBe(false);
    // 자료 날짜를 모르면 같은 시기라고 말할 수 없다
    expect(withinMatchWindow(null, AT)).toBe(false);
    // 기준 시각을 모르면 날짜로 자르지 않는다
    expect(withinMatchWindow("1982-12-10", null)).toBe(true);
  });

  it("조약·관보는 세상에 서 있는 규범으로 보고 나이로 자르지 않는다", () => {
    expect(isStandingMeta({ kind: "treaty", sourceUrl: "https://un.org/x" })).toBe(true);
    expect(isStandingMeta({ kind: "statement", url: "https://www.federalregister.gov/documents/1" })).toBe(true);
    expect(isStandingMeta({ kind: "statement", url: "https://state.gov/x" })).toBe(false);
  });
});
