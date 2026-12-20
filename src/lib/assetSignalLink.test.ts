import { describe, expect, it } from "vitest";
import {
  assetsLinkedToSubjects,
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

describe("지정학·거시 연관 자산 확장", () => {
  const cyberSignal = signal({
    id: "frontline:cyber-1",
    kind: "frontline",
    tags: ["iran", "cyber"],
    subjects: ["iran"],
    actions: ["cyber"],
    label: "Iran-linked hackers hit power grid",
    statement: "A report says Iran-linked hackers hit a power grid.",
  });
  const droneSignal = signal({
    id: "frontline:drone-1",
    kind: "frontline",
    tags: ["russia", "ukraine", "drone"],
    subjects: ["russia", "ukraine"],
    actions: ["drone"],
    label: "Russia drone strike on Odesa port",
    statement: "Russia launched a drone strike on Odesa port.",
  });
  const bosporus = signal({
    id: "chokepoint:choke-bosporus",
    kind: "chokepoint",
    tags: ["bosporus", "turkey", "russia", "ukraine"],
    subjects: ["bosporus", "turkey", "russia", "ukraine"],
    label: "보스포루스 통항 −18.0%",
    statement: "보스포루스 통항이 기준선 대비 −18.0%입니다.",
  });
  const iaea = signal({
    id: "dispatch:iaea:1",
    kind: "dispatch",
    badge: "IAEA",
    tags: ["iran", "nuclear", "iaea"],
    subjects: ["iran"],
    label: "[IAEA] Iran enrichment safeguards report",
    statement: "IAEA가 이란 농축 사찰 보고서를 냈습니다.",
  });

  it("자산 묶음 id를 새 산업군에 맞게 분류한다", () => {
    expect(assetProfileFor("CRWD").id).toBe("cyber");
    expect(assetProfileFor("PANW").id).toBe("cyber");
    expect(assetProfileFor("AVAV").id).toBe("drone");
    expect(assetProfileFor("KTOS").id).toBe("drone");
    expect(assetProfileFor("PLTR").id).toBe("drone");
    expect(assetProfileFor("RKLB").id).toBe("drone");
    expect(assetProfileFor("CCJ").id).toBe("uranium");
    expect(assetProfileFor("URA").id).toBe("uranium");
    expect(assetProfileFor("MP").id).toBe("rare-earth");
    expect(assetProfileFor("LHX").id).toBe("defense");
    expect(assetProfileFor("MOS").id).toBe("grains");
    expect(assetProfileFor("BDRY").id).toBe("freight");
    expect(assetProfileFor("TLT").id).toBe("rates");
    expect(assetProfileFor("TIP").id).toBe("rates");
    expect(assetProfileFor("HYG").id).toBe("credit");
    expect(assetProfileFor("KRE").id).toBe("financials");
    expect(assetProfileFor("GS").id).toBe("financials");
  });

  it("사이버 해킹 사건은 CRWD·PANW에만 닿고 일반 미사일 속보에는 붙지 않는다", () => {
    expect(signalsForAsset("CRWD", [cyberSignal], 5).map((s) => s.id)).toEqual(["frontline:cyber-1"]);
    expect(signalsForAsset("PANW", [cyberSignal], 5).map((s) => s.id)).toEqual(["frontline:cyber-1"]);
    expect(signalsForAsset("CRWD", [frontline], 5)).toEqual([]);
    expect(newsMatchesAsset("CRWD", "Iran-linked hackers target power grid")).toBe(true);
    expect(newsMatchesAsset("CRWD", "Iran launches ballistic missile")).toBe(false);
  });

  it("드론 공습·무인기 사건은 AVAV·KTOS·PLTR·RKLB에 닿는다", () => {
    for (const symbol of ["AVAV", "KTOS", "PLTR", "RKLB"]) {
      expect(signalsForAsset(symbol, [droneSignal], 5).map((s) => s.id), symbol).toEqual(["frontline:drone-1"]);
      expect(newsMatchesAsset(symbol, "Russia drone strike hits Odesa port"), symbol).toBe(true);
      expect(newsMatchesAsset(symbol, "Russia and Ukraine agree ceasefire"), symbol).toBe(false);
    }
  });

  it("핵 사안은 CCJ·URA에, 희토류 통제는 MP에 닿는다", () => {
    expect(signalsForAsset("CCJ", [iaea], 5).map((s) => s.id)).toEqual(["dispatch:iaea:1"]);
    expect(signalsForAsset("URA", [iaea], 5).map((s) => s.id)).toEqual(["dispatch:iaea:1"]);
    expect(newsMatchesAsset("CCJ", "Iran nuclear enrichment report")).toBe(true);
    expect(signalsForAsset("MP", [bis], 5).map((s) => s.id)).toEqual(["dispatch:fr:2026-123"]);
  });

  it("흑해·홍해 운임·곡물 사건은 BDRY·MOS에 닿는다", () => {
    expect(signalsForAsset("MOS", [bosporus], 5).map((s) => s.id)).toEqual(["chokepoint:choke-bosporus"]);
    expect(signalsForAsset("BDRY", [bosporus], 5).map((s) => s.id)).toEqual(["chokepoint:choke-bosporus"]);
    expect(signalsForAsset("MOS", [hormuz], 5)).toEqual([]);
  });

  it("매크로·국채·신용 신호는 TLT·TIP·HYG·KRE·GS에 닿는다", () => {
    expect(signalsForAsset("TLT", [move, treasury], 5).map((s) => s.id)).toEqual([
      "macro:move",
      "treasury:10Y",
    ]);
    expect(signalsForAsset("TIP", [treasury], 5).map((s) => s.id)).toEqual(["treasury:10Y"]);
    expect(signalsForAsset("HYG", [move, treasury], 5).map((s) => s.id)).toEqual([
      "macro:move",
      "treasury:10Y",
    ]);
    expect(signalsForAsset("KRE", [move], 5).map((s) => s.id)).toEqual(["macro:move"]);
    expect(signalsForAsset("GS", [move, treasury], 5).map((s) => s.id)).toEqual([
      "macro:move",
      "treasury:10Y",
    ]);
  });

  it("전력·BGP 물리 신호의 직접 노출 자산으로 사이버보안 티커를 고를 수 있다", () => {
    const links = assetsLinkedToSubjects(["ukraine"], { classes: ["cyber"], max: 2 }).map((l) => l.symbol);
    expect(links).toEqual(expect.arrayContaining(["CRWD", "PANW"]));
  });

  it("새 인사이트 문장은 중립적 산업군 표현을 쓴다", () => {
    const row = evaluateAssetLeadLag("CRWD", { price: 255.14, changePercent: 1.2 }, [cyberSignal], "ko")!;
    expect(row.insight).toContain("사이버 공격·전력·라우팅(BGP) 방어");
    expect(row.insight).not.toMatch(/매수|매도|추천|수혜|유망/);
  });
});

describe("중국 전략기업·전략산업 연관 자산 확장", () => {
  it("중국 ADR·홍콩 대표주·ETF와 전략산업 묶음을 분류한다", () => {
    expect(assetProfileFor("BABA").id).toBe("china-tech");
    expect(assetProfileFor("BIDU").id).toBe("china-tech");
    expect(assetProfileFor("0700.HK").id).toBe("china-tech");
    expect(assetProfileFor("1211.HK").id).toBe("china-tech");
    expect(assetProfileFor("0981.HK").id).toBe("semis");
    expect(assetProfileFor("0883.HK").id).toBe("oil");
    expect(assetProfileFor("FXI").id).toBe("index");
    expect(assetProfileFor("CEG").id).toBe("nuclear-power");
    expect(assetProfileFor("VST").id).toBe("nuclear-power");
    expect(assetProfileFor("SMR").id).toBe("nuclear-power");
    expect(assetProfileFor("BWXT").id).toBe("defense");
    expect(assetProfileFor("RHM.DE").id).toBe("defense");
    expect(assetProfileFor("BA.L").id).toBe("defense");
    expect(assetProfileFor("HII").id).toBe("shipbuilding");
    expect(assetProfileFor("329180.KS").id).toBe("shipbuilding");
    expect(assetProfileFor("042660.KS").id).toBe("shipbuilding");
    expect(assetProfileFor("GEV").id).toBe("grid-infra");
    expect(assetProfileFor("ETN").id).toBe("grid-infra");
    expect(assetProfileFor("PWR").id).toBe("grid-infra");
    expect(assetProfileFor("VRT").id).toBe("grid-infra");
    expect(assetProfileFor("IRDM").id).toBe("comms");
    expect(assetProfileFor("CIEN").id).toBe("comms");
    expect(assetProfileFor("LRCX").id).toBe("semis");
    expect(assetProfileFor("LNG").id).toBe("gas");
    expect(assetProfileFor("ALB").id).toBe("rare-earth");
    expect(assetProfileFor("FCX").id).toBe("copper");
  });

  it("수출통제·남중국해·중국 관세 신호가 중국 전략기업에 닿는다", () => {
    expect(signalsForAsset("0981.HK", [bis], 5).map((s) => s.id)).toEqual(["dispatch:fr:2026-123"]);
    expect(signalsForAsset("BABA", [bis], 5).map((s) => s.id)).toEqual(["dispatch:fr:2026-123"]);
    expect(signalsForAsset("MP", [bis], 5).map((s) => s.id)).toEqual(["dispatch:fr:2026-123"]);
    expect(newsMatchesAsset("0981.HK", "China sanctions chip exports")).toBe(true);
    expect(newsMatchesAsset("BABA", "China sanctions chip exports")).toBe(true);
    const scs = signal({
      id: "frontline:scs-1",
      kind: "frontline",
      tags: ["china", "blockade"],
      subjects: ["china"],
      actions: ["blockade"],
      label: "China blockade drills in the South China Sea",
      statement: "China held blockade drills in the South China Sea.",
    });
    expect(signalsForAsset("0883.HK", [scs], 5).map((s) => s.id)).toEqual(["frontline:scs-1"]);
    expect(signalsForAsset("FXI", [scs], 5).map((s) => s.id)).toEqual(["frontline:scs-1"]);
  });

  it("원전·조선·전력망·통신·LNG·광물 신호가 각 산업군 참고 티커에 닿는다", () => {
    expect(signalsForAsset("CEG", [dePower], 5).map((s) => s.id)).toEqual(["power:de"]);
    expect(signalsForAsset("GEV", [dePower], 5).map((s) => s.id)).toEqual(["power:de"]);
    expect(signalsForAsset("BWXT", [dsca], 5).map((s) => s.id)).toEqual(["dispatch:dsca:1"]);
    expect(signalsForAsset("HII", [dsca], 5).map((s) => s.id)).toEqual(["dispatch:dsca:1"]);
    expect(signalsForAsset("329180.KS", [dsca], 5).map((s) => s.id)).toEqual(["dispatch:dsca:1"]);
    expect(signalsForAsset("LNG", [euGas], 5).map((s) => s.id)).toEqual(["energy:eu-gas"]);
    expect(signalsForAsset("LRCX", [bis], 5).map((s) => s.id)).toEqual(["dispatch:fr:2026-123"]);
    expect(signalsForAsset("FCX", [bis], 5).map((s) => s.id)).toEqual(["dispatch:fr:2026-123"]);
    expect(signalsForAsset("RHM.DE", [dsca], 5).map((s) => s.id)).toEqual(["dispatch:dsca:1"]);
    const cyberNews = signal({
      id: "frontline:cyber-2",
      kind: "frontline",
      tags: ["china", "cyber"],
      subjects: ["china"],
      actions: ["cyber"],
      label: "China-linked hackers hit telecom networks",
      statement: "A report says China-linked hackers hit telecom networks.",
    });
    expect(signalsForAsset("IRDM", [cyberNews], 5).map((s) => s.id)).toEqual(["frontline:cyber-2"]);
    expect(signalsForAsset("CIEN", [cyberNews], 5).map((s) => s.id)).toEqual(["frontline:cyber-2"]);
  });
});
