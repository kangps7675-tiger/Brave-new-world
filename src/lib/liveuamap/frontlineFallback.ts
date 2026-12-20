/**
 * 전선 속보 대체 피드 — Liveuamap 유료 API가 응답하지 않을 때, 이미 수집 중인
 * 자료에서 좌표가 확인되는 것만 골라 같은 모양(`LiveuamapEvent`)으로 만든다.
 *
 * 두 출처:
 *  - 텔레그램 공개 채널 경보 (우크라이나 공군·총참모부, 중동 채널, OSINT)
 *  - mapa.ua 야간 공습 집계 (우크라이나 전역, 피격 지점 좌표는 주지 않음)
 *
 * 원칙:
 *  - 좌표는 글에 적힌 지명을 사전에서 찾아 붙인다. 못 찾으면 목록에 올리지 않는다.
 *  - 지명이 나라 이름으로만 걸리면(대만·북한 등) 지도에 점을 찍지 않는다.
 *  - 출처는 원문 그대로 남긴다(`origin`, `viaSource`, `sourceUrl`). Liveuamap으로 적지 않는다.
 *  - 없는 수치는 만들지 않는다. mapa.ua가 주지 않은 피해·사상자 값은 비운다.
 */

import type { DroneNight } from "@/lib/droneAttacks";
import type { LiveuamapEvent, LiveuamapEventOrigin, LiveuamapRegionId } from "@/lib/liveuamap/types";
import { frontlineTitle, classifyFrontlineText } from "@/lib/liveuamap/frontlineText";
import {
  countPlaceLabels,
  eastAsiaRegionForLabel,
  resolveImpactPlace,
  resolveTelegramPlace,
  type TelegramPlaceHit,
} from "@/lib/telegramPlaceMatch";
import type { TelegramAlert } from "@/lib/telegramAlerts";
import type { NewsTheater } from "@/lib/news/types";
import { telegramChannelAffiliation } from "@/data/telegramChannels";

/** 목록에 올리는 텔레그램 건수 상한 — 전선 소식이 채널마다 겹친다 */
export const FRONTLINE_TELEGRAM_MAX = 24;
/** 같은 지명에 몰리는 것을 막는 상한 */
export const FRONTLINE_PER_PLACE_MAX = 3;
/** "다가오는 중" 경보는 시간당 수십 건이라 따로 상한을 둔다 — 타격 속보를 밀어내지 않게 */
export const FRONTLINE_ALERT_MAX = 8;
/** 한 글이 여러 도시를 늘어놓은 정리글이면 한 점에 꿰지 않는다 */
export const FRONTLINE_MAX_PLACES_PER_TEXT = 2;
/** 속보함은 최근 48시간만 보여 준다(화면 쪽과 같은 창) */
export const FRONTLINE_WINDOW_MS = 48 * 60 * 60 * 1000;
/** mapa.ua 야간 집계는 최근 두 밤이면 충분하다 */
export const FRONTLINE_MAPA_MAX_NIGHTS = 2;
/** 서버 시계가 조금 앞서 있어도 미래 글로 버리지 않는다 */
const FUTURE_TOLERANCE_MS = 60 * 60 * 1000;

export type FrontlineFallbackCounts = { telegram: number; mapa: number };

const THEATER_BY_REGION: Record<LiveuamapRegionId, NewsTheater> = {
  ukraine: "russia-ukraine",
  iran: "middle-east",
  yemen: "middle-east",
  lebanon: "middle-east",
  "israel-palestine": "middle-east",
  gulf: "middle-east",
  pirates: "global",
  emirates: "middle-east",
  qatar: "middle-east",
  taiwan: "china-taiwan",
  korea: "korea",
  "nato-east": "global",
};

/** 좌표로 지역 갈래를 고른다 — 지명 사전에 갈래가 없는 곳(이스라엘·중동)을 채운다 */
export function regionIdForPoint(
  lat: number,
  lng: number,
  fallback: LiveuamapRegionId,
): LiveuamapRegionId {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return fallback;
  if (lat >= 33 && lat <= 39.5 && lng >= 124 && lng <= 130.5) return "korea";
  if (lat >= 4 && lat <= 30 && lng >= 108 && lng <= 130) return "taiwan";
  if (lat >= 29 && lat <= 41 && lng >= 121 && lng <= 133) return "taiwan";
  if (lat >= 29 && lat <= 38 && lng >= 43 && lng <= 64) return "iran";
  if (lat >= 12 && lat <= 19 && lng >= 41 && lng <= 54) return "yemen";
  if (lat >= 33.0 && lat <= 34.8 && lng >= 35.05 && lng <= 36.7) return "lebanon";
  if (lat >= 29.3 && lat <= 33.5 && lng >= 33.9 && lng <= 36.1) return "israel-palestine";
  if (lat >= 43 && lat <= 53 && lng >= 21 && lng <= 41) return "ukraine";
  return fallback;
}

function regionForPlace(hit: TelegramPlaceHit): LiveuamapRegionId {
  const eastAsia = eastAsiaRegionForLabel(hit.label);
  if (eastAsia) return eastAsia;
  if (hit.source === "ukraine") return "ukraine";
  if (hit.source === "israel") return "israel-palestine";
  return regionIdForPoint(hit.lat, hit.lng, "gulf");
}

/**
 * 글에 적힌 지명으로 좌표를 붙인다. 나라 이름만 걸리면 좌표를 주지 않는다.
 * 발사한 쪽보다 맞은 쪽을 고르는 판정은 `resolveImpactPlace`가 맡는다.
 */
export function frontlinePlaceFor(text: string, regionHint?: TelegramAlert["region"]): TelegramPlaceHit | null {
  const hit =
    resolveImpactPlace(text, regionHint) ?? resolveTelegramPlace(text, regionHint) ?? null;
  if (!hit) return null;
  if (hit.precision !== "city") return null;
  if (!Number.isFinite(hit.lat) || !Number.isFinite(hit.lng)) return null;
  // 여러 도시를 늘어놓은 글은 한 점에 꿰면 거짓이 된다
  if (countPlaceLabels(text) > FRONTLINE_MAX_PLACES_PER_TEXT) return null;
  return hit;
}

function alertKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .slice(0, 80);
}

function telegramEvent(alert: TelegramAlert, hit: TelegramPlaceHit, now: number): LiveuamapEvent | null {
  const at = Date.parse(alert.receivedAt);
  if (!Number.isFinite(at)) return null;
  const text = alert.text?.trim() ?? "";
  if (!text) return null;
  const cls = classifyFrontlineText(text);
  if (!cls) return null;

  const regionId = regionForPlace(hit);
  const title = frontlineTitle(text);
  if (!title) return null;
  const affiliation = telegramChannelAffiliation(alert.channelUsername);

  return {
    id: `tg:${alert.id}`,
    origin: "telegram",
    regionId,
    resid: 0,
    theater: THEATER_BY_REGION[regionId],
    lat: hit.lat,
    lng: hit.lng,
    // 채널 글은 한글 번역이 없어 화면이 기존 번역 파이프라인으로 채운다
    title,
    body: text,
    sourceUrl: alert.messageUrl ?? `https://t.me/${alert.channelUsername}`,
    viaSource: `@${alert.channelUsername}`,
    publishedAt: new Date(at).toISOString(),
    seenAt: new Date(now).toISOString(),
    placeLabel: hit.label,
    // "telegram"은 출처 표기, cls.kind는 타격 판정이 태그도 보게 하려는 것
    tags: ["telegram", alert.channelUsername, cls.kind, ...(affiliation ? [affiliation] : [])],
    ...(affiliation ? { affiliation } : {}),
  };
}

function nightLabel(night: DroneNight): { ko: string; en: string } | null {
  // mapa.ua 머리말이 "запущено · БпЛА · Ракети · КАБ"(발사 기준)라 종류별 발사 수로 적는다
  const parts: Array<{ ko: string; en: string }> = [];
  if (night.drones != null) parts.push({ ko: `드론 ${night.drones}대`, en: `${night.drones} drones` });
  if (night.missiles != null) parts.push({ ko: `미사일 ${night.missiles}발`, en: `${night.missiles} missiles` });
  if (night.bombs != null) parts.push({ ko: `유도폭탄 ${night.bombs}발`, en: `${night.bombs} guided bombs` });
  if (parts.length === 0) return null;
  return {
    ko: parts.map((p) => p.ko).join(" · "),
    en: parts.map((p) => p.en).join(" · "),
  };
}

/**
 * mapa.ua 야간 공습 한 건. 폭격 지점은 사이트가 주지 않으므로 좌표를 찍지 않는다
 * (좌표 없는 속보는 목록에만 오르고 지도에는 점을 찍지 않는다).
 */
export function mapaNightEvent(night: DroneNight, now: number): LiveuamapEvent | null {
  const started = Date.parse(`${night.day}T00:00:00Z`);
  if (!Number.isFinite(started)) return null;
  const label = nightLabel(night);
  if (!label) return null;

  const official =
    night.launched != null
      ? `우크라이나 공군 발표로는 이 밤에 ${night.launched}대를 쏘았고 ${night.shotDown ?? "?"}대를 격추했다. `
      : "";
  // mapa.ua의 `total_objects`는 탄 수 합계가 아니라 추적한 표적 묶음 수다(사이트 API 문서: unique groups before unit expansion).
  // 실제 응답에서 드론 619 + 미사일 32 + 유도폭탄 70인 밤의 total_objects가 520이라, 합계로 적으면 숫자가 어긋난다.
  // 그래서 합계 문구는 쓰지 않고 유형별 수치만 적는다.
  const ongoing = night.status === "active" ? "아직 끝나지 않은 공습이라 수치는 더 늘어날 수 있다. " : "";
  const titleKo = `우크라이나 야간 공습 — ${label.ko}`;
  const titleEn = `Ukraine overnight attack — ${label.en}`;
  const bodyKo =
    `${official}mapa.ua가 모은 이 밤 집계다. ${label.ko}. ` +
    ongoing +
    `사이트는 피격 지점 좌표를 주지 않아 지도에는 점을 찍지 않는다.`;
  const bodyEn =
    `${official}Aggregated by mapa.ua for this night. ${label.en}. ` +
    (night.status === "active" ? "The attack is not over, so the count may still rise. " : "") +
    `The site does not give hit coordinates, so no point is placed on the map.`;

  return {
    id: `mapa:${night.day}`,
    origin: "mapa",
    regionId: "ukraine",
    resid: 0,
    theater: "russia-ukraine",
    lat: Number.NaN,
    lng: Number.NaN,
    title: titleEn,
    titleKo,
    body: bodyEn,
    bodyKo,
    sourceUrl: "https://mapa.ua/",
    viaSource: "mapa.ua",
    publishedAt: new Date(started).toISOString(),
    seenAt: new Date(now).toISOString(),
    tags: ["mapa", "drone"],
  };
}

export type FrontlineFallbackInput = {
  alerts?: readonly TelegramAlert[];
  nights?: readonly DroneNight[];
  now?: number;
};

export type FrontlineFallbackResult = {
  events: LiveuamapEvent[];
  counts: FrontlineFallbackCounts;
};

/**
 * 텔레그램 경보와 mapa.ua 야간 집계를 전선 속보 이벤트로 만든다.
 * 최신순으로 정렬해 돌려주고, 화면에서 다시 48시간으로 자른다.
 */
export function buildFrontlineFallback({
  alerts = [],
  nights = [],
  now = Date.now(),
}: FrontlineFallbackInput): FrontlineFallbackResult {
  const cutoff = now - FRONTLINE_WINDOW_MS;
  const perPlace = new Map<string, number>();
  const seen = new Set<string>();
  const telegram: LiveuamapEvent[] = [];
  let alertsUsed = 0;

  const sorted = [...alerts].sort(
    (a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt),
  );

  for (const alert of sorted) {
    if (telegram.length >= FRONTLINE_TELEGRAM_MAX) break;
    const at = Date.parse(alert.receivedAt);
    if (!Number.isFinite(at) || at < cutoff || at > now + FUTURE_TOLERANCE_MS) continue;
    const text = alert.text?.trim() ?? "";
    if (!text) continue;
    const place = frontlinePlaceFor(text, alert.region);
    if (!place) continue;
    const key = alertKey(text);
    if (!key || seen.has(key)) continue;
    const placeCount = perPlace.get(place.label) ?? 0;
    if (placeCount >= FRONTLINE_PER_PLACE_MAX) continue;
    const event = telegramEvent(alert, place, now);
    if (!event) continue;
    // 지난 시간대 경보(다가오는 중)는 따로 상한을 둔다 — 이미 지나간 경보가 목록을 채우지 않게
    if (event.tags.includes("alert")) {
      if (alertsUsed >= FRONTLINE_ALERT_MAX) continue;
      alertsUsed += 1;
    }
    seen.add(key);
    perPlace.set(place.label, placeCount + 1);
    telegram.push(event);
  }

  const mapa = [...nights]
    .filter((n) => {
      const at = Date.parse(`${n.day}T00:00:00Z`);
      return Number.isFinite(at) && at >= cutoff - 24 * 60 * 60 * 1000 && at <= now + FUTURE_TOLERANCE_MS;
    })
    .sort((a, b) => (a.day < b.day ? 1 : -1))
    .slice(0, FRONTLINE_MAPA_MAX_NIGHTS)
    .map((n) => mapaNightEvent(n, now))
    .filter((e): e is LiveuamapEvent => e !== null);

  const events = [...telegram, ...mapa].sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
  );
  return { events, counts: { telegram: telegram.length, mapa: mapa.length } };
}

/** 목록에서 이 이벤트가 어디서 왔는지 (화면·보고용) */
export function frontlineOriginOf(event: Pick<LiveuamapEvent, "origin">): LiveuamapEventOrigin {
  return event.origin ?? "liveuamap";
}
