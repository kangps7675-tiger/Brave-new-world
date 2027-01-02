import { describe, expect, it } from "vitest";
import {
  ODDS_VELOCITY_MIN_PP,
  advisoryCoords,
  analyzeDiplomaticText,
  computeOddsVelocity,
  diplomaticSignalsFromAdvisories,
  groupNewsSurge,
  marketVelocitySignal,
  newsSurgeSignals,
  physicalSignalsFromConvergenceAlerts,
  physicalSignalsFromUkmto,
} from "@/lib/fourAxisAdapters";
import { classifyUkFcdoAdvice, type TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolymarketHistoryPoint } from "@/lib/polymarket/types";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";

/* ── 축 1 · 외교·철수 문구 ─────────────────────────────────── */

const UK_IRAN_SUMMARY =
  "Updated information that UK staff have been temporarily withdrawn from Iran due to the security situation. Our embassy continues to operate remotely. We continue to advise against all travel to Iran. ('Warnings and insurance' page)";

describe("analyzeDiplomaticText — 결정론적 외교·철수 문구", () => {
  it("영국 FCDO 2027-01-01 테헤란 대사관 철수 문구를 철수로 읽는다", () => {
    const a = analyzeDiplomaticText(UK_IRAN_SUMMARY);
    expect(a).not.toBeNull();
    expect(a!.subtype).toBe("embassy-evacuation");
    expect(a!.severity).toBe("high");
    expect(a!.quote.toLowerCase()).toContain("withdrawn");
    expect(a!.matched).toBe("staff withdrawn");
  });

  it("「Removal of information on temporary withdrawal … operate remotely」는 철수 조치를 지운 갱신 → null", () => {
    const a = analyzeDiplomaticText(
      "Removal of information on temporary withdrawal of UK staff from Iran and the embassy operating remotely ('Warnings and insurance' page).",
    );
    expect(a).toBeNull();
  });

  it("원격 전환 문구만 있어도 high (embassy-remote-ops)", () => {
    const a = analyzeDiplomaticText("Our embassy continues to operate remotely due to the security situation.");
    expect(a?.subtype).toBe("embassy-remote-ops");
    expect(a?.severity).toBe("high");
  });

  it("미 국무부 Level 4 / 영국 advises against all travel → level-4-travel-ban (high)", () => {
    expect(analyzeDiplomaticText("Iran - Level 4: Do Not Travel")?.subtype).toBe("level-4-travel-ban");
    expect(analyzeDiplomaticText("FCDO now advises against all travel to the country")?.severity).toBe("high");
  });

  it("3단계·출국권고는 moderate, 일반 안내는 null", () => {
    expect(analyzeDiplomaticText("Cuba - Level 3: Reconsider Travel")?.severity).toBe("moderate");
    expect(analyzeDiplomaticText("이란 여행경보 3단계 발령")?.severity).toBe("moderate");
    expect(analyzeDiplomaticText("Information added on how British nationals can register their presence with the UK government.")).toBeNull();
  });

  it("한국 외교부 문구: 여행금지 4단계 발령 / 직원 일시 철수", () => {
    expect(analyzeDiplomaticText("이란 여행경보 4단계 발령")?.subtype).toBe("level-4-travel-ban");
    expect(analyzeDiplomaticText("이란 대사관 직원 일시 철수")?.subtype).toBe("embassy-evacuation");
  });

  it("의료·보험 문맥의 evacuate는 철수로 세지 않는다", () => {
    expect(analyzeDiplomaticText("Medical evacuation insurance is recommended for travellers.")).toBeNull();
  });
});

describe("travelAdvisorySignal 분류기 확장 — 영국 철수 문구를 급상향으로", () => {
  it("classifyUkFcdoAdvice(UK_IRAN_SUMMARY) → evacuation_or_departure", () => {
    const c = classifyUkFcdoAdvice(UK_IRAN_SUMMARY);
    expect(c.severity).toBe("evacuation_or_departure");
    expect(c.matchedTerms).toContain("staff withdrawn");
  });

  it("철수 정보 삭제 갱신은 downgrade", () => {
    const c = classifyUkFcdoAdvice(
      "Removal of information on temporary withdrawal of UK staff from Iran and the embassy operating remotely.",
    );
    expect(c.severity).toBe("downgrade");
  });
});

function advisory(over: Partial<TravelAdvisoryItem> = {}): TravelAdvisoryItem {
  return {
    id: "uk-fcdo:iran",
    source: "uk-fcdo",
    agencyKo: "영국 외무·연방·개발부(FCDO)",
    agencyEn: "UK Foreign, Commonwealth & Development Office",
    country: "Iran",
    title: "Iran",
    summary: UK_IRAN_SUMMARY,
    url: "https://www.gov.uk/foreign-travel-advice/iran",
    publishedAt: "2027-01-01T17:05:51.000Z",
    publishedAtMs: Date.parse("2027-01-01T17:05:51.000Z"),
    publishedPrecision: "datetime",
    level: 4,
    levelLabelKo: "여행 금지",
    levelLabelEn: "Do not travel",
    severity: "evacuation_or_departure",
    escalated: true,
    urgent: true,
    matchedTerms: ["staff withdrawn", "operate remotely"],
    ...over,
  };
}

describe("diplomaticSignalsFromAdvisories — 좌표 있는 외교 축 신호", () => {
  it("영국 철수 항목을 이란 중심 좌표·high 신호로 옮긴다", () => {
    const signals = diplomaticSignalsFromAdvisories([advisory()]);
    expect(signals).toHaveLength(1);
    const s = signals[0]!;
    expect(s.axis).toBe("diplomatic");
    expect(s.subtype).toBe("embassy-evacuation");
    expect(s.severity).toBe("high");
    expect(s.at).toBe("2027-01-01T17:05:51.000Z");
    expect(s.sourceName).toContain("Foreign");
    expect(s.sourceUrl).toBe("https://www.gov.uk/foreign-travel-advice/iran");
    expect(s.lat).toBeCloseTo(32.17, 0);
    expect(s.lng).toBeCloseTo(54.93, 0);
    expect(s.evidenceQuote.toLowerCase()).toContain("withdrawn");
    expect(s.meta?.country).toBe("Iran");
  });

  it("한국 국가명(이란)도 중심 좌표를 찾는다", () => {
    const signals = diplomaticSignalsFromAdvisories([
      advisory({ id: "kr-mofa:ATC1", source: "kr-mofa", agencyKo: "외교부", agencyEn: "Ministry of Foreign Affairs, Republic of Korea", country: "이란", summary: "이란 대사관 직원 일시 철수", title: "이란 대사관 직원 일시 철수" }),
    ]);
    expect(signals).toHaveLength(1);
    expect(signals[0]!.lat).toBeCloseTo(32.17, 0);
    expect(signals[0]!.lng).toBeCloseTo(54.93, 0);
  });

  it("일반 안내·완화 항목과 좌표를 못 찾는 항목은 세지 않는다", () => {
    expect(diplomaticSignalsFromAdvisories([advisory({ severity: "advisory" })])).toEqual([]);
    expect(diplomaticSignalsFromAdvisories([advisory({ severity: "downgrade" })])).toEqual([]);
    expect(diplomaticSignalsFromAdvisories([advisory({ country: "Unknown Lands" })])).toEqual([]);
    expect(advisoryCoords("")).toBeNull();
  });
});

/* ── 축 2 · 예측시장 속도 ─────────────────────────────────── */

function hourly(startIso: string, values: number[], stepHours = 1): PolymarketHistoryPoint[] {
  const start = Date.parse(startIso) / 1000;
  return values.map((p, i) => ({ t: start + i * stepHours * 3600, p }));
}

const EASING_Q = "US x Iran effective ceasefire continues through January 2, 2027?";
const ESCALATION_Q = "US strike on Cuba by December 31?";
const NOW = Date.parse("2027-01-01T12:00:00.000Z");

describe("computeOddsVelocity — 1h·6h·24h 변화와 속도", () => {
  // 24시간 전 0.60 → 6시간 전 0.50 → 1시간 전 0.42 → 지금 0.30 (Yes=휴전 유지 → 하락은 격화)
  const flatThenJump = (latest: number) =>
    Array.from({ length: 25 }, (_, i) => (i <= 18 ? 0.6 - (0.1 * i) / 18 : i <= 23 ? 0.5 - (0.08 * (i - 18)) / 5 : latest));
  const points = hourly("2026-12-31T12:00:00.000Z", flatThenJump(0.3));

  it("완화 질문(휴전)에서 Yes가 떨어지면 격화 방향 +%p로 부호를 맞춘다", () => {
    const r = computeOddsVelocity({ question: EASING_Q, points, nowMs: NOW });
    expect(r.ok).toBe(true);
    expect(r.polarity).toBe("easing");
    expect(r.horizons.find((h) => h.hours === 1)).toMatchObject({ available: true, escalationDeltaPp: 12 });
    expect(r.horizons.find((h) => h.hours === 6)).toMatchObject({ available: true, escalationDeltaPp: 20 });
    expect(r.horizons.find((h) => h.hours === 24)).toMatchObject({ available: true, escalationDeltaPp: 30 });
    expect(r.maxEscalationPp).toBe(30);
    expect(r.velocityPpPerHour).toBe(12);
    expect(r.escalating).toBe(true);
    expect(r.severity).toBe("high");
  });

  it("격화 질문(공습)에서 Yes가 오르면 그대로 격화 +%p", () => {
    const r = computeOddsVelocity({ question: ESCALATION_Q, points, nowMs: NOW });
    // Yes 0.42→0.30 이면 -12%p → 격화 아님
    expect(r.escalating).toBe(false);
    const up = computeOddsVelocity({
      question: ESCALATION_Q,
      points: hourly("2026-12-31T12:00:00.000Z", Array.from({ length: 25 }, (_, i) => (i === 24 ? 0.25 : 0.1))),
      nowMs: NOW,
    });
    expect(up.escalating).toBe(true);
    expect(up.horizons.find((h) => h.hours === 1)?.escalationDeltaPp).toBe(15);
    expect(up.severity).toBe("high");
  });

  it("자료가 1점뿐이면 insufficient_history — 변화를 지어내지 않는다", () => {
    const r = computeOddsVelocity({ question: EASING_Q, points: [{ t: NOW / 1000, p: 0.5 }], nowMs: NOW });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("insufficient_history");
    expect(r.escalating).toBe(false);
    for (const h of r.horizons) {
      expect(h.available).toBe(false);
      expect(h.escalationDeltaPp).toBeNull();
    }
  });

  it("점이 오래돼(24시간 이상 오래된 값) 속도를 못 재면 available=false", () => {
    const stale = hourly("2026-12-30T00:00:00.000Z", [0.5, 0.2]);
    const r = computeOddsVelocity({ question: EASING_Q, points: stale, nowMs: NOW });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("insufficient_history");
    expect(r.horizons.every((h) => h.escalationDeltaPp == null)).toBe(true);
  });

  it("질문 방향을 못 읽으면 unknown_polarity — 격화로 단정하지 않는다", () => {
    const r = computeOddsVelocity({ question: "Will something happen?", points, nowMs: NOW });
    expect(r.ok).toBe(true);
    expect(r.reason).toBe("unknown_polarity");
    expect(r.escalating).toBe(false);
    expect(r.horizons.every((h) => h.escalationDeltaPp == null)).toBe(true);
  });

  it(`임계 ±${ODDS_VELOCITY_MIN_PP}%p 미만은 조용하다`, () => {
    const small = hourly("2026-12-31T12:00:00.000Z", Array.from({ length: 25 }, (_, i) => 0.3 - i * 0.002));
    const r = computeOddsVelocity({ question: EASING_Q, points: small, nowMs: NOW });
    expect(r.escalating).toBe(false);
    expect(r.severity).toBeNull();
  });

  it("보도 건수를 모르면 marketAheadOfNews는 null, 1건이면 true, 여러 건이면 false", () => {
    const base = { question: EASING_Q, points, nowMs: NOW };
    expect(computeOddsVelocity(base).marketAheadOfNews).toBeNull();
    expect(computeOddsVelocity({ ...base, newsCountInRegion: 1 }).marketAheadOfNews).toBe(true);
    expect(computeOddsVelocity({ ...base, newsCountInRegion: 3 }).marketAheadOfNews).toBe(false);
  });

  it("marketVelocitySignal — 격화가 아니면 신호 없음, 격화면 출처·수치·meta가 붙는다", () => {
    const flat = computeOddsVelocity({ question: EASING_Q, points: hourly("2026-12-31T12:00:00.000Z", [0.3, 0.3, 0.3]), nowMs: NOW });
    expect(flat.escalating).toBe(false);
    expect(
      marketVelocitySignal({
        question: EASING_Q,
        points: hourly("2026-12-31T12:00:00.000Z", [0.3, 0.3, 0.3]),
        nowMs: NOW,
        lat: 35.7,
        lng: 51.4,
      }),
    ).toBeNull();

    const s = marketVelocitySignal({
      id: "market:iran-ceasefire",
      question: EASING_Q,
      points,
      nowMs: NOW,
      lat: 35.7,
      lng: 51.4,
      sourceUrl: "https://polymarket.com/event/x",
      newsCountInRegion: 1,
    });
    expect(s).not.toBeNull();
    expect(s!.axis).toBe("market-velocity");
    expect(s!.severity).toBe("high");
    expect(s!.subtype).toBe("odds-ahead-of-news");
    expect(s!.at).toBe("2027-01-01T12:00:00.000Z");
    expect(s!.evidenceQuote).toContain("Yes");
    expect(s!.meta).toMatchObject({ h1: 12, h6: 20, h24: 30, marketAheadOfNews: true });
  });
});

/* ── 축 3 · 물리적 전조 ───────────────────────────────────── */

function ukmto(over: Partial<UkmtoIncidentPoint> = {}): UkmtoIncidentPoint {
  return {
    id: "ukmto-283",
    incidentNumber: 283,
    incidentTypeName: "Attack",
    pinColour: null,
    lat: 24.49,
    lng: 56.71,
    region: "Gulf of Oman",
    place: "9 nm north of Sohar",
    vesselName: null,
    vesselType: "Tanker",
    detail: "A tanker has reported an explosion from an unknown projectile on the port side of the vessel.",
    utcDateOfIncident: "2026-12-31T22:56:00.000Z",
    utcDateCreated: "2026-12-31T23:02:00.000Z",
    ...over,
  };
}

describe("physicalSignalsFromUkmto", () => {
  it("투사체 폭발·피격은 high, 발표 시각을 쓴다", () => {
    const [s] = physicalSignalsFromUkmto([ukmto()]);
    expect(s!.axis).toBe("physical");
    expect(s!.severity).toBe("high");
    expect(s!.at).toBe("2026-12-31T23:02:00.000Z");
    expect(s!.sourceName).toBe("UKMTO #283");
    expect(s!.evidenceQuote).toContain("projectile");
  });

  it("의심 접근은 moderate, 좌표 숨김이나 시각 없는 건 빼고 조용하다", () => {
    const [s] = physicalSignalsFromUkmto([
      ukmto({ id: "susp", incidentNumber: 284, incidentTypeName: "Suspicious Approach", detail: "Small craft approached the vessel." }),
    ]);
    expect(s!.severity).toBe("moderate");
    expect(physicalSignalsFromUkmto([ukmto({ pinHidden: true })])).toEqual([]);
    expect(physicalSignalsFromUkmto([ukmto({ utcDateCreated: null, utcDateOfIncident: null, firstSeenAt: null })])).toEqual([]);
  });
});

describe("physicalSignalsFromConvergenceAlerts", () => {
  it("이미 울린 수렴 경보를 물리 축 신호로 옮긴다 (critical→high)", () => {
    const [s] = physicalSignalsFromConvergenceAlerts([
      {
        id: "tc-1",
        at: Date.parse("2027-01-01T10:00:00.000Z"),
        lat: 26.6,
        lng: 56.3,
        flashpointId: "fp-red-sea-bab-el-mandeb",
        nameKo: "홍해",
        nameEn: "Red Sea",
        tier: "critical",
        axisCount: 4,
        axesKo: ["항공", "UKMTO"],
        axesEn: ["Air", "UKMTO"],
        titleKo: "[홍해 · 수렴 경보] 4개 독립 축 동시 이상",
        titleEn: "[Red Sea · Convergence alert] 4 independent axes",
        factKo: "",
        factEn: "",
      },
    ]);
    expect(s!.severity).toBe("high");
    expect(s!.at).toBe("2027-01-01T10:00:00.000Z");
    expect(s!.sourceName).toContain("convergence");
  });
});

/* ── 축 4 · 다매체 보도 ───────────────────────────────────── */

function news(id: string, over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id,
    title: "Missile strikes reported near Tehran",
    link: `https://example.com/${id}`,
    source: "Reuters",
    publisher: "Reuters",
    pubDate: "2026-12-31T08:00:00.000Z",
    theater: "middle-east",
    trustTier: 1,
    ...over,
  };
}

describe("newsSurgeSignals — 교차 확인된 보도만", () => {
  const NOW_NEWS = Date.parse("2027-01-01T12:00:00.000Z");

  it("매체 1곳뿐이면 신호 없음(단독 보도 소음)", () => {
    expect(newsSurgeSignals([news("a")], { nowMs: NOW_NEWS })).toEqual([]);
    // 같은 매체 3건도 1곳
    expect(
      newsSurgeSignals([news("a"), news("b", { pubDate: "2026-12-31T09:00:00.000Z" }), news("c", { pubDate: "2026-12-31T10:00:00.000Z" })], {
        nowMs: NOW_NEWS,
      }),
    ).toEqual([]);
  });

  it("서로 다른 매체 2곳 → moderate, 4곳 → high, at은 두 번째 매체가 붙은 시각", () => {
    const two = newsSurgeSignals(
      [news("a"), news("b", { publisher: "The New York Times", source: "NYT", pubDate: "2026-12-31T09:30:00.000Z" })],
      { nowMs: NOW_NEWS },
    );
    expect(two).toHaveLength(1);
    expect(two[0]!.severity).toBe("moderate");
    expect(two[0]!.at).toBe("2026-12-31T09:30:00.000Z");
    expect(two[0]!.meta?.outletCount).toBe(2);
    expect(two[0]!.sourceName).toContain("2 outlets");

    const four = newsSurgeSignals(
      [
        news("a"),
        news("b", { publisher: "The New York Times", pubDate: "2026-12-31T09:30:00.000Z" }),
        news("c", { publisher: "Axios", pubDate: "2026-12-31T10:30:00.000Z" }),
        news("d", { publisher: "AFP", pubDate: "2026-12-31T11:30:00.000Z" }),
      ],
      { nowMs: NOW_NEWS },
    );
    expect(four[0]!.severity).toBe("high");
  });

  it("루머 표시·2등급 매체·48시간 밖 보도는 세지 않는다", () => {
    const list = [
      news("a"),
      news("b", { publisher: "The New York Times", title: "Unconfirmed reports of missile strikes" }),
      news("c", { publisher: "Axios", trustTier: 2 }),
      news("d", { publisher: "AFP", pubDate: "2026-12-29T08:00:00.000Z" }),
    ];
    expect(groupNewsSurge(list, { nowMs: NOW_NEWS })).toEqual([]);
  });

  it("격화 낱말이 없는 보도는 급증으로 세지 않는다", () => {
    const list = [
      news("a", { title: "Tourism fair opens in Tehran" }),
      news("b", { publisher: "The New York Times", title: "Film festival returns to Tehran" }),
    ];
    expect(newsSurgeSignals(list, { nowMs: NOW_NEWS })).toEqual([]);
  });
});
