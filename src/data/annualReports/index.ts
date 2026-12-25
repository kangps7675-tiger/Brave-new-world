import { CFR_PPS_2027 } from "./cfrPps2027";
import type { AnnualReport } from "./types";

export type { AnnualReport, AnnualReportNote, AnnualContingency } from "./types";

/** 노트가 있는 연례 보고서. 새 보고서는 파일을 만들고 여기에 한 줄을 더한다. */
export const ANNUAL_REPORTS: readonly AnnualReport[] = [CFR_PPS_2027];

export function getAnnualReport(id: string): AnnualReport | null {
  return ANNUAL_REPORTS.find((report) => report.id === id) ?? null;
}
