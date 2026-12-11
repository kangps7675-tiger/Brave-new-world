import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import type { Lineup, LineupEntry } from "./lineup";
import type { IssueMaterial } from "./materials";

/**
 * 모바일 장기 사안 화면(`MobileIssueDossier`)의 글자 만들기.
 * 문장은 웹 `IssueDossier`와 같다. 두 화면이 같은 자료를 같은 말로 보여 주도록, 한쪽을 고치면 다른 쪽도 맞춘다.
 */

/** 발행처 이름 — 공식 문서는 기관 이름이 따로 있으면(연방관보 등) 그 이름을, 아니면 나라·기구 이름 */
export function issueSourceName(row: Pick<IssueMaterial, "kind" | "source" | "sourceId">, en: boolean): string {
  if (row.kind !== "official") return row.source;
  const byIssuer = en ? issuerNameEn(row.sourceId) : issuerNameKo(row.sourceId);
  return row.source && row.source !== issuerNameEn(row.sourceId) ? row.source : byIssuer;
}

/** 한국어 화면이면 번역 제목이 있을 때 그것을, 아니면 원문 제목 */
export function issueTitleOf(row: Pick<IssueMaterial, "title" | "titleKo">, en: boolean): string {
  return !en && row.titleKo ? row.titleKo : row.title;
}

/** YYYY-MM → 「2026년 12월」·「2026-12」 */
export function issueMonthLabel(month: string, en: boolean): string {
  if (!/^\d{4}-\d{2}$/.test(month)) return en ? "Date unknown" : "날짜 미상";
  const [y, m] = month.split("-");
  return en ? `${y}-${m}` : `${y}년 ${Number(m)}월`;
}

/** 두 기간 건수 차이 — 「같음」·「+3건」·「-2건」 */
export function issueCountDelta(now: number, before: number, en: boolean): string {
  if (now === before) return en ? "same" : "같음";
  const diff = now - before;
  return en ? `${diff > 0 ? "+" : ""}${diff}` : `${diff > 0 ? "+" : ""}${diff}건`;
}

/** 목록 자리 이름 — 고정 자리인지 이번 달 자리인지 */
export function issueSlotLabel(slot: Pick<LineupEntry, "slot"> | null, en: boolean): string {
  if (!slot) return "";
  return slot.slot === "fixed" ? (en ? "Fixed" : "고정") : en ? "This month" : "이번 달";
}

/** 이 사안이 이번 달 목록에 든 까닭 — 고정 자리인지, 지난달 연구기관 수로 오른 자리인지 */
export function issueSlotReason(slot: LineupEntry, lineup: Pick<Lineup, "basisMonth">, en: boolean): string {
  const basis = issueMonthLabel(lineup.basisMonth, en);
  if (slot.slot === "fixed") {
    return en
      ? "Fixed slot: tracked in annual expert assessments (below)."
      : "고정 자리: 아래 연례 평가 보고서가 다루는 사안이라 달마다 바꾸지 않습니다.";
  }
  if (slot.how === "ranked") {
    const orgs = slot.orgs.slice(0, 8).join(", ");
    const more = slot.orgs.length > 8 ? (en ? ` and ${slot.orgs.length - 8} more` : ` 외 ${slot.orgs.length - 8}곳`) : "";
    return en
      ? `This month's slot: covered by ${slot.sources} research institutes in ${basis} (${slot.items} pieces), the most among the other candidates. ${orgs}${more}.`
      : `이번 달 자리: ${basis}에 연구기관 ${slot.sources}곳이 다뤘습니다(글 ${slot.items}건). 나머지 후보 중 가장 많습니다. ${orgs}${more}.`;
  }
  return en
    ? `This month's slot: ${basis} was not fully collected, so the slot follows the default order until it is.`
    : `이번 달 자리: ${basis} 자료를 다 모으지 못해, 다 모일 때까지 기본 순서로 채웠습니다.`;
}

/**
 * 모바일 읽음 기록(`deepReportProgress`)에 쓰는 열쇠. 연구기관 글은 심층 보고서의 연구 근거와 같은 열쇠(`research:<주소>`)를 써서
 * 한쪽에서 읽은 글을 다른 쪽에서 또 세지 않는다. 공식 문서는 수집 id가 문서 피드 id와 다를 수 있어 주소로 따로 센다.
 */
export function issueMaterialReadKey(row: Pick<IssueMaterial, "kind" | "url">): string {
  return row.kind === "research" ? `research:${row.url}` : `issue-doc:${row.url}`;
}

const MONTH_SHORT_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 줄 맨 앞 날짜 칸 — 「12.09」·「Dec 9」. 연도는 달 머리가 이미 말해 주므로 뺀다. 모르면 「미상」 */
export function issueShortDate(iso: string | null | undefined, en: boolean): string {
  const t = iso ? Date.parse(iso.length <= 10 ? `${iso}T00:00:00Z` : iso) : Number.NaN;
  if (!Number.isFinite(t)) return en ? "n.d." : "미상";
  const d = new Date(t);
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  return en ? `${MONTH_SHORT_EN[m - 1]} ${day}` : `${String(m).padStart(2, "0")}.${String(day).padStart(2, "0")}`;
}
