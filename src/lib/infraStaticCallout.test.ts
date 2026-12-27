/**
 * 인프라 커서 옆 정보 — 정유시설(oil-refinery)·대형 댐(dam) 회귀 테스트.
 *
 * 실제 데이터 파일(public/data/lite/oil-refineries.json · dams.json)의 첫 행을 그대로 넣어
 * 이름·국가·사실·출처가 지어낸 값이 아니라 데이터에 있는 값인지 확인한다.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { StaticPoint } from "@/data/geoTypes";
import {
  INFRA_CALLOUT_WHY,
  infraCalloutSource,
  infraCountryName,
  infraStaticCalloutFor,
  infraStaticClickPlan,
  infraStaticFactRows,
  isInfraCalloutKind,
} from "@/lib/infraStaticCallout";

const LITE = path.resolve(__dirname, "..", "..", "public", "data", "lite");

type Row = { i: string; k: string; n: string; la: number; ln: number; m: Record<string, string | number | null> };

function readFirst(file: string): StaticPoint {
  const rows = JSON.parse(readFileSync(path.join(LITE, file), "utf8")) as Row[];
  const r = rows[0];
  return {
    id: r.i,
    kind: r.k as StaticPoint["kind"],
    name: r.n,
    lat: r.la,
    lng: r.ln,
    meta: r.m,
  };
}

const refinery = readFirst("oil-refineries.json");
const dam = readFirst("dams.json");

describe("infraStaticCallout — 실제 데이터 행의 커서 옆 정보", () => {
  it("정유시설: 이름·종류·국가·한 줄 의미·정제능력·Climate TRACE 출처", () => {
    const c = infraStaticCalloutFor(refinery, "ko")!;
    expect(c).not.toBeNull();
    expect(c.detail).toContain("정유공장");
    expect(c.detail).toContain("인도"); // ISO3 IND → 한국어 나라 이름
    expect(c.why).toBe("공습·가동 중단 시 휘발유·디젤 가격 직결");
    expect(c.facts).toContain("정제능력");
    expect(c.facts).toContain("1,369,000");
    expect(c.source).toBe("Climate TRACE (CC BY 4.0)");
    expect(infraCalloutSource("oil-refinery")).toBe("Climate TRACE (CC BY 4.0)");
  });

  it("대형 댐: 이름·종류·국가·한 줄 의미·높이/저수량·Global Dam Watch 출처", () => {
    const c = infraStaticCalloutFor(dam, "ko")!;
    expect(c).not.toBeNull();
    expect(c.detail).toContain("대형 댐");
    expect(c.detail).toContain("Uganda");
    expect(c.why).toBe("파괴·차단 시 전력·식수·하류 도시 마비");
    expect(c.facts).toContain("높이 30 m");
    expect(c.facts).toContain("204,800");
    expect(c.source).toBe("Global Dam Watch v1.0 (Lehner et al., 2024; CC BY 4.0)");
  });

  it("영어 모드에서는 영어 문장·영어 단위", () => {
    const c = infraStaticCalloutFor(dam, "en")!;
    expect(c.why).toBe(INFRA_CALLOUT_WHY.dam.en);
    expect(c.detail).toContain("Large dam");
    expect(c.facts).toContain("million m³");
    expect(c.facts).toContain("Height 30 m");
  });

  it("상세 카드 행은 국가·유형·사실을 데이터에서만 만든다", () => {
    const rows = infraStaticFactRows(refinery, "ko");
    expect(rows[0]).toEqual({ label: "국가", value: "인도" });
    expect(rows.some((r) => r.label === "정제능력" && r.value.endsWith("bbl/일"))).toBe(true);
    expect(rows.some((r) => r.label === "유형")).toBe(true);
    expect(rows.some((r) => r.label === "운영")).toBe(true);
    const damRows = infraStaticFactRows(dam, "ko");
    expect(damRows.some((r) => r.label === "형식")).toBe(true);
    expect(damRows.some((r) => r.label === "완공" && r.value === "1954")).toBe(true);
  });

  it("모르는 종류(공항 등)는 null — 일반 고정 인프라는 기존 호버 카드 그대로", () => {
    expect(isInfraCalloutKind("oil-refinery")).toBe(true);
    expect(isInfraCalloutKind("dam")).toBe(true);
    expect(isInfraCalloutKind("airport")).toBe(false);
    expect(infraStaticCalloutFor({ kind: "airport", meta: undefined }, "ko")).toBeNull();
    expect(infraStaticFactRows({ kind: "airport", meta: undefined }, "ko")).toEqual([]);
  });

  it("클릭은 제자리 선택 — 정유시설·대형 댐은 카메라를 옮기지(flyTo) 않는다", () => {
    expect(infraStaticClickPlan("oil-refinery")).toBe("select-in-place");
    expect(infraStaticClickPlan("dam")).toBe("select-in-place");
    expect(infraStaticClickPlan("airport")).toBe("fly");
    expect(infraStaticClickPlan("lng-terminal")).toBe("fly");
  });

  it("ISO3 나라 이름은 한국어·영어로 바꾸고, 이미 나라 이름이면 그대로 둔다", () => {
    expect(infraCountryName("IND", "ko")).toBe("인도");
    expect(infraCountryName("IND", "en")).toBe("India");
    expect(infraCountryName("Uganda", "ko")).toBe("Uganda");
    expect(infraCountryName("", "ko")).toBe("");
  });
});
