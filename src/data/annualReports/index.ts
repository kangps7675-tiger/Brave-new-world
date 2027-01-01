import { CFR_PPS_2027 } from "./cfrPps2027";
import { CSIS_FIRST_BATTLE_2023 } from "./csisFirstBattle2023";
import { CSIS_FLIPPING_SCRIPT_2026 } from "./csisFlippingScript2026";
import { CSIS_LAST_ROUNDS_2026 } from "./csisLastRounds2026";
import { ODNI_ATA_2026 } from "./odniAta2026";
import { SIPRI_YEARBOOK_2026 } from "./sipriYearbook2026";
import { USCC_ANNUAL_2026 } from "./usccAnnual2026";
import { USGS_MCS_2026 } from "./usgsMcs2026";
import type { AnnualReport, ReportCadence } from "./types";

export type { ReportCadence } from "./types";
export type { AnnualReport, AnnualReportNote, AnnualContingency } from "./types";

/** 노트가 있는 보고서(연례 + 월례 기획). 이름은 옛 「연례」에서 왔다. 새 보고서는 파일을 만들고 여기에 한 줄을 더한다. */
export const ANNUAL_REPORTS: readonly AnnualReport[] = [
  CFR_PPS_2027,
  ODNI_ATA_2026,
  USCC_ANNUAL_2026,
  SIPRI_YEARBOOK_2026,
  USGS_MCS_2026,
  CSIS_FIRST_BATTLE_2023,
  CSIS_FLIPPING_SCRIPT_2026,
  CSIS_LAST_ROUNDS_2026,
];

/** 갈래(연례·월례) 표시 이름 */
export const CADENCE_LABELS: Record<ReportCadence, { ko: string; en: string }> = {
  annual: { ko: "연례 보고서", en: "Annual reports" },
  monthly: { ko: "월례 기획보고서", en: "Monthly feature reports" },
};

export function reportCadence(report: AnnualReport): ReportCadence {
  return report.cadence ?? "annual";
}

/** 두 갈래로 나눈 목록. 갈래 안 순서는 ANNUAL_REPORTS 순서 그대로다 */
export function reportsByCadence(): { cadence: ReportCadence; reports: AnnualReport[] }[] {
  return (["annual", "monthly"] as const).map((cadence) => ({
    cadence,
    reports: ANNUAL_REPORTS.filter((report) => reportCadence(report) === cadence),
  }));
}

export function getAnnualReport(id: string): AnnualReport | null {
  return ANNUAL_REPORTS.find((report) => report.id === id) ?? null;
}
