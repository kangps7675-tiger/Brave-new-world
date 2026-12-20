import { describe, expect, it } from "vitest";
import {
  classifyHardCatalyst,
  isDeskInboxEligibleStackItem,
  isMarketMovingGeopoliticalFlash,
} from "@/lib/liveDesk/inboxEligibility";

/**
 * 속보수신함 「속보 뉴스」 통과 기준 (2026-12-21 확정 지시).
 *  - 확실히 돈·포지션이 움직이는 하드 카탈리스트만 통과
 *  - 무딘 것(장기 capex 계획·단순 드론 목격·회담/의전·일상 타격)은 하단 뉴스로
 *  - 전보(telegram/UKMTO/사건 파일)는 기존 갈래 분리대로 그대로
 */

const REUTERS = "https://www.reuters.com/world/test";

describe("하드 카탈리스트 — 확실히 돈·포지션이 움직이는 것만 통과", () => {
  const passCases: Array<[string, string]> = [
    ["shipping_halt", "Maersk halts all Red Sea transits after vessel seizure"],
    ["shipping_halt", "Cargo ships rerouted via Cape of Good Hope after Red Sea attacks"],
    ["shipping_halt", "Iran closes Strait of Hormuz to tankers after vessel seizure"],
    ["supply_sanction", "Saudi Aramco declares force majeure at Ras Tanura refinery after drone attack"],
    ["supply_sanction", "US releases 30 million barrels from Strategic Petroleum Reserve"],
    ["supply_sanction", "US imposes export controls on advanced AI chips, effective Dec 31"],
    ["rates_sanctions", "Bank of Korea holds emergency rate meeting, cuts rates 50bp"],
    ["rates_sanctions", "OFAC sanctions take effect on Russian oil tankers"],
    ["rates_sanctions", "EU cuts Russian banks off SWIFT payment system"],
    ["evacuation_closure", "US orders non-essential embassy staff to leave Lebanon, Level 4 do not travel"],
    ["evacuation_closure", "FAA issues no-fly zone over Iran after missile strikes"],
    ["", "Norway closes Oslo airport after drone sightings"],
    ["alliance_nuclear_strike", "NATO invokes Article 4 after drone incursion"],
    ["alliance_nuclear_strike", "North Korea fires ICBM over Japan"],
  ];

  for (const [kind, title] of passCases) {
    it(`통과 — ${title}`, () => {
      const hit = classifyHardCatalyst({ title, link: REUTERS, publisher: "Reuters" });
      expect(hit, title).not.toBeNull();
      if (kind) expect(hit!.kinds, title).toContain(kind);
      expect(hit!.kinds.length, title).toBeGreaterThan(0);
      expect(isMarketMovingGeopoliticalFlash({ title, link: REUTERS, publisher: "Reuters" })).toBe(true);
    });
  }
});

describe("하드 카탈리스트 — 무딘 것 제외", () => {
  const excluded: Array<[string, string]> = [
    ["단순 회담·휴전 예고", "Russia and Ukraine agree to new ceasefire talks"],
    ["방산 장관 회담", "Defense ministers meet to discuss aid package"],
    ["NATO 정상회담 예고", "NATO to hold summit next month on Ukraine aid"],
    ["정상 방문·지원 약속", "UK prime minister visits Kyiv, pledges support"],
    ["일상 미사일 타격", "Missile strike on Kyiv kills three"],
    ["단순 드론 목격", "Unidentified drones spotted over Oslo airport, no impact reported"],
    ["구두 경고", "Drone sighted near air base, officials urge calm"],
    ["해운사 권고(임시 경보)", "Maersk warns ships to avoid Red Sea transits"],
    ["장기 국책투자 계획", "Meta breaks ground on $2 billion AI data center in Louisiana"],
    ["국부펀드 투자 발표", "Saudi PIF signs $20 billion deal to invest in AI data centers"],
    ["미래형 추측", "Analysts warn Iran could close Strait of Hormuz"],
  ];

  for (const [label, title] of excluded) {
    it(`제외 — ${label}`, () => {
      expect(classifyHardCatalyst({ title, link: REUTERS, publisher: "Reuters" }), title).toBeNull();
    });
  }
});

describe("속보수신함 목록 가드 — 갈래별", () => {
  it("전보(피격·전술·UKMTO·사건 파일)는 제목과 무관하게 그대로 통과한다", () => {
    for (const source of ["liveua", "ukmto", "nga", "newfeeds", "case"]) {
      expect(isDeskInboxEligibleStackItem({ source, title: "Explosions reported in Kharkiv" })).toBe(true);
    }
  });

  it("경제·시장 RSS는 급보 판정을 통과한 것만 — 장기 capex 계획은 이미 빠진다", () => {
    expect(isDeskInboxEligibleStackItem({ source: "rss", feedTopic: "economy", marketMacroUrgent: true })).toBe(true);
    expect(isDeskInboxEligibleStackItem({ source: "rss", feedTopic: "economy", marketMacroUrgent: false })).toBe(false);
    expect(isDeskInboxEligibleStackItem({ source: "rss", feedTopic: "economy" })).toBe(false);
  });

  it("지정학·안보 RSS는 하드 카탈리스트만 통과, 단순 보도는 하단 뉴스탭에만 남는다", () => {
    expect(
      isDeskInboxEligibleStackItem({
        source: "rss",
        feedTopic: "defense",
        title: "Iran closes Strait of Hormuz to tankers after vessel seizure",
      }),
    ).toBe(true);
    expect(
      isDeskInboxEligibleStackItem({
        source: "rss",
        feedTopic: "defense",
        title: "Ukraine and Russia hold peace talks in Istanbul",
      }),
    ).toBe(false);
  });

  it("회색지대 드론·영공 신호 — 실제 폐쇄·운항 중단·요격 대응이 있을 때만 통과", () => {
    const base = { link: "https://www.reuters.com/world/europe/oslo-drones", publisher: "Reuters" };
    expect(
      classifyHardCatalyst({ ...base, title: "Unidentified drones spotted over Oslo airport, no impact reported" }),
    ).toBeNull();
    expect(classifyHardCatalyst({ ...base, title: "Unidentified drones spotted over Oslo airport, flights suspended" })).not.toBeNull();
    expect(
      classifyHardCatalyst({
        link: "https://www.reuters.com/world/europe/nato-article-5",
        publisher: "Reuters",
        title: "NATO officially triggers Article 5 collective defence clause after strike",
      }),
    ).not.toBeNull();
  });

  it("찌라시·미검증 매체는 제외한다", () => {
    expect(
      classifyHardCatalyst({
        title: "Iran closes Strait of Hormuz to tankers after vessel seizure",
        link: "https://www.dailymail.co.uk/x",
        publisher: "Daily Mail",
      }),
    ).toBeNull();
  });
});
