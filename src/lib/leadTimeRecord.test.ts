import { describe, expect, it } from "vitest";
import {
  LEAD_TIME_COLLECTING,
  LEAD_TIME_DEFAULT_LIMIT,
  LEAD_TIME_MAX_CASES,
  buildLeadTimeRecord,
  classifyLeadTimeBaseline,
  emptyLeadTimeBaseline,
  emptyLeadTimeSummary,
  emptyLeadTimeWatchLoop,
  leadTimeBaselineStateLabel,
  leadTimeLoopState,
  leadTimeLoopStateLabel,
  formatAverageLeadTime,
  formatLeadTimeLabel,
  leadTimeCollectingText,
  normalizeLeadTimeLimit,
  parseFiredNews,
  unavailableLeadTimeRecord,
  type LeadTimeRawRow,
} from "./leadTimeRecord";
import { energyAnomalyEntry, marketFollowupEntry } from "./retroactiveFollowup";

/**
 * 공개 선행 적중 기록(Track Record)의 순수 계산 — 지어내지 않는지, 개인정보가 새지 않는지.
 *
 * 핵심 계약
 *  - 발동 줄이 없으면 「실측 매칭 수집 중 (0건)」이고 숫자를 채우지 않는다.
 *  - 선행 시차 = 후속 속보 발행 시각 − 선행신호 시각(분). 서버가 매칭을 돌린 시각을 섞지 않는다.
 *  - 같은 신호가 구독자 수만큼 여러 줄로 쌓여도 한 건으로 센다(가장 이른 속보 = 보수적).
 *  - client_key·push_endpoint·행 id 는 들어와도 응답에 나가지 않는다.
 */

const T0 = Date.parse("2026-12-20T00:00:00Z");
const MIN = 60_000;

function marketRow(over: {
  watchId?: string;
  at?: number;
  newsAt?: number;
  newsTitle?: string;
  newsUrl?: string | null;
  firedAt?: string;
  delta?: number;
  extra?: Record<string, unknown>;
} = {}): LeadTimeRawRow {
  const entry = marketFollowupEntry({
    market: {
      id: "0xmarket1",
      question: "Will the Strait of Hormuz close before January?",
      eventTitle: "Hormuz closure",
      tags: "geopolitics",
      url: "https://polymarket.com/event/hormuz",
    },
    direction: "spike",
    delta: over.delta ?? 0.082,
    at: over.at ?? T0,
  });
  const newsAt = over.newsAt ?? T0 + 12 * MIN;
  const news = {
    id: "news-1",
    title: over.newsTitle ?? "Hormuz traffic halted after warnings",
    text: "Hormuz traffic halted after warnings",
    at: newsAt,
    source: "Reuters",
    url: over.newsUrl === undefined ? "https://example.com/news-1" : over.newsUrl,
    publishedAt: new Date(newsAt).toISOString(),
  };
  return {
    watchId: over.watchId ?? "market:0xmarket1:1797724800000",
    watchJson: JSON.stringify(entry),
    firedAt: over.firedAt ?? new Date(newsAt + 3 * MIN).toISOString(),
    firedNewsJson: JSON.stringify(news),
    ...(over.extra ?? {}),
  } as LeadTimeRawRow;
}

function energyRow(newsAt: number): LeadTimeRawRow {
  const entry = energyAnomalyEntry(
    {
      id: "energy-1",
      kind: "thermal",
      facilityId: "amuay",
      facilityNameKo: "아무아이 정유",
      facilityName: "Amuay refinery",
      facilityType: "refinery",
      countryCode: "VE",
      severity: "critical",
      magnitudeOrFrp: 36.7,
      distanceKm: 0,
      lat: 11.7,
      lng: -70.2,
    },
    T0 + 30 * MIN,
  );
  const news = {
    id: "news-2",
    title: "아무아이 정유 공장 화재로 가동 중단",
    text: "아무아이 정유 공장에서 화재가 나 가동이 중단됐다",
    at: newsAt,
    source: "Local wire",
    url: "https://example.com/news-2",
    lat: 11.7,
    lng: -70.2,
  };
  return {
    watchId: "energy:energy-1",
    watchJson: JSON.stringify(entry),
    firedAt: new Date(newsAt + 2 * MIN).toISOString(),
    firedNewsJson: JSON.stringify(news),
  };
}

describe("buildLeadTimeRecord — 0건 정직 표기", () => {
  it("발동 기록이 없으면 0건 수집 중으로 답하고 평균을 null 로 둔다", () => {
    const payload = buildLeadTimeRecord([], { limit: 50, now: T0 });
    expect(payload.ok).toBe(true);
    expect(payload.status).toBe("collecting");
    expect(payload.total).toBe(0);
    expect(payload.cases).toEqual([]);
    expect(payload.summary.verifiedCount).toBe(0);
    expect(payload.summary.aheadCount).toBe(0);
    expect(payload.summary.averageLeadMinutes).toBeNull();
    expect(payload.summary.medianLeadMinutes).toBeNull();
    expect(payload.summary.maxLeadMinutes).toBeNull();
    expect(leadTimeCollectingText(payload, false)).toBe("실측 매칭 수집 중 (0건)");
    expect(leadTimeCollectingText(payload, true)).toBe(LEAD_TIME_COLLECTING.en);
  });

  it("저장소를 못 읽은 응답은 0건과 섞지 않는다", () => {
    const payload = unavailableLeadTimeRecord(T0);
    expect(payload.ok).toBe(false);
    expect(payload.status).toBe("unavailable");
    expect(payload.error).toBe("unavailable");
    expect(payload.summary).toEqual(emptyLeadTimeSummary());
    expect(leadTimeCollectingText(payload, false)).toBe("");
  });

  it("발동 줄이 있으면 collecting 문구를 쓰지 않는다", () => {
    const payload = buildLeadTimeRecord([marketRow()], { now: T0 });
    expect(payload.status).toBe("live");
    expect(leadTimeCollectingText(payload, false)).toBe("");
  });
});

describe("buildLeadTimeRecord — 선행 시차 계산", () => {
  it("후속 속보 발행 시각 − 선행신호 시각을 분으로 낸다(서버 매칭 시각은 섞지 않는다)", () => {
    const payload = buildLeadTimeRecord([marketRow({ newsAt: T0 + 12 * MIN })], { now: T0 });
    expect(payload.total).toBe(1);
    const item = payload.cases[0]!;
    expect(item.signalAt).toBe(T0);
    expect(item.matchedNewsAt).toBe(T0 + 12 * MIN);
    expect(item.leadMs).toBe(12 * MIN);
    expect(item.leadMinutes).toBe(12);
    expect(item.ahead).toBe(true);
    // 크론이 3분 뒤에 돌았어도 선행 시차는 12분 그대로다
    expect(item.detectedAt).toBe(T0 + 15 * MIN);
    expect(payload.summary.averageLeadMinutes).toBe(12);
  });

  it("시각이 소수 분이면 반올림하고 1분 이상만 선행으로 센다", () => {
    const payload = buildLeadTimeRecord(
      [
        marketRow({ watchId: "a", newsAt: T0 + 90_000 }),
        marketRow({ watchId: "b", newsAt: T0 + 30_000 }),
        marketRow({ watchId: "c", newsAt: T0 - 20_000 }),
      ],
      { now: T0 },
    );
    const byId = new Map(payload.cases.map((c) => [c.id, c]));
    expect(byId.get("a")!.leadMinutes).toBe(2);
    expect(byId.get("a")!.ahead).toBe(true);
    expect(byId.get("b")!.leadMinutes).toBe(1);
    expect(byId.get("b")!.ahead).toBe(true);
    expect(byId.get("c")!.leadMinutes).toBe(0);
    expect(byId.get("c")!.ahead).toBe(false);
    expect(payload.summary.aheadCount).toBe(2);
    expect(payload.summary.verifiedCount).toBe(3);
    expect(payload.summary.averageLeadMinutes).toBe(1.5);
  });

  it("평균·중앙·최대는 1분 이상 선행한 건으로만 낸다", () => {
    const payload = buildLeadTimeRecord(
      [
        marketRow({ watchId: "m1", newsAt: T0 + 12 * MIN }),
        marketRow({ watchId: "m2", newsAt: T0 + 28 * MIN }),
        marketRow({ watchId: "m3", newsAt: T0 - 5 * MIN }),
        energyRow(T0 + 30 * MIN + 20 * MIN),
      ],
      { now: T0 },
    );
    expect(payload.summary.verifiedCount).toBe(4);
    expect(payload.summary.aheadCount).toBe(3);
    expect(payload.summary.averageLeadMinutes).toBe(20);
    expect(payload.summary.medianLeadMinutes).toBe(20);
    expect(payload.summary.maxLeadMinutes).toBe(28);
    expect(payload.summary.byKind).toEqual({ market: 3, energy: 1, firms: 0, physical: 0 });
  });

  it("같은 신호가 구독자 수만큼 여러 줄로 쌓여도 한 건으로 세고, 더 이른 속보를 쓴다", () => {
    const payload = buildLeadTimeRecord(
      [
        marketRow({ newsAt: T0 + 20 * MIN, firedAt: new Date(T0 + 21 * MIN).toISOString() }),
        marketRow({ newsAt: T0 + 12 * MIN, firedAt: new Date(T0 + 16 * MIN).toISOString() }),
        marketRow({ newsAt: T0 + 12 * MIN, firedAt: new Date(T0 + 18 * MIN).toISOString() }),
      ],
      { now: T0 },
    );
    expect(payload.total).toBe(1);
    expect(payload.cases).toHaveLength(1);
    expect(payload.cases[0]!.leadMinutes).toBe(12);
    expect(payload.cases[0]!.detectedAt).toBe(T0 + 16 * MIN);
    expect(payload.summary.verifiedCount).toBe(1);
  });

  it("개별 기록은 후속 속보 시각 최신순이고 limit 로 자르되 요약은 전체로 낸다", () => {
    const rows = [
      marketRow({ watchId: "old", newsAt: T0 + 5 * MIN }),
      marketRow({ watchId: "new", newsAt: T0 + 40 * MIN }),
      marketRow({ watchId: "mid", newsAt: T0 + 20 * MIN }),
    ];
    const payload = buildLeadTimeRecord(rows, { limit: 2, now: T0 });
    expect(payload.total).toBe(3);
    expect(payload.cases.map((c) => c.id)).toEqual(["new", "mid"]);
    expect(payload.summary.verifiedCount).toBe(3);
    expect(payload.summary.averageLeadMinutes).toBe(21.7);
  });
});

describe("buildLeadTimeRecord — 개인정보 미노출·입력 방어", () => {
  it("client_key·push_endpoint·행 id 가 들어와도 응답에 한 글자도 나가지 않는다", () => {
    const secretClient = "CLIENTKEY_SHOULD_NEVER_LEAVE_123456";
    const secretEndpoint = "https://fcm.googleapis.com/fcm/send/ENDPOINT_SECRET_XYZ";
    const secretEmail = "subscriber@example.com";
    const row = marketRow({
      extra: {
        id: `${secretClient.slice(0, 24)}:market:0xmarket1:1797724800000`,
        client_key: secretClient,
        clientKey: secretClient,
        push_endpoint: secretEndpoint,
        pushEndpoint: secretEndpoint,
        email: secretEmail,
      },
    });
    const payload = buildLeadTimeRecord([row], { now: T0 });
    const json = JSON.stringify(payload);
    expect(payload.total).toBe(1);
    expect(json).not.toContain(secretClient);
    expect(json).not.toContain(secretEndpoint);
    expect(json).not.toContain(secretEmail);
    expect(json).not.toContain("fcm.googleapis.com");
    expect(json).not.toContain("client_key");
    expect(json).not.toContain("push_endpoint");
    expect(Object.keys(payload.cases[0]!).sort()).toEqual(
      [
        "ahead",
        "detectedAt",
        "eventGroup",
        "id",
        "insightEn",
        "insightKo",
        "kind",
        "leadMinutes",
        "leadMs",
        "matchedNewsAt",
        "moveDelta",
        "moveDirection",
        "newsSource",
        "newsTitle",
        "newsUrl",
        "provider",
        "relation",
        "signalAt",
        "signalUrl",
        "titleEn",
        "titleKo",
      ].sort(),
    );
  });

  it("깨진 줄·빈 칸은 조용히 버리고 나머지만 남긴다", () => {
    const good = marketRow();
    const rows = [
      good,
      { watchId: "", watchJson: good.watchJson, firedAt: good.firedAt, firedNewsJson: good.firedNewsJson },
      { watchId: "broken-watch", watchJson: "{not json", firedAt: good.firedAt, firedNewsJson: good.firedNewsJson },
      { watchId: "broken-news", watchJson: good.watchJson, firedAt: good.firedAt, firedNewsJson: "{}" },
      { watchId: "null-news", watchJson: good.watchJson, firedAt: good.firedAt, firedNewsJson: null },
    ] as LeadTimeRawRow[];
    const payload = buildLeadTimeRecord(rows, { now: T0 });
    expect(payload.total).toBe(1);
    expect(payload.cases[0]!.id).toBe(good.watchId);
  });

  it("http(s) 가 아닌 링크는 싣지 않는다", () => {
    const payload = buildLeadTimeRecord(
      [marketRow({ newsUrl: "javascript:alert(1)" })],
      { now: T0 },
    );
    expect(payload.cases[0]!.newsUrl).toBeNull();
    expect(payload.cases[0]!.signalUrl).toBe("https://polymarket.com/event/hormuz");
  });
});

describe("buildLeadTimeRecord — 연관 가능성 어조 유지", () => {
  it("예측시장 선행신호는 signal_followup 이고 인사이트가 가능성 어조로 끝난다", () => {
    const payload = buildLeadTimeRecord([marketRow()], { now: T0 });
    const item = payload.cases[0]!;
    expect(item.relation).toBe("signal_followup");
    expect(item.insightKo).toContain("가능성");
    expect(item.insightEn.toLowerCase()).toContain("may");
    expect(item.titleKo).toContain("확률");
    expect(item.provider).toBe("Polymarket");
  });

  it("시설 이상신호는 같은 지역·시간창(same_area) 기록으로 분류되고 시차가 문장에 들어간다", () => {
    const payload = buildLeadTimeRecord([energyRow(T0 + 50 * MIN)], { now: T0 });
    const item = payload.cases.find((c) => c.kind === "energy")!;
    expect(item.relation).toBe("same_area");
    expect(item.leadMinutes).toBe(20);
    expect(item.insightKo).toContain("가능성");
    expect(item.insightKo).toContain("20분");
    expect(item.provider).toBe("NASA FIRMS");
  });
});

describe("표기 도우미와 파싱", () => {
  it("시차 라벨은 양수·0·음수를 구분한다", () => {
    expect(formatLeadTimeLabel(12, false)).toBe("+12분 선행");
    expect(formatLeadTimeLabel(12, true)).toBe("+12m ahead");
    expect(formatLeadTimeLabel(0, false)).toBe("같은 분 포착");
    expect(formatLeadTimeLabel(0, true)).toBe("same minute");
    expect(formatLeadTimeLabel(-3, false)).toBe("속보가 3분 먼저");
    expect(formatLeadTimeLabel(-3, true)).toBe("news 3m earlier");
  });

  it("평균 선행은 값이 없으면 — 이고 소수 한 자리까지 적는다", () => {
    expect(formatAverageLeadTime(null, false)).toBe("—");
    expect(formatAverageLeadTime(12, false)).toBe("+12분");
    expect(formatAverageLeadTime(12.3, true)).toBe("+12.3m");
  });

  it("limit 은 기본 50, 최대 100 으로 다듬는다", () => {
    expect(normalizeLeadTimeLimit(undefined)).toBe(LEAD_TIME_DEFAULT_LIMIT);
    expect(normalizeLeadTimeLimit(null)).toBe(LEAD_TIME_DEFAULT_LIMIT);
    expect(normalizeLeadTimeLimit(0)).toBe(LEAD_TIME_DEFAULT_LIMIT);
    expect(normalizeLeadTimeLimit("20")).toBe(20);
    expect(normalizeLeadTimeLimit(500)).toBe(LEAD_TIME_MAX_CASES);
    expect(normalizeLeadTimeLimit("abc")).toBe(LEAD_TIME_DEFAULT_LIMIT);
    expect(normalizeLeadTimeLimit(7.9)).toBe(7);
  });

  it("fired_news_json 이 { news: {...} } 꼴이어도 읽고, 제목·시각이 없으면 버린다", () => {
    const wrapped = parseFiredNews(
      JSON.stringify({
        news: {
          title: "Wrapped title",
          at: "2026-12-20T00:05:00Z",
          source: "Wire",
          url: "https://example.com/wrapped",
        },
      }),
    );
    expect(wrapped?.title).toBe("Wrapped title");
    expect(wrapped?.source).toBe("Wire");
    expect(wrapped?.at).toBe(Date.parse("2026-12-20T00:05:00Z"));
    expect(parseFiredNews(JSON.stringify({ title: "No time" }))).toBeNull();
    expect(parseFiredNews("not json")).toBeNull();
    expect(parseFiredNews(null)).toBeNull();
  });
});


describe("선행 감시 루프 · 기준선 상태 — 0건이어도 실제 가동과 적재를 정직하게 적는다", () => {
  it("기준선 표를 못 읽으면 unavailable, 0행이면 collecting, 최근 2일 안이면 active, 오래됐으면 stale", () => {
    expect(classifyLeadTimeBaseline({ rows: null, metrics: null, firstDay: null, latestDay: null, lastWrittenAt: null })).toEqual(
      emptyLeadTimeBaseline(),
    );
    const collecting = classifyLeadTimeBaseline(
      { rows: 0, metrics: 0, firstDay: null, latestDay: null, lastWrittenAt: null },
      T0,
    );
    expect(collecting.state).toBe("collecting");
    expect(collecting.rows).toBe(0);

    const active = classifyLeadTimeBaseline(
      { rows: 120, metrics: 6, firstDay: "2026-12-14", latestDay: "2026-12-19", lastWrittenAt: "2026-12-20T00:10:00Z" },
      T0,
    );
    expect(active.state).toBe("active");
    expect(active.rows).toBe(120);
    expect(active.metrics).toBe(6);
    expect(active.latestDay).toBe("2026-12-19");

    const stale = classifyLeadTimeBaseline(
      { rows: 40, metrics: 3, firstDay: "2026-12-01", latestDay: "2026-12-10", lastWrittenAt: "2026-12-10T00:10:00Z" },
      T0,
    );
    expect(stale.state).toBe("stale");
  });

  it("추적 루프 상태 — 최근 스캔이 15분 안이면 running, 오래됐으면 stale, 기록이 없으면 unknown", () => {
    expect(leadTimeLoopState(emptyLeadTimeWatchLoop(), T0)).toBe("unknown");
    expect(leadTimeLoopState({ activeWatches: 2, lastScanAt: new Date(T0 - 4 * MIN).toISOString(), scanIntervalMinutes: 5 }, T0)).toBe(
      "running",
    );
    expect(leadTimeLoopState({ activeWatches: 2, lastScanAt: new Date(T0 - 30 * MIN).toISOString(), scanIntervalMinutes: 5 }, T0)).toBe(
      "stale",
    );
    expect(leadTimeLoopStateLabel("running", false)).toContain("24시간 추적 루프 가동 중");
    expect(leadTimeLoopStateLabel("running", true)).toBe("24h tracking loop running (every 5 min)");
    expect(leadTimeLoopStateLabel("stale", true)).not.toMatch(/[가-힣]/);
    expect(leadTimeLoopStateLabel("unknown", true)).not.toMatch(/[가-힣]/);
    expect(leadTimeBaselineStateLabel("active", false)).toBe("기준선 적재 중");
    expect(leadTimeBaselineStateLabel("collecting", false)).toBe("기준선 수집 중 (0행)");
    for (const state of ["collecting", "active", "stale", "unavailable"] as const) {
      expect(leadTimeBaselineStateLabel(state, true)).not.toMatch(/[가-힣]/);
    }
  });

  it("발동 0건 응답에도 loop·baseline 자리가 있고 지어낸 값이 없다", () => {
    const payload = buildLeadTimeRecord([], { limit: 50, now: T0 });
    expect(payload.loop).toEqual(emptyLeadTimeWatchLoop());
    expect(payload.loop?.activeWatches).toBeNull();
    expect(payload.loop?.lastScanAt).toBeNull();
    expect(payload.baseline).toEqual(emptyLeadTimeBaseline());
  });
});
