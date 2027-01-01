import { describe, expect, it } from "vitest";
import {
  ORIGINAL_REFERENCES,
  ORIGINAL_REFERENCE_KIND_ORDER,
  buildOriginalReferences,
  filterOriginalReferences,
  groupOriginalReferences,
  originalReferenceKindsPresent,
} from "@/data/originalReferences";
import { ANNUAL_REPORTS } from "@/data/annualReports";
import { NATO_TREATY } from "@/data/allianceDoctrine";
import { NATIONAL_CONSTITUTIONS } from "@/data/nationalConstitutions";

/**
 * 「원문」 탭 기본 화면의 참고문헌 카탈로그.
 *
 * 저장소에 이미 있는 검증 자료(연례보고서·공식 문서·국제기구·연구기관·법령·조약)만 모은다.
 * 가짜 문헌·가짜 주소·지어낸 날짜가 없어야 하고, 유형별 섹션은 실제 데이터가 있는 갈래만 선다.
 */
describe("원문 참고문헌 카탈로그", () => {
  it("번호가 [1]..[N]으로 이어지고 id·주소가 겹치지 않는다", () => {
    expect(ORIGINAL_REFERENCES.length).toBeGreaterThan(0);
    expect(ORIGINAL_REFERENCES.map((r) => r.n)).toEqual(
      ORIGINAL_REFERENCES.map((_, i) => i + 1),
    );
    expect(new Set(ORIGINAL_REFERENCES.map((r) => r.id)).size).toBe(ORIGINAL_REFERENCES.length);
    expect(new Set(ORIGINAL_REFERENCES.map((r) => r.url)).size).toBe(ORIGINAL_REFERENCES.length);
  });

  it("모든 항목이 http(s) 주소·발행처·제목·유형 태그를 갖는다 — 날짜는 있을 때만 YYYY-MM(-DD)", () => {
    for (const ref of ORIGINAL_REFERENCES) {
      expect(ref.url).toMatch(/^https?:\/\//);
      expect(new URL(ref.url).protocol).toBe("https:");
      expect(ref.titleKo.trim().length).toBeGreaterThan(0);
      expect(ref.titleEn.trim().length).toBeGreaterThan(0);
      expect(ref.publisherKo.trim().length).toBeGreaterThan(0);
      expect(ref.publisherEn.trim().length).toBeGreaterThan(0);
      expect(ref.tagKo.trim().length).toBeGreaterThan(0);
      expect(ref.tagEn.trim().length).toBeGreaterThan(0);
      if (ref.date !== null) expect(ref.date).toMatch(/^\d{4}-\d{2}(-\d{2})?$/);
      expect(ORIGINAL_REFERENCE_KIND_ORDER).toContain(ref.kind);
    }
  });

  it("갈래 순서(연례보고서 → 정부·국방 공식 문서 → 국제기구 → 싱크탱크·연구 → 법령·조약)를 지킨다", () => {
    const order = ORIGINAL_REFERENCES.map((r) => ORIGINAL_REFERENCE_KIND_ORDER.indexOf(r.kind));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // 갈래 안은 날짜 최신 먼저, 날짜 없는 항목은 뒤
    for (const { items } of groupOriginalReferences(ORIGINAL_REFERENCES)) {
      const dated = items.filter((r) => r.date !== null);
      for (let i = 1; i < dated.length; i += 1) {
        expect(dated[i - 1].date! >= dated[i].date!).toBe(true);
      }
      const firstUndated = items.findIndex((r) => r.date === null);
      if (firstUndated >= 0) {
        expect(items.slice(firstUndated).every((r) => r.date === null)).toBe(true);
      }
    }
  });

  it("연례보고서 5종·정부 공식 문서·국제기구·조약·헌법이 들어 있고 매체 기사는 없다", () => {
    const byKind = (kind: string) => ORIGINAL_REFERENCES.filter((r) => r.kind === kind);
    // 연례보고서는 ANNUAL_REPORTS 다섯 종이 그대로 들어온다
    expect(byKind("annual")).toHaveLength(ANNUAL_REPORTS.length);
    for (const report of ANNUAL_REPORTS) {
      expect(byKind("annual").some((r) => r.titleKo === report.titleKo && r.date === report.publishedOn)).toBe(true);
    }
    // 승인된 공식 문서 스냅샷
    expect(byKind("official").some((r) => r.url.startsWith("https://www.gov.uk/"))).toBe(true);
    // 국제기구 — IAEA 보고서
    expect(byKind("intl").some((r) => r.publisherKo === "IAEA")).toBe(true);
    // 조약 + 각국 헌법 원문
    expect(byKind("law").some((r) => r.url === NATO_TREATY.sourceUrl && r.tagKo === "조약")).toBe(true);
    const constitutionLinks = NATIONAL_CONSTITUTIONS.reduce((n, c) => n + c.links.length, 0);
    expect(byKind("law").filter((r) => r.tagKo === "헌법")).toHaveLength(constitutionLinks);
    // 보도 기사는 참고문헌이 아니다
    for (const ref of ORIGINAL_REFERENCES) {
      expect(ref.publisherKo).not.toMatch(/\b(Reuters|CNN|BBC|POLITICO|SCMP|NK News|CNBC|Yonhap|The Diplomat)\b/i);
    }
  });

  it("같은 주소는 한 번만 — 필터·묶기는 고른 갈래만, 빈 갈래는 숨긴다", () => {
    const rebuilt = buildOriginalReferences();
    expect(rebuilt).toHaveLength(ORIGINAL_REFERENCES.length);
    expect(new Set(rebuilt.map((r) => r.url)).size).toBe(rebuilt.length);

    const present = originalReferenceKindsPresent(ORIGINAL_REFERENCES);
    expect(present.map((p) => p.kind)).toEqual(ORIGINAL_REFERENCE_KIND_ORDER.filter((k) => present.some((p) => p.kind === k)));
    expect(present.reduce((sum, p) => sum + p.count, 0)).toBe(ORIGINAL_REFERENCES.length);

    const law = filterOriginalReferences(ORIGINAL_REFERENCES, "law");
    expect(law.length).toBeGreaterThan(0);
    expect(law.every((r) => r.kind === "law")).toBe(true);
    expect(filterOriginalReferences(ORIGINAL_REFERENCES, "all")).toHaveLength(ORIGINAL_REFERENCES.length);

    // 없는 갈래만 넘기면 빈 목록 — 빈 갈래는 present·group 에서 빠진다
    const annualOnly = ORIGINAL_REFERENCES.filter((r) => r.kind === "annual");
    expect(originalReferenceKindsPresent(annualOnly).map((p) => p.kind)).toEqual(["annual"]);
    expect(groupOriginalReferences(annualOnly).map((g) => g.kind)).toEqual(["annual"]);
    expect(groupOriginalReferences([])).toEqual([]);
  });
});
