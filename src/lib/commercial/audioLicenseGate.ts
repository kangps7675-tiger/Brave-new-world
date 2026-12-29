/**
 * Freesound CC BY-NC 음원 — 상업 티어 재생·노출 차단 (노란불 2).
 *
 * `src/data/audioManifest.ts` 의 Freesound 음원 중 라이선스가 **CC BY-NC**(비상업)인
 * 5개는 유료 티어에서 재생하면 안 된다. CC NonCommercial 은 "commercial advantage or
 * monetary compensation" 목적의 이용을 금지하므로, 요금제 화면에서 그대로 흘러나가면
 * 약관 위반이다.
 *
 * ── 막는 곳 ─────────────────────────────────────────────────────────
 *  1) `src/app/api/sound-stream/route.ts` — 상업 티어(허가 스위치 없음)에서 이 5개 eventId 는
 *     업스트림을 부르지 않고 403 `license_required`. 자유 검색(query) 결과에서도
 *     CC BY-NC 라이선스 음원은 걸러낸다(`src/lib/freesound.ts`).
 *  2) `src/hooks/useSoundStream.ts` — 클라이언트에서도 요청 자체를 하지 않는다(무음).
 *  3) `src/components/MethodologySourcesPanel.tsx` — 출처 목록에서 CC BY-NC 항목을 뺀다
 *     (유료 화면에 쓰지 않는 음원을 노출하지 않는다).
 *
 * 무료 티어에서는 지금처럼 그대로 재생된다.
 *
 * ── 허가 스위치 ─────────────────────────────────────────────────────
 *  해당 음원의 상업 라이선스를 따로 받거나(또는 CC0/CC BY 로 교체하면 목록에서 빼고)
 *  `FREESOUND_NC_COMMERCIAL_LICENSE_OK=true` 를 둔 경우에만 유료 티어에서도 허용한다.
 *
 * @see docs/commercial-licensing.md — "노란불 4종"
 */

import { AUDIO_MANIFEST, type AudioEventId } from "@/data/audioManifest";
import { currentProductTier } from "@/lib/licensing/layerPrefGate";

export type NonCommercialAudioEntry = {
  eventId: AudioEventId;
  freesoundId: number;
  author: string;
  license: "CC BY-NC 4.0";
};

/**
 * CC BY-NC 음원 5개 — `src/lib/audioAttribution.ts` 의 `FREESOUND_ATTRIBUTIONS` 중
 * `license: "CC-BY-NC"` 항목과 1:1 이다(`audioLicenseGate.test.ts` 가 대조한다).
 */
export const NON_COMMERCIAL_AUDIO_EVENTS: readonly NonCommercialAudioEntry[] = [
  { eventId: "frontline-bombing", freesoundId: 161806, author: "Timbre", license: "CC BY-NC 4.0" },
  { eventId: "firms-exercise", freesoundId: 612277, author: "Robinhood76", license: "CC BY-NC 4.0" },
  { eventId: "shipping-lane-sea", freesoundId: 693576, author: "Philip_Goddard", license: "CC BY-NC 4.0" },
  { eventId: "oil-gas-plant", freesoundId: 58823, author: "ERH", license: "CC BY-NC 4.0" },
  { eventId: "coal-mining", freesoundId: 410422, author: "jb_stems", license: "CC BY-NC 4.0" },
] as const;

export const NON_COMMERCIAL_AUDIO_EVENT_IDS: readonly AudioEventId[] =
  NON_COMMERCIAL_AUDIO_EVENTS.map((e) => e.eventId);

const NON_COMMERCIAL_AUDIO_SET: ReadonlySet<string> = new Set<string>(
  NON_COMMERCIAL_AUDIO_EVENT_IDS,
);

/** 상업 라이선스 허가 스위치 — 라이선스를 받거나 음원을 교체하기 전에는 꺼짐 */
export const FREESOUND_NC_LICENSE_ENV = "FREESOUND_NC_COMMERCIAL_LICENSE_OK" as const;

/** 상업 이용 허가 스위치가 켜져 있는가 (서버 env · NEXT_PUBLIC_ 쌍) */
export function isNonCommercialAudioLicenseOk(
  env?: Record<string, string | undefined>,
): boolean {
  if (env) {
    return (
      env[FREESOUND_NC_LICENSE_ENV] === "true" ||
      env[`NEXT_PUBLIC_${FREESOUND_NC_LICENSE_ENV}`] === "true"
    );
  }
  // 클라이언트 번들에서는 NEXT_PUBLIC_ 만 빌드 시점에 박힌다 — 리터럴로 읽어야 치환된다.
  return (
    process.env.FREESOUND_NC_COMMERCIAL_LICENSE_OK === "true" ||
    process.env.NEXT_PUBLIC_FREESOUND_NC_COMMERCIAL_LICENSE_OK === "true"
  );
}

/** 이 eventId 가 CC BY-NC 음원인가 */
export function isNonCommercialAudioEvent(eventId: string): boolean {
  return NON_COMMERCIAL_AUDIO_SET.has(eventId);
}

/**
 * CC BY-NC 음원을 지금 상업 티어에서 재생·노출해도 되는가.
 * 무료 티어면 true, 유료 티어면 허가 스위치가 있어야만 true.
 * env 를 주면 그 값으로 판정한다(테스트용 · 서버).
 */
export function isCommercialAudioLicenseAllowed(
  env?: Record<string, string | undefined>,
): boolean {
  if (env) {
    if (isNonCommercialAudioLicenseOk(env)) return true;
    const paid =
      env.COMMERCIAL_TIER_ENABLED === "true" || env.NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED === "true";
    return !paid;
  }
  if (isNonCommercialAudioLicenseOk()) return true;
  return currentProductTier() !== "paid";
}

/** 이 eventId 를 지금 재생해도 되는가 (CC BY-NC + 유료 티어 + 허가 없음 → false) */
export function isCommercialAudioAllowed(
  eventId: string,
  env?: Record<string, string | undefined>,
): boolean {
  if (!isNonCommercialAudioEvent(eventId)) return true;
  return isCommercialAudioLicenseAllowed(env);
}

/** Freesound 라이선스 문자열이 CC BY-NC(비상업)인가 — 검색 결과 필터용 */
export function isNonCommercialFreesoundLicense(license: string | null | undefined): boolean {
  const s = String(license ?? "").toLowerCase();
  if (!s) return false;
  return s.includes("/by-nc") || s.includes("by-nc") || s.includes("noncommercial");
}

/** 매니페스트에 실제로 이 5개 eventId 가 모두 있는지 (테스트·문서 대조용) */
export function missingNonCommercialAudioEventIds(): string[] {
  return NON_COMMERCIAL_AUDIO_EVENT_IDS.filter((id) => !(id in AUDIO_MANIFEST));
}
