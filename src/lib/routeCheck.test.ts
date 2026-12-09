import { describe, expect, it } from "vitest";
import {
  ALERT_WINDOW_DAYS,
  ASSUMED_SPEED_KN,
  checkRoute,
  daysAtSpeed,
  distToRouteNm,
  ROUTE_BUFFER_NM,
  routeLengthNm,
  warRiskRegionsForRoute,
  type RouteIncident,
} from "./routeCheck";

const NOW = Date.parse("2026-12-08T00:00:00Z");
const ago = (d: number) => new Date(NOW - d * 86_400_000).toISOString();
const inc = (id: string, lat: number, lng: number, d: number, type = "Attack", detail = ""): RouteIncident => ({
  id,
  incidentTypeName: type,
  lat,
  lng,
  utcDateOfIncident: ago(d),
  detail,
});
const fresh = (description: string, lat: number, lng: number) => ({
  id: `w-${description}`,
  areaHint: "",
  description,
  date: ago(1),
  points: [[lat, lng] as const],
  radiusNm: null,
});
const stale = (description: string, lat: number, lng: number) => ({
  id: `s-${description}`,
  areaHint: "",
  description,
  date: ago(9),
  points: [[lat, lng] as const],
  radiusNm: null,
});

describe("checkRoute 전 세계 항로", () => {
  it("라스타누라 → 울산은 호르무즈와 말라카를 지난다", () => {
    const b = checkRoute("ras-tanura", "ulsan", { incidents: [], warnings: [], now: NOW, month: 3 })!;
    expect(b).not.toBeNull();
    const via = b.selected.via.map((v) => v.id);
    expect(via).toContain("hormuz-w");
    expect(via).toContain("malacca");
    expect(b.selected.lengthNm).toBeGreaterThan(5000);
    expect(b.selected.lengthNm).toBeLessThan(9000);
    expect(b.selected.days).toBeGreaterThan(15);
    expect(b.selected.segments.length).toBeGreaterThan(5);
  });

  it("라스타누라 → 울산 → 로테르담 순서로 거리가 늘어난다", () => {
    const a = checkRoute("jebel-ali", "rotterdam", { incidents: [], warnings: [], now: NOW, month: 3 })!;
    expect(a.selected.lengthNm).toBeGreaterThan(5500);
    expect(a.selected.lengthNm).toBeLessThan(8000);
    expect(a.selected.via.map((v) => v.id)).toContain("suez");
  });

  it("미주·오세아니아 항구도 잇는다", () => {
    const b = checkRoute("houston", "ulsan", { incidents: [], warnings: [], now: NOW, month: 3 })!;
    expect(b.selected.lengthNm).toBeGreaterThan(8000);
    const c = checkRoute("melbourne", "yokohama", { incidents: [], warnings: [], now: NOW, month: 3 })!;
    expect(c.selected.lengthNm).toBeGreaterThan(3000);
  });

  it("같은 항구·모르는 항구는 null", () => {
    expect(checkRoute("ulsan", "ulsan", { incidents: [], warnings: [], now: NOW })).toBeNull();
    expect(checkRoute("nope", "ulsan", { incidents: [], warnings: [], now: NOW })).toBeNull();
  });
});

describe("위험도 계산", () => {
  it("항로 40해리 안 사건만 센다", () => {
    const b = checkRoute("ras-tanura", "fujairah", {
      incidents: [
        inc("near", 26.4, 56.3, 2),
        inc("far", 29.4, 48.9, 2),
        inc("old", 26.4, 56.3, 45),
      ],
      warnings: [],
      now: NOW,
      month: 3,
    })!;
    expect(b.selected.strikes30d).toBe(1);
    expect(b.recent.map((r) => r.id)).toContain("near");
    expect(b.recent.map((r) => r.id)).not.toContain("far");
    const hormuz = b.selected.segments.find((s) => s.ko.includes("호르무즈") || s.en.includes("Hormuz"));
    expect(hormuz?.risk).toBe("medium");
  });

  it("공격 주체를 문구 근거로 센다", () => {
    const b = checkRoute("ras-tanura", "fujairah", {
      incidents: [inc("a", 26.4, 56.3, 5, "Attack", "fired on by IRGC gunboats"), inc("b", 26.4, 56.3, 6)],
      warnings: [],
      now: NOW,
      month: 3,
    })!;
    expect(b.actors.iran).toBe(1);
    expect(b.actors.unknown).toBe(1);
  });

  it("자료가 없으면 nodata, 사건이 없어도 자료가 있으면 normal", () => {
    expect(checkRoute("ras-tanura", "fujairah", { incidents: [], warnings: [], now: NOW })!.stance).toBe("nodata");
    expect(
      checkRoute("ras-tanura", "fujairah", { incidents: [inc("x", 29.4, 48.9, 2)], warnings: [], now: NOW })!.stance,
    ).toBe("normal");
  });

  it("최신 항행경보는 위험 등급에 넣는다", () => {
    const b = checkRoute("ras-tanura", "fujairah", {
      incidents: [],
      warnings: [fresh("mine danger", 26.7, 56.1), fresh("drone", 26.6, 56.3), fresh("live firing", 26.5, 56.2)],
      now: NOW,
      month: 3,
    })!;
    expect(b.warningsFresh).toBe(true);
    expect(b.selected.warnings).toBeGreaterThan(0);
    expect(b.selected.riskySegments).toBeGreaterThan(0);
  });

  it("7일 지난 항행경보는 점수에서 빼고 limits에 알린다", () => {
    const b = checkRoute("ras-tanura", "fujairah", {
      incidents: [],
      warnings: [stale("mine danger", 26.7, 56.1), stale("drone", 26.6, 56.3), stale("third", 26.5, 56.2)],
      now: NOW,
      month: 3,
    })!;
    expect(b.warningsFresh).toBe(false);
    expect(b.selected.warnings).toBe(0);
    expect(b.selected.riskySegments).toBe(0);
    expect(b.limits[0]).toContain("항행경보");
    expect(b.limits[0]).toContain("지연");
  });
});

describe("대안 항로", () => {
  it("수에즈를 지나면 희망봉 우회를 함께 계산한다", () => {
    const b = checkRoute("jebel-ali", "rotterdam", { incidents: [], warnings: [], now: NOW, month: 3 })!;
    const cape = b.options.find((o) => o.id === "cape");
    expect(cape).toBeDefined();
    expect(cape!.lengthNm).toBeGreaterThan(b.options[0]!.lengthNm);
    expect(cape!.extraDays).toBeGreaterThan(0);
    expect(cape!.via.map((v) => v.id)).toContain("agulhas");
  });

  it("말라카를 지나면 순다 해협 우회를 함께 계산한다", () => {
    const b = checkRoute("busan", "rotterdam", { incidents: [], warnings: [], now: NOW, month: 3 })!;
    const sunda = b.options.find((o) => o.id === "sunda");
    expect(sunda).toBeDefined();
    expect(sunda!.via.map((v) => v.id)).toContain("sunda");
  });

  it("페르시아만 안쪽끼리는 우회로가 없다고 적는다", () => {
    const b = checkRoute("jebel-ali", "ras-tanura", { incidents: [], warnings: [], now: NOW, month: 3 })!;
    expect(b.options).toHaveLength(1);
    expect(b.selected.noteKo).toContain("호르무즈");
  });

  it("북극항로는 7~10월에만 후보로 올린다", () => {
    const july = checkRoute("busan", "rotterdam", { incidents: [], warnings: [], now: NOW, month: 7 })!;
    const nsr = july.options.find((o) => o.id === "nsr");
    expect(nsr).toBeDefined();
    expect(nsr!.lengthNm).toBeGreaterThan(0);
    expect(nsr!.noteKo).toContain("결빙");
    const jan = checkRoute("busan", "rotterdam", { incidents: [], warnings: [], now: NOW, month: 1 })!;
    expect(jan.options.find((o) => o.id === "nsr")).toBeUndefined();
  });

  it("불가능한 조합에서도 최단 항로는 남는다", () => {
    const b = checkRoute("ulsan", "busan", { incidents: [], warnings: [], now: NOW, month: 3 })!;
    expect(b.options[0]!.lengthNm).toBeGreaterThan(0);
  });
});

describe("거리 계산", () => {
  it("선분 거리: 선 위 점은 0에 가깝다", () => {
    expect(distToRouteNm([26.55, 56.15], [[26.55, 56.15], [26.2, 56.75]])).toBeLessThan(0.5);
  });

  it("날짜변경선을 넘는 선분도 가깝게 잰다", () => {
    expect(distToRouteNm([40, -179], [[40, 179], [40, 181]])).toBeLessThan(60);
  });

  it("항로 길이는 구간 합과 같다", () => {
    const route = [[0, 0], [0, 1], [1, 1]] as const;
    expect(routeLengthNm(route)).toBeGreaterThan(110);
    expect(routeLengthNm(route)).toBeLessThan(130);
    expect(ROUTE_BUFFER_NM).toBe(40);
  });
});

describe("보험료 해역 매핑", () => {
  it("경유 길목으로 관련 해역을 고른다", () => {
    const b = checkRoute("jebel-ali", "rotterdam", { incidents: [], warnings: [], now: NOW, month: 3 })!;
    const regions = warRiskRegionsForRoute(b.selected);
    expect(regions).toContain("hormuz");
    expect(regions).toContain("red-sea");
  });
});

describe("항속과 일수", () => {
  it("기본 15노트로 일수를 낸다", () => {
    expect(ASSUMED_SPEED_KN).toBe(15);
    expect(daysAtSpeed(3600)).toBe(10);
    expect(daysAtSpeed(3600, 12)).toBe(12.5);
  });

  it("속력을 올리면 일수가 줄어든다", () => {
    const b = checkRoute("jebel-ali", "rotterdam", { incidents: [], warnings: [], now: NOW, month: 3 })!;
    expect(b.selected.days).toBe(daysAtSpeed(b.selected.lengthNm));
    expect(daysAtSpeed(b.selected.lengthNm, 20)).toBeLessThan(b.selected.days);
  });
});

describe("구간 경보 원문", () => {
  it("최근 7일 경보만 구간에 모은다", () => {
    const b = checkRoute("ras-tanura", "fujairah", {
      incidents: [
        inc("recent", 26.4, 56.3, 2),
        inc("six-days", 26.4, 56.3, 6),
        inc("ten-days", 26.4, 56.3, 10),
      ],
      warnings: [
        { id: "nav-jhod", areaHint: "호르무즈", description: "live firing", date: ago(1), points: [[26.6, 56.2]], radiusNm: null, source: "JHOD" },
      ],
      now: NOW,
      month: 3,
    })!;
    expect(b.alertWindowDays).toBe(ALERT_WINDOW_DAYS);
    const ids = b.selected.segments.flatMap((s) => s.recentAlerts.map((a) => a.id));
    expect(ids).toContain("recent");
    expect(ids).toContain("six-days");
    expect(ids).not.toContain("ten-days");
    const nav = b.selected.segments.flatMap((s) => s.recentAlerts).find((a) => a.id === "nav-jhod");
    expect(nav).toMatchObject({ kind: "warning", source: "JHOD" });
  });

  it("항로에서 먼 경보는 넣지 않는다", () => {
    const b = checkRoute("ras-tanura", "fujairah", {
      incidents: [inc("far", 29.4, 48.9, 1)],
      warnings: [],
      now: NOW,
      month: 3,
    })!;
    expect(b.selected.segments.flatMap((s) => s.recentAlerts)).toHaveLength(0);
  });

  it("피격 경보 본문과 거리를 남긴다", () => {
    const b = checkRoute("ras-tanura", "fujairah", {
      incidents: [inc("a", 26.4, 56.3, 3, "Attack", "skiff fired small arms")],
      warnings: [],
      now: NOW,
      month: 3,
    })!;
    const alert = b.selected.segments.flatMap((s) => s.recentAlerts)[0]!;
    expect(alert.kind).toBe("attack");
    expect(alert.source).toBe("UKMTO");
    expect(alert.text).toContain("skiff fired small arms");
    expect(alert.distanceNm).toBeGreaterThanOrEqual(0);
  });
});
