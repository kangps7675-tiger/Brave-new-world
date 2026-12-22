import type { UsCarrier } from "@/data/usCarriers";
import {
  FOREIGN_CARRIER_CLASS_KIND_LABELS,
  FOREIGN_CARRIER_LOCATION_BADGE,
  FOREIGN_CARRIER_PALETTES,
} from "@/data/foreignCarrierMeta";
import {
  CARRIER_CLASS_OSINT,
  CARRIER_OSINT_BY_ID,
  CARRIER_SPEC_LABELS,
  CARRIER_UNCONFIRMED_LABEL,
  type CarrierClassOsint,
  type CarrierHistoryEntry,
  type CarrierOsintEntry,
  type CarrierRangeInfo,
  type CarrierSpecField,
  type CarrierTimelineEntry,
  type LocalizedText,
} from "@/data/carrierOsint";
import { rangeShape } from "@/lib/missileRange";
import { matchKeywordIds } from "@/lib/polymarket/keywords";

export type CarrierLang = "ko" | "en";

export function pickText(text: LocalizedText | null | undefined, lang: CarrierLang): string {
  if (!text) return lang === "en" ? CARRIER_UNCONFIRMED_LABEL.en : CARRIER_UNCONFIRMED_LABEL.ko;
  return text[lang];
}

/** 함선 id → 데이터 표 항목. 시드에 없는 함정이면 null (화면은 "미확인"으로 비운다). */
export function carrierOsintEntry(carrier: UsCarrier): CarrierOsintEntry | null {
  return CARRIER_OSINT_BY_ID[carrier.id] ?? null;
}

/** 함급별 공개 제원·기준 편제. 함선 id가 표에 없으면 foreign.classKind로 추정하지 않고 null. */
export function carrierClassOsint(carrier: UsCarrier): CarrierClassOsint | null {
  const entry = carrierOsintEntry(carrier);
  if (!entry) return null;
  return CARRIER_CLASS_OSINT[entry.classKey] ?? null;
}

export function carrierRangeInfo(carrier: UsCarrier): CarrierRangeInfo | null {
  return carrierClassOsint(carrier)?.range ?? null;
}

export function carrierDisplayName(carrier: UsCarrier, lang: CarrierLang): string {
  if (carrier.foreign) return lang === "en" ? carrier.foreign.nameEn : carrier.foreign.nameKo;
  return carrier.name;
}

export function carrierOperatorLabel(carrier: UsCarrier, lang: CarrierLang): string {
  if (carrier.foreign) {
    const palette = FOREIGN_CARRIER_PALETTES[carrier.foreign.country];
    return lang === "en" ? palette.operatorEn : palette.operatorKo;
  }
  return lang === "en" ? "US Navy" : "미 해군";
}

export function carrierClassLabel(carrier: UsCarrier, lang: CarrierLang): string {
  if (carrier.foreign) return lang === "en" ? carrier.foreign.classNameEn : carrier.foreign.className;
  const cls = carrierClassOsint(carrier);
  if (cls) return lang === "en" ? cls.label.en : cls.label.ko;
  return carrier.name;
}

export function carrierStatusLabel(carrier: UsCarrier, lang: CarrierLang): string {
  if (carrier.foreign) return lang === "en" ? carrier.foreign.statusLabelEn : carrier.foreign.statusLabelKo;
  if (carrier.status === "deployed") return lang === "en" ? "Deployed / active" : "배치·작전";
  if (carrier.status === "home") return lang === "en" ? "In port / home" : "항구·주둔";
  return lang === "en" ? "Maintenance" : "정비·대기";
}

export function carrierLocationLabel(carrier: UsCarrier, lang: CarrierLang): string {
  if (carrier.foreign) return lang === "en" ? carrier.foreign.locationEn : carrier.location;
  return carrier.location;
}

/** 좌표 성격 배지 — 외국 함은 모항 기준. 미국 함은 AIS 실시간 병합 결과일 수 있어 그 사실을 그대로 적는다. */
export function carrierLocationBadge(carrier: UsCarrier, lang: CarrierLang): string {
  if (carrier.foreign) return lang === "en" ? FOREIGN_CARRIER_LOCATION_BADGE.en : FOREIGN_CARRIER_LOCATION_BADGE.ko;
  if (/^AIS/i.test(carrier.location)) {
    return lang === "en" ? "Live AIS position (auto-matched)" : "AIS 실시간 위치(자동 매칭)";
  }
  return lang === "en" ? "Published snapshot · not live tracking" : "공개 스냅샷 · 실시간 추적 아님";
}

export function carrierAsOf(carrier: UsCarrier): string | null {
  const asOf = carrier.asOf ?? carrier.foreign?.asOf ?? null;
  return asOf ? asOf.slice(0, 10) : null;
}

export function carrierEvidenceUrl(carrier: UsCarrier): string | null {
  const url = carrier.evidenceUrl ?? carrier.foreign?.evidenceUrl ?? null;
  return url && /^https?:\/\//i.test(url) ? url : null;
}

export function carrierKindBadgeLabel(carrier: UsCarrier, lang: CarrierLang): string {
  if (carrier.foreign) {
    const k = carrier.foreign.classKind;
    return lang === "en" ? FOREIGN_CARRIER_CLASS_KIND_LABELS[k].en : FOREIGN_CARRIER_CLASS_KIND_LABELS[k].ko;
  }
  return lang === "en" ? "Fleet carrier" : "정규 항모";
}

/** 제원 표 행 — 값이 없는 항목은 "미확인"으로 남긴다(숨기지 않는다). */
export function carrierSpecRows(
  carrier: UsCarrier,
  lang: CarrierLang,
): Array<{ key: CarrierSpecField; label: string; value: string }> {
  const cls = carrierClassOsint(carrier);
  const fields: CarrierSpecField[] = [
    "displacement",
    "length",
    "beam",
    "speed",
    "complement",
    "propulsion",
    "armament",
    "aircraft",
  ];
  return fields.map((key) => {
    const label = CARRIER_SPEC_LABELS[key][lang];
    const value = cls?.spec[key] ? cls.spec[key]![lang] : pickText(null, lang);
    return { key, label, value };
  });
}

export function carrierTimeline(carrier: UsCarrier): CarrierTimelineEntry[] {
  const entry = carrierOsintEntry(carrier);
  const curated = entry?.timeline ?? [];
  if (curated.length > 0) return curated;
  // 날짜별 공개 기록이 없으면 시드의 최근 메모 한 줄만 — 날짜가 없으면 날짜를 지어내지 않는다.
  const notes = carrier.notes?.trim();
  if (!notes) return [];
  return [
    {
      date: carrierAsOf(carrier) ?? undefined,
      text: { ko: notes, en: notes },
      sourceUrl: carrierEvidenceUrl(carrier) ?? undefined,
    },
  ];
}

export function carrierHistory(carrier: UsCarrier): CarrierHistoryEntry[] {
  return carrierOsintEntry(carrier)?.history ?? [];
}

export function carrierNotes(carrier: UsCarrier): string {
  return carrier.notes?.trim() ?? "";
}

export function carrierEscort(
  carrier: UsCarrier,
  lang: CarrierLang,
): { text: string; source: string | null; url: string | null } | null {
  const cls = carrierClassOsint(carrier);
  if (!cls?.escort) return null;
  return {
    text: cls.escort[lang],
    source: cls.escortSource ? cls.escortSource.label : null,
    url: cls.escortSource ? cls.escortSource.url : null,
  };
}

export function carrierAirWingBaseline(
  carrier: UsCarrier,
  lang: CarrierLang,
): { seed: string; baseline: string; source: string; url: string } | null {
  const cls = carrierClassOsint(carrier);
  if (!cls) return null;
  return {
    seed: carrier.airwing,
    baseline: cls.airWing[lang],
    source: cls.airWingSource.label,
    url: cls.airWingSource.url,
  };
}

/* ── 안전한 출처 링크 ─────────────────────────────────────────────── */

export function safeCarrierSourceUrl(url: string | null | undefined): string | null {
  const raw = (url ?? "").trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? raw : null;
  } catch {
    return null;
  }
}

/* ── 작전반경 오버레이 ────────────────────────────────────────────── */

export type CarrierRangeOverlay = {
  carrierId: string;
  /** 지도 칩에 표시할 함명 (한국어·영어 둘 다 저장) */
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  radiusKm: number;
  display: string;
  basisKo: string;
  basisEn: string;
  noteKo: string;
  noteEn: string;
  sourceLabel: string;
  sourceUrl: string;
  color: string;
};

export function buildCarrierRangeOverlay(carrier: UsCarrier): CarrierRangeOverlay | null {
  const range = carrierRangeInfo(carrier);
  if (!range) return null;
  if (!Number.isFinite(carrier.lat) || !Number.isFinite(carrier.lng)) return null;
  if (!(range.km > 0)) return null;
  return {
    carrierId: carrier.id,
    nameKo: carrier.foreign ? carrier.foreign.nameKo : carrier.name,
    nameEn: carrier.foreign ? carrier.foreign.nameEn : carrier.name,
    lat: carrier.lat,
    lng: carrier.lng,
    radiusKm: range.km,
    display: range.display,
    basisKo: range.basis.ko,
    basisEn: range.basis.en,
    noteKo: range.note.ko,
    noteEn: range.note.en,
    sourceLabel: range.source.label,
    sourceUrl: range.source.url,
    color: range.color,
  };
}

export type CarrierRangeFeatureCollection = {
  type: "FeatureCollection";
  features: Array<
    | {
        type: "Feature";
        properties: { id: string; part: "fill"; color: string };
        geometry: { type: "Polygon"; coordinates: [number, number][][] };
      }
    | {
        type: "Feature";
        properties: { id: string; part: "line"; color: string };
        geometry: { type: "LineString"; coordinates: [number, number][] };
      }
  >;
};

/** 64각 polygon + 경계선. 날짜변경선·극 처리는 `rangeShape`가 그대로 맡는다. */
export function carrierRangeFeatureCollection(active: CarrierRangeOverlay): CarrierRangeFeatureCollection {
  const shape = rangeShape(active.lat, active.lng, active.radiusKm, 64);
  const features: CarrierRangeFeatureCollection["features"] = [];
  if (shape.fill) {
    features.push({
      type: "Feature",
      properties: { id: active.carrierId, part: "fill", color: active.color },
      geometry: { type: "Polygon", coordinates: shape.fill },
    });
  }
  features.push({
    type: "Feature",
    properties: { id: active.carrierId, part: "line", color: active.color },
    geometry: { type: "LineString", coordinates: shape.boundary },
  });
  return { type: "FeatureCollection", features };
}

/* ── 키워드 매칭 (예측시장 · 공식 문서 · 뉴스) ────────────────────── */

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/\./g, " ").replace(/\s+/g, " ").trim();
}

/**
 * 함선 이름 없이 성씨·지명만 남는 별칭 — 문서·기사 어디에나 나오는 말이라 매칭 토큰으로 쓰지 않는다.
 * ("Washington announces new sanctions"가 USS George Washington 문서로, "Ford Motor recalls"가
 *  USS Gerald R. Ford 문서로 붙던 substring 오매칭을 막는다.)
 */
const GENERIC_STANDALONE_ALIASES: ReadonlySet<string> = new Set([
  "nimitz", "eisenhower", "vinson", "roosevelt", "lincoln", "washington",
  "stennis", "truman", "reagan", "bush", "ford",
]);

/** 함명·함번·별칭 — 기사·문서·마켓 질문에서 찾을 토큰. 전체 함명·USS명·CVN 함번을 우선한다. */
export function carrierMatchTokens(carrier: UsCarrier): string[] {
  const tokens = new Set<string>();
  const add = (value: string | null | undefined) => {
    const v = normalizeText(value ?? "");
    if (v.length >= 3) tokens.add(v);
  };
  add(carrier.name);
  add(carrier.hull);
  add(carrier.hull.replace(/\s+/g, "-"));
  add(carrier.hull.replace(/[\s-]/g, ""));
  if (carrier.foreign) {
    add(carrier.foreign.nameKo);
    add(carrier.foreign.nameEn);
    add(carrier.foreign.className);
  }
  for (const alias of carrierOsintEntry(carrier)?.aliases ?? []) {
    const norm = normalizeText(alias);
    // 일반 지명·성씨 단독 별칭은 버린다 — 전체 함명("George Washington")·함번("CVN-73")만 쓴다
    if (!norm.includes(" ") && GENERIC_STANDALONE_ALIASES.has(norm)) continue;
    add(alias);
  }
  return [...tokens];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 토큰을 글에서 찾을 정규식. 라틴 문자·숫자 토큰은 단어 경계를 요구하고
 * 공백·하이픈 차이(CVN-73 / CVN 73 / CVN73)를 하나로 본다. 한글 이름은 그대로 찾는다.
 */
function carrierTokenPattern(token: string): RegExp | null {
  const norm = normalizeText(token);
  if (!norm) return null;
  if (/^[a-z0-9\s-]+$/.test(norm)) {
    const parts = norm.split(/[\s-]+/).filter(Boolean).map(escapeRegExp);
    if (parts.length === 0) return null;
    return new RegExp(`(?<![a-z0-9])${parts.join("[\\s-]*")}(?![a-z0-9])`, "i");
  }
  return new RegExp(escapeRegExp(norm), "i");
}

export function textMentionsCarrier(text: string, tokens: readonly string[]): boolean {
  const hay = normalizeText(text);
  if (!hay) return false;
  for (const token of tokens) {
    const pattern = carrierTokenPattern(token);
    if (pattern && pattern.test(hay)) return true;
  }
  return false;
}

export function filterByCarrierTokens<T>(
  items: readonly T[],
  textOf: (item: T) => string,
  carrier: UsCarrier,
  limit: number,
): T[] {
  const tokens = carrierMatchTokens(carrier);
  const out: T[] = [];
  for (const item of items) {
    if (textMentionsCarrier(textOf(item), tokens)) {
      out.push(item);
      if (out.length >= limit) break;
    }
  }
  return out;
}

/** 예측시장 — 질문·사건 제목·태그에 함명이 직접 나오면 최우선, 없으면 기존 키워드 규칙(주체+공유 2개). */
export function pickCarrierMarkets<
  T extends { question: string; eventTitle: string; tags?: string; keywordIds: string[] },
>(carrier: UsCarrier, markets: readonly T[], limit = 3): T[] {
  const tokens = carrierMatchTokens(carrier);
  const direct = markets.filter((m) =>
    textMentionsCarrier(`${m.question} ${m.eventTitle} ${m.tags ?? ""}`, tokens),
  );
  if (direct.length > 0) return direct.slice(0, limit);
  const own = new Set<string>();
  for (const piece of [...tokens, carrierKeywordContext(carrier)]) {
    for (const id of matchKeywordIds(piece)) own.add(id);
  }
  if (own.size === 0) return [];
  const scored: Array<{ market: T; score: number }> = [];
  for (const market of markets) {
    const shared = market.keywordIds.filter((id) => own.has(id));
    if (shared.length < 2) continue;
    scored.push({ market, score: shared.length });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.market);
}

const COUNTRY_KEYWORD_CONTEXT: Record<string, string> = {
  CN: "china taiwan south china sea",
  RU: "russia ukraine",
  GB: "united kingdom britain",
  FR: "france",
  IN: "india",
  JP: "japan",
};

/** 함선이 속한 나라·해역의 대표 낱말 — 마켓 키워드 매칭 보조 문맥. */
export function carrierKeywordContext(carrier: UsCarrier): string {
  if (carrier.foreign) return COUNTRY_KEYWORD_CONTEXT[carrier.foreign.country] ?? "";
  return "united states";
}
