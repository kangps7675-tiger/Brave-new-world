import { describe, expect, it } from "vitest";
import {
  buildIodaAlertsUrl,
  extractIodaAlertRows,
  normalizeIodaAlerts,
  normalizeIodaOutageLayer,
  IODA_LAYER_WINDOW_MS,
  OUTAGE_STALE_MS,
  type InternetOutageAlert,
  type InternetOutage,
} from "@/lib/internetOutages";
import { countryCentroid, countryDisplayName } from "@/lib/countryCentroids";

/**
 * 실제 IODA `/v2/outages/alerts?entityType=country` 응답을 줄여 쓴 표본.
 * 같은 나라가 데이터소스별·10분 간격으로 여러 줄 오고, level "normal" 도 섞여 온다.
 */
function sample() {
  const row = (
    code: string,
    name: string,
    time: number,
    level: string,
    datasource = "bgp",
    value: number | null = 100,
    historyValue: number | null = 1000,
  ) => ({
    datasource,
    entity: { code, name, subnames: [], type: "country", attrs: { fqid: `geo.netacuity.AF.${code}` } },
    time,
    level,
    condition: level === "normal" ? "normal" : "< 0.25",
    value,
    historyValue,
    method: "median",
  });

  return {
    type: "outages.alerts",
    metadata: { requestTime: "2026-12-06T23:37:00+00:00", responseTime: "2026-12-06T23:37:03+00:00" },
    error: null,
    data: [
      row("GB", "United Kingdom", 1_795_997_700, "critical", "merit-nt", 350, 1675),
      row("GB", "United Kingdom", 1_796_059_200, "critical", "bgp", 9688, 9815),
      row("GB", "United Kingdom", 1_796_060_000, "normal"),
      row("NG", "Nigeria", 1_796_596_800, "critical", "bgp", 9688, 9815),
      row("AF", "Afghanistan", 1_796_000_000, "warning", "ping-slash24", 12, 90),
      // 나라 단위가 아닌 개체는 버린다
      {
        datasource: "bgp",
        entity: { code: "134021", name: "AS134021 (AIRGENIE-AS)", type: "asn", attrs: {} },
        time: 1_796_000_000,
        level: "critical",
        condition: "< 0.25",
        value: 10,
        historyValue: 40,
        method: "median",
      },
      {
        datasource: "gtr",
        entity: { code: "R1", name: "Some region", type: "region", attrs: {} },
        time: 1_796_000_000,
        level: "critical",
        condition: "normal",
        value: 1,
        historyValue: 2,
        method: "sarima",
      },
      // 깨진 줄
      { datasource: "bgp", entity: null, time: 1_796_000_000, level: "critical" },
      { datasource: "bgp", entity: { code: "US", name: "United States", type: "country" }, time: null, level: "critical" },
      { datasource: "bgp", entity: { code: "United States", name: "United States", type: "country" }, time: 1_796_000_000, level: "critical" },
    ],
  };
}

function byCode(alerts: InternetOutageAlert[], code: string) {
  const hit = alerts.find((a) => a.countryCode === code);
  if (!hit) throw new Error(`missing ${code}`);
  return hit;
}

describe("normalizeIodaAlerts", () => {
  it("정상 표본과 비국가 개체를 버리고 나라별로 묶는다", () => {
    const alerts = normalizeIodaAlerts(sample());
    expect(alerts.map((a) => a.countryCode).sort()).toEqual(["AF", "GB", "NG"]);
    // ASN·region 줄이 새어 들어오지 않는다
    expect(alerts.some((a) => a.countryCode === "134021")).toBe(false);
    expect(alerts.some((a) => a.countryCode === "R1")).toBe(false);
  });

  it("같은 나라의 여러 표본을 첫 시각·마지막 시각·데이터소스로 합친다", () => {
    const gb = byCode(normalizeIodaAlerts(sample()), "GB");
    expect(gb.countryName).toBe("United Kingdom");
    expect(gb.startTime).toBe(new Date(1_795_997_700 * 1000).toISOString());
    expect(gb.lastSeenTime).toBe(new Date(1_796_059_200 * 1000).toISOString());
    expect(gb.sources).toEqual(["bgp", "merit-nt"]);
    expect(gb.severity).toBe("critical");
    expect(gb.id).toBe("ioda-GB-1795997700");
    expect(gb.url).toBe("https://ioda.inetintel.cc.gatech.edu/country/GB");
  });

  it("가장 최근 표본의 관측값을 남긴다", () => {
    const gb = byCode(normalizeIodaAlerts(sample()), "GB");
    expect(gb.observedValue).toBe(9688);
    expect(gb.baselineValue).toBe(9815);
    expect(gb.condition).toBe("< 0.25");
  });

  it("warning 을 critical 로 올리지 않고 심각도 순으로 정렬한다", () => {
    const alerts = normalizeIodaAlerts(sample());
    expect(byCode(alerts, "AF").severity).toBe("warning");
    expect(byCode(alerts, "AF").level).toBe("warning");
    const rank = alerts.map((a) => a.severity);
    expect(rank.indexOf("critical")).toBeLessThan(rank.indexOf("warning"));
  });

  it("응답이 비었거나 모양이 다르면 빈 배열", () => {
    expect(normalizeIodaAlerts(null)).toEqual([]);
    expect(normalizeIodaAlerts({})).toEqual([]);
    expect(normalizeIodaAlerts({ data: null })).toEqual([]);
    expect(normalizeIodaAlerts({ data: "nope" })).toEqual([]);
    expect(normalizeIodaAlerts([])).toEqual([]);
    expect(extractIodaAlertRows({ data: [1, 2] })).toHaveLength(2);
  });

  it("같은 나라 이름이 빈 줄이 먼저 와도 뒤의 이름으로 채운다", () => {
    const alerts = normalizeIodaAlerts({
      data: [
        { datasource: "bgp", entity: { code: "VE", name: "", type: "country" }, time: 1, level: "critical" },
        { datasource: "bgp", entity: { code: "VE", name: "Venezuela", type: "country" }, time: 2, level: "critical" },
      ],
    });
    expect(alerts[0].countryName).toBe("Venezuela");
  });
});

describe("buildIodaAlertsUrl", () => {
  it("국가 단위·초 단위 창·limit 을 붙인다", () => {
    const url = new URL(buildIodaAlertsUrl(1_700_000_000.9, 1_700_086_400.2, 500));
    expect(url.origin + url.pathname).toBe("https://api.ioda.inetintel.cc.gatech.edu/v2/outages/alerts");
    expect(url.searchParams.get("entityType")).toBe("country");
    expect(url.searchParams.get("from")).toBe("1700000000");
    expect(url.searchParams.get("until")).toBe("1700086400");
    expect(url.searchParams.get("limit")).toBe("500");
  });

  it("공개 API 라 키가 필요 없다(주소에 토큰·키가 없다)", () => {
    const url = buildIodaAlertsUrl(1, 2);
    expect(url).not.toMatch(/key=|token=|apikey=/i);
  });
});

/* ── 국가 단위 차단 경보 레이어 ───────────────────────────────────────── */

const NOW_SEC = 1_800_000_000;

function alertRow(
  code: string,
  name: string,
  atSec: number,
  level: string,
  datasource: string,
  value: number,
  historyValue: number,
) {
  return {
    datasource,
    entity: { code, name, type: "country", subnames: [], attrs: {} },
    time: atSec,
    level,
    condition: level === "normal" ? "normal" : "< 0.25",
    value,
    historyValue,
    method: "median",
  };
}

function layerSample() {
  return {
    type: "outages.alerts",
    error: null,
    data: [
      // GE — 실제로 크게 떨어짐(0.12). 두 표본 중 첫 시각이 startedAt
      alertRow("GE", "Georgia", NOW_SEC - 1800, "critical", "merit-nt", 12, 100),
      alertRow("GE", "Georgia", NOW_SEC - 600, "critical", "merit-nt", 15, 100),
      alertRow("GE", "Georgia", NOW_SEC - 300, "normal", "merit-nt", 100, 100),
      // DE — 0.15
      alertRow("DE", "Germany", NOW_SEC - 900, "critical", "merit-nt", 15, 100),
      // IL — 0.16
      alertRow("IL", "Israel", NOW_SEC - 700, "critical", "merit-nt", 16, 100),
      // bgp 잡음 — value/historyValue 0.983 인데도 critical
      alertRow("UA", "Ukraine", NOW_SEC - 500, "critical", "bgp", 983, 1000),
      // 기저 표본이 너무 작음(10 미만)
      alertRow("AG", "Antigua and Barb.", NOW_SEC - 500, "critical", "bgp", 4, 5),
      // 관심국 warning, 아주 크게 떨어짐(0.2) → 남는다
      alertRow("KR", "South Korea", NOW_SEC - 400, "warning", "ping-slash24", 20, 100),
      // 비관심국 warning → 뺀다
      alertRow("BO", "Bolivia", NOW_SEC - 400, "warning", "ping-slash24", 5, 100),
      // 오래된 표본만 있는 경보 → 뺀다
      alertRow("CL", "Chile", NOW_SEC - 30 * 3600, "critical", "merit-nt", 10, 100),
      // 좌표 표에 없는 코드 → 뺀다
      alertRow("ZZ", "Unknown", NOW_SEC - 300, "critical", "merit-nt", 5, 100),
      // 국가 단위가 아닌 개체
      {
        datasource: "bgp",
        entity: { code: "134021", name: "AS134021", type: "asn", attrs: {} },
        time: NOW_SEC - 300,
        level: "critical",
        value: 1,
        historyValue: 100,
      },
      // 깨진 줄
      { datasource: "bgp", entity: null, time: NOW_SEC - 300, level: "critical", value: 1, historyValue: 100 },
      { datasource: "bgp", entity: { code: "FR", name: "France", type: "country" }, time: NOW_SEC - 300, level: "critical", value: 0, historyValue: 0 },
      { datasource: "bgp", entity: { code: "FR", name: "France", type: "country" }, time: null, level: "critical", value: 1, historyValue: 100 },
    ],
  };
}

function normalizeLayer(nowSec = NOW_SEC): InternetOutage[] {
  return normalizeIodaOutageLayer(layerSample(), { now: nowSec * 1000 });
}

function outageByCode(alerts: InternetOutage[], code: string): InternetOutage {
  const hit = alerts.find((a) => a.countryCode === code);
  if (!hit) throw new Error(`missing ${code}`);
  return hit;
}

describe("normalizeIodaOutageLayer", () => {
  it("실제 급락만 남기고 bgp 잡음·작은 기저·비관심 warning·오래된 표본을 뺀다", () => {
    const alerts = normalizeLayer();
    expect(alerts.map((a) => a.countryCode).sort()).toEqual(["DE", "GE", "IL", "KR"]);
    expect(alerts.some((a) => a.countryCode === "UA")).toBe(false);
    expect(alerts.some((a) => a.countryCode === "AG")).toBe(false);
    expect(alerts.some((a) => a.countryCode === "BO")).toBe(false);
    expect(alerts.some((a) => a.countryCode === "CL")).toBe(false);
    expect(alerts.some((a) => a.countryCode === "ZZ")).toBe(false);
  });

  it("계약대로 id·국가명·레벨·데이터소스·시각·좌표·출처를 채운다", () => {
    const ge = outageByCode(normalizeLayer(), "GE");
    expect(ge.id).toBe(`ioda-GE-merit-nt-${NOW_SEC - 1800}`);
    expect(ge.countryCode).toBe("GE");
    expect(ge.countryName).toBe("Georgia");
    expect(ge.countryNameEn).toBe("Georgia");
    expect(ge.countryNameKo).toBe("조지아");
    expect(ge.entityName).toBe("Georgia");
    expect(ge.level).toBe("critical");
    expect(ge.datasource).toBe("merit-nt");
    expect(ge.startedAt).toBe(new Date((NOW_SEC - 1800) * 1000).toISOString());
    expect(ge.lastSeenAt).toBe(new Date((NOW_SEC - 600) * 1000).toISOString());
    expect(ge.lat).toBeCloseTo(41.87, 1);
    expect(ge.lng).toBeCloseTo(43.74, 1);
    expect(ge.sourceUrl).toBe("https://ioda.inetintel.cc.gatech.edu/country/GE");
    // 가장 크게 떨어진 표본(12/100)을 대표값으로 남긴다
    expect(ge.observedValue).toBe(12);
    expect(ge.baselineValue).toBe(100);
    expect(ge.dropRatio).toBe(0.12);
  });

  it("점수는 급락 폭(1 − 관측/평소) × 100 이고, warning 은 0.6배다", () => {
    const alerts = normalizeLayer();
    expect(outageByCode(alerts, "GE").score).toBe(88);
    expect(outageByCode(alerts, "DE").score).toBe(85);
    expect(outageByCode(alerts, "IL").score).toBe(84);
    // KR: warning, 1-0.2=0.8 → 80 × 0.6 = 48
    expect(outageByCode(alerts, "KR").score).toBe(48);
    // 점수 높은 순
    expect(alerts.map((a) => a.score)).toEqual([...alerts.map((a) => a.score)].sort((a, b) => b - a));
  });

  it("같은 나라를 두 데이터소스가 짚으면 점수를 5 올리고 둘 다 남긴다", () => {
    const cross = {
      data: [
        alertRow("IL", "Israel", NOW_SEC - 900, "critical", "merit-nt", 16, 100),
        alertRow("IL", "Israel", NOW_SEC - 800, "critical", "bgp", 40, 100),
      ],
    };
    const alerts = normalizeIodaOutageLayer(cross, { now: NOW_SEC * 1000 });
    expect(alerts.map((a) => a.datasource).sort()).toEqual(["bgp", "merit-nt"]);
    for (const a of alerts) {
      // merit-nt: 84 + 5, bgp: 60 + 5
      expect(a.score).toBe(a.datasource === "merit-nt" ? 89 : 65);
    }
  });

  it("기준 시각에서 오래된 표본은 OUTAGE_STALE_MS 뒤에 빠진다", () => {
    const fresh = normalizeIodaOutageLayer(layerSample(), { now: NOW_SEC * 1000 });
    expect(fresh.some((a) => a.countryCode === "DE")).toBe(true);
    const later = normalizeIodaOutageLayer(layerSample(), {
      now: NOW_SEC * 1000 + OUTAGE_STALE_MS + 60_000,
    });
    expect(later.some((a) => a.countryCode === "DE")).toBe(false);
  });

  it("상류 응답이 비었거나 망가졌으면 빈 배열 — 가짜 경보를 만들지 않는다", () => {
    expect(normalizeIodaOutageLayer(null)).toEqual([]);
    expect(normalizeIodaOutageLayer({})).toEqual([]);
    expect(normalizeIodaOutageLayer({ data: null })).toEqual([]);
    expect(normalizeIodaOutageLayer({ data: "nope" })).toEqual([]);
    expect(normalizeIodaOutageLayer({ data: [{ level: "critical" }] })).toEqual([]);
  });

  it("레이어가 훑는 창은 하루다", () => {
    expect(IODA_LAYER_WINDOW_MS).toBe(24 * 60 * 60_000);
  });
});

describe("국가 좌표·이름 매핑", () => {
  it("주요국 ISO2 를 좌표와 한/영 이름으로 바꾼다", () => {
    expect(countryCentroid("ge")).toEqual({ lat: 41.87, lng: 43.74 });
    expect(countryCentroid("IL")).toEqual({ lat: 30.91, lng: 34.85 });
    expect(countryCentroid("ZZ")).toBeNull();
    expect(countryCentroid(null)).toBeNull();
    expect(countryDisplayName("GE", "ko")).toBe("조지아");
    expect(countryDisplayName("GE", "en")).toBe("Georgia");
  });
});
