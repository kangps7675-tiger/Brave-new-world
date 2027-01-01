/**
 * 대시보드가 새로 들어온 카드(StackItem)를 지구본 연출 저장소로 넘기는 얇은 어댑터.
 * 좌표가 없거나 깨진 건은 버리고, 한 묶음에서 최신 6건까지만 보낸다(화면이 링으로 덮이지 않게).
 */

import { bannerSeverity } from "@/lib/bannerSeverity";
import { emitGlobeFx, isValidFxPoint } from "@/lib/globeFx/bus";
import type { FxEvent, FxVerdict } from "@/lib/globeFx/model";
import type { StackItem } from "@/lib/incidentStack/build";

export const GLOBE_FX_MAX_PER_BATCH = 6;

/** 제목 심각도(0~4)를 연출 세기(1~3)로 옮긴다. 경보급(3 이상)만 3 */
export function fxSeverityOf(banner: number): 1 | 2 | 3 {
  return banner >= 3 ? 3 : banner === 2 ? 2 : 1;
}

export function fxVerdictOf(item: Pick<StackItem, "flameVerdict">): FxVerdict {
  const v = item.flameVerdict;
  return v === "confirmed" || v === "likely" || v === "solo" || v === "nodata" ? v : null;
}

export function fxEventFromItem(item: StackItem, now: number): FxEvent | null {
  if (!isValidFxPoint(item.lat, item.lng)) return null;
  return {
    id: item.id,
    lat: item.lat,
    lng: item.lng,
    at: now,
    sev: fxSeverityOf(bannerSeverity({ title: item.titleEn ?? item.title })),
    verdict: fxVerdictOf(item),
  };
}

/** 새로 들어온 카드를 최신순으로 골라 보낸다. 실제로 받아들인 건수를 돌려준다 */
export function emitGlobeFxArrivals(items: readonly StackItem[], now: number = Date.now()): number {
  let sent = 0;
  const newest = [...items].sort((a, b) => b.at - a.at).slice(0, GLOBE_FX_MAX_PER_BATCH);
  for (const item of newest) {
    const event = fxEventFromItem(item, now);
    if (event && emitGlobeFx(event, now)) sent += 1;
  }
  return sent;
}
