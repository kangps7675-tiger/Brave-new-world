/**
 * 지구본 위 속보 점 하나를 눌렀을 때 — 그 자리에 겹쳐 있는 같은 지역 속보 묶음.
 *
 * 사용자 지시(2026-12-27):
 *  · 「지구본 위에 점이 뜰 수 있게 하고 뉴스 클릭할 수 있게」
 *  · 「뉴스가 여러개 뜨면 여러개 사이드바 창이 떠서 열릴 수 있게」 → 점 하나에 여러 속보가 겹치면
 *    오른쪽 사이드바 목록으로 전부 보여 주고 각각 열 수 있게 한다.
 *  · 「눌렀다고 애먼데 확대되지 않게」 → 클릭은 카메라를 움직이지 않는다(호출측에서 flyTo 안 함).
 *
 * 거리·기간 기준은 이미 있던 `nearbyItems`(250km · 7일 · 최대 5건 + 누른 항목)를 그대로 쓴다.
 * 새 API·LLM·지역 하드코딩 0건(전 세계 공통).
 */

import { nearbyItems, type NeonSource } from "@/lib/flashNeon";
import { flashVerdictLabel, type FlashVerdict } from "@/lib/news/flashVerdict";

export const NEWS_SPOT_CLUSTER_KM = 250;
export const NEWS_SPOT_WINDOW_MS = 7 * 24 * 3_600_000;
/** 묶음 목록에 넣는 최대 건수 — 누른 항목 1 + 같은 지역 최근 5건 */
export const NEWS_SPOT_MAX = 6;

export type NewsSpotSource = NeonSource & {
  title: string;
  place?: string;
  sourceLabel?: string;
  url?: string;
  flashVerdict?: FlashVerdict;
  flameVerdict?: FlashVerdict;
  trustTier?: number;
  outletVetted?: boolean;
  flashIndependentCount?: number;
};

/** 누른 속보 + 같은 지역(250km·7일) 최근 속보 — 최신순. 겹친 점 1개만 새지 않게 id 중복을 뺀다 */
export function newsSpotCluster<T extends NeonSource>(anchor: T, all: readonly T[], now: number): T[] {
  const seen = new Set<string>([anchor.id]);
  const out: T[] = [anchor];
  for (const near of nearbyItems(anchor, all, now)) {
    if (seen.has(near.id)) continue;
    seen.add(near.id);
    out.push(near);
  }
  return out.sort((a, b) => b.at - a.at).slice(0, NEWS_SPOT_MAX);
}

export type NewsSpotItem = {
  id: string;
  /** 유형 머리말 — 전장 사건 출처 목록에서만(「드론 피격」·「공습·포격」·「교전」). 없으면 null */
  heading?: string | null;
  title: string;
  at: number;
  place: string;
  source: string;
  /** 실제 판정 필드가 있을 때만 — 없으면 null(지어내지 않는다) */
  verdict: string | null;
  verdictKey: FlashVerdict | null;
  /** 독립 매체 수가 실제로 들어 있을 때만 */
  independentCount: number | null;
  /** 편집 데스크 확인 매체 표시 (실제 필드가 true일 때만) */
  vetted: boolean;
  tier: number | null;
  url: string | null;
  hasCoords: boolean;
};

/** StackItem 모양의 실제 속보 → 사이드바 한 줄. 있는 필드만 그대로 옮긴다 */
export function toNewsSpotItem(item: NewsSpotSource, en: boolean): NewsSpotItem {
  const verdictKey = item.flashVerdict ?? item.flameVerdict ?? null;
  const coordsOk =
    Number.isFinite(item.lat) && Number.isFinite(item.lng) && !(item.lat === 0 && item.lng === 0);
  return {
    id: item.id,
    title: item.title || (en ? "(untitled)" : "(제목 없음)"),
    at: item.at,
    place: item.place ?? "",
    source: item.sourceLabel ?? "",
    verdict: verdictKey ? flashVerdictLabel(verdictKey, en ? "en" : "ko") : null,
    verdictKey,
    independentCount:
      typeof item.flashIndependentCount === "number" && Number.isFinite(item.flashIndependentCount)
        ? item.flashIndependentCount
        : null,
    vetted: item.outletVetted === true,
    tier: typeof item.trustTier === "number" && Number.isFinite(item.trustTier) ? item.trustTier : null,
    url: item.url ?? null,
    hasCoords: coordsOk,
  };
}

const STREAM_KIND_HEADING: Record<"war" | "tension" | "diplomatic" | "market", { ko: string; en: string }> = {
  war: { ko: "전쟁·전선", en: "War / front" },
  tension: { ko: "긴장", en: "Tension" },
  diplomatic: { ko: "외교", en: "Diplomatic" },
  market: { ko: "시장·무역", en: "Markets / trade" },
};

/**
 * 지구본 속보 점(news-stream-neon)의 원형 숫자 배지 → 관점 N개 목록.
 * 배지 숫자(perspectives.length)와 목록 길이가 정확히 같다.
 * 관점에는 시각 필드가 없어 마커의 ageMinutes(대표 기사 경과 분)로만 시각을 계산한다(지어내지 않음).
 */
export function newsStreamPerspectiveItems(
  marker: {
    kind: "war" | "tension" | "diplomatic" | "market";
    ageMinutes?: number;
    perspectives?: Array<{ title: string; link: string; source: string; trustTier: number }>;
  },
  en: boolean,
  now: number = Date.now(),
): NewsSpotItem[] {
  const heading = STREAM_KIND_HEADING[marker.kind] ?? STREAM_KIND_HEADING.tension;
  const at = now - Math.max(0, marker.ageMinutes ?? 0) * 60_000;
  return (marker.perspectives ?? []).map((p, i) => ({
    id: `${marker.kind}:${i}:${p.link}`,
    heading: en ? heading.en : heading.ko,
    title: p.title || (en ? "(untitled)" : "(제목 없음)"),
    at,
    place: "",
    source: p.source,
    verdict: null,
    verdictKey: null,
    independentCount: null,
    vetted: false,
    tier: Number.isFinite(p.trustTier) ? p.trustTier : null,
    url: p.link || null,
    hasCoords: true,
  }));
}
