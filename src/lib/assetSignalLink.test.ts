import { describe, expect, it } from "vitest";
import {
  assetProfileFor,
  deepReportTargetForAsset,
  evaluateAssetLeadLag,
  newsMatchesAsset,
  recordMatchesAsset,
  signalsForAsset,
  topicParticleKo,
} from "@/lib/assetSignalLink";
import type { LeadLagSignal } from "@/lib/marketLeadLag";

const NOW = Date.parse("2026-12-19T03:00:00Z");

function signal(over: Partial<LeadLagSignal> & { id: string; kind: LeadLagSignal["kind"] }): LeadLagSignal {
  return {
    tags: [],
    subjects: [],
    actions: [],
    terms: [],
    label: "signal",
    detail: "detail",
    statement: "statement.",
    source: "source",
    at: NOW - 3_600_000,
    tone: "alert",
    weight: 10,
    url: null,
    ...over,
  };
}

const hormuz = signal({
  id: "chokepoint:choke-hormuz",
  kind: "chokepoint",
  tags: ["hormuz", "iran", "oman", "qatar", "uae", "saudi", "iraq"],
  subjects: ["hormuz", "iran", "oman", "qatar", "uae", "saudi", "iraq"],
  label: "호르무즈 통항 −23.5%",
  statement: "호르무즈 통항 7일 평균이 기준선 59.1척 대비 −23.5%(45.2척)입니다.",
});

const euGas = signal({
  id: "energy:eu-gas",
  kind: "energy",
  tags: ["europe", "germany", "france", "italy", "netherlands"],
  subjects: ["europe", "germany", "france", "italy", "netherlands"],
  label: "EU 가스 저장고 42.1% (−0.60%p)",
  statement: "EU 가스 저장고가 42.1%로 전일 대비 −0.60%p 빠졌습니다.",
});

const dePower = signal({
  id: "power:de",
  kind: "power",
  tags: ["germany", "europe"],
  subjects: ["germany", "europe"],
  label: "독일 전력 도매가 €182.40/MWh (31.2%)",
  statement: "독일 전력 도매가가 €182.40/MWh로 24시간 +31.2% 올랐습니다.",
});

const bis = signal({
  id: "dispatch:fr:2026-123",
  kind: "dispatch",
  badge: "BIS",
  tags: ["china", "bis"],
  subjects: ["china"],
  label: "[BIS] Export controls on advanced semiconductor equipment to China",
  statement: "미 상무부 산업안보국(BIS)가 2026-12-18에 「Export controls on advanced semiconductor equipment to China」 문서를 냈습니다.",
});

const dsca = signal({
  id: "dispatch:dsca:1",
  kind: "dispatch",
  badge: "DSCA",
  tags: ["japan", "defense"],
  subjects: ["japan"],
  label: "[DSCA] Japan – AIM-120 missiles",
  statement: "미 국방안보협력국(DSCA)가 2026-12-17에 「Japan – AIM-120 missiles」 문서를 냈습니다.",
});

const move = signal({
  id: "macro:move",
  kind: "macro",
  terms: ["federal reserve", "fed", "interest rate", "inflation", "liquidity", "dollar"],
  label: "채권 변동성 MOVE 118.4",
  statement: "채권 변동성 MOVE가 118.4로 스트레스 경계 110을 넘었습니다.",
});

const treasury = signal({
  id: "treasury:10Y",
  kind: "treasury",
  terms: ["treasury", "auction", "bond", "yield"],
  label: "미 국채 10Y 입찰 약한 수요",
  statement: "미 국채 10Y 입찰의 응답배율이 2.10배로 약한 수요였습니다.",
});

const frontline = signal({
  id: "frontline:n1",
  kind: "frontline",
  tags: ["iran", "missile"],
  subjects: ["iran"],
  actions: ["missile"],
  label: "Reuters · Iran launches missile strikes on Gulf shipping routes",
  statement: "Reuters가 30분 전에 「Iran launches missile strikes on Gulf shipping routes」를 보도했습니다.",
});

describe("signalsForAsset — 자산 묶음에 바로 닿는 신호만", () => {
  it("원유는 해협 통항·산유국 제재 문서에 닿고 EU 가스·전력에는 닿지 않는다", () => {
    const out = signalsForAsset("CL=F", [euGas, dePower, hormuz, bis], 5);
    expect(out.map((s) => s.id)).toEqual(["chokepoint:choke-hormuz"]);
  });

  it("천연가스는 EU 가스 저장고·전력 도매가와 호르무즈 통항에 닿는다(카타르 LNG)", () => {
    const out = signalsForAsset("NG=F", [euGas, dePower, hormuz], 5);
    expect(out.map((s) => s.id)).toEqual(["energy:eu-gas", "power:de", "chokepoint:choke-hormuz"]);
  });

  it("방산주식은 국방부·무기 판매 문서에 닿고 상품 수출통제에는 닿지 않는다", () => {
    const out = signalsForAsset("LMT", [bis, dsca, hormuz], 5);
    expect(out.map((s) => s.id)).toEqual(["dispatch:dsca:1"]);
  });

  it("금리는 거시·국채 입찰에, 중국 환율은 대만·수출통제에 닿는다", () => {
    expect(signalsForAsset("ZN=F", [move, treasury, dsca], 5).map((s) => s.id)).toEqual([
      "macro:move",
      "treasury:10Y",
    ]);
    expect(signalsForAsset("CNY=X", [bis, hormuz, dsca], 5).map((s) => s.id)).toEqual(["dispatch:fr:2026-123"]);
  });

  it("전선 속보는 그 지역에 닿는 자산에만 붙고, 금·변동성은 어느 전선이든 받는다", () => {
    expect(signalsForAsset("CL=F", [frontline], 5).map((s) => s.id)).toEqual(["frontline:n1"]);
    expect(signalsForAsset("LMT", [frontline], 5).map((s) => s.id)).toEqual(["frontline:n1"]);
    expect(signalsForAsset("GC=F", [frontline], 5).map((s) => s.id)).toEqual(["frontline:n1"]);
    expect(signalsForAsset("KRW=X", [frontline], 5)).toEqual([]);
  });

  it("받아 온 신호에 아무것도 없으면 빈 배열 — 지어내지 않는다", () => {
    expect(signalsForAsset("ES=F", [], 5)).toEqual([]);
    expect(signalsForAsset("ES=F", [hormuz], 5)).toEqual([]);
  });
});

describe("evaluateAssetLeadLag — 인사이트 한 줄", () => {
  it("신호의 사실과 그날 등락률을 한 문장으로 잇는다", () => {
    const row = evaluateAssetLeadLag(
      "CL=F",
      { price: 81.32, changePercent: -0.854 },
      [euGas, hormuz],
      "ko",
    )!;
    expect(row).not.toBeNull();
    expect(row.count).toBe(1);
    expect(row.insight).toBe(
      "호르무즈 통항 7일 평균이 기준선 59.1척 대비 −23.5%(45.2척)입니다. 원유 수송로에 바로 닿는 WTI 원유는 전일 대비 −0.85%(81.32)입니다.",
    );
    expect(row.badge).toBe("선행신호 1건 · −0.85%");
    expect(row.signals[0]!.source).toBe("source");
  });

  it("등락률이 없으면 없다고 적고 값을 채우지 않는다", () => {
    const row = evaluateAssetLeadLag("CL=F", { price: null, changePercent: null }, [hormuz], "ko")!;
    expect(row.insight).toContain("WTI 원유는 전일 등락률 자료가 없습니다.");
    expect(row.badge).toBe("선행신호 1건");
  });

  it("걸린 신호가 여러 개면 개수와 나머지 신호를 함께 적는다", () => {
    const row = evaluateAssetLeadLag("NG=F", { price: 3.1, changePercent: 1.2 }, [euGas, dePower], "ko")!;
    expect(row.count).toBe(2);
    expect(row.insight).toContain("걸린 선행신호는 모두 2건입니다.");
    expect(row.badge).toBe("선행신호 2건 · +1.20%");
  });

  it("신호가 없으면 null — 빈 인사이트를 만들지 않는다", () => {
    expect(evaluateAssetLeadLag("CL=F", { price: 81, changePercent: 0.4 }, [euGas], "ko")).toBeNull();
  });

  it("영어 문장에는 한국어가 없고 받침 조사도 쓰지 않는다", () => {
    const row = evaluateAssetLeadLag(
      "CL=F",
      { price: 81.32, changePercent: -0.854 },
      [{ ...hormuz, statement: "Hormuz 7-day transit average is −23.5% versus its baseline of 59.1 ships/day." }],
      "en",
    )!;
    expect(row.insight).not.toMatch(/[가-힣]/);
    expect(row.insight).toContain("WTI crude, directly exposed to crude supply routes, is −0.85% versus the prior close at 81.32.");
  });

  it("한국어 받침에 맞춰 「은/는」을 고른다", () => {
    expect(topicParticleKo("WTI 원유")).toBe("는");
    expect(topicParticleKo("금 선물")).toBe("은");
    expect(topicParticleKo("VIX 공포지수")).toBe("는");
  });
});

describe("deepReportTargetForAsset — 심층 보고서로 이어지는 사안", () => {
  it("걸린 신호의 지역을 장기 사안으로 고른다", () => {
    expect(deepReportTargetForAsset("CL=F", [hormuz])).toEqual({ kind: "issue", id: "iran-hormuz" });
    expect(deepReportTargetForAsset("CNY=X", [bis])).toEqual({ kind: "issue", id: "taiwan-strait" });
  });

  it("걸린 신호가 없으면 자산 묶음의 기본 사안을, 그마저 없으면 null(목록)을 연다", () => {
    expect(deepReportTargetForAsset("NG=F", [])).toEqual({ kind: "issue", id: "russia-ukraine" });
    expect(deepReportTargetForAsset("ES=F", [move])).toBeNull();
  });

  it("자산 프로필은 자산 묶음마다 이유를 적는다", () => {
    expect(assetProfileFor("^OVX").id).toBe("vol-oil");
    expect(assetProfileFor("LMT").id).toBe("defense");
    expect(assetProfileFor("ES=F").id).toBe("index");
    expect(assetProfileFor("ZZZ").id).toBe("other");
  });

  it("차트 촉발 마커가 쓰는 자산 매칭 규칙도 같은 표를 따른다", () => {
    expect(recordMatchesAsset("LMT", { badge: "DSCA", subjects: ["japan"] })).toBe(true);
    expect(recordMatchesAsset("CL=F", { badge: "BIS", subjects: ["china"] })).toBe(false);
    expect(recordMatchesAsset("CNY=X", { badge: "BIS", subjects: ["china"] })).toBe(true);
    expect(newsMatchesAsset("CL=F", "Iran launches missile strikes on Gulf shipping routes")).toBe(true);
    expect(newsMatchesAsset("CL=F", "Fed holds rates steady")).toBe(false);
  });

  it("방산 자산은 동맹국 핵 임계 감시 지역과 장기 사안에 닿는다", () => {
    expect(assetProfileFor("LMT").dispatchRegions).toEqual(
      expect.arrayContaining(["south-korea", "japan", "poland", "germany", "saudi", "taiwan"]),
    );
    expect(recordMatchesAsset("LMT", { badge: "OTHER", subjects: ["poland"] })).toBe(true);
    expect(recordMatchesAsset("LMT", { badge: "OTHER", subjects: ["germany"] })).toBe(true);
    expect(deepReportTargetForAsset("LMT", [])).toEqual({ kind: "issue", id: "allied-nuclear" });
    expect(deepReportTargetForAsset("012450.KS", [])).toEqual({ kind: "issue", id: "dprk-nuclear" });
  });
});
