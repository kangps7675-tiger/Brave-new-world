/** 전선 수렴 Flash를 경보 기록 형식으로 변환한다. */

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
