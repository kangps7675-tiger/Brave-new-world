/**
 * 「발사·표적 지도」 — 이미 받아 둔 실제 타격·공격 보도에서 «어디를 겨냥했다고 보도됐나»를 규칙으로 뽑는다.
 *
 *  - 새 데이터·가짜 좌표·지어낸 발사점은 만들지 않는다. 입력은 실시간으로 들어온 사건
 *    (`StrikeFlame` — Liveuamap·텔레그램·NewFeeds·UKMTO·RSS에서 온 실제 보도)뿐이다.
 *  - 좌표는 사건이 실제로 들고 있는 보고 위치를 쓴다. 지명이 사전(`strikePlaceMatch`)에
 *    분명히 잡히면 그 이름을 라벨로 붙이고, 아니면 좌표를 그대로 적는다.
 *  - 발사 원점은 사건 글이 «어디에서 발사됐다»고 분명히 말할 때만(`telegramPlaceMatch.resolveOriginPlace`)
 *    원점으로 잡는다. 원점과 표적 지명이 둘 다 글에 있고 서로 떨어져 있을 때만
 *    점선 대권 호(arc)를 그린다. 아니면 표적 점만 찍고 «발사 원점 미확인»으로 적는다.
 *  - 나라 이름을 코드에 박지 않는다 — 어느 지역 사건이든 같은 문법 규칙으로 판단한다.
 */

import type { FlashVerdict } from "@/lib/news/flashVerdict";
import { resolveStrikePlace } from "@/lib/strikePlaceMatch";
import { resolveOriginPlace } from "@/lib/telegramPlaceMatch";
import { haversineKm as haversineKmFn } from "@/lib/vesselIncidentMatch";

export type ReportedStrikeActivity =
  | "missile"
  | "drone"
  | "airstrike"
  | "rocket"
  | "shell"
  | "interception";

export type ReportedStrikeEvent = {
  id: string;
  lat: number;
  lng: number;
  title?: string | null;
  body?: string | null;
  source?: string | null;
  url?: string | null;
  publishedAt?: string | number | null;
  verdict?: FlashVerdict | null;
  /** StrikeFlame.kind — 드론·미사일·폭탄·공습·로켓·포격·폭발 */
  kind?: string | null;
  facilityLabel?: string | null;
};

export type ReportedStrikeHeadline = {
  id: string;
  title: string;
  body: string;
  source: string;
  url: string | null;
  at: number | null;
  verdict: FlashVerdict | null;
  activity: ReportedStrikeActivity;
  /** StrikeFlame.kind 원문 — 폭발(blast)처럼 «맞았는지»가 아닌 신호를 가릴 때 쓴다 */
  kind?: string | null;
};

export type ReportedStrikeRegion = {
  id: string;
  label: string;
  lat: number;
  lng: number;
  count: number;
  /** 가장 높은 확인 상태 (confirmed > likely > solo > nodata) */
  verdict: FlashVerdict | null;
  /** 이 권역에 처음 보고된 시각 */
  firstAt: number | null;
  latestAt: number | null;
  /** 시각이 있는 사건이 보고된 서로 다른 UTC 날짜 수 — 누적 모드 원 크기 */
  activeDays: number;
  /** 이 권역을 보도한 출처 이름(중복 제거) */
  sources: string[];
  /** 이 권역에서 «어디에서 발사됐다»고 글이 말한 원점 이름들 (없으면 빈 배열) */
  originLabels: string[];
  originKnown: boolean;
  /** 이 권역에 묶인 사건 제목들 — 최신·확인 순, 최대 REPORTED_STRIKE_MAX_HEADLINES개 */
  headlines: ReportedStrikeHeadline[];
};

export type ReportedStrikeArc = {
  id: string;
  from: { label: string; lat: number; lng: number };
  to: { label: string; lat: number; lng: number };
  eventId: string;
  source: string;
  url: string | null;
  at: number | null;
  verdict: FlashVerdict | null;
  headline: string;
};

export type ReportedStrikeMapModel = {
  regions: ReportedStrikeRegion[];
  arcs: ReportedStrikeArc[];
  stats: {
    events: number;
    regions: number;
    arcs: number;
    originUnknownRegions: number;
  };
};

export const REPORTED_STRIKE_MAX_REGIONS = 60;
export const REPORTED_STRIKE_MAX_ARCS = 40;
export const REPORTED_STRIKE_MAX_HEADLINES = 6;
/** 같은 지명 권역으로 묶을 최대 거리 */
export const REPORTED_STRIKE_MERGE_KM = 200;
/** 발사 원점 호를 그리려면 원점과 표적이 적어도 이만큼 떨어져 있어야 한다 */
export const REPORTED_STRIKE_MIN_ARC_KM = 100;

const ACTIVITY_RULES: ReadonlyArray<{ activity: ReportedStrikeActivity; re: RegExp }> = [
  {
    activity: "interception",
    re: /\b(?:intercept(?:ed|s|ion)?|shot down|downed|air defen[cs]e)\b|요격|격추|방공/i,
  },
  {
    activity: "airstrike",
    re: /\b(?:air ?strikes?|air raids?|aerial (?:strikes?|bombardment|bombing)|guided bombs?|glide bombs?|bombed|bombardment|bombing)\b|공습|폭격|유도\s*폭탄|활공\s*폭탄/i,
  },
  {
    activity: "drone",
    re: /\b(?:drones?|uavs?|shaheds?|gerans?|loitering munitions?)\b|드론|무인기|자폭|샤헤드/i,
  },
  {
    activity: "missile",
    re: /\b(?:missiles?|ballistic|cruise missiles?|projectiles?|iskanders?|kalibrs?|kinzhals?)\b|미사일|탄도탄|탄도미사일|순항미사일|발사체/i,
  },
  {
    activity: "rocket",
    re: /\b(?:rockets?|mlrs|multiple rocket launchers?)\b|로켓|다연장/i,
  },
  {
    activity: "shell",
    re: /\b(?:shelling|shelled|artillery|howitzers?|mortar (?:fire|shells?|rounds?|attacks?))\b|포격|박격포|곡사포|포탄|야포/i,
  },
];

const KIND_TO_ACTIVITY: Record<string, ReportedStrikeActivity> = {
  missile: "missile",
  drone: "drone",
  bomb: "airstrike",
  airstrike: "airstrike",
  rocket: "rocket",
  shell: "shell",
};

/** 이 사건이 미사일·드론·공습·요격 같은 «발사·표적» 활동을 말하는가 */
export function classifyReportedStrikeActivity(
  ev: Pick<ReportedStrikeEvent, "title" | "body" | "kind" | "facilityLabel">,
): ReportedStrikeActivity | null {
  const text = [ev.title, ev.body, ev.facilityLabel].filter(Boolean).join(" ");
  if (text) {
    for (const rule of ACTIVITY_RULES) {
      if (rule.re.test(text)) return rule.activity;
    }
  }
  const kind = (ev.kind ?? "").toLowerCase().trim();
  return KIND_TO_ACTIVITY[kind] ?? null;
}

function parseAt(value: string | number | null | undefined): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const ms = Date.parse(value);
    if (Number.isFinite(ms)) return ms;
  }
  return null;
}

/** UTC 기준 날짜 키 — «몇 일에 걸쳐 보고됐나»를 세는 데만 쓴다 */
export function reportedStrikeUtcDayKey(at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

const VERDICT_RANK: Record<FlashVerdict, number> = { confirmed: 4, likely: 3, solo: 2, nodata: 1 };

export function reportedStrikeVerdictRank(v: FlashVerdict | null | undefined): number {
  return v ? VERDICT_RANK[v] ?? 0 : 0;
}

function higherVerdict(a: FlashVerdict | null, b: FlashVerdict | null): FlashVerdict | null {
  return reportedStrikeVerdictRank(b) > reportedStrikeVerdictRank(a) ? b : a;
}

/** 좌표를 사람이 읽는 라벨로 — 지명을 모를 때 지어내지 않고 좌표만 적는다 */
export function reportedStrikeCoordLabel(lat: number, lng: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(1)}°${ns} ${Math.abs(lng).toFixed(1)}°${ew}`;
}

/** 대권 호(구면 선형 보간) — GeoJSON [lng, lat] 순서 */
export function buildGreatCircleArc(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  steps = 48,
): [number, number][] {
  const n = Math.max(2, Math.floor(steps));
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lon1 = toRad(from.lng);
  const lat2 = toRad(to.lat);
  const lon2 = toRad(to.lng);
  const dLat = lat2 - lat1;
  const dLon = lon2 - lon1;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  const d = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  const out: [number, number][] = [];
  if (!Number.isFinite(d) || d < 1e-9) {
    return [
      [from.lng, from.lat],
      [to.lng, to.lat],
    ];
  }
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const A = Math.sin((1 - t) * d) / Math.sin(d);
    const B = Math.sin(t * d) / Math.sin(d);
    const x = A * Math.cos(lat1) * Math.cos(lon1) + B * Math.cos(lat2) * Math.cos(lon2);
    const y = A * Math.cos(lat1) * Math.sin(lon1) + B * Math.cos(lat2) * Math.sin(lon2);
    const z = A * Math.sin(lat1) + B * Math.sin(lat2);
    const lat = Math.atan2(z, Math.sqrt(x * x + y * y));
    const lng = Math.atan2(y, x);
    out.push([toDeg(lng), toDeg(lat)]);
  }
  return out;
}

/** 권역 점 아래 붙는 한 줄 — 원점이 확인되면 발사원 이름, 아니면 «발사 원점 미확인» */
export function reportedStrikeRegionSubLabel(
  region: Pick<ReportedStrikeRegion, "originKnown" | "originLabels">,
  en: boolean,
): string {
  if (region.originKnown && region.originLabels.length > 0) {
    return en ? `from ${region.originLabels.join(", ")}` : `발사원 ${region.originLabels.join(", ")}`;
  }
  return en ? "launch origin not stated" : "발사 원점 미확인";
}

type DraftRegion = {
  key: string;
  label: string;
  lat: number;
  lng: number;
  count: number;
  verdict: FlashVerdict | null;
  firstAt: number | null;
  latestAt: number | null;
  dayKeys: Set<string>;
  sources: Set<string>;
  originLabels: Set<string>;
  headlines: ReportedStrikeHeadline[];
  latSum: number;
  lngSum: number;
  latRef: number;
  lngRef: number;
};

/**
 * 실제 사건 목록 → 발사·표적 지도 모델. 입력이 비면 빈 모델을 돌려준다.
 */
export function buildReportedStrikeMap(
  events: readonly ReportedStrikeEvent[],
): ReportedStrikeMapModel {
  const empty: ReportedStrikeMapModel = {
    regions: [],
    arcs: [],
    stats: { events: 0, regions: 0, arcs: 0, originUnknownRegions: 0 },
  };
  if (!events || events.length === 0) return empty;

  const drafts: DraftRegion[] = [];
  const arcs: ReportedStrikeArc[] = [];
  const arcKeys = new Set<string>();
  let matched = 0;

  for (const ev of events) {
    if (!ev || typeof ev.id !== "string" || !ev.id) continue;
    if (!Number.isFinite(ev.lat) || !Number.isFinite(ev.lng)) continue;
    const activity = classifyReportedStrikeActivity(ev);
    if (!activity) continue;
    const title = (ev.title ?? "").trim();
    const body = (ev.body ?? "").trim();
    const text = [title, body].filter(Boolean).join("\n");
    // 지명이 분명한 문맥(점수 2 이상)에서만 지명 라벨을 붙인다 — 아니면 좌표 라벨
    const targetPlace = resolveStrikePlace(text);
    const targetLabel =
      targetPlace && targetPlace.score >= 2
        ? targetPlace.label
        : (ev.facilityLabel ?? "").trim() || reportedStrikeCoordLabel(ev.lat, ev.lng);
    const anchorLat = targetPlace && targetPlace.score >= 2 ? targetPlace.lat : ev.lat;
    const anchorLng = targetPlace && targetPlace.score >= 2 ? targetPlace.lng : ev.lng;
    const at = parseAt(ev.publishedAt);
    const verdict = ev.verdict ?? null;
    const source = (ev.source ?? "").trim();
    const url = (ev.url ?? "").trim() || null;
    const headline: ReportedStrikeHeadline = {
      id: ev.id,
      title: title || body || targetLabel,
      body,
      source,
      url,
      at,
      verdict,
      activity,
      kind: ev.kind ?? null,
    };

    // 같은 지명(또는 같은 좌표권)이고 200km 안이면 한 권역으로 묶는다
    const baseKey =
      targetPlace && targetPlace.score >= 2
        ? `place:${targetPlace.label.toLowerCase()}`
        : `coord:${Math.round(ev.lat / 2) * 2},${Math.round(ev.lng / 2) * 2}`;
    let region =
      drafts.find(
        (d) =>
          d.key === baseKey &&
          haversineKmFn(d.latRef, d.lngRef, anchorLat, anchorLng) <= REPORTED_STRIKE_MERGE_KM,
      ) ?? null;
    if (!region) {
      const key = drafts.some((d) => d.key === baseKey) ? `${baseKey}#${drafts.length}` : baseKey;
      region = {
        key,
        label: targetLabel,
        lat: anchorLat,
        lng: anchorLng,
        count: 0,
        verdict: null,
        firstAt: null,
        latestAt: null,
        dayKeys: new Set<string>(),
        sources: new Set<string>(),
        originLabels: new Set<string>(),
        headlines: [],
        latSum: 0,
        lngSum: 0,
        latRef: anchorLat,
        lngRef: anchorLng,
      };
      drafts.push(region);
    }
    region.count += 1;
    region.latSum += anchorLat;
    region.lngSum += anchorLng;
    region.lat = region.latSum / region.count;
    region.lng = region.lngSum / region.count;
    region.verdict = higherVerdict(region.verdict, verdict);
    if (at != null) {
      if (region.latestAt == null || at > region.latestAt) region.latestAt = at;
      if (region.firstAt == null || at < region.firstAt) region.firstAt = at;
      region.dayKeys.add(reportedStrikeUtcDayKey(at));
    }
    if (source) region.sources.add(source);
    region.headlines.push(headline);

    matched += 1;

    // 발사 원점 호 — 글이 «어디에서 출발했다»와 «어디를 때렸다»를 둘 다 분명히 말할 때만
    if (targetPlace && targetPlace.score >= 2) {
      const origin = resolveOriginPlace(text);
      if (origin && origin.label.toLowerCase() !== targetPlace.label.toLowerCase()) {
        const km = haversineKmFn(origin.lat, origin.lng, targetPlace.lat, targetPlace.lng);
        if (km >= REPORTED_STRIKE_MIN_ARC_KM) {
          const arcKey = `${origin.label.toLowerCase()}=>${baseKey}`;
          if (!arcKeys.has(arcKey)) {
            arcKeys.add(arcKey);
            region.originLabels.add(origin.label);
            arcs.push({
              id: `arc:${origin.label}->${targetPlace.label}`,
              from: { label: origin.label, lat: origin.lat, lng: origin.lng },
              to: { label: targetPlace.label, lat: targetPlace.lat, lng: targetPlace.lng },
              eventId: ev.id,
              source,
              url,
              at,
              verdict,
              headline: headline.title,
            });
          }
        }
      }
    }
  }

  // 권역 정렬 — 확인 상태가 높고, 건수가 많고, 최신인 순. 상한을 넘으면 자른다
  drafts.sort(
    (a, b) =>
      reportedStrikeVerdictRank(b.verdict) - reportedStrikeVerdictRank(a.verdict) ||
      b.count - a.count ||
      (b.latestAt ?? 0) - (a.latestAt ?? 0),
  );
  const kept = drafts.slice(0, REPORTED_STRIKE_MAX_REGIONS);
  const keptLabels = new Set(kept.map((r) => r.label.toLowerCase()));

  const regions: ReportedStrikeRegion[] = kept.map((d, i) => {
    const headlines = [...d.headlines]
      .sort(
        (a, b) =>
          reportedStrikeVerdictRank(b.verdict) - reportedStrikeVerdictRank(a.verdict) ||
          (b.at ?? 0) - (a.at ?? 0),
      )
      .slice(0, REPORTED_STRIKE_MAX_HEADLINES);
    return {
      id: `${d.key}#${i}`,
      label: d.label,
      lat: d.lat,
      lng: d.lng,
      count: d.count,
      verdict: d.verdict,
      firstAt: d.firstAt,
      latestAt: d.latestAt,
      activeDays: d.dayKeys.size,
      sources: [...d.sources],
      originLabels: [...d.originLabels],
      originKnown: d.originLabels.size > 0,
      headlines,
    };
  });

  const keptArcs = arcs
    .filter((a) => keptLabels.has(a.to.label.toLowerCase()))
    .sort(
      (a, b) =>
        reportedStrikeVerdictRank(b.verdict) - reportedStrikeVerdictRank(a.verdict) ||
        (b.at ?? 0) - (a.at ?? 0),
    )
    .slice(0, REPORTED_STRIKE_MAX_ARCS);

  // 잘린 권역의 원점 표시가 남지 않게, 호가 없는 권역은 originKnown을 다시 맞춘다
  for (const region of regions) {
    const hasArc = keptArcs.some((a) => a.to.label.toLowerCase() === region.label.toLowerCase());
    if (!hasArc) {
      region.originLabels = [];
      region.originKnown = false;
    }
  }

  return {
    regions,
    arcs: keptArcs,
    stats: {
      events: matched,
      regions: regions.length,
      arcs: keptArcs.length,
      originUnknownRegions: regions.filter((r) => !r.originKnown).length,
    },
  };
}

/** 호(arc)를 MapLibre GeoJSON LineString FeatureCollection으로 */
export function buildReportedStrikeArcFeatureCollection(model: ReportedStrikeMapModel): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = model.arcs.map((arc) => ({
    type: "Feature",
    properties: {
      id: arc.id,
      from: arc.from.label,
      to: arc.to.label,
      verdict: arc.verdict ?? "",
      source: arc.source,
    },
    geometry: {
      type: "LineString",
      coordinates: buildGreatCircleArc(arc.from, arc.to, 48),
    },
  }));
  return { type: "FeatureCollection", features };
}
