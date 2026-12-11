import { describe, expect, it } from "vitest";
import {
  AXIS_WEIGHT,
  buildCrossReport,
  crossPromptPayload,
  crossWatchHints,
  CROSS_AXES,
  domainsOf,
  fieldHeat,
  officialTone,
  signalMatchesDoc,
  signalStrength,
  type CrossAxisInput,
  type CrossSignalSeed,
} from "@/lib/officialDocs/briefCrossSignals";
import { briefCacheKey } from "@/lib/officialDocs/briefCache";
import { crossOutlook, fallbackDocBrief, type DocBriefInput } from "@/lib/officialDocs/docBrief";
import { buildDocBriefSystem, buildDocBriefUser } from "@/lib/llm/docBriefPrompt";

const NOW = Date.parse("2026-12-08T00:00:00Z");

const INPUT: DocBriefInput = {
  sourceId: "us:fr-2026-12-06-1",
  title: "홍해 해양 안보 공동성명",
  issuerId: "us",
  issuerName: "미국",
  kind: "joint-statement",
  publishedAt: "2026-12-06T12:00:00Z",
  agency: "국무부 대변인실",
  summary: "미국과 영국은 모든 당사국에 상선 공격을 멈추라고 요구했다. 다음 분기 호위 약속을 적었다.",
  tags: "red-sea,topic:defense-industry",
  matchText:
    "Joint Statement on Maritime Security in the Red Sea. The United States and the United Kingdom called on all parties to stop attacks on commercial shipping. The statement listed escort commitments for the next quarter.",
};

function seed(id: string, title: string, text: string, at: string | null, source = "Reuters"): CrossSignalSeed {
  return { id, title, text, source, at };
}

const RSS_SIGNALS: CrossSignalSeed[] = [
  seed("rss-1", "Houthi strikes hit shipping in the Red Sea again", "Houthi strikes hit shipping in the Red Sea again, insurers say", "2026-12-07T09:00:00Z"),
  seed("rss-2", "Red Sea carriers reroute as attacks continue", "Red Sea carriers reroute as attacks continue", "2026-12-06T22:00:00Z"),
  seed("rss-3", "Naval escort patrols expand in the Red Sea", "Naval escort patrols expand in the Red Sea", "2026-12-05T10:00:00Z"),
  seed("rss-4", "Red Sea insurance premiums rise", "Red Sea insurance premiums rise", "2026-12-02T10:00:00Z"),
  seed("rss-x", "Russia and Ukraine trade drone strikes near Kharkiv", "Russia and Ukraine trade drone strikes near Kharkiv", "2026-12-06T10:00:00Z"),
];

const TELEGRAM_SIGNALS: CrossSignalSeed[] = [
  seed("tg-1", "Red Sea: vessel reported taking water", "Red Sea: vessel reported taking water after attack near Bab el-Mandeb", "2026-12-07T11:00:00Z", "OSINT channel"),
  seed("tg-2", "Escort convoy delayed", "Escort convoy delayed in the Red Sea", "2026-12-07T13:00:00Z", "OSINT channel"),
];

const THINKTANK_SIGNALS: CrossSignalSeed[] = [
  seed(
    "tt-1",
    "What the Red Sea escort commitments mean",
    "What the Red Sea escort commitments mean for commercial shipping and naval planning",
    "2026-12-07T08:00:00Z",
    "CSIS",
  ),
];

function axes(over: Partial<Record<"rss" | "telegram" | "gdelt" | "thinktank" | "factsheet", Partial<CrossAxisInput>>> = {}): CrossAxisInput[] {
  const base: CrossAxisInput[] = [
    { id: "rss", looked: true, scanned: RSS_SIGNALS.length, signals: RSS_SIGNALS },
    { id: "telegram", looked: true, scanned: TELEGRAM_SIGNALS.length, signals: TELEGRAM_SIGNALS },
    { id: "gdelt", looked: true, scanned: 0, signals: [] },
    { id: "thinktank", looked: true, scanned: THINKTANK_SIGNALS.length, signals: THINKTANK_SIGNALS },
    { id: "factsheet", looked: true, scanned: 0, signals: [] },
  ];
  return base.map((axis) => ({ ...axis, ...(over[axis.id] ?? {}) }));
}

describe("signalMatchesDoc", () => {
  it("같은 희귀 지명이면 붙는다(영어 원문이 없어도 태그로 잡는다)", () => {
    const signal = seed("a", "Red Sea attack", "Red Sea attack on a tanker", "2026-12-06T10:00:00Z");
    expect(signalMatchesDoc(`${INPUT.title} ${INPUT.summary} red sea`, signal, INPUT.publishedAt)).toBe(true);
  });

  it("다른 전선이면 낱말이 겹쳐도 붙지 않는다", () => {
    const docText = "Joint statement on the Strait of Hormuz and Iran sanctions";
    const signal = seed("b", "Drone strikes near Kharkiv", "Russian and Ukrainian forces trade drone strikes near Kharkiv", "2026-12-06T10:00:00Z");
    expect(signalMatchesDoc(docText, signal, "2026-12-06T00:00:00Z")).toBe(false);
  });

  it("사건 시각에서 30일 넘게 떨어진 자료는 붙지 않는다", () => {
    const signal = seed("c", "Red Sea attack", "Red Sea attack on a tanker", "2026-09-01T10:00:00Z");
    expect(signalMatchesDoc(INPUT.matchText!, signal, INPUT.publishedAt)).toBe(false);
  });

  it("영어 원문 핵심어가 여러 개 겹치면 지명 태그가 없어도 붙는다", () => {
    const docText = "Escort commitments for Red Sea convoys draw scrutiny from shipping insurers";
    const signal = seed(
      "d",
      "Escort commitments draw scrutiny",
      "Escort commitments draw scrutiny from shipping insurers",
      "2026-12-06T10:00:00Z",
    );
    expect(signalMatchesDoc(docText, signal, "2026-12-06T00:00:00Z")).toBe(true);
  });

  it("\"미국\"과 \"제재\"처럼 넓은 낱말만 겹치는 다른 사안은 붙지 않는다", () => {
    const docText = "United States statement imposing sanctions on semiconductor exports";
    const signal = seed("e2", "US sanctions hit another shipping probe", "US sanctions hit another shipping probe in a separate case", "2026-12-06T10:00:00Z");
    expect(signalMatchesDoc(docText, signal, "2026-12-06T00:00:00Z")).toBe(false);
  });

  it("상관없는 기사는 붙지 않는다", () => {
    const signal = seed("e", "Tech earnings beat forecasts", "Chip makers report record quarterly earnings", "2026-12-06T10:00:00Z");
    expect(signalMatchesDoc(INPUT.matchText!, signal, INPUT.publishedAt)).toBe(false);
  });

  it("시각이 없는 GDELT 점은 지명만으로 맞댄다", () => {
    const docText = "Joint statement on the Strait of Hormuz";
    expect(signalMatchesDoc(docText, seed("f", "Hormuz", "Hormuz maritime", null), null)).toBe(true);
    expect(signalMatchesDoc(docText, seed("g", "Gaza", "Gaza land-war", null), null)).toBe(false);
  });
});

describe("signalStrength", () => {
  it("건수가 늘수록 1에 가까워지되 금방 포화된다", () => {
    expect(signalStrength(0)).toBe(0);
    expect(signalStrength(1)).toBeCloseTo(0.393, 3);
    expect(signalStrength(4)).toBeCloseTo(0.865, 3);
    expect(signalStrength(50)).toBeGreaterThan(0.99);
  });
});

describe("buildCrossReport", () => {
  it("다섯 축 가운데 셋이 함께 움직이면 확산 경계 이상으로 올린다", () => {
    const report = buildCrossReport(INPUT, axes(), NOW);
    expect(report.perAxis.rss).toBe(4);
    expect(report.perAxis.telegram).toBe(2);
    expect(report.perAxis.thinktank).toBe(1);
    expect(report.perAxis.gdelt).toBe(0);
    expect(report.axesFired).toBe(3);
    expect(report.totalMatched).toBe(7);
    expect(report.recent24h).toBe(4);
    expect(["spreading", "high"]).toContain(report.grade);
    expect(report.index).toBeGreaterThanOrEqual(40);
  });

  it("축 하나에만 몰리면 국지 주시로 묶는다", () => {
    const report = buildCrossReport(
      INPUT,
      axes({ telegram: { signals: [], scanned: 0 }, thinktank: { signals: [], scanned: 0 } }),
      NOW,
    );
    expect(report.axesFired).toBe(1);
    expect(["local", "thin"]).toContain(report.grade);
    expect(["local", "thin"]).not.toContain("high");
  });

  it("붙은 신호가 없으면 단독 문서로 본다", () => {
    const report = buildCrossReport(
      INPUT,
      axes({
        rss: { signals: [], scanned: 120 },
        telegram: { signals: [], scanned: 200 },
        thinktank: { signals: [], scanned: 80 },
        factsheet: { signals: [], scanned: 20 },
      }),
      NOW,
    );
    expect(report.axesFired).toBe(0);
    expect(report.grade).toBe("single");
    expect(report.index).toBe(0);
    const outlook = crossOutlook(report, false);
    expect(outlook).toContain("단독 문서");
    expect(outlook).toContain("후속 신호가 없습니다");
  });

  it("조회하지 못한 축은 0건이 아니라 미확인으로 남긴다", () => {
    const report = buildCrossReport(INPUT, axes({ gdelt: { looked: false, scanned: 0, signals: [], error: "db-timeout" } }), NOW);
    expect(report.axesLooked).toBe(4);
    const gdelt = report.axes.find((axis) => axis.id === "gdelt");
    expect(gdelt?.looked).toBe(false);
    expect(crossOutlook(report, false)).toContain("조회하지 못했습니다");
  });

  it("문서는 강한데 현장 신호가 적으면 말이 앞선 것으로 본다", () => {
    const harsh: DocBriefInput = {
      ...INPUT,
      summary: "미국은 모든 상선 공격에 보복하겠다고 경고했다. 제재와 나포를 검토한다. 배치와 훈련도 예고했다.",
      matchText: "The United States warned it will respond to attacks, imposed sanctions and threatened retaliation.",
    };
    const report = buildCrossReport(
      harsh,
      axes({ telegram: { signals: [], scanned: 100 }, thinktank: { signals: [], scanned: 40 } }),
      NOW,
    );
    expect(report.divergence.official).toBeGreaterThan(0.6);
    expect(report.divergence.label).toBe("words-ahead");
    expect(crossOutlook(report, false)).toContain("현장에서 붙은 신호는 적습니다");
  });

  it("현장 신호가 문서보다 뜨거우면 그렇게 적는다", () => {
    const calm: DocBriefInput = {
      ...INPUT,
      summary: "양국은 회담을 환영하고 대화를 이어가기로 했다. 인도적 지원에 합의했다.",
      matchText: "Both sides welcomed the talks, agreed to continue dialogue and cooperate on humanitarian aid.",
    };
    const many: CrossSignalSeed[] = Array.from({ length: 12 }, (_, i) =>
      seed(`m-${i}`, `Red Sea attack ${i}`, `Red Sea attack and missile strike reported ${i}`, "2026-12-07T10:00:00Z"),
    );
    const report = buildCrossReport(calm, axes({ rss: { signals: many, scanned: many.length } }), NOW);
    expect(report.divergence.field).toBeGreaterThan(report.divergence.official);
    expect(report.divergence.label).toBe("field-hot");
  });

  it("축 순서와 가중치를 고정한다", () => {
    const report = buildCrossReport(INPUT, axes(), NOW);
    expect(report.axes.map((axis) => axis.id)).toEqual([...CROSS_AXES]);
    expect(AXIS_WEIGHT.telegram).toBeGreaterThan(AXIS_WEIGHT.rss);
    expect(report.coverage).toBeGreaterThan(0);
    expect(report.coverage).toBeLessThanOrEqual(1);
    expect(report.diversity).toBeCloseTo(0.5, 2);
  });

  it("보고서 숫자 밖의 값을 프롬프트에 싣지 않는다", () => {
    const report = buildCrossReport(INPUT, axes(), NOW);
    const payload = crossPromptPayload(report, false);
    expect(payload.counts).toEqual({ rss: 4, telegram: 2, gdelt: 0, thinktank: 1, factsheet: 0 });
    expect(payload.axesFired).toBe(3);
    expect(payload.looked).toMatchObject({ gdelt: true, rss: true });
    expect(Array.isArray(payload.watchHints)).toBe(true);
    expect((payload.watchHints as string[]).length).toBeGreaterThan(0);
  });
});

describe("officialTone · fieldHeat · domainsOf", () => {
  it("강경한 문구와 유화 문구를 나눠 센다", () => {
    expect(officialTone("The United States imposed sanctions and warned of retaliation")).toBeGreaterThan(0.6);
    expect(officialTone("Both sides welcomed the talks and agreed to cooperate")).toBeLessThan(0.4);
    expect(officialTone("")).toBe(0.5);
  });

  it("현장 열기는 건수와 최근 집중도를 함께 본다", () => {
    expect(fieldHeat({ rss: 0, telegram: 0, gdelt: 0 }, 0)).toBe(0);
    expect(fieldHeat({ rss: 2, telegram: 0, gdelt: 0 }, 0)).toBeLessThan(fieldHeat({ rss: 2, telegram: 0, gdelt: 0 }, 2));
    expect(fieldHeat({ rss: 20, telegram: 10, gdelt: 10 }, 40)).toBeLessThanOrEqual(1);
  });

  it("걸린 분야를 둘까지 고르고, 없으면 외교로 둔다", () => {
    expect(domainsOf("tanker transit through the strait, freight and insurance")).toContain("shipping");
    expect(domainsOf("troops deploy, missile drill and naval exercise")).toContain("military");
    expect(domainsOf("관보에 실린 조약")).toEqual(["diplomacy"]);
  });
});

describe("crossWatchHints", () => {
  it("세 개까지만 돌려주고, 붙은 축에서 만든다", () => {
    const report = buildCrossReport(INPUT, axes(), NOW);
    const hints = crossWatchHints(report, false);
    expect(hints.length).toBeGreaterThan(0);
    expect(hints.length).toBeLessThanOrEqual(3);
    expect(hints.join(" ")).toContain("보도");
  });

  it("단독 문서면 못 본 축을 다시 조회하라고 남긴다", () => {
    const report = buildCrossReport(
      INPUT,
      axes({
        rss: { signals: [], scanned: 0, looked: false, error: "db-timeout" },
        telegram: { signals: [], scanned: 0, looked: false, error: "db-timeout" },
        thinktank: { signals: [], scanned: 0 },
      }),
      NOW,
    );
    expect(crossWatchHints(report, false).join(" ")).toContain("다시 조회");
  });
});

describe("03 향후 파장 문장", () => {
  it("규칙 폴백도 교차 신호 건수로 채운다", () => {
    const report = buildCrossReport(INPUT, axes(), NOW);
    const brief = fallbackDocBrief(INPUT, false, report);
    expect(brief.outlook).toContain("다섯 축 가운데 3개 축");
    expect(brief.outlook).toContain("RSS 4건");
    expect(brief.outlook).toContain("텔레그램 2건");
    expect(brief.watch.length).toBeGreaterThan(0);
    expect(brief.outlook).not.toMatch(/[\u2014\u2013]/);
  });

  it("교차 신호가 없으면 예전 문장으로 돌아간다", () => {
    const brief = fallbackDocBrief(INPUT, false);
    expect(brief.outlook).toContain("이 문서 하나로");
    const english = fallbackDocBrief(INPUT, true, buildCrossReport(INPUT, axes(), NOW));
    expect(english.outlook).toContain("Overall reading");
  });

  it("영어 폴백도 같은 숫자를 쓴다", () => {
    const report = buildCrossReport(INPUT, axes(), NOW);
    const brief = fallbackDocBrief(INPUT, true, report);
    expect(brief.outlook).toContain("RSS 4");
    expect(brief.outlook).toContain("Telegram 2");
  });
});

describe("프롬프트의 교차 신호", () => {
  const system = buildDocBriefSystem("ko");

  it("정보기관 데스크 브리핑 규칙을 담고 대시를 쓰지 않는다", () => {
    expect(system).toContain("정보기관 데스크");
    expect(system).toContain("10초");
    expect(system).toContain("axesFired");
    expect(system).toContain("looked");
    expect(system).not.toMatch(/[\u2014\u2013]/);
  });

  it("교차 신호가 없으면 crossSignals가 null로 간다", () => {
    expect(buildDocBriefUser(INPUT, "ko")).toContain('"crossSignals": null');
  });

  it("교차 신호 건수와 축 이름을 사용자 메시지에 싣는다", () => {
    const report = buildCrossReport(INPUT, axes(), NOW);
    const user = buildDocBriefUser(INPUT, "ko", report);
    expect(user).toContain('"crossSignals"');
    expect(user).toContain('"rss": 4');
    expect(user).toContain('"telegram": 2');
    expect(user).toContain("확산 경계");
  });

  it("영어 사용자 메시지는 영어 축 이름과 등급을 쓴다", () => {
    const report = buildCrossReport(INPUT, axes(), NOW);
    const user = buildDocBriefUser(INPUT, "en", report);
    expect(user).toContain("Spillover watch");
    expect(user).toContain("Think-tank reports");
  });
});

describe("briefCacheKey", () => {
  it("2시간 칸이 바뀌면 키도 바뀐다", () => {
    const early = briefCacheKey("ko", "us:1", Date.parse("2026-12-08T00:10:00Z"));
    const later = briefCacheKey("ko", "us:1", Date.parse("2026-12-08T02:10:00Z"));
    const same = briefCacheKey("ko", "us:1", Date.parse("2026-12-08T01:50:00Z"));
    expect(early).not.toBe(later);
    expect(same).toBe(early);
    expect(briefCacheKey("en", "us:1", Date.parse("2026-12-08T00:10:00Z"))).not.toBe(early);
  });
});
