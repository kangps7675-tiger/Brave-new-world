import { describe, expect, it } from "vitest";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import {
  advisorySourceShort,
  advisoryTone,
  buildTravelAdvisoryA4Model,
  formatAdvisoryIssued,
  travelAdvisoryA4Caveat,
} from "./travelAdvisoryA4";

/**
 * 여행경보 A4 문서 창의 표시 값 — 없는 값은 지어내지 않고 「미확인」, 링크는 공식 http(s) 만.
 */

function item(over: Partial<TravelAdvisoryItem> = {}): TravelAdvisoryItem {
  return {
    id: "kr-mofa:ATC1",
    source: "kr-mofa",
    agencyKo: "외교부",
    agencyEn: "Ministry of Foreign Affairs, Republic of Korea",
    country: "파키스탄",
    title: "파키스탄 발루치스탄 주 여행금지 발령",
    summary: "파키스탄 발루치스탄 주 여행금지 발령",
    url: "https://www.0404.go.kr/bbs/travelAlertAjmt/ATC1/detail",
    publishedAt: "2026-08-31T00:00:00.000Z",
    publishedAtMs: Date.parse("2026-08-31T00:00:00.000Z"),
    publishedPrecision: "date",
    level: 4,
    levelLabelKo: "4단계 여행금지",
    levelLabelEn: "Level 4 · Travel ban",
    severity: "level_4_do_not_travel",
    escalated: true,
    urgent: true,
    matchedTerms: ["여행금지", "4단계", "발령", "여행금지"],
    ...over,
  };
}

describe("발령 시각 표기", () => {
  it("날짜만 있으면 날짜만, 시각이 있으면 UTC 시각까지", () => {
    expect(formatAdvisoryIssued(item(), "ko")).toBe("2026-08-31");
    expect(
      formatAdvisoryIssued(
        item({
          publishedAt: "2026-12-24T13:52:22.000Z",
          publishedAtMs: Date.parse("2026-12-24T13:52:22.000Z"),
          publishedPrecision: "datetime",
        }),
        "ko",
      ),
    ).toBe("2026-12-24 13:52 UTC");
  });

  it("발령 시각이 없으면 미확인 / Unconfirmed", () => {
    expect(formatAdvisoryIssued(item({ publishedAt: null, publishedAtMs: null, publishedPrecision: null }), "ko")).toBe("미확인");
    expect(formatAdvisoryIssued(item({ publishedAt: null, publishedAtMs: null, publishedPrecision: null }), "en")).toBe("Unconfirmed");
  });
});

describe("buildTravelAdvisoryA4Model", () => {
  it("기관·국가·등급·급상향 분류·키워드 근거·발령 시각을 제원 줄로 만든다", () => {
    const model = buildTravelAdvisoryA4Model(item(), "ko");
    expect(model.agencyLine).toBe("외교부 · Ministry of Foreign Affairs, Republic of Korea");
    expect(model.country).toBe("파키스탄");
    expect(model.levelBadge).toBe("4단계 여행금지");
    expect(model.severityLabel).toBe("여행금지 (Level 4)");
    expect(model.severityCode).toBe("level_4_do_not_travel");
    expect(model.tone).toBe("critical");
    expect(model.issuedText).toBe("2026-08-31");
    expect(model.keywords).toEqual(["여행금지", "4단계", "발령"]);
    expect(model.officialUrl).toBe("https://www.0404.go.kr/bbs/travelAlertAjmt/ATC1/detail");
    expect(model.body).toBe("파키스탄 발루치스탄 주 여행금지 발령");

    const keys = model.specRows.map((r) => r.key);
    expect(keys).toEqual(["agency", "country", "level", "severity", "evidence", "issued"]);
    const evidence = model.specRows.find((r) => r.key === "evidence")!;
    expect(evidence.value).toBe("여행금지 · 4단계 · 발령");
    const levelRow = model.specRows.find((r) => r.key === "level")!;
    expect(levelRow.note).toBe("숫자 레벨 4");
  });

  it("영어 모드 라벨", () => {
    const model = buildTravelAdvisoryA4Model(item(), "en");
    expect(model.agencyLine).toContain("Ministry of Foreign Affairs");
    expect(model.levelBadge).toBe("Level 4 · Travel ban");
    expect(model.severityLabel).toBe("Level 4 · Do not travel");
    expect(model.specRows.find((r) => r.key === "agency")!.label).toBe("Issuing agency");
  });

  it("공식 호스트가 아닌 링크는 null — 임의 사이트로 보내지 않는다", () => {
    const model = buildTravelAdvisoryA4Model(item({ url: "https://evil.example/x" }), "ko");
    expect(model.officialUrl).toBeNull();
  });

  it("키워드가 없으면 「없음」, 본문이 없으면 빈 문자열(지어내지 않는다)", () => {
    const model = buildTravelAdvisoryA4Model(item({ matchedTerms: [], summary: "" }), "ko");
    expect(model.specRows.find((r) => r.key === "evidence")!.value).toBe("없음");
    expect(model.keywords).toEqual([]);
    expect(model.body).toBe("");
  });

  it("심각도 톤 — 철수/Level4 critical · Level3 watch · 그 밖 calm", () => {
    expect(advisoryTone("evacuation_or_departure")).toBe("critical");
    expect(advisoryTone("level_4_do_not_travel")).toBe("critical");
    expect(advisoryTone("level_3_elevated")).toBe("watch");
    expect(advisoryTone("advisory")).toBe("calm");
    expect(advisoryTone("downgrade")).toBe("calm");
  });

  it("출처 짧은 이름 · 고지 문구", () => {
    expect(advisorySourceShort(item(), "ko")).toBe("외교부");
    expect(advisorySourceShort(item({ source: "us-state" }), "en")).toBe("US State");
    expect(travelAdvisoryA4Caveat("ko")).toContain("키워드 규칙");
    expect(travelAdvisoryA4Caveat("en")).toContain("keyword rules");
  });
});
