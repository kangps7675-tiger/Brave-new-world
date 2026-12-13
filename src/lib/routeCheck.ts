import { classifyActor, countActors, type Actor, type ActorInput } from "@/lib/attackActor";
import { stanceFrom, type SeaIncident, type SeaStance } from "@/lib/seaBrief";
import { PORTS } from "@/lib/portCatalog";
import {
  distanceNm,
  gatewayForPoint,
  legToNode,
  planSeaPath,
  routeMidpoint,
  seaNode,
  shortestSeaNodePath,
  type LL,
  type SeaNode,
} from "@/lib/seaRoutes";

/**
 * 항구 → 항구 항로 확인.
 *
 * 항로선은 주요 해협·운하·바다 길목을 잇는 대표 경로의 근사치다. 실제 항차 경로·
 * 통항분리대(TSS)와 다르고, 북극항로는 결빙·쇄빙선 호송 자료가 없어 거리 비교만 한다.
 */

export type RoutePort = {
  id: string;
  ko: string;
  en: string;
  countryKo?: string;
  countryEn?: string;
  lat: number;
  lng: number;
  gateway?: string | null;
  /** 내장 목록에 없어 지오코딩으로 찾은 항구 */
  custom?: boolean;
};

export type RouteIncident = SeaIncident & ActorInput & { vesselType?: string | null };
export type NavWarning = {
  id: string;
  areaHint: string;
  description: string;
  date: string | null;
  points: LL[];
  radiusNm: number | null;
  /** JHOD·NGA 등 발행처. 없으면 NAVAREA로 표기한다. */
  source?: string | null;
};

export type SegmentRisk = "high" | "medium" | "low" | "none";

/** 구간을 누르면 펼치는 최근 7일 경보 한 건 (UKMTO 피격·나포 / NAVAREA 항행경보) */
export type SegmentAlert = {
  id: string;
  kind: "attack" | "warning";
  at: string | null;
  /** UKMTO 유형(Attack 등) 또는 NAVAREA */
  type: string;
  /** UKMTO · JHOD · NGA */
  source: string;
  text: string;
  distanceNm: number;
};

export type RouteSegment = {
  id: string;
  ko: string;
  en: string;
  points: LL[];
  lengthNm: number;
  /** 최근 30일 피격·나포·승선 */
  strikes30d: number;
  /** 최근 30일 모든 유형 사건 */
  incidents30d: number;
  /** 항행경보(신선할 때만 집계) */
  warnings: number;
  risk: SegmentRisk;
  /** 최근 7일 이 구간 근처 경보 원문 (최신순) */
  recentAlerts: SegmentAlert[];
};

export type RouteOptionId = "direct" | "cape" | "sunda" | "nsr";

export type RouteOption = {
  id: RouteOptionId;
  ko: string;
  en: string;
  /** 왜 이 항로인지 / 쓸 수 없는 이유 */
  noteKo: string | null;
  noteEn: string | null;
  points: LL[];
  via: SeaNode[];
  nodeIds: string[];
  segments: RouteSegment[];
  lengthNm: number;
  /** 기본 항속(ASSUMED_SPEED_KN) 기준 예상 항해 일수 */
  days: number;
  /** 최단 항로 대비 추가 거리·일수 */
  extraNm: number;
  extraDays: number;
  strikes30d: number;
  strikesPrev30d: number;
  incidents30d: number;
  warnings: number;
  /** 위험 등급이 high/medium인 구간 수 */
  riskySegments: number;
};

export type RouteBrief = {
  from: RoutePort;
  to: RoutePort;
  /** 선택된 항로 (기본 = 최단) */
  selected: RouteOption;
  options: RouteOption[];
  bufferNm: number;
  actors: Record<Actor, number>;
  recent: Array<{
    id: string;
    at: string | null;
    type: string;
    place: string | null;
    vesselType: string | null;
    distanceNm: number;
    actor: Actor;
    evidence: string;
  }>;
  stance: SeaStance;
  midpoint: { lat: number; lng: number };
  /** 항로 근처 항행경보 (최신순·최대 5건) — 신선하지 않아도 참고로 보여 준다 */
  warningList: Array<{ id: string; areaHint: string; text: string; distanceNm: number; date: string | null }>;
  /** 항행경보 최신 날짜와 신선도 (집계 반영 여부) */
  warningAsOf: string | null;
  warningsFresh: boolean;
  warningsStaleDays: number | null;
  /** 구간 경보 목록이 훑는 기간(일) */
  alertWindowDays: number;
  limits: string[];
};

const HARD = new Set(["Attack", "Hijack", "Boarding"]);
const DAY = 86_400_000;
export const ROUTE_BUFFER_NM = 40;
export const WARNING_FRESH_DAYS = 7;
/** 구간을 눌렀을 때 펼치는 경보의 기간(일) */
export const ALERT_WINDOW_DAYS = 7;
/** 계산에 쓰는 기본 항속(노트). 화면에서 바꿀 수 있고, 결과에 그대로 밝힌다. */
export const ASSUMED_SPEED_KN = 15;

/** 대안 항로를 만들 때 막는 길목 */
export const CAPE_BLOCKED = ["port-said", "suez", "suez-gulf", "red-sea-n", "red-sea-c", "red-sea-s", "bab"] as const;
export const SUNDA_BLOCKED = ["malacca", "malacca-s", "singapore"] as const;

const R_NM = 3440.065;
const rad = (d: number) => (d * Math.PI) / 180;

/** 점과 선분 사이 대권 거리(해리) — 날짜변경선을 넘는 선분도 그대로 잰다 */
function distPointSegNm(p: LL, a: LL, b: LL): number {
  const d13 = distanceNm(a, p) / R_NM;
  const d12 = distanceNm(a, b) / R_NM;
  if (d12 < 1e-9) return d13 * R_NM;
  const brgAB = Math.atan2(
    Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0])),
    Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1])),
  );
  const brgAP = Math.atan2(
    Math.sin(rad(p[1] - a[1])) * Math.cos(rad(p[0])),
    Math.cos(rad(a[0])) * Math.sin(rad(p[0])) - Math.sin(rad(a[0])) * Math.cos(rad(p[0])) * Math.cos(rad(p[1] - a[1])),
  );
  const cross = Math.asin(Math.max(-1, Math.min(1, Math.sin(d13) * Math.sin(brgAP - brgAB))));
  const along = Math.acos(Math.max(-1, Math.min(1, Math.cos(d13) / Math.cos(cross))));
  if (!Number.isFinite(along) || along > d12) return Math.min(d13, distanceNm(b, p) / R_NM) * R_NM;
  return Math.abs(cross) * R_NM;
}

export function distToRouteNm(p: LL, route: readonly LL[]): number {
  let best = Infinity;
  for (let i = 0; i < route.length - 1; i += 1) {
    best = Math.min(best, distPointSegNm(p, route[i]!, route[i + 1]!));
  }
  return best;
}

export function routeLengthNm(route: readonly LL[]): number {
  let sum = 0;
  for (let i = 0; i < route.length - 1; i += 1) sum += distanceNm(route[i]!, route[i + 1]!);
  return Math.round(sum);
}

export function daysAtSpeed(lengthNm: number, speedKn = ASSUMED_SPEED_KN): number {
  return Math.round((lengthNm / (speedKn * 24)) * 10) / 10;
}

type PortLike = RoutePort | string;

function resolvePort(p: PortLike): RoutePort | null {
  if (typeof p === "string") {
    const found = PORT_BY_ID.get(p);
    return found ? found : null;
  }
  return p;
}

const PORT_BY_ID = new Map<string, RoutePort>(PORTS.map((p) => [p.id, p]));

type BuildResult = {
  points: LL[];
  legs: Array<{ a: string; b: string; points: LL[] }>;
  via: SeaNode[];
  nodeIds: string[];
};

function buildRoute(from: RoutePort, to: RoutePort, blocked?: readonly string[]): BuildResult | null {
  return planSeaPath(
    { lat: from.lat, lng: from.lng, gateway: from.gateway ?? null },
    { lat: to.lat, lng: to.lng, gateway: to.gateway ?? null },
    blocked ? { blocked } : undefined,
  );
}

/** 북극항로(NSR) — 서북 유럽 ↔ 동북아시아. 7~10월에만 후보로 올린다. */
const NSR_WEST: LL[] = [
  [71.2, 33.5],
  [70.9, 45.0],
  [70.5, 57.5],
  [72.3, 66.0],
  [73.6, 80.0],
  [76.2, 96.0],
  [77.6, 104.3],
  [76.6, 113.0],
  [75.6, 126.0],
  [74.7, 138.5],
  [73.4, 150.0],
  [72.4, 162.0],
  [71.2, 172.0],
  [70.6, 180.0],
];
const NSR_EAST: LL[] = [
  [70.6, -180.0],
  [69.2, -174.0],
  [67.6, -171.0],
  [65.9, -169.0],
];

const EUROPE_GATEWAYS = new Set([
  "north-sea-s", "north-sea-c", "north-sea-n", "dover", "channel", "channel-w", "biscay",
  "german-bight", "baltic-w", "baltic-c", "gulf-finland", "skagerrak", "kattegat", "lisbon-off",
]);
const ASIA_NE_GATEWAYS = new Set([
  "korea-east", "korea-strait", "japan-sea-c", "japan-sea-n", "japan-e", "yellow-sea",
  "bohai", "ecs", "taiwan-strait", "taiwan-n", "taiwan-e", "taiwan-e",
]);

function buildNsr(from: RoutePort, to: RoutePort): BuildResult | null {
  const a = from.gateway ?? gatewayForPoint({ lat: from.lat, lng: from.lng });
  const b = to.gateway ?? gatewayForPoint({ lat: to.lat, lng: to.lng });
  if (!a || !b) return null;
  const euroFirst = EUROPE_GATEWAYS.has(a) && ASIA_NE_GATEWAYS.has(b);
  const euroLast = ASIA_NE_GATEWAYS.has(a) && EUROPE_GATEWAYS.has(b);
  if (!euroFirst && !euroLast) return null;

  const euroPort = euroFirst ? from : to;
  const asiaPort = euroFirst ? to : from;
  const euro = gatewayForPoint({ lat: euroPort.lat, lng: euroPort.lng });
  const asia = gatewayForPoint({ lat: asiaPort.lat, lng: asiaPort.lng });
  if (!euro || !asia) return null;
  const toNorway = shortestSeaNodePath(euro, "norway-n");
  const fromPacific = shortestSeaNodePath("pacific-nw", asia);
  if (!toNorway || !fromPacific) return null;

  const legs: BuildResult["legs"] = [];
  const head = legToNode([euroPort.lat, euroPort.lng], euro);
  if (!head) return null;
  legs.push({ a: "port", b: euro, points: head });
  for (let i = 1; i < toNorway.length; i += 1) {
    const prev = seaNode(toNorway[i - 1]!)!;
    const cur = seaNode(toNorway[i]!)!;
    legs.push({ a: prev.id, b: cur.id, points: [[prev.lat, prev.lng], [cur.lat, cur.lng]] });
  }
  const nsrPoints: LL[] = [...NSR_WEST, ...NSR_EAST];
  legs.push({ a: "norway-n", b: "pacific-nw", points: nsrPoints });
  for (let i = 1; i < fromPacific.length; i += 1) {
    const prev = seaNode(fromPacific[i - 1]!)!;
    const cur = seaNode(fromPacific[i]!)!;
    legs.push({ a: prev.id, b: cur.id, points: [[prev.lat, prev.lng], [cur.lat, cur.lng]] });
  }
  const tail = legToNode([asiaPort.lat, asiaPort.lng], asia);
  if (!tail) return null;
  legs.push({ a: asia, b: "port", points: [...tail].reverse() });

  const orderedLegs = euroFirst
    ? legs
    : [...legs].reverse().map((l) => ({ a: l.b, b: l.a, points: [...l.points].reverse() }));
  const points: LL[] = [];
  for (const leg of orderedLegs) for (const p of leg.points) points.push(p);
  // 날짜변경선을 넘는 구간의 경도를 이어 붙인다
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1]!;
    const cur = points[i]!;
    points[i] = [cur[0], cur[1] + Math.round((prev[1] - cur[1]) / 360) * 360];
  }
  return {
    points,
    legs: orderedLegs,
    via: (euroFirst ? toNorway : fromPacific)
      .map((id) => seaNode(id)!)
      .filter((n) => n.choke)
      .concat([{ id: "nsr", ko: "북극항로(NSR)", en: "Northern Sea Route", lat: 75, lng: 100, choke: true }]),
    nodeIds: ["norway-n", "pacific-nw"],
  };
}

function warningsAsOf(warnings: readonly NavWarning[]): number | null {
  let max = -Infinity;
  for (const w of warnings) {
    if (!w.date) continue;
    const t = Date.parse(w.date);
    if (Number.isFinite(t)) max = Math.max(max, t);
  }
  return Number.isFinite(max) ? max : null;
}

type SegmentInput = {
  incidents: readonly RouteIncident[];
  warnings: readonly NavWarning[];
  countWarnings: boolean;
  now: number;
};

function incidentTime(i: RouteIncident): number {
  return i.utcDateOfIncident ? Date.parse(i.utcDateOfIncident) : NaN;
}

function alertText(i: RouteIncident): string {
  const body = [i.vesselName, i.detail].filter((x): x is string => Boolean(x && x.trim())).join(" · ");
  return (body || i.incidentTypeName).slice(0, 260);
}

/**
 * 구간 근처의 최근 7일 경보 원문. 위험 등급 계산과 달리 항행경보가 오래됐어도
 * 원문은 그대로 보여 준다(날짜를 함께 적으므로 오래된 것은 날짜로 드러난다).
 */
function recentAlertsNear(points: LL[], input: SegmentInput): SegmentAlert[] {
  const since = input.now - ALERT_WINDOW_DAYS * DAY;
  const out: SegmentAlert[] = [];
  for (const i of input.incidents) {
    const t = incidentTime(i);
    if (!Number.isFinite(t) || t < since || t > input.now + DAY) continue;
    const d = distToRouteNm([i.lat, i.lng], points);
    if (d > ROUTE_BUFFER_NM) continue;
    out.push({
      id: i.id,
      kind: "attack",
      at: i.utcDateOfIncident ?? null,
      type: i.incidentTypeName,
      source: "UKMTO",
      text: alertText(i),
      distanceNm: Math.round(d),
    });
  }
  for (const w of input.warnings) {
    const t = w.date ? Date.parse(w.date) : NaN;
    if (!Number.isFinite(t) || t < since || t > input.now + DAY) continue;
    if (!w.points.length) continue;
    const nearest = Math.min(...w.points.map((p) => distToRouteNm(p, points)));
    const d = Math.max(0, nearest - (w.radiusNm ?? 0));
    if (d > ROUTE_BUFFER_NM) continue;
    out.push({
      id: w.id || `nav-${out.length}`,
      kind: "warning",
      at: w.date,
      type: "NAVAREA",
      source: w.source?.trim() || "NAVAREA",
      text: [w.areaHint, w.description].filter(Boolean).join(" · ").slice(0, 260),
      distanceNm: Math.round(d),
    });
  }
  return out
    .sort((a, b) => (Date.parse(b.at ?? "") || 0) - (Date.parse(a.at ?? "") || 0))
    .slice(0, 8);
}

function riskGrade(strikes: number, incidents: number, warnings: number): SegmentRisk {
  if (strikes >= 2) return "high";
  if (strikes === 1) return "medium";
  if (warnings >= 3) return "medium";
  if (warnings >= 1 || incidents >= 1) return "low";
  return "none";
}

function buildSegments(
  from: RoutePort,
  to: RoutePort,
  legs: BuildResult["legs"],
  input: SegmentInput,
): RouteSegment[] {
  const nameOf = (id: string, side: "a" | "b"): { ko: string; en: string } => {
    if (id === "port") return side === "a" ? { ko: from.ko, en: from.en } : { ko: to.ko, en: to.en };
    if (id === "nsr") return { ko: "북극항로(NSR)", en: "Northern Sea Route" };
    const n = seaNode(id);
    return n ? { ko: n.ko, en: n.en } : { ko: id, en: id };
  };
  const out: RouteSegment[] = [];
  legs.forEach((leg, idx) => {
    const points = leg.points;
    if (points.length < 2) return;
    const near = input.incidents.filter((i) => {
      const t = incidentTime(i);
      return Number.isFinite(t) && input.now - t <= 30 * DAY && distToRouteNm([i.lat, i.lng], points) <= ROUTE_BUFFER_NM;
    });
    const strikes = near.filter((i) => HARD.has(i.incidentTypeName)).length;
    const warnings = input.countWarnings
      ? input.warnings.filter((w) => {
          const pts = w.points.length ? w.points : [];
          if (!pts.length) return false;
          const d = Math.min(...pts.map((p) => distToRouteNm(p, points))) - (w.radiusNm ?? 0);
          return Math.max(0, d) <= 30;
        }).length
      : 0;
    const a = nameOf(leg.a, "a");
    const b = nameOf(leg.b, "b");
    const nsrLeg =
      (leg.a === "norway-n" && leg.b === "pacific-nw") || (leg.a === "pacific-nw" && leg.b === "norway-n");
    out.push({
      id: `seg-${idx}-${leg.a}-${leg.b}`,
      ko: nsrLeg ? "북극항로(NSR)" : `${a.ko} → ${b.ko}`,
      en: nsrLeg ? "Northern Sea Route" : `${a.en} → ${b.en}`,
      points,
      lengthNm: routeLengthNm(points),
      strikes30d: strikes,
      incidents30d: near.length,
      warnings,
      risk: riskGrade(strikes, near.length, warnings),
      recentAlerts: recentAlertsNear(points, input),
    });
  });
  return out;
}

function optionFrom(
  id: RouteOptionId,
  ko: string,
  en: string,
  noteKo: string | null,
  noteEn: string | null,
  built: BuildResult,
  baseLengthNm: number,
  from: RoutePort,
  to: RoutePort,
  input: SegmentInput,
): RouteOption {
  const segments = buildSegments(from, to, built.legs, input);
  const lengthNm = routeLengthNm(built.points);
  const allNear = input.incidents.filter((i) => {
    const t = incidentTime(i);
    return (
      Number.isFinite(t) &&
      input.now - t <= 30 * DAY &&
      distToRouteNm([i.lat, i.lng], built.points) <= ROUTE_BUFFER_NM
    );
  });
  const strikes = allNear.filter((i) => HARD.has(i.incidentTypeName)).length;
  const warnings = input.countWarnings
    ? input.warnings.filter((w) => {
        const pts = w.points.length ? w.points : [];
        if (!pts.length) return false;
        const d = Math.min(...pts.map((p) => distToRouteNm(p, built.points))) - (w.radiusNm ?? 0);
        return Math.max(0, d) <= 30;
      }).length
    : 0;
  return {
    id,
    ko,
    en,
    noteKo,
    noteEn,
    points: built.points,
    via: built.via,
    nodeIds: built.nodeIds,
    segments,
    lengthNm,
    days: daysAtSpeed(lengthNm),
    extraNm: Math.max(0, lengthNm - baseLengthNm),
    extraDays: Math.max(0, daysAtSpeed(lengthNm) - daysAtSpeed(baseLengthNm)),
    strikes30d: strikes,
    strikesPrev30d: 0,
    incidents30d: allNear.length,
    warnings,
    riskySegments: segments.filter((s) => s.risk === "high" || s.risk === "medium").length,
  };
}

export type CheckRouteInput = {
  incidents: RouteIncident[];
  warnings: NavWarning[];
  now?: number;
  /** 이번 달 (1~12). 북극항로 계절 판단에 쓴다. */
  month?: number;
};

export function checkRoute(fromRef: PortLike, toRef: PortLike, input: CheckRouteInput): RouteBrief | null {
  const from = resolvePort(fromRef);
  const to = resolvePort(toRef);
  if (!from || !to) return null;
  if (from.id === to.id && !from.custom && !to.custom) return null;
  if (Math.abs(from.lat - to.lat) < 1e-6 && Math.abs(from.lng - to.lng) < 1e-6) return null;

  const now = input.now ?? Date.now();
  const asOf = warningsAsOf(input.warnings);
  const staleDays = asOf == null ? null : Math.round((now - asOf) / DAY);
  const warningsFresh = asOf != null && now - asOf <= WARNING_FRESH_DAYS * DAY;
  const countWarnings = warningsFresh;
  const segmentInput: SegmentInput = { incidents: input.incidents, warnings: input.warnings, countWarnings, now };

  const base = buildRoute(from, to);
  if (!base) return null;
  const baseLength = routeLengthNm(base.points);
  const options: RouteOption[] = [
    optionFrom("direct", "최단 항로", "Shortest route", null, null, base, baseLength, from, to, segmentInput),
  ];

  const usesSuez = base.nodeIds.some((id) => CAPE_BLOCKED.includes(id as (typeof CAPE_BLOCKED)[number]));
  if (usesSuez) {
    const cape = buildRoute(from, to, CAPE_BLOCKED);
    if (cape) {
      options.push(
        optionFrom(
          "cape",
          "희망봉 우회",
          "Cape of Good Hope",
          "수에즈·홍해·바브엘만데브를 지나지 않습니다. 거리와 일수가 늘어납니다.",
          "Avoids Suez, the Red Sea and Bab el-Mandeb. Longer in distance and days.",
          cape,
          baseLength,
          from,
          to,
          segmentInput,
        ),
      );
    }
  }

  const usesMalacca = base.nodeIds.some((id) => SUNDA_BLOCKED.includes(id as (typeof SUNDA_BLOCKED)[number]));
  if (usesMalacca) {
    const sunda = buildRoute(from, to, SUNDA_BLOCKED);
    if (sunda) {
      options.push(
        optionFrom(
          "sunda",
          "순다 해협 우회",
          "Sunda Strait",
          "말라카·싱가포르 해협을 지나지 않습니다. 인도네시아 해협을 지나므로 거리가 늘어납니다.",
          "Avoids Malacca and Singapore. Longer via Indonesian straits.",
          sunda,
          baseLength,
          from,
          to,
          segmentInput,
        ),
      );
    }
  }

  const month = input.month ?? new Date(now).getMonth() + 1;
  if (month >= 7 && month <= 10) {
    const nsr = buildNsr(from, to);
    if (nsr) {
      options.push(
        optionFrom(
          "nsr",
          "북극항로(NSR)",
          "Northern Sea Route",
          "7~10월에만 후보입니다. 결빙·쇄빙선 호송·러시아 당국 허가가 필요하고, 이 앱은 빙황·수심 자료가 없어 거리만 비교합니다.",
          "Only a July–October candidate. Requires ice-class ships, escort and Russian permits; this app has no ice or depth data and compares distance only.",
          nsr,
          baseLength,
          from,
          to,
          segmentInput,
        ),
      );
    }
  }

  // 최단 항로가 고위험 길목을 지나는데 대안이 없으면 솔직히 남긴다
  const direct = options[0]!;
  const inGulf = base.nodeIds.includes("gulf-mid") || base.nodeIds.includes("gulf-n");
  const alternatives = options.length - 1;
  if (alternatives === 0 && (inGulf || direct.strikes30d > 0)) {
    direct.noteKo = inGulf
      ? "페르시아만 안쪽 항구는 호르무즈를 지나야만 나갈 수 있어 우회 항로가 없습니다."
      : "이 조합에서 계산 가능한 우회 항로가 없습니다.";
    direct.noteEn = inGulf
      ? "A port inside the Persian Gulf has to transit Hormuz; there is no alternative sea route."
      : "No alternative sea route could be computed for this pair.";
  }

  const selected = options[0]!;
  const nearAll = input.incidents
    .map((i) => ({ i, d: distToRouteNm([i.lat, i.lng], selected.points), t: incidentTime(i) }))
    .filter((x) => x.d <= ROUTE_BUFFER_NM && Number.isFinite(x.t))
    .sort((a, b) => b.t - a.t);
  const hard = nearAll.filter((x) => HARD.has(x.i.incidentTypeName));
  const cur = hard.filter((x) => now - x.t <= 30 * DAY);
  const prev = hard.filter((x) => now - x.t > 30 * DAY && now - x.t <= 60 * DAY).length;
  const lastAge = cur[0] ? (now - cur[0].t) / DAY : null;
  selected.strikesPrev30d = prev;

  const limits: string[] = [
    "항로선은 주요 해협·운하를 잇는 대표 경로 근사입니다. 실제 항차 경로·통항분리대와 다를 수 있습니다.",
    `항로에서 ${ROUTE_BUFFER_NM}해리 안 사건만 셉니다. 위치는 UKMTO 문구의 대략 좌표입니다.`,
    "UKMTO는 공격 주체를 거의 밝히지 않아 「주체 미상」이 많습니다.",
    `예상 일수는 ${ASSUMED_SPEED_KN}노트 가정입니다. 선종·적재·대기 시간에 따라 달라집니다.`,
    "참고용 판단입니다. 운항 결정은 선사·보험사 기준과 함께 보세요.",
  ];
  if (!warningsFresh) {
    limits.unshift(
      staleDays == null
        ? "항행경보 자료가 없어 위험도 계산에 넣지 않았습니다."
        : `항행경보는 최근 갱신이 지연되어(마지막 ${staleDays}일 전) 위험도 점수에 넣지 않고 참고로만 표시합니다.`,
    );
  }

  return {
    from,
    to,
    selected,
    options,
    bufferNm: ROUTE_BUFFER_NM,
    actors: countActors(cur.map((x) => x.i)),
    recent: nearAll.slice(0, 6).map(({ i, d }) => {
      const a = classifyActor(i);
      return {
        id: i.id,
        at: i.utcDateOfIncident ?? null,
        type: i.incidentTypeName,
        place: i.place ?? null,
        vesselType: i.vesselType ?? null,
        distanceNm: Math.round(d),
        actor: a.actor,
        evidence: a.evidence,
      };
    }),
    stance: stanceFrom({ strikes30d: cur.length, lastAgeDays: lastAge, premiumUp: false, hasData: input.incidents.length > 0 }),
    midpoint: routeMidpoint(selected.points),
    warningList: input.warnings
      .map((w) => {
        const pts = w.points.length ? w.points : [];
        if (!pts.length) return null;
        const d = Math.min(...pts.map((p) => distToRouteNm(p, selected.points))) - (w.radiusNm ?? 0);
        return { w, d: Math.max(0, d) };
      })
      .filter((x): x is { w: NavWarning; d: number } => Boolean(x) && x!.d <= 60)
      .sort((a, b) => a.d - b.d)
      .slice(0, 5)
      .map(({ w, d }) => ({
        id: w.id,
        areaHint: w.areaHint,
        text: w.description.slice(0, 200),
        distanceNm: Math.round(d),
        date: w.date,
      })),
    warningAsOf: asOf == null ? null : new Date(asOf).toISOString(),
    warningsFresh,
    warningsStaleDays: staleDays,
    alertWindowDays: ALERT_WINDOW_DAYS,
    limits,
  };
}

/** 해역(전쟁위험 보험료) 매핑 — 경유 길목으로 관련 해역을 고른다 */
export function warRiskRegionsForRoute(option: RouteOption): Array<"red-sea" | "hormuz" | "black-sea" | "taiwan-strait" | "malacca"> {
  const ids = new Set(option.nodeIds);
  const out: Array<"red-sea" | "hormuz" | "black-sea" | "taiwan-strait" | "malacca"> = [];
  if (["hormuz-w", "hormuz-e", "gulf-mid", "gulf-n"].some((id) => ids.has(id))) out.push("hormuz");
  if (["bab", "aden", "red-sea-n", "red-sea-c", "red-sea-s", "suez", "suez-gulf", "port-said"].some((id) => ids.has(id))) out.push("red-sea");
  if (["black-sea-w", "black-sea-c", "black-sea-e", "bosphorus"].some((id) => ids.has(id))) out.push("black-sea");
  if (["taiwan-strait", "taiwan-n", "taiwan-e"].some((id) => ids.has(id))) out.push("taiwan-strait");
  if (["malacca", "malacca-s", "singapore", "sunda", "lombok"].some((id) => ids.has(id))) out.push("malacca");
  return out;
}
