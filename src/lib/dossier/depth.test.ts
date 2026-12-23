import { describe, expect, it } from "vitest";
import type { StackItem } from "@/lib/incidentStack/build";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { DossierSignalSet } from "@/lib/dossierSignals";
import type { FlashVerdictInfo } from "@/lib/news/flashVerdict";
import { dossierDepthFor, hasPhysicalAction } from "./depth";

const AT = Date.UTC(2026, 11, 6, 3, 0);

function item(over: Partial<StackItem> = {}): StackItem {
  return {
    id: "evt-1",
    source: "rss",
    at: AT,
    title: "Iran says talks will resume next week",
    place: "middle-east",
    lat: Number.NaN,
    lng: Number.NaN,
    sea: null,
    detail: "The foreign ministry gave no date.",
    ...over,
  } as StackItem;
}

function verdict(over: Partial<FlashVerdictInfo> = {}): Pick<FlashVerdictInfo, "verdict" | "independentCount" | "sources" | "partyOnly"> {
  return { verdict: "likely", independentCount: 1, sources: ["Yonhap"], partyOnly: false, ...over };
}

function doc(over: Partial<OfficialDocMeta> = {}): OfficialDocMeta {
  return {
    id: "d1",
    issuerIds: ["ir"],
    kind: "statement",
    weight: "agreed",
    title: "Statement",
    publishedAt: "2026-12-05",
    sourceUrl: "https://example.org/d",
    fetchedAt: "2026-12-06",
    sha256: "0".repeat(64),
    language: "en",
    relatedTags: [],
    terms: "",
    ...over,
  } as OfficialDocMeta;
}

function signals(over: Partial<DossierSignalSet> = {}): DossierSignalSet {
  return {
    heat: null,
    navarea: [],
    outages: [],
    matched: false,
    loaded: { fires: true, navarea: true, outages: true },
    ...over,
  };
}

describe("hasPhysicalAction", () => {
  it("실제로 일어난 공격·피해 문장을 읽는다", () => {
    expect(hasPhysicalAction("A drone struck a fuel depot overnight. No one was hurt.")).toBe(true);
    expect(hasPhysicalAction("러시아 미사일이 발전소를 파괴했습니다.")).toBe(true);
    expect(hasPhysicalAction("A tanker was seized off the coast")).toBe(true);
  });

  it("예고·전망·협박은 세지 않는다", () => {
    expect(hasPhysicalAction("Iran threatens to strike back if attacked.")).toBe(false);
    expect(hasPhysicalAction("Analysts say an attack could come soon.")).toBe(false);
    expect(hasPhysicalAction("이란은 보복 공격을 경고했습니다.")).toBe(false);
  });

  it("협박 문장과 실제 문장이 섞이면 실제 문장만 센다", () => {
    expect(hasPhysicalAction("Iran vowed to respond. A drone hit a factory near Isfahan.")).toBe(true);
  });
});

describe("dossierDepthFor", () => {
  it("독립 매체 두 곳이 보도하면 심층으로 연다", () => {
    const info = dossierDepthFor({ item: item(), verdict: verdict({ verdict: "confirmed", independentCount: 2, sources: ["Reuters", "AP"] }) });
    expect(info.depth).toBe("deep");
    expect(info.basis).toContain("cross");
    expect(info.why.ko).toContain("2곳");
  });

  it("한 매체뿐인 발언 단신은 단신 카드로 둔다", () => {
    const info = dossierDepthFor({ item: item(), verdict: verdict() });
    expect(info.depth).toBe("flash");
    expect(info.why.ko).toContain("1곳");
    expect(info.why.ko).toContain("검증표");
  });

  it("독립 보도가 아예 없는 당사자 발표는 단신이다", () => {
    const info = dossierDepthFor({ item: item({ title: "외교부 대변인 논평" }), verdict: verdict({ verdict: "nodata", independentCount: 0, sources: [], partyOnly: true }) });
    expect(info.depth).toBe("flash");
    expect(info.why.ko).toContain("당사자");
  });

  it("공식 문서(발언 메모가 아닌 것)가 붙으면 한 매체여도 심층이다", () => {
    const info = dossierDepthFor({ item: item(), verdict: verdict(), officialDocs: [doc()] });
    expect(info.depth).toBe("deep");
    expect(info.basis).toContain("official");
  });

  it("자동 수집 문서 중 발언 메모가 아닌 것이 붙어도 심층이다", () => {
    expect(dossierDepthFor({ item: item(), verdict: verdict(), collectedDocs: 1 }).depth).toBe("deep");
    expect(dossierDepthFor({ item: item(), verdict: verdict(), collectedDocs: 0 }).depth).toBe("flash");
  });

  it("발언 메모뿐인 문서는 심층 사유가 아니다", () => {
    const info = dossierDepthFor({ item: item(), verdict: verdict(), officialDocs: [doc({ weight: "remarks" })] });
    expect(info.depth).toBe("flash");
  });

  it("현장에서 실제로 일어난 공격이 보도됐으면 심층이다", () => {
    const info = dossierDepthFor({
      item: item({ title: "Drone hits a fuel depot near Isfahan", detail: "Fire crews responded." }),
      verdict: verdict(),
    });
    expect(info.depth).toBe("deep");
    expect(info.basis).toContain("physical");
  });

  it("발효 중인 항행경보나 위성 열원이 붙으면 심층이다", () => {
    const navarea = signals({
      matched: true,
      navarea: [
        { id: "n1", region: "HYDROPAC", date: "2026-12-05", description: "Firing exercise", areaHint: "", km: 12, inside: false },
      ],
    });
    expect(dossierDepthFor({ item: item(), verdict: verdict(), signals: navarea }).depth).toBe("deep");
    const heat = signals({
      matched: true,
      heat: { count: 3, maxFrp: 12, nearestKm: 4, nearestAt: AT, items: [], radiusKm: 30, windowHours: 24 },
    });
    expect(dossierDepthFor({ item: item(), verdict: verdict(), signals: heat }).basis).toContain("warning");
  });

  it("자료를 못 받은 빈 신호는 심층 사유가 아니다", () => {
    const info = dossierDepthFor({ item: item(), verdict: verdict(), signals: signals() });
    expect(info.depth).toBe("flash");
  });
});
