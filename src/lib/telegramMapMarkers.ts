/**
 * 텔레그램 속보 → 지명 매칭 시 흰 네온 점 (지도 태그).
 * 공개 페이로드는 전문 없이 placeLabel/좌표만 올 수 있음.
 *
 * 2026-12-29 상-8 — 수집된 모든 글(종합 뉴스 채널의 정치·사회 기사 포함)이 지명만 걸리면
 * 흰 점이 되던 것을 막는다:
 *  - 내용이 실제 공격·경보·군사 사건일 때만 점으로 승격 (telegramSeverity 등급 ≥ 3 + 사건어, 또는 공습·미사일 경보)
 *  - 나라 중심 좌표(precision === "country")는 쓰지 않는다 — 도시·시설·해역만
 *  - 채널당 점 수 상한으로 한 채널이 지도를 덮지 않게
 */

import type { TelegramAlert } from "@/lib/telegramAlerts";
import { resolveTelegramPlace } from "@/lib/telegramPlaceMatch";
import { severityTierFromText } from "../../workers/cron-ingest/src/telegramSeverity";

export type TelegramMapDot = {
  markerId: string;
  displayKind: "telegram-neon";
  id: string;
  lat: number;
  lng: number;
  label: string;
  title: string;
  accent: "white";
  intensity: number;
  evidenceTier: "unverified";
};

const MAX_TELEGRAM_DOTS = 36;
/** 채널당 상한 — 뉴스 채널 하나가 여러 건을 연달아 올려도 지도가 그 채널 점으로 덮이지 않게 */
const MAX_DOTS_PER_CHANNEL = 3;
/**
 * 지도 점 최소 심각도. `telegramSeverity.ts`의 등급은 1(평시·순찰)/3(타격·교전급)/5(대규모·확전급)뿐이다.
 * 1은 일반 뉴스·평시 경보이므로 3 이상(미사일·공습·드론 공격·폭발·포격·사상자 등)만 승격한다.
 */
const MIN_TELEGRAM_DOT_SEVERITY = 3;

/**
 * tier5의 'nuclear'·'occupation' 같은 주제어 하나만으로는 사건이 아니다.
 * 등급 ≥ 3이어도 공격·타격·교전을 가리키는 사건어가 함께 있어야 통과시킨다.
 */
const EVENT_CUE_RE =
  /\b(?:attacks?|attacked|strikes?|struck|explosions?|blasts?|missiles?|drones?|uavs?|airstrikes?|air\s+strikes?|shelling|intercept(?:ed|s)?|downed|wounded|killed|dead|casualt\w*|fired?|firing|launch(?:es|ed)?|invasion|invaded|evacuat\w*|sirens?|air\s+raid|air-raid)\b|공격|미사일|드론|공습|폭발|포격|타격|격추|요격|사상|부상|사망|발사|대피|침공|경보|사이렌/i;

/** 공습·미사일 경보 — 등급표에 없는 낱말이지만 지도에 띄울 경보성 글이다 */
const ALERT_CUE_RE =
  /\b(?:air\s+raid|air-raid|air\s+alert|missile\s+alert|missile\s+warning|take\s+cover|seek\s+shelter|sirens?\s+(?:wail|sound|blare))\b|공습\s*경보|대피\s*(?:명령|령|권고)|사이렌/i;

/** 노동·금융 문맥의 'strike'는 telegramSeverity의 tier3 낱말('strike')에 걸리면 안 된다 */
function stripCivilStrike(text: string): string {
  return text.replace(
    /\b(?:workers?|union|trade\s+union|labou?r|general|hunger|climate|teachers?|nurses?|doctors?|students?|staff|pilots?|train|metro|truckers?|farmers?|actors?|writers?|on)\s+strikes?\b|\bstrikes?\s+(?:a\s+deal|deal|back|down|out|price|prices|notice|action|vote|ballot|over)\b/gi,
    " ",
  );
}

type DotPlace = { label: string; lat: number; lng: number };

/**
 * 지도 점 자리 — 도시·시설·해역 정밀도만 허용한다.
 * 구 페이로드(placePrecision 없음)는 라벨을 지명 사전에 다시 물어 판정하고, 모르면 국가로 본다(제외).
 */
function resolveDotPlace(alert: TelegramAlert): DotPlace | null {
  const textHit = alert.text?.trim() ? resolveTelegramPlace(alert.text, alert.region) : null;
  const hasPrecomputed =
    Boolean(alert.placeLabel) &&
    typeof alert.placeLat === "number" &&
    typeof alert.placeLng === "number";

  if (hasPrecomputed) {
    const label = alert.placeLabel as string;
    let precision: "city" | "country" | null = alert.placePrecision ?? null;
    if (!precision) {
      const probe = resolveTelegramPlace(label, alert.region);
      precision = probe && probe.label === label ? probe.precision : "country";
    }
    if (precision === "city") {
      return { label, lat: alert.placeLat as number, lng: alert.placeLng as number };
    }
    // 나라 중심 좌표는 버린다 — 같은 글에서 도시가 따로 잡히면 그 도시만 쓴다
    if (textHit && textHit.precision === "city") {
      return { label: textHit.label, lat: textHit.lat, lng: textHit.lng };
    }
    return null;
  }

  if (textHit && textHit.precision === "city") {
    return { label: textHit.label, lat: textHit.lat, lng: textHit.lng };
  }
  return null;
}

export function buildTelegramMapDots(alerts: TelegramAlert[]): TelegramMapDot[] {
  const out: TelegramMapDot[] = [];
  const seenPlace = new Set<string>();
  const perChannel = new Map<string, number>();

  for (const alert of alerts) {
    if (out.length >= MAX_TELEGRAM_DOTS) break;

    const text = (alert.text ?? "").trim();
    // 내용이 없으면 사건성 판단 불가 — 지명만으로 점을 찍지 않는다 (fail-closed)
    if (!text) continue;

    const cleaned = stripCivilStrike(text);
    const severity = severityTierFromText(cleaned);
    const attackWorthy = severity >= MIN_TELEGRAM_DOT_SEVERITY && EVENT_CUE_RE.test(cleaned);
    if (!attackWorthy && !ALERT_CUE_RE.test(cleaned)) continue;

    const place = resolveDotPlace(alert);
    if (!place) continue;

    const channel = (alert.channelUsername || "").toLowerCase();
    const usedInChannel = perChannel.get(channel) ?? 0;
    if (usedInChannel >= MAX_DOTS_PER_CHANNEL) continue;

    const key = place.label.toLowerCase();
    if (seenPlace.has(key)) continue;
    seenPlace.add(key);
    perChannel.set(channel, usedInChannel + 1);

    out.push({
      markerId: `tg-neon-${alert.id}`,
      displayKind: "telegram-neon",
      id: alert.id,
      lat: place.lat,
      lng: place.lng,
      label: place.label,
      title: `@${alert.channelUsername} · ${place.label}`,
      accent: "white" as const,
      intensity: 0.85,
      evidenceTier: "unverified",
    });
  }

  return out;
}
