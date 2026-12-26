/**
 * 전선 수렴 Flash → 수렴 경보 채점 서버 보고.
 *
 * `emitTheaterConvergenceFlashes` 가 실제로 울린 Flash(쿨다운을 통과한 것)에서
 * 화약고 id·울린 시각·축 라벨만 뽑아 `POST /api/convergence-accuracy` 로 보낸다.
 * 좌표·범위는 서버가 화약고 정의에서 다시 채우므로 여기서 보내지 않는다.
 *
 * best-effort — 보고가 실패해도 Flash 알림 자체를 막지 않는다(예외를 던지지 않는다).
 * 추가 유료 호출은 없다(우리 서버 라우트 하나).
 */

import type { FlashAlert } from "@/lib/flashAlert";

export type ConvergenceAlertReportBody = {
  flashpointId: string;
  /** epoch ms — Flash 가 울린 시각 */
  triggeredAt: number;
  tier: "elevated" | "critical";
  axisCount: number;
  axes: string[];
};

/** FlashAlert → 발화 보고. 수렴 경보가 아니면 null */
export function convergenceAlertReportFromFlash(
  alert: Pick<FlashAlert, "theaterConvergence" | "at">,
  fallbackNow: number,
): ConvergenceAlertReportBody | null {
  const info = alert.theaterConvergence;
  if (!info || typeof info.flashpointId !== "string" || !info.flashpointId.trim()) return null;
  const at = typeof alert.at === "number" && Number.isFinite(alert.at) ? alert.at : fallbackNow;
  const labels = Array.isArray(info.axisLabelsKo) ? info.axisLabelsKo : [];
  const axisCount =
    typeof info.axisCount === "number" && Number.isFinite(info.axisCount) ? info.axisCount : labels.length;
  if (axisCount < 3) return null;
  const axes = labels.filter((v): v is string => typeof v === "string" && v.trim().length > 0).slice(0, 8);
  return {
    flashpointId: info.flashpointId.trim(),
    triggeredAt: at,
    tier: info.tier === "critical" ? "critical" : "elevated",
    axisCount,
    axes,
  };
}

export function convergenceAlertReportsFromFlashes(
  fired: readonly FlashAlert[],
  fallbackNow: number = Date.now(),
): ConvergenceAlertReportBody[] {
  const out: ConvergenceAlertReportBody[] = [];
  for (const alert of fired) {
    const body = convergenceAlertReportFromFlash(alert, fallbackNow);
    if (body) out.push(body);
  }
  return out;
}

/**
 * 울린 수렴 경보를 서버에 보고한다. 성공적으로 받아들여졌으면 true.
 * 실패해도 throw 하지 않는다.
 */
export async function reportTheaterConvergenceFlashes(
  fired: readonly FlashAlert[],
  fallbackNow: number = Date.now(),
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const alerts = convergenceAlertReportsFromFlashes(fired, fallbackNow);
  if (alerts.length === 0) return false;
  try {
    const res = await fetchImpl("/api/convergence-accuracy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ alerts }),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}
