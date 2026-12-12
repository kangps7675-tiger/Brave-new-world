/**
 * 텔레그램 공유 피드가 얼마나 오래됐는지 재는 자리.
 *
 * 앱은 세 갈래에서 경보를 읽는다 — D1(Cloudflare 배포), 크론 워커 HTTP(Vercel 등),
 * 그리고 이 인스턴스에 남은 저장소. 앞 갈래가 오래된 사본을 들고 있으면
 * 뒤 갈래로 넘어가야 한다. 2026-12-12에 배포본이 일주일 전 사본을 계속 내보내
 * 지도 점과 전선 속보가 함께 비어 있었다.
 */

import type { TelegramAlert } from "@/lib/telegramAlerts";

/** 공유 피드가 이만큼 묵으면 오래된 사본으로 본다 — 경보는 분 단위로 쌓인다 */
export const TELEGRAM_SHARED_MAX_AGE_MS = 6 * 60 * 60 * 1000;

/** 가장 최근 경보 시각(ms). 하나도 없으면 null */
export function newestAlertAt(alerts: readonly Pick<TelegramAlert, "receivedAt">[]): number | null {
  let newest: number | null = null;
  for (const a of alerts) {
    const t = Date.parse(a.receivedAt);
    if (!Number.isFinite(t)) continue;
    if (newest == null || t > newest) newest = t;
  }
  return newest;
}

/** 이 사본을 그대로 내보내면 안 되는가 — 비었거나, 너무 묵었거나, 시각을 못 읽을 때 */
export function isTelegramSnapshotStale(
  alerts: readonly Pick<TelegramAlert, "receivedAt">[],
  now: number = Date.now(),
): boolean {
  if (alerts.length === 0) return true;
  const newest = newestAlertAt(alerts);
  if (newest == null) return true;
  return now - newest > TELEGRAM_SHARED_MAX_AGE_MS;
}
