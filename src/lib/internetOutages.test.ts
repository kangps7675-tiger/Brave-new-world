import { describe, expect, it } from "vitest";
import {
  buildIodaAlertsUrl,
  extractIodaAlertRows,
  normalizeIodaAlerts,
  type InternetOutageAlert,
} from "@/lib/internetOutages";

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
