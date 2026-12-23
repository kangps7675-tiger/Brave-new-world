/**
 * 「7일 OSINT 카니우 보고서」 순수 계산 — LLM 0회, 받은 공개 자료만 대조한다.
 *
 * 대상: CRINK 공개 핵심 기지(시드) 또는 해상 초크포인트(기존 해협 시드).
 * 집계 창: 지금부터 정확히 7일(`now - 7d` ~ `now`).
 *
 * 지키는 것
 *  - 자료 배열이 `null`이면 "0건"이 아니라 **미확인**이다(아직 못 받았거나 라우트 실패).
 *  - 자료를 받았는데 7일 안에 맞는 항목이 없으면 **"최근 7일 확인된 공개 기록 없음"**이다.
 *  - AIS·ADS-B는 지금 스냅샷뿐이라 7일 누적처럼 적지 않는다.
 *  - UKMTO는 해협에만 본다. 기지에는 null.
 *  - 좌표·출처·기준일은 대상 시드에 적힌 값만 그대로 옮긴다.
 */

import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { AisVessel, MilitaryAircraft } from "@/data/geoTypes";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { KalshiMarket } from "@/lib/kalshi/types";
import { haversineKm } from "@/data/groundFacilities";
import {
  CRINK_BASES,
  CRINK_BASE_KIND_LABEL,
  CRINK_COUNTRY_META,
  crinkBaseById,
} from "@/data/crinkBases";
import { CHOKEPOINTS, FLOW_SOURCE, getChokepoint, type Chokepoint } from "@/data/chokepoints";
import { LOGISTICS_RISK_POINTS } from "@/data/logisticsRiskPoints";
import type { CrinkOsintReportTargetRef } from "@/lib/crinkOsintReportStore";

export const CRINK_OSINT_WINDOW_DAYS = 7;
export const CRINK_OSINT_WINDOW_MS = CRINK_OSINT_WINDOW_DAYS * 24 * 60 * 60 * 1000;

/** 모든 보고서에 붙이는 한계 문구 */
export const CRINK_OSINT_DISCLAIMER_KO = "공개 좌표 기준 · 실시간 위협 평가 아님";
export const CRINK_OSINT_DISCLAIMER_EN =
  "Public coordinates only · not a real-time threat assessment";
/** 자료를 받았는데 7일 안에 맞는 공개 기록이 없을 때 */
export const CRINK_OSINT_NO_RECORD_KO = "최근 7일 확인된 공개 기록 없음";
export const CRINK_OSINT_NO_RECORD_EN = "No public record confirmed in the last 7 days";
/** 자료를 못 받았을 때 */
export const CRINK_OSINT_UNCONFIRMED_KO = "미확인";
export const CRINK_OSINT_UNCONFIRMED_EN = "Unconfirmed";

/** 초크포인트 마커 id → CHOKEPOINTS 슬러그. 표에 없는 id는 scenePlaceId로 찾는다. */
const CHOKE_POINT_TO_SLUG: Record<string, string> = {
  "choke-hormuz": "strait-of-hormuz",
  "choke-malacca": "strait-of-malacca",
  "choke-bab-el-mandeb": "bab-el-mandeb",
  "choke-suez": "suez-canal",
  "choke-taiwan": "taiwan-strait",
  "choke-bosporus": "turkish-straits",
  "choke-panama": "panama-canal",
  "choke-danish-straits": "danish-straits",
};

export type CrinkOsintSpecRow = {
  labelKo: string;
  labelEn: string;
  valueKo: string;
  valueEn: string;
};

export type CrinkOsintReportTarget = {
  kind: "base" | "chokepoint";
  id: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  countryKo: string | null;
  countryEn: string | null;
  typeLabelKo: string;
  typeLabelEn: string;
  noteKo: string;
  noteEn: string;
  source: string;
  sourceUrl: string | null;
  coordSource: string;
  asOf: string;
  aliases: readonly string[];
  /** 뉴스·UKMTO 반경(km) */
  radiusKm: number;
  watchAis: boolean;
  watchAir: boolean;
  ukmtoApplicable: boolean;
  specs: readonly CrinkOsintSpecRow[];
};

function baseRadiusKm(kind: "naval" | "airbase" | "strategic"): number {
  if (kind === "naval") return 150;
  return 120;
}

function chokepointTargetFromSpec(cp: Chokepoint): CrinkOsintReportTarget {
  const specs: CrinkOsintSpecRow[] = [];
  if (cp.flow) {
    specs.push({
      labelKo: "석유 물동량",
      labelEn: "Oil flow",
      valueKo: `${cp.flow.oilMbd}백만 배럴/일 · ${cp.flow.share.ko} (${cp.flow.period})`,
      valueEn: `${cp.flow.oilMbd} mb/d · ${cp.flow.share.en} (${cp.flow.period})`,
    });
  } else {
    specs.push({
      labelKo: "석유 물동량",
      labelEn: "Oil flow",
      valueKo: "EIA 미발표 (자료 없음)",
      valueEn: "Not published by EIA (no data)",
    });
  }
  if (cp.littoral.length > 0) {
    specs.push({
      labelKo: "연안국",
      labelEn: "Littoral states",
      valueKo: cp.littoral.join(" · "),
      valueEn: cp.littoral.join(" · "),
    });
  }
  return {
    kind: "chokepoint",
    id: cp.scenePlaceId,
    nameKo: cp.name.ko,
    nameEn: cp.name.en,
    lat: cp.lat,
    lng: cp.lng,
    countryKo: null,
    countryEn: null,
    typeLabelKo: "해상 초크포인트",
    typeLabelEn: "Maritime chokepoint",
    noteKo: cp.whyItMatters.ko,
    noteEn: cp.whyItMatters.en,
    source: FLOW_SOURCE.label,
    sourceUrl: FLOW_SOURCE.url,
    coordSource: "CrossCheckGlobe 해상 초크포인트 시드 좌표",
    asOf: "정적 시드",
    aliases: [...cp.aliases, cp.name.ko, cp.name.en],
    radiusKm: 250,
    watchAis: true,
    watchAir: false,
    ukmtoApplicable: true,
    specs,
  };
}

function chokepointTargetFromPoint(point: {
  id?: string;
  name?: string;
  lat: number;
  lng: number;
  meta?: Record<string, string | number | null>;
}): CrinkOsintReportTarget | null {
  const id = (point.id ?? "").trim();
  const nameKo = (point.name ?? "").trim() || id;
  if (!id || !nameKo) return null;
  const meta = point.meta ?? {};
  const nameEn = typeof meta.nameEn === "string" && meta.nameEn.trim() ? meta.nameEn.trim() : nameKo;
  const specs: CrinkOsintSpecRow[] = [];
  if (typeof meta.throughput === "string" && meta.throughput) {
    specs.push({
      labelKo: "통항·물동량 메모",
      labelEn: "Throughput note",
      valueKo: meta.throughput,
      valueEn: meta.throughput,
    });
  }
  if (typeof meta.relatedTickers === "string" && meta.relatedTickers) {
    specs.push({
      labelKo: "관련 자산",
      labelEn: "Related",
      valueKo: meta.relatedTickers,
      valueEn: meta.relatedTickers,
    });
  }
  const noteKo = typeof meta.riskNote === "string" && meta.riskNote ? meta.riskNote : "";
  return {
    kind: "chokepoint",
    id,
    nameKo,
    nameEn,
    lat: point.lat,
    lng: point.lng,
    countryKo: null,
    countryEn: null,
    typeLabelKo: "해상 초크포인트",
    typeLabelEn: "Maritime chokepoint",
    noteKo: noteKo || "공개 시드에 요약문이 없습니다.",
    noteEn: noteKo || "The public seed carries no summary for this point.",
    source: "CrossCheckGlobe 해상 초크포인트 시드 (LOGISTICS_RISK_POINTS)",
    sourceUrl: null,
    coordSource: "CrossCheckGlobe 해상 초크포인트 시드 좌표",
    asOf: "정적 시드",
    aliases: [nameKo, nameEn, id].filter((v) => v.length >= 3),
    radiusKm: 250,
    watchAis: true,
    watchAir: false,
    ukmtoApplicable: true,
    specs,
  };
}

/** 저장소의 id 참조 → 화면이 쓸 대상 제원. 없으면 null. */
export function resolveCrinkOsintTarget(
  ref: CrinkOsintReportTargetRef,
): CrinkOsintReportTarget | null {
  if (ref.kind === "base") {
    const base = crinkBaseById(ref.id);
    if (!base) return null;
    const country = CRINK_COUNTRY_META[base.country];
    const kindLabel = CRINK_BASE_KIND_LABEL[base.kind];
    return {
      kind: "base",
      id: base.id,
      nameKo: base.nameKo,
      nameEn: base.nameEn,
      lat: base.lat,
      lng: base.lng,
      countryKo: country.ko,
      countryEn: country.en,
      typeLabelKo: kindLabel.ko,
      typeLabelEn: kindLabel.en,
      noteKo: base.noteKo,
      noteEn: base.noteEn,
      source: base.source,
      sourceUrl: base.sourceUrl,
      coordSource: base.coordSource,
      asOf: base.asOf,
      aliases: [...base.aliases, base.nameKo, base.nameEn],
      radiusKm: baseRadiusKm(base.kind),
      watchAis: base.kind === "naval",
      watchAir: base.kind === "airbase",
      ukmtoApplicable: false,
      specs: [
        {
          labelKo: "분류",
          labelEn: "Type",
          valueKo: kindLabel.ko,
          valueEn: kindLabel.en,
        },
        {
          labelKo: "국가",
          labelEn: "Country",
          valueKo: country.ko,
          valueEn: country.en,
        },
        {
          labelKo: "좌표 정밀도",
          labelEn: "Coordinate precision",
          valueKo: `±${base.precisionKm} km (공개 지도·백과 기준)`,
          valueEn: `±${base.precisionKm} km (public map / encyclopaedia)`,
        },
      ],
    };
  }

  const slug = CHOKE_POINT_TO_SLUG[ref.id];
  const cp =
    (slug ? getChokepoint(slug) : undefined) ??
    CHOKEPOINTS.find((c) => c.scenePlaceId === ref.id);
  if (cp) return chokepointTargetFromSpec(cp);
  const point = LOGISTICS_RISK_POINTS.find((p) => p.id === ref.id);
  return point ? chokepointTargetFromPoint(point) : null;
}

/* ── 대조 규칙 ─────────────────────────────────────────────── */

function norm(value: string): string {
  return value.toLowerCase();
}

/** 글에 대상 이름·별칭이 읽히는가(3글자 이상만). */
export function crinkTextMatchesTarget(
  target: Pick<CrinkOsintReportTarget, "aliases" | "nameKo" | "nameEn">,
  text: string,
): boolean {
  const hay = norm(text);
  if (!hay) return false;
  const needles = new Set<string>([target.nameKo, target.nameEn, ...target.aliases]);
  for (const needle of needles) {
    const q = norm(needle.trim());
    if (q.length >= 3 && hay.includes(q)) return true;
  }
  return false;
}

function parseTime(value: string | number | null | undefined): number | null {
  if (value == null || value === "") return null;
  const ms = typeof value === "number" ? value : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function inWindow(ms: number | null, now: number): ms is number {
  return ms != null && ms >= now - CRINK_OSINT_WINDOW_MS && ms <= now + 60_000;
}

export type CrinkOsintNewsRow = {
  id: string;
  title: string;
  source: string;
  at: string | null;
  url: string | null;
};

export type CrinkOsintDocRow = {
  id: string;
  title: string;
  agency: string;
  at: string | null;
  url: string | null;
};

export type CrinkOsintUkmtoRow = {
  id: string;
  label: string;
  place: string | null;
  at: string | null;
  distanceKm: number;
};

export type CrinkOsintVesselRow = {
  id: string;
  name: string;
  label: string;
  distanceKm: number;
};

export type CrinkOsintAircraftRow = {
  id: string;
  callsign: string;
  type: string;
  altitudeFt: number | null;
  distanceKm: number;
  role: string | null;
};

export type CrinkOsintMarketRow = {
  id: string;
  source: "polymarket" | "kalshi";
  question: string;
  probabilityPct: number | null;
  change24hPct: number | null;
  url: string | null;
};

export type CrinkOsintListState = "ok" | "unavailable";

export type CrinkOsintReport = {
  target: CrinkOsintReportTarget;
  windowStart: string;
  windowEnd: string;
  news: { state: CrinkOsintListState; rows: CrinkOsintNewsRow[] };
  docs: { state: CrinkOsintListState; rows: CrinkOsintDocRow[] };
  ukmto: { state: CrinkOsintListState; rows: CrinkOsintUkmtoRow[] };
  ais: {
    state: CrinkOsintListState;
    applicable: boolean;
    total: number;
    military: number;
    rows: CrinkOsintVesselRow[];
  };
  aircraft: {
    state: CrinkOsintListState;
    applicable: boolean;
    total: number;
    rows: CrinkOsintAircraftRow[];
  };
  markets: { state: CrinkOsintListState; rows: CrinkOsintMarketRow[] };
};

export type CrinkOsintReportInput = {
  target: CrinkOsintReportTarget;
  now: number;
  news: readonly NewsStreamItem[] | null;
  docs: readonly PolledDoc[] | null;
  ukmto: readonly UkmtoIncidentPoint[] | null;
  ais: readonly AisVessel[] | null;
  aircraft: readonly MilitaryAircraft[] | null;
  polymarket: readonly PolymarketMarket[] | null;
  kalshi: readonly KalshiMarket[] | null;
};

const MAX_NEWS_ROWS = 8;
const MAX_DOC_ROWS = 5;
const MAX_UKMTO_ROWS = 5;
const MAX_VESSEL_ROWS = 5;
const MAX_AIRCRAFT_ROWS = 5;
const MAX_MARKET_ROWS = 5;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function newsText(item: NewsStreamItem): string {
  return [item.title, item.titleKo, item.summary, item.bodyKo].filter(Boolean).join(" ");
}

function docText(doc: PolledDoc): string {
  return [doc.title, doc.titleKo, doc.titleEn, doc.summary, doc.summaryKo, doc.summaryEn, doc.tags]
    .filter(Boolean)
    .join(" ");
}

function pct(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value * 1000) / 10 : null;
}

/** 7일 창 기준 보고서를 만든다. 순수 함수 — 네트워크·시계 접근 없음. */
export function buildCrinkOsintReport(input: CrinkOsintReportInput): CrinkOsintReport {
  const { target, now } = input;
  const windowStart = new Date(now - CRINK_OSINT_WINDOW_MS).toISOString();
  const windowEnd = new Date(now).toISOString();

  // ── 보도·속보 ──
  const news: CrinkOsintReport["news"] = {
    state: input.news == null ? "unavailable" : "ok",
    rows: [],
  };
  if (input.news) {
    const seen = new Set<string>();
    const rows: { row: CrinkOsintNewsRow; ms: number }[] = [];
    for (const item of input.news) {
      if (!item || seen.has(item.id)) continue;
      const ms = parseTime(item.pubDate);
      if (!inWindow(ms, now)) continue;
      // 속보 항목은 좌표가 있으면 반경으로, 없으면 이름·별칭 글로 대조한다(Liveuamap 핀 등).
      const coords = item as NewsStreamItem & { lat?: number; lng?: number };
      const geoMatch =
        typeof coords.lat === "number" &&
        typeof coords.lng === "number" &&
        Number.isFinite(coords.lat) &&
        Number.isFinite(coords.lng) &&
        haversineKm(target.lat, target.lng, coords.lat, coords.lng) <= target.radiusKm;
      if (!geoMatch && !crinkTextMatchesTarget(target, newsText(item))) continue;
      seen.add(item.id);
      rows.push({
        ms,
        row: {
          id: item.id,
          title: item.titleKo?.trim() || item.title,
          source: item.source || item.publisher || "",
          at: item.pubDate || null,
          url: item.link || null,
        },
      });
    }
    rows.sort((a, b) => b.ms - a.ms);
    news.rows = rows.slice(0, MAX_NEWS_ROWS).map((r) => r.row);
  }

  // ── 공식 문서 ──
  const docs: CrinkOsintReport["docs"] = {
    state: input.docs == null ? "unavailable" : "ok",
    rows: [],
  };
  if (input.docs) {
    const seen = new Set<string>();
    const rows: { row: CrinkOsintDocRow; ms: number }[] = [];
    for (const doc of input.docs) {
      if (!doc || seen.has(doc.id)) continue;
      const ms = parseTime(doc.publishedAt);
      if (!inWindow(ms, now)) continue;
      if (!crinkTextMatchesTarget(target, docText(doc))) continue;
      seen.add(doc.id);
      rows.push({
        ms,
        row: {
          id: doc.id,
          title: doc.titleKo?.trim() || doc.title,
          agency: doc.agency || doc.issuerId || "",
          at: doc.publishedAt,
          url: doc.url || null,
        },
      });
    }
    rows.sort((a, b) => b.ms - a.ms);
    docs.rows = rows.slice(0, MAX_DOC_ROWS).map((r) => r.row);
  }

  // ── UKMTO (해협만) ──
  const ukmto: CrinkOsintReport["ukmto"] = {
    state: input.ukmto == null ? "unavailable" : "ok",
    rows: [],
  };
  if (target.ukmtoApplicable && input.ukmto) {
    const rows: { row: CrinkOsintUkmtoRow; ms: number }[] = [];
    for (const incident of input.ukmto) {
      if (!incident) continue;
      if (!Number.isFinite(incident.lat) || !Number.isFinite(incident.lng)) continue;
      const ms = parseTime(
        incident.utcDateOfIncident ?? incident.utcDateCreated ?? incident.firstSeenAt ?? null,
      );
      if (!inWindow(ms, now)) continue;
      const distanceKm = haversineKm(target.lat, target.lng, incident.lat, incident.lng);
      if (distanceKm > target.radiusKm) continue;
      rows.push({
        ms,
        row: {
          id: incident.id,
          label: incident.incidentTypeName || `UKMTO #${incident.incidentNumber ?? "—"}`,
          place: incident.place ?? incident.region ?? null,
          at: incident.utcDateOfIncident ?? incident.utcDateCreated ?? null,
          distanceKm: round1(distanceKm),
        },
      });
    }
    rows.sort((a, b) => b.ms - a.ms);
    ukmto.rows = rows.slice(0, MAX_UKMTO_ROWS).map((r) => r.row);
  }

  // ── AIS (지금 스냅샷) ──
  const ais: CrinkOsintReport["ais"] = {
    state: input.ais == null ? "unavailable" : "ok",
    applicable: target.watchAis,
    total: 0,
    military: 0,
    rows: [],
  };
  if (target.watchAis && input.ais) {
    const rows: { row: CrinkOsintVesselRow; km: number }[] = [];
    for (const vessel of input.ais) {
      if (!vessel || !Number.isFinite(vessel.lat) || !Number.isFinite(vessel.lng)) continue;
      const km = haversineKm(target.lat, target.lng, vessel.lat, vessel.lng);
      if (km > target.radiusKm) continue;
      ais.total += 1;
      const military = vessel.category === "military" || Boolean(vessel.militaryKind);
      if (!military) continue;
      ais.military += 1;
      rows.push({
        km,
        row: {
          id: vessel.id,
          name: vessel.shipName?.trim() || `MMSI ${vessel.mmsi}`,
          label: vessel.militaryKind || vessel.shipTypeLabel || "군함",
          distanceKm: round1(km),
        },
      });
    }
    rows.sort((a, b) => a.km - b.km);
    ais.rows = rows.slice(0, MAX_VESSEL_ROWS).map((r) => r.row);
  }

  // ── ADS-B 군용기 (지금 스냅샷) ──
  const aircraft: CrinkOsintReport["aircraft"] = {
    state: input.aircraft == null ? "unavailable" : "ok",
    applicable: target.watchAir,
    total: 0,
    rows: [],
  };
  if (target.watchAir && input.aircraft) {
    const rows: { row: CrinkOsintAircraftRow; km: number }[] = [];
    for (const ac of input.aircraft) {
      if (!ac || !Number.isFinite(ac.lat) || !Number.isFinite(ac.lng)) continue;
      const km = haversineKm(target.lat, target.lng, ac.lat, ac.lng);
      if (km > target.radiusKm) continue;
      aircraft.total += 1;
      rows.push({
        km,
        row: {
          id: ac.id,
          callsign: ac.callsign?.trim() || ac.hex || ac.registration || "—",
          type: ac.type?.trim() || "—",
          altitudeFt: typeof ac.altitude === "number" && Number.isFinite(ac.altitude) ? Math.round(ac.altitude) : null,
          distanceKm: round1(km),
          role: ac.role ?? null,
        },
      });
    }
    rows.sort((a, b) => a.km - b.km);
    aircraft.rows = rows.slice(0, MAX_AIRCRAFT_ROWS).map((r) => r.row);
  }

  // ── 연관 예측시장 ──
  const markets: CrinkOsintReport["markets"] = {
    state: input.polymarket == null && input.kalshi == null ? "unavailable" : "ok",
    rows: [],
  };
  if (input.polymarket || input.kalshi) {
    const rows: CrinkOsintMarketRow[] = [];
    for (const market of input.polymarket ?? []) {
      if (!market) continue;
      const text = [market.question, market.eventTitle, market.tags].filter(Boolean).join(" ");
      if (!crinkTextMatchesTarget(target, text)) continue;
      rows.push({
        id: market.id,
        source: "polymarket",
        question: market.question || market.eventTitle,
        probabilityPct: pct(market.probability),
        change24hPct: pct(market.change24h),
        url: market.url || null,
      });
      if (rows.length >= MAX_MARKET_ROWS) break;
    }
    if (rows.length < MAX_MARKET_ROWS) {
      for (const market of input.kalshi ?? []) {
        if (!market) continue;
        const text = [market.question, market.eventTitle, market.subtitle].filter(Boolean).join(" ");
        if (!crinkTextMatchesTarget(target, text)) continue;
        rows.push({
          id: market.ticker,
          source: "kalshi",
          question: market.question || market.eventTitle,
          probabilityPct: pct(market.probability),
          change24hPct: null,
          url: market.url || null,
        });
        if (rows.length >= MAX_MARKET_ROWS) break;
      }
    }
    markets.rows = rows.slice(0, MAX_MARKET_ROWS);
  }

  return {
    target,
    windowStart,
    windowEnd,
    news,
    docs,
    ukmto,
    ais,
    aircraft,
    markets,
  };
}

/** 테스트·디버그용 — 시드 전체에서 대상을 id로 찾을 수 있는지 확인 */
export function allCrinkBaseIds(): string[] {
  return CRINK_BASES.map((b) => b.id);
}
