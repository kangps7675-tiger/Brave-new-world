/**
 * 긴급공시·무기수출 항목을 양피지 A4 원문 창(`OfficialRecordA4Modal`)이 읽는 `OfficialRecord`로 옮긴다.
 *
 * 패널 줄을 누르거나 시안 Flash 배너를 누르면 외부 링크로 바로 튕기지 않고 A4 전보 창을 먼저
 * 띄운다 — 창 안의 「원문 열기 ↗」가 EDGAR·연방관보 원문으로 간다. 여기서는 그 창에 찍을
 * 기관·문서번호·날짜·제목·요약·원문 주소만 사실 그대로 채운다.
 */

import type { OfficialRecord } from "@/lib/officialRecords";
import { secItemLabel, type SecFilingItem } from "@/lib/secFilings";
import { formatUsdCompact, type DscaFmsItem, type DscaNoticeKind } from "@/lib/dscaFms";

function flingItemSummary(item: SecFilingItem): string {
  return item.items.map((code) => `${code} ${secItemLabel(code, true)}`).join("; ");
}

/** 미 상장사 긴급공시(SEC 8-K·6-K) 한 건 → A4 레코드 */
export function secFilingToOfficialRecord(item: SecFilingItem): OfficialRecord {
  const itemText = flingItemSummary(item);
  const titleCore = itemText || "Exhibit filing";
  const summaryParts = [
    `${item.company} (${item.ticker}) Form ${item.form} filed ${item.filingDate}${item.reportDate ? ` · event date ${item.reportDate}` : ""}.`,
    item.items.length > 0 ? `Items: ${itemText}.` : `${item.form} exhibit filing.`,
  ];
  return {
    id: `sec:${item.accessionNumber}`,
    docNumber: item.accessionNumber,
    agency: `U.S. Securities and Exchange Commission (SEC) · ${item.ticker}`,
    source: `US Corporate Filings (${item.form})`,
    sourceId: "sec",
    publishedAt: item.filingDate,
    tier: 1,
    importanceTier: 1,
    title: `${item.ticker} ${item.form} — ${titleCore}`,
    summary: summaryParts.join(" "),
    excerpt: "",
    sourceUrl: item.documentUrl,
    countries: [],
    matchedKeywords: [item.form, ...item.items].slice(0, 4),
  };
}

const DSCA_KIND_TEXT: Record<DscaNoticeKind, string> = {
  proposed: "36(b)(1) proposed arms sale notification",
  sensitivity: "Sensitivity of technology or capability update",
  other: "Arms sales notification",
};

/** 미 해외 무기수출 공고(DSCA FMS) 한 건 → A4 레코드 */
export function dscaFmsToOfficialRecord(item: DscaFmsItem): OfficialRecord {
  const country = item.country || item.purchaser || "DSCA";
  const what =
    item.system ||
    (item.kind === "sensitivity" ? "Sensitivity of technology update" : "Arms sales notification");
  const title = item.title ? item.title.replace(/\s*(?:--|—|–)\s*/, " — ") : `${country} — ${what}`;

  const parts: string[] = [`${DSCA_KIND_TEXT[item.kind]}.`];
  if (item.purchaser) parts.push(`Prospective purchaser: ${item.purchaser}.`);
  if (item.valueUsd != null) {
    parts.push(`Total estimated value: ${item.valueText || formatUsdCompact(item.valueUsd)}.`);
  }
  if (item.congressNotified) parts.push(`Report delivered to Congress: ${item.congressNotified}.`);
  if (item.transmittalNo) parts.push(`Transmittal No. ${item.transmittalNo}.`);

  return {
    id: `dsca:${item.documentNumber}`,
    docNumber: item.documentNumber,
    agency: "U.S. Defense Security Cooperation Agency (DSCA)",
    source: "US Arms Sales Notices",
    sourceId: "dsca",
    publishedAt: item.publishedDate,
    tier: 1,
    importanceTier: 1,
    title,
    summary: parts.join(" "),
    excerpt: item.summary,
    sourceUrl: item.sourceUrl,
    countries: [],
    matchedKeywords: [
      "DSCA",
      "FMS",
      ...(item.transmittalNo ? [`Transmittal ${item.transmittalNo}`] : []),
    ].slice(0, 4),
  };
}
