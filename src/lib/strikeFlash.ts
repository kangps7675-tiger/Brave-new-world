import { solarElevationDeg, subsolarPoint } from "@/lib/solarTerminator";
import type { FlashVerdict } from "@/lib/news/flashVerdict";

/**
 * 밤 쪽에서 확인된 공습이 떴을 때 그 자리에 1.8초 남짓 번지는 불빛.
 * 폭발이 밤하늘을 순간 밝히는 모습을 은은하게 흉내 낸다. 소리는 없고, 깜빡이지 않고 사그라든다.
 */
export const STRIKE_FLASH_MS = 1800;
/** 방금 올라온 속보만 번쩍인다. 페이지를 열 때 쌓여 있던 불꽃이 한꺼번에 터지지 않게 한다 */
export const STRIKE_FLASH_FRESH_MS = 15 * 60_000;
/** 태양 고도가 이보다 낮은 곳을 밤으로 본다(시민 박명이 끝난 뒤) */
export const STRIKE_FLASH_NIGHT_ELEVATION_DEG = -6;
/** 한 번에 동시에 번지는 수 */
export const STRIKE_FLASH_MAX_ACTIVE = 3;

export type StrikeFlashCandidate = {
  id: string;
  lat: number;
  lng: number;
  publishedAt: string;
  verdict?: FlashVerdict;
};

export function isNightAt(lat: number, lng: number, atMs: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return solarElevationDeg(lat, lng, subsolarPoint(atMs)) < STRIKE_FLASH_NIGHT_ELEVATION_DEG;
}

/**
 * 지금 번쩍일 불꽃을 고른다. 확인(confirmed) 판정이고, 15분 안에 올라왔고,
 * 그 자리가 밤이고, 아직 번쩍인 적 없는 것만. 이미 번쩍인 id는 `done`에 더해 둔다.
 */
export function pickStrikeFlashes<T extends StrikeFlashCandidate>(
  flames: readonly T[],
  nowMs: number,
  done: Set<string>,
  room: number = STRIKE_FLASH_MAX_ACTIVE,
): T[] {
  const out: T[] = [];
  for (const f of flames) {
    if (out.length >= room) break;
    if (done.has(f.id)) continue;
    if (f.verdict !== "confirmed") continue;
    const at = Date.parse(f.publishedAt);
    if (!Number.isFinite(at) || nowMs - at > STRIKE_FLASH_FRESH_MS || at > nowMs + 60_000) continue;
    if (!isNightAt(f.lat, f.lng, nowMs)) continue;
    done.add(f.id);
    out.push(f);
  }
  return out;
}

/** 경과 시간 → 밝기(0~1). 0.2초 안에 올라가고 나머지는 부드럽게 꺼진다 */
export function strikeFlashAlpha(ageMs: number): number {
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs >= STRIKE_FLASH_MS) return 0;
  const rise = 200;
  if (ageMs < rise) return ageMs / rise;
  const t = (ageMs - rise) / (STRIKE_FLASH_MS - rise);
  return (1 - t) * (1 - t);
}

/** 경과 시간 → 번지는 반지름(px). 처음엔 빠르게, 끝에는 천천히 퍼진다 */
export function strikeFlashRadiusPx(ageMs: number): number {
  const t = Math.min(1, Math.max(0, ageMs / STRIKE_FLASH_MS));
  return 10 + 34 * (1 - (1 - t) * (1 - t));
}
