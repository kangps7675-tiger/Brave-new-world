import { describe, expect, it } from "vitest";
import {
  CRINK_CYBER_ACTORS,
  buildCrinkUnifiedWatch,
  classifyCrinkCyber,
  crinkCardsNear,
  crinkCountryMentions,
  detectCrinkChokepoint,
  detectCrinkDiplomacy,
  toCrossBlock,
} from "./crinkUnified";
import { AI_CYBER_ATTRIBUTION_NOTE, classifyAiCyber } from "./aiCyber";
import { buildCrossVerify } from "./dossierCrossVerify";
import type { StackItem } from "./incidentStack/build";

describe("CRINK 사이버 공개 귀속 표", () => {
  it("4국 주요 조직이 모두 있고 출처 링크가 붙는다", () => {
    expect(CRINK_CYBER_ACTORS.length).toBeGreaterThanOrEqual(11);
    const countries = new Set(CRINK_CYBER_ACTORS.map((a) => a.country));
    expect(countries).toEqual(new Set(["kp", "cn", "ru", "ir"]));
    for (const actor of CRINK_CYBER_ACTORS) {
      expect(actor.aliases.length, actor.id).toBeGreaterThan(0);
      expect(actor.attributionKo, actor.id).toMatch(/공개 귀속/);
      expect(actor.sources.length, actor.id).toBeGreaterThan(0);
      for (const s of actor.sources) expect(s.url, actor.id).toMatch(/^https:\/\//);
    }
  });

  it("별칭으로 행위자를 읽는다", () => {
    expect(classifyCrinkCyber("Sandworm hits Ukraine grid")?.actor.id).toBe("sandworm");
    expect(classifyCrinkCyber("CISA: Volt Typhoon prepositions in water systems")?.actor.id).toBe("volt-typhoon");
    expect(classifyCrinkCyber("Lazarus Group stole crypto")?.actor.id).toBe("lazarus");
    expect(classifyCrinkCyber("CyberAv3ngers targeted PLCs")?.actor.id).toBe("cyberav3ngers");
    expect(classifyCrinkCyber("Storm-0940 used agentic AI against cloud systems")?.actor.id).toBe("storm-0940");
    expect(classifyCrinkCyber("Proofpoint: TA419 phishes AI policy experts")?.actor.id).toBe("ta419");
    expect(classifyCrinkCyber("Sapphire Sleet deepfake video calls")?.actor.id).toBe("lazarus");
    expect(classifyCrinkCyber("Nothing cyber here")).toBeNull();
  });

  it("AI 악용 사이버 해킹 기법을 읽고 공개 보고 기준임을 붙인다", () => {
    expect(classifyAiCyber("FBI: North Korean hackers used deepfake video calls to steal crypto")?.tactic).toBe(
      "deepfake",
    );
    expect(classifyAiCyber("China-aligned TA419 AI phishing targets policy experts")?.tactic).toBe("phishing");
    expect(classifyAiCyber("Storm-0940 uses ARTEX agentic AI in supply chain attack")?.tactic).toBe("supply-chain");
    expect(AI_CYBER_ATTRIBUTION_NOTE.ko).toContain("확정 판결이 아닙니다");
  });

  it("4국 언급·외교 채널·해협을 문장에서 읽는다", () => {
    expect(crinkCountryMentions("China and Russia hold joint patrol").map((c) => c.id)).toEqual(["cn", "ru"]);
    expect(crinkCountryMentions("North Korea test").map((c) => c.id)).toEqual(["kp"]);
    expect(detectCrinkDiplomacy("Putin Kim summit and BRICS").length).toBeGreaterThan(0);
    expect(detectCrinkChokepoint("Tanker traffic through the Strait of Hormuz")?.id).toBe("hormuz");
    expect(detectCrinkChokepoint("Rain in Oslo")).toBeNull();
  });
});

describe("buildCrinkUnifiedWatch — 통합 교차감시", () => {
  it("4국 무관 기사에는 블록을 만들지 않는다", () => {
    expect(buildCrinkUnifiedWatch({ text: "Minor road closure in Oslo" })).toBeNull();
  });

  it("한 나라만 언급한 일반 기사에도 달지 않는다", () => {
    expect(buildCrinkUnifiedWatch({ text: "Chinese economy grows in third quarter" })).toBeNull();
  });

  it("4국 공조·사이버·제재·물동량이 겹치면 각 축을 hit로 단다", () => {
    const watch = buildCrinkUnifiedWatch({
      text:
        "US sanctions China and Russia over Sandworm cyber attacks; ships reroute from the Strait of Hormuz; talks stall",
    });
    expect(watch).toBeTruthy();
    const ids = watch!.axes.map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(["crinkBloc", "cyber", "sanctions", "shipping"]));
    expect(watch!.cyber?.actor.id).toBe("sandworm");
    expect(watch!.tone).toBe("alert");
    expect(watch!.axes.find((a) => a.id === "cyber")?.href).toContain("cisa.gov");
    expect(watch!.axes.find((a) => a.id === "shipping")?.href).toContain("portwatch.imf.org");
    const block = toCrossBlock(watch!);
    expect(block.id).toBe("crink");
    expect(block.axes.every((a) => ["crinkBloc", "cyber", "sanctions", "shipping", "crinkQuake"].includes(a.id))).toBe(true);
  });

  it("감시 핵시설 반경 안의 0~5km 지진을 지진 축으로 적는다", () => {
    const near = crinkCardsNear(39.8, 125.754, 150);
    expect(near.some((n) => n.card.id === "kp-yongbyon")).toBe(true);
    const watch = buildCrinkUnifiedWatch({
      text: "Yongbyon area",
      lat: 39.8,
      lng: 125.754,
      quakes: [
        { id: "q1", mag: 3.1, depthKm: 2.1, at: Date.now(), lat: 39.81, lng: 125.76, place: "Yongbyon", url: null, type: null, title: null },
        { id: "q2", mag: 3.4, depthKm: 18, at: Date.now(), lat: 39.81, lng: 125.76, place: "Yongbyon", url: null, type: null, title: null },
      ],
    });
    expect(watch).toBeTruthy();
    const quakeAxis = watch!.axes.find((a) => a.id === "crinkQuake");
    expect(quakeAxis?.state).toBe("hit");
    expect(quakeAxis?.detail.ko).toContain("영변");
    expect(watch!.quakeCards).toContain("영변 핵단지");
  });

  it("AI 악용 사이버 해킹 문구만 있어도 사이버 축을 hit로 달고 귀속 유의를 적는다", () => {
    const watch = buildCrinkUnifiedWatch({
      text: "Chinese 'Terminator' bot ARTEX breaches 81 US government servers in AI crime wave",
    });
    expect(watch).toBeTruthy();
    expect(watch!.aiCyber?.tactic).toBe("ai-enabled");
    const cyber = watch!.axes.find((a) => a.id === "cyber");
    expect(cyber?.state).toBe("hit");
    expect(cyber?.detail.ko).toContain("AI 악용 사이버 해킹 신호");
    expect(cyber?.detail.ko).toContain("확정 판결이 아닙니다");
    expect(cyber?.detail.en).toContain("not a court finding");
    const solo = buildCrinkUnifiedWatch({
      text: "AI hacking tool ARTEX breached servers",
    });
    expect(solo?.aiCyber?.tactic).toBe("ai-enabled");
    expect(solo?.headline.ko).toContain("AI");
    expect(solo?.headline.en).toContain("AI");

    const deepfake = buildCrinkUnifiedWatch({
      text: "North Korean Lazarus hackers use deepfake meetings as malware traps",
    });
    expect(deepfake?.aiCyber?.tactic).toBe("deepfake");
    expect(deepfake?.cyber?.actor.id).toBe("lazarus");
    expect(deepfake?.axes.some((a) => a.id === "cyber" && a.raw?.includes("ai-cyber: deepfake"))).toBe(true);
  });
});

describe("사건 교차검증( dossierCrossVerify )에 CRINK 블록이 붙는다", () => {
  const baseItem = (title: string): StackItem => ({
    id: "evt-1",
    source: "rss",
    at: Date.parse("2026-12-19T12:00:00Z"),
    title,
    place: "",
    lat: NaN,
    lng: NaN,
    sea: null,
  });
  const signals = {
    heat: null,
    outages: [],
    loaded: { fires: false, outages: false },
  };

  it("4국·사이버 문구가 있는 사건이면 blocks에 crink가 추가된다", () => {
    const result = buildCrossVerify({
      item: baseItem("China and Russia accused of Sandworm-style cyber attacks on Ukraine grid"),
      signals: signals as never,
      lang: "ko",
    });
    expect(result.crink).toBeTruthy();
    expect(result.blocks.some((b) => b.id === "crink")).toBe(true);
    const block = result.blocks.find((b) => b.id === "crink")!;
    expect(block.axes.some((a) => a.id === "cyber" && a.state === "hit")).toBe(true);
  });

  it("무관한 사건에는 crink가 없다", () => {
    const result = buildCrossVerify({
      item: baseItem("Minor road closure in Oslo"),
      signals: signals as never,
      lang: "ko",
    });
    expect(result.crink).toBeNull();
    expect(result.aiCyber).toBeNull();
    expect(result.blocks.some((b) => b.id === "crink")).toBe(false);
  });

  it("AI 악용 사이버 해킹 사건이면 aiCyber와 사이버 축이 함께 붙는다", () => {
    const result = buildCrossVerify({
      item: baseItem("China-linked Storm-0940 used ARTEX AI agents in ConnectWise supply chain attack"),
      signals: signals as never,
      lang: "ko",
    });
    expect(result.aiCyber?.tactic).toBe("supply-chain");
    expect(result.crink?.aiCyber?.tactic).toBe("supply-chain");
    expect(result.crink?.cyber?.actor.id).toBe("storm-0940");
    const block = result.blocks.find((b) => b.id === "crink")!;
    const cyber = block.axes.find((a) => a.id === "cyber");
    expect(cyber?.state).toBe("hit");
    expect(cyber?.detail.ko).toContain("확정 판결이 아닙니다");
  });
});

describe("crinkUnified — 상황실 카드 영상 연결", () => {
  it("호르무즈 문장이 걸리면 호르무즈 카드 영상이 watch.videos 와 CrossBlock 에 붙는다", () => {
    const watch = buildCrinkUnifiedWatch({
      text: "Tanker traffic through the Strait of Hormuz; Iran and China talks",
    });
    expect(watch).toBeTruthy();
    const ids = watch!.videos.map((v) => v.id);
    expect(ids).toContain("clip-ir-hormuz-niovi");
    expect(ids).toContain("clip-ir-hormuz-sirocco");
    const block = toCrossBlock(watch!);
    expect(block.videos?.map((v) => v.id)).toEqual(ids);
    expect(block.videos?.every((v) => /^https:\/\//.test(v.sourceUrl))).toBe(true);
    expect(block.videos?.every((v) => v.kind === "clip" || v.kind === "youtube")).toBe(true);
  });

  it("영상이 붙은 카드가 없는 문장이면 videos 는 빈 배열이다", () => {
    const watch = buildCrinkUnifiedWatch({
      text: "US sanctions China and Russia over Sandworm cyber attacks",
    });
    expect(watch).toBeTruthy();
    expect(watch!.videos).toEqual([]);
    expect(toCrossBlock(watch!).videos).toEqual([]);
  });
});
