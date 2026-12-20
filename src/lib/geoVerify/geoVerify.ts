/**
 * 사건마다 위치·시각을 무엇으로 확인했는지 남긴다.
 *
 * 속보 배지(확인·유력·단독 보도)는 「몇 곳이 보도했나」를 센다. 여기서는 다른 질문에 답한다.
 *  - 지도에 찍힌 좌표는 어디서 왔나(출처가 보낸 좌표인가, 우리가 본문 지명으로 찾은 좌표인가)
 *  - 본문에 적힌 지명과 그 좌표가 맞나(몇 km 떨어졌나)
 *  - 사건 시각은 출처가 밝힌 것인가, 발표 시각뿐인가, 본문 날짜와 발표가 어긋나나
 *  - 같은 자리·시각의 센서(위성 열점·공습경보·UKMTO)가 잡았나
 *  - 사진·영상이 붙었는데 촬영 장소·시각을 사람이 아직 대조하지 않았나
 *
 * 규칙만으로 계산하고 LLM·유료 서비스를 부르지 않는다. 자동으로 못 보는 것은
 * `unchecked`에 이유를 남겨 화면에 그대로 적는다. 있는 것처럼 꾸미지 않는다.
 *
 * 화면 문장은 `geoVerifyText.ts`에 있다.
 */

import type { CaseIncident } from "@/lib/caseFile/types";
import { matchGazetteerAll } from "@/lib/geo/gazetteer";
import type { WorldPlaceHit } from "@/lib/geo/worldPlaceMatch";
import { haversineKm } from "@/lib/maritime/geo";
import type { StackItem } from "@/lib/incidentStack/build";
import type { FlashPhysical, FlashPhysicalEvidence } from "@/lib/news/flashPhysicalText";
import { resolveImpactPlace, resolveTelegramPlace } from "@/lib/telegramPlaceMatch";

export type WorldResolver = (parts: ReadonlyArray<string | null | undefined>) => WorldPlaceHit | null;

/** 좌표가 어디서 왔나 */
export type GeoPlaceBasis =
  /** 출처(Liveuamap 편집자·UKMTO·NGA)가 좌표를 직접 보냈다 */
  | "source-coords"
  /** 텔레그램·mapa.ua 대체 속보 — 글의 지명을 사전 도시 중심점에 꿰었다 */
  | "dictionary"
  /** RSS 기사 — 우리가 제목·본문 지명으로 찾았다 */
  | "text"
  /** 사건 파일 편집자가 지도에서 찍었다 */
  | "editor"
  | "none";

/**
 * 위치 확인 수준 (높은 것부터)
 *  - sensor: 출처 좌표 + 같은 자리·시각의 센서 근거(중 이상)
 *  - agree: 출처 좌표가 본문 지명과 30km(해역·지역은 150km) 안
 *  - source: 출처 좌표. 본문 지명과 대조하지 못했거나 조금 떨어졌다
 *  - editor: 편집자가 찍은 좌표
 *  - inferred: 본문 지명으로 우리가 찾은 좌표(도시 중심점)
 *  - conflict: 좌표가 본문 지명과 크게 어긋난다
 *  - none: 좌표 없음
 */
export type GeoPlaceLevel = "sensor" | "agree" | "source" | "editor" | "inferred" | "conflict" | "none";

/** 사건 시각을 무엇으로 아나 */
export type GeoTimeBasis = "source-occurred" | "body" | "editor" | "published" | "none";

/**
 * 시각 확인 수준
 *  - sensor: 같은 시간대(±12시간 창 안) 센서 근거가 잡혔다
 *  - source: 출처가 사건 발생 시각을 따로 밝혔다(UKMTO)
 *  - body: 본문·편집자가 적은 날짜·시각
 *  - published: 발표·게시 시각뿐. 사건 시각은 모른다
 *  - conflict: 본문 날짜가 발표보다 이틀 넘게 앞선다(옛 일·재게시 가능성)
 *  - none: 시각 없음
 */
export type GeoTimeLevel = "sensor" | "source" | "body" | "editor" | "published" | "conflict" | "none";

export type GeoMentionPrecision = "city" | "region";

/** 본문에 나온 지명 한 곳과 좌표의 거리 */
export type GeoMention = {
  label: string;
  precision: GeoMentionPrecision;
  /** 사건 좌표에서 잰 거리(km, 반올림) */
  distanceKm: number;
};

/** 자동으로 대조하지 못한 것 — 화면에 그대로 적는다 */
export type GeoUnchecked =
  /** 사진·영상의 촬영 장소·시각은 사람이 봐야 한다 */
  | "media-manual"
  /** 본문에서 사전에 있는 지명을 못 찾았다 */
  | "no-mention"
  /** 센서 대조 대상이 아니다(출처 좌표가 아니거나 타격·해상 사건이 아님) */
  | "sensor-not-applicable"
  /** 센서를 읽지 못했다 */
  | "sensor-unavailable"
  /** 사건 시각을 모른다(발표 시각뿐) */
  | "occurred-unknown";

export type GeoVerification = {
  place: {
    level: GeoPlaceLevel;
    basis: GeoPlaceBasis;
    lat: number | null;
    lng: number | null;
    /** 본문 지명 가운데 좌표에 가장 가까운 곳 */
    nearest: GeoMention | null;
    /** 대조한 본문 지명 수 */
    mentionCount: number;
    /** RSS·사전 좌표일 때 무슨 지명으로 찾았나 */
    resolvedLabel: string | null;
  };
  time: {
    level: GeoTimeLevel;
    basis: GeoTimeBasis;
    /** 사건 발생 epoch ms (출처·본문·편집자) */
    occurredAt: number | null;
    /** 발표·게시 epoch ms */
    publishedAt: number | null;
    /** 본문에서 읽은 날짜(YYYY-MM-DD) */
    bodyDate: string | null;
    /** 본문의 상대 시각 단서(overnight, 새벽 …) */
    bodyCue: string | null;
    /** 발표 − 본문 날짜(시간). 본문 날짜가 없으면 null */
    bodyGapHours: number | null;
  };
  /** 센서 대조 결과. null이면 대조 대상이 아니었다 */
  sensor: {
    evidence: FlashPhysicalEvidence[];
    unavailable: string[];
    checkedAt: string;
  } | null;
  media: { photos: number; videos: number };
  unchecked: GeoUnchecked[];
};

/** 도시 지명과 이 안이면 일치 */
export const GEO_AGREE_KM: Record<GeoMentionPrecision, number> = { city: 30, region: 150 };
/** 이 거리를 넘으면 어긋남. 사이는 「근처」(같은 주·해역 범위일 수 있다) */
export const GEO_CONFLICT_KM: Record<GeoMentionPrecision, number> = { city: 150, region: 800 };
/** 본문 날짜가 발표보다 이만큼 넘게 앞서면 재게시를 의심한다 */
export const GEO_BODY_GAP_HOURS = 48;

function finite(n: number | null | undefined): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

function clean(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

/** 지명 대조에 쓸 글 — 원문(영어)과 화면 제목을 함께 본다 */
function mentionTexts(item: StackItem): string[] {
  const ev = item.liveua;
  if (ev) {
    return [ev.title, ev.titleKo, ev.placeLabel, ev.body].map(clean).filter(Boolean);
  }
  return [item.titleEn, item.title, item.place, item.detailEn, item.detail].map(clean).filter(Boolean);
}

type RawMention = { label: string; lat: number; lng: number; precision: GeoMentionPrecision };

/** 글에 나온 지명 후보 — 전장 사전 전부 + 텔레그램 사전 최선 + 세계 도시 사전 최선. 나라 단위는 뺀다 */
export function collectPlaceMentions(texts: readonly string[], world?: WorldResolver | null): RawMention[] {
  const out: RawMention[] = [];
  const seen = new Set<string>();
  const push = (m: RawMention) => {
    const key = `${m.lat.toFixed(2)},${m.lng.toFixed(2)}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(m);
  };
  for (const text of texts) {
    for (const entry of matchGazetteerAll(text)) {
      push({
        label: entry.ko || entry.en,
        lat: entry.lat,
        lng: entry.lng,
        precision: entry.precision === "city" ? "city" : "region",
      });
    }
    for (const hit of [resolveImpactPlace(text), resolveTelegramPlace(text)]) {
      if (hit && hit.precision === "city") {
        push({ label: hit.label, lat: hit.lat, lng: hit.lng, precision: "city" });
      }
    }
  }
  if (world) {
    for (const text of texts) {
      const hit = world([text]);
      if (!hit || hit.precision === "country-rep") continue;
      push({
        label: hit.label,
        lat: hit.lat,
        lng: hit.lng,
        precision: hit.precision === "city" ? "city" : "region",
      });
    }
  }
  return out;
}

/** 좌표에서 가장 가까운 본문 지명. 도시는 거리 그대로, 지역·해역은 일치 반경만큼 덜어 비교한다 */
export function nearestMention(lat: number, lng: number, mentions: readonly RawMention[]): GeoMention | null {
  let best: { m: GeoMention; score: number } | null = null;
  for (const m of mentions) {
    const d = haversineKm(lat, lng, m.lat, m.lng);
    // 해역·지역 이름은 넓다 — 중심에서 100km 떨어져도 그 바다 안일 수 있다
    const score = d / GEO_AGREE_KM[m.precision];
    if (!best || score < best.score) {
      best = { m: { label: m.label, precision: m.precision, distanceKm: Math.round(d) }, score };
    }
  }
  return best?.m ?? null;
}

function placeBasis(item: StackItem, incident: CaseIncident | null | undefined): GeoPlaceBasis {
  if (!finite(item.lat) || !finite(item.lng)) return "none";
  if (item.source === "rss" || item.source === "newfeeds") return "text";
  if (item.source === "case") {
    const src = incident?.place?.source;
    if (src === "editor") return "editor";
    return "dictionary";
  }
  if (item.source === "liveua") {
    const origin = item.liveua?.origin ?? "liveuamap";
    return origin === "liveuamap" ? "source-coords" : "dictionary";
  }
  return "source-coords";
}

function hasSensorSupport(evidence: readonly FlashPhysicalEvidence[]): boolean {
  return evidence.some((e) => e.strength === "medium" || e.strength === "strong");
}

const EN_MONTHS = [
  "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec",
] as const;

function ymd(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** 해가 안 적힌 날짜는 발표 해로 본다. 반년 넘게 뒤면(1월 글의 12월 날짜) 지난해로 본다 */
function withYear(m: number, d: number, publishedAt: number | null): string | null {
  const base = finite(publishedAt) ? new Date(publishedAt) : null;
  if (!base) return null;
  let y = base.getUTCFullYear();
  const guess = ymd(y, m, d);
  if (!guess) return null;
  if (Date.parse(`${guess}T00:00:00Z`) - base.getTime() > 180 * 86_400_000) y -= 1;
  return ymd(y, m, d);
}

/**
 * 본문에 적힌 사건 날짜 — ISO, 「12월 18일」, 「Dec 18」·「18 December」.
 * 시각까지는 읽지 않는다(시간대가 적히지 않은 시각은 틀리기 쉽다).
 */
export function findBodyDate(text: string, publishedAt: number | null): string | null {
  const t = clean(text);
  if (!t) return null;
  const iso = t.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return ymd(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const ko = t.match(/(?:(20\d{2})\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (ko) {
    const m = Number(ko[2]);
    const d = Number(ko[3]);
    return ko[1] ? ymd(Number(ko[1]), m, d) : withYear(m, d, publishedAt);
  }
  const monthRe = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
  const md = t.match(new RegExp(`\\b${monthRe}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s*(20\\d{2}))?`, "i"));
  const dm = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${monthRe}(?:,?\\s*(20\\d{2}))?`, "i"));
  const pick = md
    ? { m: EN_MONTHS.indexOf(md[1]!.toLowerCase().slice(0, 3) as (typeof EN_MONTHS)[number]) + 1, d: Number(md[2]), y: md[3] }
    : dm
      ? { m: EN_MONTHS.indexOf(dm[2]!.toLowerCase().slice(0, 3) as (typeof EN_MONTHS)[number]) + 1, d: Number(dm[1]), y: dm[3] }
      : null;
  if (!pick || pick.m < 1) return null;
  return pick.y ? ymd(Number(pick.y), pick.m, pick.d) : withYear(pick.m, pick.d, publishedAt);
}

const CUE_RE =
  /\b(overnight|last night|this morning|earlier today|this afternoon|this evening|tonight|yesterday)\b|(어젯밤|간밤|오늘 새벽|오늘 오전|오늘 오후|오늘 밤|어제)/i;

/** 본문의 상대 시각 단서 — 정확한 시각은 아니어서 수준을 올리지 않고 적기만 한다 */
export function findTimeCue(text: string): string | null {
  const m = clean(text).match(CUE_RE);
  return m ? (m[1] ?? m[2] ?? null) : null;
}

export type GeoVerifyInput = {
  item: StackItem;
  /** 같은 사건의 센서 대조(`/api/flash-physical`). 대조 대상이 아니면 null */
  physical?: FlashPhysical | null;
  /** 센서 대조 대상인가(`flashPhysicalAnchor`가 앵커를 만들었나) */
  sensorApplicable?: boolean;
  /** 사건 파일이면 앵커 — 좌표·시각을 누가 정했는지 */
  caseIncident?: CaseIncident | null;
  /** 세계 도시 사전(서버는 정적으로, 브라우저는 미리 불러 둔 것) */
  world?: WorldResolver | null;
};

/** 한 사건의 위치·시각 근거를 계산한다 */
export function verifyIncidentGeo(input: GeoVerifyInput): GeoVerification {
  const { item, physical, caseIncident } = input;
  const unchecked: GeoUnchecked[] = [];

  // ── 위치 ─────────────────────────────────────────
  const basis = placeBasis(item, caseIncident);
  const hasCoord = basis !== "none";
  const texts = mentionTexts(item);
  const mentions = hasCoord ? collectPlaceMentions(texts, input.world) : [];
  const nearest = hasCoord ? nearestMention(item.lat, item.lng, mentions) : null;
  const resolvedLabel =
    basis === "dictionary" ? clean(caseIncident?.place?.label ?? item.liveua?.placeLabel ?? item.place) || null
    : basis === "text" ? nearest?.label ?? null
    : null;

  let placeLevel: GeoPlaceLevel;
  if (!hasCoord) placeLevel = "none";
  else if (nearest && nearest.distanceKm > GEO_CONFLICT_KM[nearest.precision] && basis !== "text") placeLevel = "conflict";
  else if (basis === "text" || basis === "dictionary") placeLevel = "inferred";
  else if (basis === "editor") placeLevel = "editor";
  else if (nearest && nearest.distanceKm <= GEO_AGREE_KM[nearest.precision]) placeLevel = "agree";
  else placeLevel = "source";

  if (hasCoord && mentions.length === 0) unchecked.push("no-mention");

  // ── 센서 ─────────────────────────────────────────
  const sensorApplicable = input.sensorApplicable ?? physical != null;
  const sensor = sensorApplicable && physical
    ? { evidence: physical.evidence.filter((e) => e.strength !== "weak"), unavailable: [...physical.unavailable], checkedAt: physical.checkedAt }
    : null;
  if (!sensorApplicable) unchecked.push("sensor-not-applicable");
  else if (sensor && sensor.unavailable.length > 0) unchecked.push("sensor-unavailable");
  const sensorSupports = Boolean(sensor && hasSensorSupport(sensor.evidence));
  if (sensorSupports && placeLevel !== "conflict" && placeLevel !== "none" && basis !== "text") {
    placeLevel = "sensor";
  }

  // ── 시각 ─────────────────────────────────────────
  const publishedAt = item.times?.publishedAt ?? (item.source === "ukmto" ? null : finite(item.at) ? item.at : null);
  let timeBasis: GeoTimeBasis = "none";
  let occurredAt: number | null = null;
  if (item.source === "ukmto" && finite(item.times?.occurredAt)) {
    timeBasis = "source-occurred";
    occurredAt = item.times!.occurredAt!;
  } else if (item.source === "case" && caseIncident) {
    const at = caseIncident.occurredAt ? Date.parse(caseIncident.occurredAt) : Number.NaN;
    if (Number.isFinite(at)) {
      if (caseIncident.occurredAtSource === "body") timeBasis = "body";
      else if (caseIncident.occurredAtSource === "editor") timeBasis = "editor";
      else timeBasis = "published";
      occurredAt = timeBasis === "published" ? null : at;
    }
  } else if (finite(publishedAt)) {
    timeBasis = "published";
  }

  const bodyText = texts.join("\n");
  const bodyDate = findBodyDate(bodyText, publishedAt);
  const bodyCue = findTimeCue(bodyText);
  const bodyGapHours =
    bodyDate && finite(publishedAt)
      ? Math.round((publishedAt - Date.parse(`${bodyDate}T23:59:59Z`)) / 3_600_000)
      : null;
  // 본문 날짜가 발표 당일이거나 이틀 안쪽으로 앞서면 사건 날짜로 본다. 발표보다 뒤 날짜는 예정일이라 쓰지 않는다
  if (timeBasis === "published" && bodyDate && bodyGapHours != null && bodyGapHours >= -24 && bodyGapHours <= GEO_BODY_GAP_HOURS) {
    timeBasis = "body";
    occurredAt = null; // 날짜만 안다
  }

  let timeLevel: GeoTimeLevel;
  if (timeBasis === "none") timeLevel = "none";
  else if (bodyGapHours != null && bodyGapHours > GEO_BODY_GAP_HOURS) timeLevel = "conflict";
  else if (sensorSupports && sensor!.evidence.some((e) => e.timeDeltaMinutes != null)) timeLevel = "sensor";
  else if (timeBasis === "source-occurred") timeLevel = "source";
  else if (timeBasis === "body") timeLevel = "body";
  else if (timeBasis === "editor") timeLevel = "editor";
  else timeLevel = "published";
  if (timeLevel === "published") unchecked.push("occurred-unknown");

  // ── 사진·영상 ─────────────────────────────────────
  const ev = item.liveua;
  const photos = ev ? (ev.imageUrls?.length ?? (ev.imageUrl ? 1 : 0)) : 0;
  const videos = ev?.videoUrl ? 1 : 0;
  if (photos + videos > 0) unchecked.push("media-manual");

  return {
    place: {
      level: placeLevel,
      basis,
      lat: hasCoord ? item.lat : null,
      lng: hasCoord ? item.lng : null,
      nearest,
      mentionCount: mentions.length,
      resolvedLabel,
    },
    time: { level: timeLevel, basis: timeBasis, occurredAt, publishedAt: finite(publishedAt) ? publishedAt : null, bodyDate, bodyCue, bodyGapHours },
    sensor,
    media: { photos, videos },
    unchecked,
  };
}
