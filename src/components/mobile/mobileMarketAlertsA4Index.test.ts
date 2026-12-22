import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { ReactElement, ReactNode } from "react";
import { MobileOfficialRecordsList } from "./MobileMarketAlertsTab";
import type { OfficialRecord } from "@/lib/officialRecords";

const SOURCE = readFileSync(new URL("./MobileMarketAlertsTab.tsx", import.meta.url), "utf8");

function record(i: number): OfficialRecord {
  return {
    id: `rec-${i}`,
    docNumber: `OFAC-2026121${i}`,
    agency: "U.S. Treasury OFAC",
    source: "U.S. Treasury OFAC",
    sourceId: "ofac",
    publishedAt: `2026-12-1${i}T00:00:00.000Z`,
    tier: 1,
    importanceTier: 1,
    title: `Iran-related Designations ${i}`,
    summary: "OFAC is publishing the names of persons placed on the SDN List.",
    excerpt: "",
    sourceUrl: `https://ofac.treasury.gov/recent-actions/2026121${i}`,
    countries: ["IR"],
    matchedKeywords: ["sanctions"],
  };
}

/** 훅 없는 목록 컴포넌트가 돌려준 React 엘리먼트 트리에서 버튼을 찾는다 */
function buttonsIn(node: ReactNode, out: ReactElement[] = []): ReactElement[] {
  if (node == null || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const child of node) buttonsIn(child, out);
    return out;
  }
  const el = node as ReactElement<Record<string, unknown>>;
  if (el.props && (el.props["data-mobile-alert-official"] || el.props["data-mobile-alert-official-open"])) {
    out.push(el);
  }
  if (el.props && "children" in el.props) buttonsIn(el.props.children as ReactNode, out);
  return out;
}

describe("모바일 「중요 1차 원문」 A4 인덱스 회귀 (P1-4)", () => {
  it("2·3번째 행을 누르면 그 행의 인덱스(1·2)를 전달한다", () => {
    const onOpen = vi.fn();
    const records = [0, 1, 2, 3].map(record);
    const tree = MobileOfficialRecordsList({ en: false, records, onOpenOfficialA4: onOpen });
    const rows = buttonsIn(tree).filter((el) => el.props["data-mobile-alert-official"]);
    expect(rows).toHaveLength(4);

    rows[1]!.props.onClick();
    expect(onOpen).toHaveBeenLastCalledWith(1);
    rows[2]!.props.onClick();
    expect(onOpen).toHaveBeenLastCalledWith(2);
    rows[3]!.props.onClick();
    expect(onOpen).toHaveBeenLastCalledWith(3);
  });

  it("하단 「1차 공식 원문 A4로 열기」는 첫 문서(0)를 연다", () => {
    const onOpen = vi.fn();
    const records = [0, 1, 2].map(record);
    const tree = MobileOfficialRecordsList({ en: true, records, onOpenOfficialA4: onOpen });
    const openButton = buttonsIn(tree).find((el) => el.props["data-mobile-alert-official-open"]);
    expect(openButton).toBeDefined();
    openButton!.props.onClick();
    expect(onOpen).toHaveBeenLastCalledWith(0);
  });

  it("부모는 클릭한 인덱스를 상태에 담아 모달 initialIndex로 넘긴다", () => {
    expect(SOURCE).toContain("useState<number | null>(null)");
    expect(SOURCE).toContain("onOpenOfficialA4={(index) => setA4Open(index)}");
    expect(SOURCE).toContain("a4Open != null && officialTop.length > 0");
    expect(SOURCE).toContain("initialIndex={a4Open}");
    expect(SOURCE).toContain("onClose={() => setA4Open(null)}");
    // 예전처럼 불리언으로 열어 항상 1번째 문서가 뜨던 모양이 남아 있지 않다
    expect(SOURCE).not.toContain("onOpenOfficialA4={() => setA4Open(true)}");
    expect(SOURCE).not.toContain("<OfficialRecordA4Modal en={en} records={officialTop} onClose=");
  });
});
