/**
 * 국방부 일일 계약 공고·UN 안보리·IAEA 항목을 양피지 A4 원문 창(`OfficialRecordA4Modal`)이 읽는
 * `OfficialRecord`로 옮긴다.
 *
 * A4 머리말의 직통 배지는 `agency`를 읽어 정해진다(`resolveAgencyDirectBadge`).
 *   - 국방부 계약: "U.S. Department of Defense · Contracts" → 「미 국방부 조달 직통」
 *   - UN 안보리: "UN Security Council" → 「UN 안보리 직통」
 *   - IAEA: "International Atomic Energy Agency (IAEA)" → 「IAEA 직통」
 * 원문 발췌에는 계약 문단 전문·보도자료 리드를 그대로 넣는다(한글 모드에서는 A4 창이 번역해 보여 준다).
 */

import type { OfficialRecord } from "@/lib/officialRecords";
import { formatUsdCompact } from "@/lib/dscaFms";
import type { DodContractAward, DodContractDay } from "@/lib/dodContracts";
import type { UnscIaeaItem } from "@/lib/unscIaea";

export const DOD_CONTRACTS_AGENCY = "U.S. Department of Defense · Contracts";
export const DOD_CONTRACTS_SOURCE = "U.S. DoD Contracts";
export const UNSC_AGENCY = "UN Security Council";
export const UNSC_SOURCE = "UN Security Council";
export const IAEA_AGENCY = "International Atomic Energy Agency (IAEA)";
export const IAEA_SOURCE = "IAEA";

const COMPONENT_LABELS: Record<string, string> = {
  ARMY: "U.S. Army",
  NAVY: "U.S. Navy",
  "AIR FORCE": "U.S. Air Force",
  "SPACE FORCE": "U.S. Space Force",
  "MARINE CORPS": "U.S. Marine Corps",
  "DEFENSE LOGISTICS AGENCY": "Defense Logistics Agency",
  "DEFENSE HEALTH AGENCY": "Defense Health Agency",
  "DEFENSE MIRCOELECTRONICS ACTIVITY": "Defense Microelectronics Activity",
  "DEFENSE MICROELECTRONICS ACTIVITY": "Defense Microelectronics Activity",
  "MISSLE DEFFENSE AGENCY": "Missile Defense Agency",
  "MISSILE DEFENSE AGENCY": "Missile Defense Agency",
};

export function componentDisplayName(component: string): string {
  const key = (component ?? "").trim().toUpperCase();
  if (!key) return "";
  return COMPONENT_LABELS[key] ?? component.trim();
}

function awardSeq(award: DodContractAward): string {
  const n = award.id.split(":")[1] ?? "1";
  return n.padStart(2, "0");
}

/** 국방부 계약 수여 한 건 → A4 레코드 */
export function dodContractAwardToOfficialRecord(award: DodContractAward): OfficialRecord {
  const component = componentDisplayName(award.component);
  const amount = award.amountText || formatUsdCompact(award.amountUsd);
  const head = [component, award.contractor].filter(Boolean).join(" · ");
  const title = amount ? `${head} — ${amount}` : head || award.articleTitle;
  const summaryParts: string[] = [];
  if (award.awardDate) summaryParts.push(`${award.awardDate}${component ? ` ${component}` : ""} contract award.`);
  if (award.amountUsd != null || award.amountText) {
    summaryParts.push(`Value: ${award.amountText || formatUsdCompact(award.amountUsd)}${award.amountUsd != null ? ` (${formatUsdCompact(award.amountUsd)})` : ""}.`);
  }
  if (award.contractorCount > 1) summaryParts.push(`${award.contractorCount} contractors named.`);
  if (award.systemKeywords.length > 0) summaryParts.push(`Systems: ${award.systemKeywords.join(", ")}.`);
  if (award.tickers && award.tickers.length > 0) summaryParts.push(`Listed defense stocks: ${award.tickers.join(", ")}.`);
  summaryParts.push(`Source: ${award.articleTitle}.`);
  return {
    id: `dod-contracts:${award.articleId}:${awardSeq(award)}`,
    docNumber: `DOD-${award.articleId}-${awardSeq(award)}`,
    agency: DOD_CONTRACTS_AGENCY,
    source: DOD_CONTRACTS_SOURCE,
    sourceId: "dod-contracts",
    publishedAt: award.publishedAt || `${award.awardDate}T00:00:00.000Z`,
    tier: 1,
    importanceTier: 1,
    title,
    summary: summaryParts.join(" "),
    excerpt: award.text,
    sourceUrl: award.articleUrl,
    countries: [],
    matchedKeywords: [...award.systemKeywords, ...(award.tickers ?? []), component, "DoD contract"].filter(Boolean).slice(0, 4),
    ...(award.tickers && award.tickers.length > 0 ? { tickers: award.tickers } : {}),
    urgent: award.urgent,
  };
}

/** 계약 본문을 못 읽었을 때 싣는 일자 공고 제목 레코드 */
export function dodContractDayToOfficialRecord(day: DodContractDay): OfficialRecord {
  const summary = day.description || "Department of War daily contract announcement.";
  return {
    id: `dod-contracts:day:${day.articleId}`,
    docNumber: `DOD-${day.articleId}`,
    agency: DOD_CONTRACTS_AGENCY,
    source: DOD_CONTRACTS_SOURCE,
    sourceId: "dod-contracts",
    publishedAt: day.publishedAt || `${day.awardDate}T00:00:00.000Z`,
    tier: 1,
    importanceTier: 1,
    title: day.title,
    summary,
    excerpt: summary,
    sourceUrl: day.url,
    countries: [],
    matchedKeywords: ["DoD", "contracts", "procurement"],
    urgent: false,
  };
}

/** UN 안보리 보도자료·발언 또는 IAEA 핵 관련 발표 → A4 레코드 */
export function unscIaeaItemToOfficialRecord(item: UnscIaeaItem): OfficialRecord {
  const unsc = item.kind === "unsc";
  const summary = item.summary || (item.category && !unsc ? `IAEA feed category: ${item.category}.` : "");
  return {
    id: item.id,
    docNumber: item.docNumber,
    agency: unsc ? UNSC_AGENCY : IAEA_AGENCY,
    source: unsc ? UNSC_SOURCE : IAEA_SOURCE,
    sourceId: unsc ? "unsc" : "iaea",
    publishedAt: item.publishedAt,
    tier: 1,
    importanceTier: 1,
    title: item.title,
    summary,
    excerpt: item.excerpt,
    sourceUrl: item.url,
    countries: [],
    matchedKeywords: (item.tags.length > 0 ? item.tags : [unsc ? "UNSC" : "IAEA"]).slice(0, 4),
    urgent: item.urgent,
  };
}
