/**
 * 전선 속보 대체 피드의 재료를 서버에서 모은다.
 *
 *  - 텔레그램: 크론 워커의 공개 `/telegram` 이 D1에 쌓인 경보를 그대로 준다.
 *    워커가 안 되면 이 인스턴스가 들고 있는 텔레그램 저장소로 물러난다.
 *  - mapa.ua: 우크라이나 야간 공습 집계(공식 발표가 있는 밤만 발사·격추 수치가 있다).
 *
 * 응답이 15초마다 폴링되는 자리라 결과를 짧게 재사용한다(텔레그램 60초, mapa 10분).
 * 실패는 던지지 않고 빈 배열로 돌려준다 — 화면은 "못 받음"으로 비운다.
 */

import { getCached, setCached } from "@/lib/apiCache";
import { MAPA_ATTACKS_URL, parseMapaAttacks, type DroneNight } from "@/lib/droneAttacks";
import { getTelegramAlertStore } from "@/lib/telegramAlertStore";
import type { TelegramAlert } from "@/lib/telegramAlerts";

const DEFAULT_INGEST_URL = "https://conflict-view-ingest.kangps7675.workers.dev";
const TELEGRAM_TTL_MS = 60_000;
const MAPA_TTL_MS = 10 * 60_000;
const FETCH_TIMEOUT_MS = 12_000;
const UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";

function ingestBase(): string {
  return (process.env.TELEGRAM_INGEST_URL || DEFAULT_INGEST_URL).trim().replace(/\/$/, "");
}

/**
 * 워커에서 최신 경보를 읽는다.
 * 같은 주소에 CDN 캐시가 붙어 하루 전 사본을 주는 일이 있어 매번 다른 질의를 붙인다
 * (`/telegram` 핸들러는 limit 말고는 인자를 보지 않는다).
 */
export async function loadTelegramFrontlineAlerts(limit = 400): Promise<TelegramAlert[]> {
  const cached = getCached<TelegramAlert[]>("liveuamap:frontline-telegram");
  if (cached) return cached;

  const base = ingestBase();
  if (base) {
    try {
      const stamp = Math.floor(Date.now() / TELEGRAM_TTL_MS);
      const res = await fetch(`${base}/telegram?limit=${limit}&v=${stamp}`, {
        headers: { Accept: "application/json", "User-Agent": UA },
        cache: "no-store",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (res.ok) {
        const payload = (await res.json()) as { alerts?: TelegramAlert[] };
        const alerts = Array.isArray(payload.alerts) ? payload.alerts : [];
        if (alerts.length > 0) {
          setCached("liveuamap:frontline-telegram", alerts, TELEGRAM_TTL_MS);
          return alerts;
        }
      }
    } catch {
      // 워커가 느리거나 막혔다 — 아래 로컬 저장소로 물러난다
    }
  }

  const local = getTelegramAlertStore().alerts;
  return local.length > 0 ? local : [];
}

/** mapa.ua 야간 공습 집계. 실패하면 빈 배열(화면은 "못 받음") */
export async function loadMapaNights(): Promise<DroneNight[]> {
  const cached = getCached<DroneNight[]>("liveuamap:frontline-mapa");
  if (cached) return cached;
  try {
    const res = await fetch(MAPA_ATTACKS_URL, {
      headers: { Accept: "application/json", "User-Agent": UA },
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return [];
    const nights = parseMapaAttacks(await res.json());
    if (nights.length > 0) setCached("liveuamap:frontline-mapa", nights, MAPA_TTL_MS);
    return nights;
  } catch {
    return [];
  }
}

/** 테스트·진단용 */
export function __resetFrontlineSourceCacheForTests(): void {
  // apiCache는 TTL이 지나면 스스로 버린다. 테스트에서는 새 프로세스로 돌므로 따로 비우지 않는다.
}
