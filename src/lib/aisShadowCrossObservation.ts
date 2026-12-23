/**
 * 핵심 해역 지상 AIS 음영 — 교차 관측(Cross-observation).
 *
 * 호르무즈·바브엘만데브(홍해)·대만해협·수에즈·믈라카는 무료 지상 AIS 수신국이 드물어
 * 0~1척으로 비는 시간대가 있다. 그렇다고 가짜 선박을 지어내지 않는다. 대신 그 자리에
 * 「지상 AIS 음영(N척) — 교차 관측 가동 중」이라고 정확히 적고, 이미 받고 있는 무료 공개
 * 신호 다섯 갈래(UKMTO 경보 · NAVAREA 항행경보 · IMF PortWatch 통과량 · GPS 재밍 ·
 * 선사 우회·중단 트리거)를 한데 묶어 보여 준다.
 *
 * 지키는 것
 *  - 선박을 만들지 않는다. AIS가 0~1척이거나 스테일이면 그대로 0~1척·스테일이라고 적는다.
 *  - 받지 못한 신호는 0이 아니라 「미수신」으로 적는다. null과 0을 섞지 않는다.
 *  - 교차 관측은 AIS 음영을 다른 공개 신호로 보완해 보여 줄 뿐, 선박 위치가 아니다.
 *  - 추가 유료 API 호출 0원. 이미 있는 공개 라우트의 응답만 읽는다.
 *
 * React·네트워크·저장소에 기대지 않는 순수 함수만 둔다. 훅은
 * `src/hooks/useAisShadowCrossObservations.ts`, 화면은
 * `src/components/globe/AisShadowCrossObservationCard.tsx`(초크포인트 카드)와
 * `src/components/globe/StraitTransitPanel.tsx`(해협 카드)다.
 */

import { cellToLatLng } from "h3-js";
import type { AisVessel, StaticPoint } from "@/data/geoTypes";
import type { GpsJamCell, GpsJamLevel } from "@/lib/gpsJam";
import { gpsJamLevel } from "@/lib/gpsJam";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { ChokeTransitStress } from "@/lib/portWatch";
import type { NewsStreamItem } from "@/lib/news/types";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import { classifyTraderTrigger } from "@/lib/traderGeopoliticalTriggers";
import { geometryCenter, textHasKeyword } from "@/lib/preConflictConvergence";

/** 이 척수 이하(0~1척)면 지상 AIS 음영으로 본다 */
export const AIS_SHADOW_MAX_VESSELS = 1;
/** UKMTO 경보를 최근으로 보는 창(시간) — `militaryPrepositioning.ts`와 같은 값 */
export const AIS_SHADOW_UKMTO_WINDOW_HOURS = 72;
/** 선사 우회·중단 트리거를 최근으로 보는 창(시간) — `traderGeopoliticalTriggers.ts`와 같은 값 */
export const AIS_SHADOW_REROUTE_WINDOW_HOURS = 72;

export type AisShadowBox = {
  south: number;
  north: number;
  west: number;
  east: number;
};

export type AisShadowTarget = {
  /** 초크포인트 id (`/api/portwatch` transits 키와 같다) */
  id: string;
  /** `straitTransit.ts`의 해협 id — 해협 카드 줄과 잇는다 */
  straitId: string | null;
  /** 같은 해역을 보는 화약고 id (`preConflictConvergence.ts`) */
  flashpointId?: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  /** 지상 AIS 음영을 세는 상자 — `aisSampling.ts`의 CHOKEPOINT_BOXES와 같은 범위 */
  box: AisShadowBox;
  /** 선사 우회·중단 속보 제목이 이 해역을 말하는지 가리는 낱말 */
  terms: readonly string[];
};

/**
 * 핵심 해역 다섯 곳. 상자는 `aisSampling.CHOKEPOINT_BOXES`와 맞춰 두어
 * `/api/ais`의 전 세계 표본이 이 해역을 먼저 채우는 규칙과 어긋나지 않게 한다.
 */
export const AIS_SHADOW_TARGETS: readonly AisShadowTarget[] = [
  {
    id: "choke-hormuz",
    straitId: "hormuz",
    nameKo: "호르무즈 해협",
    nameEn: "Strait of Hormuz",
    lat: 26.58,
    lng: 56.25,
    box: { south: 23.5, north: 27.8, west: 53.5, east: 58.5 },
    terms: ["hormuz", "호르무즈", "persian gulf", "페르시아만"],
  },
  {
    id: "choke-bab-el-mandeb",
    straitId: "bab-el-mandeb",
    flashpointId: "fp-red-sea-bab-el-mandeb",
    nameKo: "바브엘만데브 · 홍해",
    nameEn: "Bab el-Mandeb · Red Sea",
    lat: 12.61,
    lng: 43.35,
    box: { south: 11, north: 16, west: 41, east: 45.5 },
    terms: ["bab el-mandeb", "bab-el-mandeb", "bab el mandeb", "red sea", "홍해", "바브엘만데브", "gulf of aden", "아덴만"],
  },
  {
    id: "choke-taiwan",
    straitId: null,
    flashpointId: "fp-taiwan-strait",
    nameKo: "대만해협",
    nameEn: "Taiwan Strait",
    lat: 24.5,
    lng: 119.5,
    box: { south: 22, north: 26.5, west: 117.5, east: 121.5 },
    terms: ["taiwan strait", "taiwan", "대만해협", "대만 해협", "대만"],
  },
  {
    id: "choke-suez",
    straitId: "suez",
    nameKo: "수에즈 운하",
    nameEn: "Suez Canal",
    lat: 30.593,
    lng: 32.437,
    box: { south: 26.5, north: 32, west: 31.5, east: 35 },
    terms: ["suez", "수에즈"],
  },
  {
    id: "choke-malacca",
    straitId: "malacca",
    nameKo: "믈라카 해협",
    nameEn: "Strait of Malacca",
    lat: 2.5,
    lng: 101.5,
    box: { south: 0.8, north: 6.5, west: 99, east: 105 },
    terms: ["malacca", "믈라카", "말라카", "singapore strait"],
  },
];

export function getAisShadowTarget(id: string): AisShadowTarget | null {
  return AIS_SHADOW_TARGETS.find((t) => t.id === id) ?? null;
}

export function aisShadowTargetForStraitId(straitId: string): AisShadowTarget | null {
  return AIS_SHADOW_TARGETS.find((t) => t.straitId === straitId) ?? null;
}

/** `/chokepoints/<slug>` 정적 페이지의 slug → 교차 관측 대상 */
const AIS_SHADOW_SLUG_TO_TARGET: Record<string, string> = {
  "strait-of-hormuz": "choke-hormuz",
  "bab-el-mandeb": "choke-bab-el-mandeb",
  "taiwan-strait": "choke-taiwan",
  "suez-canal": "choke-suez",
  "strait-of-malacca": "choke-malacca",
};

export function aisShadowTargetForSlug(slug: string): AisShadowTarget | null {
  const id = AIS_SHADOW_SLUG_TO_TARGET[slug];
  return id ? getAisShadowTarget(id) : null;
}

export function pointInAisShadowBox(lat: number, lng: number, box: AisShadowBox): boolean {
  return lat >= box.south && lat <= box.north && lng >= box.west && lng <= box.east;
}

export function countAisVesselsInBox(
  vessels: readonly Pick<AisVessel, "lat" | "lng">[],
  box: AisShadowBox,
): number {
  let n = 0;
  for (const v of vessels) {
    if (Number.isFinite(v.lat) && Number.isFinite(v.lng) && pointInAisShadowBox(v.lat, v.lng, box)) n += 1;
  }
  return n;
}

/* ── 지상 AIS 상태 ─────────────────────────────────────────── */

export type TerrestrialAisStatus = "observed" | "shadow" | "stale" | "unavailable";

export function classifyTerrestrialAis(input: {
  vesselCount: number | null | undefined;
  stale?: boolean | null;
}): TerrestrialAisStatus {
  if (typeof input.vesselCount !== "number" || !Number.isFinite(input.vesselCount)) return "unavailable";
  if (input.stale === true) return "stale";
  if (input.vesselCount <= AIS_SHADOW_MAX_VESSELS) return "shadow";
  return "observed";
}

/** 「지상 AIS 음영(0척) — 교차 관측 가동 중」 같은 한 줄 상태 문구 */
export function terrestrialAisHeadline(
  status: TerrestrialAisStatus,
  vesselCount: number | null,
  stale: boolean,
  en: boolean,
): string {
  const n = vesselCount == null ? null : Math.max(0, Math.round(vesselCount));
  if (status === "unavailable" || n == null) {
    return en
      ? "No terrestrial AIS received — cross-observation only"
      : "지상 AIS 미수신 — 교차 관측만 표시";
  }
  if (status === "observed") {
    return en ? `Terrestrial AIS observed (${n} vessels)` : `지상 AIS ${n}척 관측`;
  }
  if (status === "stale" && n > AIS_SHADOW_MAX_VESSELS) {
    return en
      ? `Terrestrial AIS stale (${n} vessels) — cross-observation active`
      : `지상 AIS 갱신 지연(${n}척) — 교차 관측 가동 중`;
  }
  const staleNote = stale || status === "stale" ? (en ? ", stale" : ", 갱신 지연") : "";
  return en
    ? `Terrestrial AIS shadow (${n} vessels${staleNote}) — cross-observation active`
    : `지상 AIS 음영(${n}척${staleNote}) — 교차 관측 가동 중`;
}

/* ── 교차 관측 다섯 갈래 ───────────────────────────────────── */

export type AisShadowSignalKey = "ukmto" | "navarea" | "portwatch" | "gpsJam" | "reroute";

export const AIS_SHADOW_SIGNAL_ORDER: readonly AisShadowSignalKey[] = [
  "ukmto",
  "navarea",
  "portwatch",
  "gpsJam",
  "reroute",
];

export const AIS_SHADOW_SIGNAL_LABEL: Record<AisShadowSignalKey, { ko: string; en: string }> = {
  ukmto: { ko: "UKMTO 경보", en: "UKMTO alerts" },
  navarea: { ko: "NAVAREA 항행경보", en: "NAVAREA warnings" },
  portwatch: { ko: "IMF PortWatch 통과량", en: "IMF PortWatch transit" },
  gpsJam: { ko: "GPS 재밍", en: "GPS jamming" },
  reroute: { ko: "선사 우회·중단", en: "Carrier reroute or suspension" },
};

export type AisShadowUkmtoSignal = { received: boolean; count: number | null; latestAt: string | null };
export type AisShadowNavareaSignal = { received: boolean; count: number | null };
export type AisShadowPortwatchSignal = {
  received: boolean;
  changePct: number | null;
  latestDate: string | null;
};
export type AisShadowGpsSignal = { received: boolean; cells: number | null; maxLevel: GpsJamLevel | null };
export type AisShadowRerouteSignal = {
  received: boolean;
  count: number | null;
  latestTitle: string | null;
  latestAt: number | null;
};

export type AisShadowCrossSignals = {
  ukmto: AisShadowUkmtoSignal;
  navarea: AisShadowNavareaSignal;
  portwatch: AisShadowPortwatchSignal;
  gpsJam: AisShadowGpsSignal;
  reroute: AisShadowRerouteSignal;
};

export type AisShadowCrossObservation = {
  target: AisShadowTarget;
  ais: {
    status: TerrestrialAisStatus;
    vesselCount: number | null;
    stale: boolean;
    headline: string;
  };
  signals: AisShadowCrossSignals;
  /** 자료를 받은 갈래 가운데 실제로 잡힌 개수 (0~5) */
  activeSignalCount: number;
  /** 다섯 갈래 가운데 자료를 받은 개수 */
  receivedSignalCount: number;
};

export type AisShadowCrossInput = {
  target: AisShadowTarget;
  /** 이 해역 AIS 표본. null이면 미수신. demo 표본은 호출측에서 null로 버린다 */
  ais: { vessels: readonly AisVessel[] | null; stale?: boolean | null } | null;
  ukmto: readonly UkmtoIncidentPoint[] | null;
  navarea: readonly NavareaFeaturePoint[] | null;
  portwatch: ChokeTransitStress | null;
  gpsJam: readonly GpsJamCell[] | null;
  news: readonly NewsStreamItem[] | null;
  now: number;
};

function textOfNews(item: NewsStreamItem): string {
  return [item.title, item.titleKo ?? "", item.summary ?? "", item.bodyKo ?? ""].join(" ");
}

function navareaInTarget(n: NavareaFeaturePoint, target: AisShadowTarget): boolean {
  if (n.lat !== null && n.lng !== null && pointInAisShadowBox(n.lat, n.lng, target.box)) return true;
  const center = geometryCenter(n.geometry);
  if (center && pointInAisShadowBox(center.lat, center.lng, target.box)) return true;
  return textHasKeyword([n.areaHint, n.description].join(" "), target.terms) !== null;
}

function gpsCellsInTarget(
  cells: readonly GpsJamCell[],
  target: AisShadowTarget,
): { count: number; maxLevel: GpsJamLevel | null } {
  let count = 0;
  let maxRatio = -1;
  for (const cell of cells) {
    let lat: number;
    let lng: number;
    try {
      [lat, lng] = cellToLatLng(cell.hex);
    } catch {
      continue;
    }
    if (!pointInAisShadowBox(lat, lng, target.box)) continue;
    count += 1;
    if (cell.ratio > maxRatio) maxRatio = cell.ratio;
  }
  return { count, maxLevel: count > 0 ? gpsJamLevel(maxRatio) : null };
}

/**
 * 선사 우회·중단 트리거 가운데 이 해역 제목을 담은 것.
 * 판별은 #1042 `classifyTraderTrigger`(신뢰 매체·공식 발표만)를 그대로 쓴다.
 */
export function selectAisShadowRerouteNews(
  news: readonly NewsStreamItem[],
  target: AisShadowTarget,
  now: number,
): Array<{ item: NewsStreamItem; at: number }> {
  const seen = new Set<string>();
  const out: Array<{ item: NewsStreamItem; at: number }> = [];
  const maxAge = AIS_SHADOW_REROUTE_WINDOW_HOURS * 3_600_000;
  for (const item of news) {
    if (!item || !item.id) continue;
    const at = Date.parse(item.pubDate ?? "");
    if (!Number.isFinite(at) || at > now + 3_600_000 || now - at > maxAge) continue;
    const hit = classifyTraderTrigger(item);
    if (!hit || hit.kind !== "shipping_reroute_halt") continue;
    if (textHasKeyword(textOfNews(item), target.terms) === null) continue;
    const key = (item.link || item.id).toLowerCase().trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ item, at });
  }
  out.sort((a, b) => b.at - a.at);
  return out;
}

/** 입력 한 벌 → 해역 하나의 교차 관측 요약(순수 함수) */
export function buildAisShadowCrossObservation(input: AisShadowCrossInput): AisShadowCrossObservation {
  const { target, now } = input;
  const aisList = input.ais && Array.isArray(input.ais.vessels) ? input.ais.vessels : null;
  const vesselCount = aisList ? countAisVesselsInBox(aisList, target.box) : null;
  const stale = input.ais?.stale === true;
  const status = classifyTerrestrialAis({ vesselCount, stale });

  // UKMTO — 최근 72시간, 상자 안 사건만
  let ukmtoSignal: AisShadowUkmtoSignal = { received: false, count: null, latestAt: null };
  if (input.ukmto !== null) {
    const since = now - AIS_SHADOW_UKMTO_WINDOW_HOURS * 3_600_000;
    let count = 0;
    let latestAt: string | null = null;
    for (const inc of input.ukmto) {
      if (!Number.isFinite(inc.lat) || !Number.isFinite(inc.lng)) continue;
      if (!pointInAisShadowBox(inc.lat, inc.lng, target.box)) continue;
      const raw = inc.utcDateOfIncident || inc.utcDateCreated || "";
      const at = Date.parse(raw);
      if (!Number.isFinite(at) || at < since || at > now + 15 * 60_000) continue;
      count += 1;
      if (latestAt === null || at > Date.parse(latestAt)) latestAt = raw;
    }
    ukmtoSignal = { received: true, count, latestAt };
  }

  let navareaSignal: AisShadowNavareaSignal = { received: false, count: null };
  if (input.navarea !== null) {
    navareaSignal = { received: true, count: input.navarea.filter((n) => navareaInTarget(n, target)).length };
  }

  let portwatchSignal: AisShadowPortwatchSignal = { received: false, changePct: null, latestDate: null };
  if (input.portwatch !== null) {
    portwatchSignal = {
      received: true,
      changePct:
        typeof input.portwatch.changePct === "number" && Number.isFinite(input.portwatch.changePct)
          ? input.portwatch.changePct
          : null,
      latestDate: input.portwatch.latestDate ?? null,
    };
  }

  let gpsSignal: AisShadowGpsSignal = { received: false, cells: null, maxLevel: null };
  if (input.gpsJam !== null) {
    const hits = gpsCellsInTarget(input.gpsJam, target);
    gpsSignal = { received: true, cells: hits.count, maxLevel: hits.maxLevel };
  }

  let rerouteSignal: AisShadowRerouteSignal = { received: false, count: null, latestTitle: null, latestAt: null };
  if (input.news !== null) {
    const hits = selectAisShadowRerouteNews(input.news, target, now);
    const latest = hits[0] ?? null;
    rerouteSignal = {
      received: true,
      count: hits.length,
      latestTitle: latest ? latest.item.titleKo?.trim() || latest.item.title : null,
      latestAt: latest ? latest.at : null,
    };
  }

  const signals: AisShadowCrossSignals = {
    ukmto: ukmtoSignal,
    navarea: navareaSignal,
    portwatch: portwatchSignal,
    gpsJam: gpsSignal,
    reroute: rerouteSignal,
  };

  const activeOf: Record<AisShadowSignalKey, boolean> = {
    ukmto: (ukmtoSignal.count ?? 0) > 0,
    navarea: (navareaSignal.count ?? 0) > 0,
    portwatch: portwatchSignal.changePct != null && portwatchSignal.changePct <= -20,
    gpsJam: (gpsSignal.cells ?? 0) > 0,
    reroute: (rerouteSignal.count ?? 0) > 0,
  };
  const receivedOf: Record<AisShadowSignalKey, boolean> = {
    ukmto: ukmtoSignal.received,
    navarea: navareaSignal.received,
    portwatch: portwatchSignal.received,
    gpsJam: gpsSignal.received,
    reroute: rerouteSignal.received,
  };

  return {
    target,
    ais: {
      status,
      vesselCount,
      stale,
      headline: terrestrialAisHeadline(status, vesselCount, stale, false),
    },
    signals,
    activeSignalCount: AIS_SHADOW_SIGNAL_ORDER.filter((k) => activeOf[k]).length,
    receivedSignalCount: AIS_SHADOW_SIGNAL_ORDER.filter((k) => receivedOf[k]).length,
  };
}

/* ── 화면 표기 ─────────────────────────────────────────────── */

export type AisShadowSignalRow = {
  key: AisShadowSignalKey;
  label: string;
  value: string;
  detail: string | null;
  active: boolean;
};

const MISSING_LABEL = { ko: "미수신", en: "not received" } as const;

export function aisShadowHeadlineFor(obs: AisShadowCrossObservation, en: boolean): string {
  return terrestrialAisHeadline(obs.ais.status, obs.ais.vesselCount, obs.ais.stale, en);
}

/** 다섯 갈래를 화면 줄로 바꾼다. 받지 못한 갈래는 0이 아니라 「미수신」이다 */
export function aisShadowSignalRows(obs: AisShadowCrossObservation, en: boolean): AisShadowSignalRow[] {
  const lang = en ? "en" : "ko";
  const s = obs.signals;
  const rows: AisShadowSignalRow[] = [];

  rows.push({
    key: "ukmto",
    label: AIS_SHADOW_SIGNAL_LABEL.ukmto[lang],
    value: s.ukmto.received ? (en ? `${s.ukmto.count} in ${AIS_SHADOW_UKMTO_WINDOW_HOURS}h` : `최근 ${AIS_SHADOW_UKMTO_WINDOW_HOURS}시간 ${s.ukmto.count}건`) : MISSING_LABEL[lang],
    detail: s.ukmto.received && s.ukmto.latestAt ? s.ukmto.latestAt.slice(0, 16).replace("T", " ") + "Z" : null,
    active: (s.ukmto.count ?? 0) > 0,
  });

  rows.push({
    key: "navarea",
    label: AIS_SHADOW_SIGNAL_LABEL.navarea[lang],
    value: s.navarea.received ? (en ? `${s.navarea.count} warnings` : `${s.navarea.count}건`) : MISSING_LABEL[lang],
    detail: null,
    active: (s.navarea.count ?? 0) > 0,
  });

  const pwPct = s.portwatch.changePct;
  rows.push({
    key: "portwatch",
    label: AIS_SHADOW_SIGNAL_LABEL.portwatch[lang],
    value: !s.portwatch.received
      ? MISSING_LABEL[lang]
      : pwPct == null
        ? en
          ? "no baseline"
          : "기준선 없음"
        : `${pwPct > 0 ? "+" : ""}${pwPct.toFixed(1)}%`,
    detail: s.portwatch.latestDate ?? null,
    active: pwPct != null && pwPct <= -20,
  });

  const gpsLevel = s.gpsJam.maxLevel;
  rows.push({
    key: "gpsJam",
    label: AIS_SHADOW_SIGNAL_LABEL.gpsJam[lang],
    value: !s.gpsJam.received
      ? MISSING_LABEL[lang]
      : en
        ? `${s.gpsJam.cells} cells${gpsLevel ? ` · peak ${gpsLevel}` : ""}`
        : `재밍 셀 ${s.gpsJam.cells}개${gpsLevel ? ` · 최고 ${gpsLevel}` : ""}`,
    detail: null,
    active: (s.gpsJam.cells ?? 0) > 0,
  });

  rows.push({
    key: "reroute",
    label: AIS_SHADOW_SIGNAL_LABEL.reroute[lang],
    value: s.reroute.received
      ? en
        ? `${s.reroute.count} in ${AIS_SHADOW_REROUTE_WINDOW_HOURS}h`
        : `최근 ${AIS_SHADOW_REROUTE_WINDOW_HOURS}시간 ${s.reroute.count}건`
      : MISSING_LABEL[lang],
    detail: s.reroute.latestTitle,
    active: (s.reroute.count ?? 0) > 0,
  });

  return rows;
}

/** 해협 카드에 붙는 한 줄 요약 — 「UKMTO 0 · NAVAREA 1 · PortWatch −35.0% · GPS 2 · 우회 1」 */
export function aisShadowCrossBrief(obs: AisShadowCrossObservation, en: boolean): string {
  const lang = en ? "en" : "ko";
  const s = obs.signals;
  const parts: string[] = [];
  parts.push(`UKMTO ${s.ukmto.received ? s.ukmto.count : MISSING_LABEL[lang]}`);
  parts.push(`NAVAREA ${s.navarea.received ? s.navarea.count : MISSING_LABEL[lang]}`);
  parts.push(
    s.portwatch.received
      ? `PortWatch ${s.portwatch.changePct == null ? (en ? "n/a" : "자료 없음") : `${s.portwatch.changePct > 0 ? "+" : ""}${s.portwatch.changePct.toFixed(1)}%`}`
      : `PortWatch ${MISSING_LABEL[lang]}`,
  );
  parts.push(`GPS ${s.gpsJam.received ? s.gpsJam.cells : MISSING_LABEL[lang]}`);
  parts.push(`${en ? "Reroute" : "우회"} ${s.reroute.received ? s.reroute.count : MISSING_LABEL[lang]}`);
  return parts.join(" · ");
}

/* ── /api/ais 요약 ─────────────────────────────────────────── */

export type ChokepointShadowEntry = {
  id: string;
  nameKo: string;
  nameEn: string;
  vesselCount: number;
  terrestrialShadow: boolean;
  stale: boolean;
};

/**
 * `/api/ais` 응답의 실제 선박 목록에서 핵심 해역 다섯 곳의 음영 여부를 요약한다.
 * `bbox`가 있으면 그 상자 안에 중심이 든 해역만 낸다(부분 자료로 음영을 단정하지 않는다).
 * demo 표본은 넘기지 않는다 — 호출측이 `vessels: null`을 준다.
 */
export function summarizeChokepointShadow(
  vessels: readonly AisVessel[] | null,
  opts: { stale?: boolean; bbox?: { west: number; south: number; east: number; north: number } | null } = {},
): ChokepointShadowEntry[] {
  if (!vessels) return [];
  const stale = opts.stale === true;
  const out: ChokepointShadowEntry[] = [];
  for (const target of AIS_SHADOW_TARGETS) {
    if (opts.bbox) {
      const b = opts.bbox;
      const inBbox =
        target.lat >= b.south && target.lat <= b.north &&
        (b.west <= b.east ? target.lng >= b.west && target.lng <= b.east : target.lng >= b.west || target.lng <= b.east);
      if (!inBbox) continue;
    }
    const vesselCount = countAisVesselsInBox(vessels, target.box);
    out.push({
      id: target.id,
      nameKo: target.nameKo,
      nameEn: target.nameEn,
      vesselCount,
      terrestrialShadow: stale || vesselCount <= AIS_SHADOW_MAX_VESSELS,
      stale,
    });
  }
  return out;
}

/** 초크포인트 `StaticPoint`가 교차 관측 대상인지 — AnalysisPanel이 쓴다 */
export function aisShadowTargetForPoint(point: Pick<StaticPoint, "id">): AisShadowTarget | null {
  return getAisShadowTarget(point.id);
}
