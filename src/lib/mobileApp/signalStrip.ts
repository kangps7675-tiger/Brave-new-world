/**
 * 폰 사건 탭의 「핵심 신호」 줄 — 공식 원문 A4·에너지/전력/가스·BGP·국책 투자.
 *
 * 데스크톱 터미널에 늘어선 표를 폰 첫 화면에 그대로 옮기면 스크롤이 무거워진다.
 * 그래서 여기서는 **한 줄 요약 문장**만 만들고, 상세 표·차트는 탭했을 때 창에서 연다.
 *
 * 지키는 것
 *  - 받은 값만 적는다. 값이 없으면 null을 돌려주고 화면은 그 줄을 그리지 않는다(0으로 채우지 않는다).
 *  - 출처는 원문 기관 이름으로 적는다 — AGSI+·FRED 같은 API 약어를 쓰지 않는다.
 *  - 원인·전망은 지어내지 않는다. 숫자와 기준 초과 여부만 적는다.
 *
 * 이 파일은 순수 함수만 둔다(React·네트워크·저장소 없음).
 */

import type { StackItem } from "@/lib/incidentStack/build";
import type { BgpRoutingPayload } from "@/lib/bgpRouting";
import type { EuGasStoragePayload } from "@/lib/euGasStorage";
import type { PowerGridPayload } from "@/lib/powerGrid";
import type { StrategicInvestmentKind } from "@/lib/strategicInvestmentFlash";
import { capexContextFor } from "@/lib/capexContext";

/** 국책·전략 인프라 투자 갈래 이름 */
export const STRATEGIC_KIND_LABEL: Record<StrategicInvestmentKind, { ko: string; en: string }> = {
  data_center: { ko: "데이터센터·AI", en: "Data center · AI" },
  semiconductor: { ko: "반도체·산업 정책", en: "Semiconductors" },
  sovereign_fund: { ko: "국부펀드·국책 금융", en: "Sovereign fund" },
  energy_grid: { ko: "에너지·전력망", en: "Energy · grid" },
  defense_industrial: { ko: "방산 산업", en: "Defense industry" },
};

export type MobileCapexSignal = {
  id: string;
  title: string;
  kind: StrategicInvestmentKind;
  kindLabel: string;
  /** scale 이 있으면 규모(금액)가 제목·본문에 드러난 글 */
  scale: boolean;
  at: number;
  /** 동일 산업군 참고 상장사 심볼 — 투자 권유 아님 */
  referenceTickers?: string[];
  /** 대표 실존 거점 이름 (화면 언어) */
  focusName?: string;
};

/**
 * 국책·데이터센터 대형 투자 속보만 골라 최신순으로 돌려준다.
 * 제목(영어 화면은 원문 제목)을 먼저 보고, 없을 때만 본문을 본다 — 판별기는 `strategicInvestmentFlash`.
 */
export function selectMobileCapexSignals(
  items: readonly StackItem[],
  en: boolean,
  limit = 2,
): MobileCapexSignal[] {
  if (limit <= 0) return [];
  const sorted = items
    .filter((item) => Number.isFinite(item.at) && ((item.title ?? "").trim() || (item.titleEn ?? "").trim()))
    .slice()
    .sort((a, b) => b.at - a.at);
  const out: MobileCapexSignal[] = [];
  const seen = new Set<string>();
  for (const item of sorted) {
    if (out.length >= limit) break;
    if (seen.has(item.id)) continue;
    const head = ((en ? item.titleEn || item.title : item.title || item.titleEn) ?? "").trim();
    const body = ((en ? item.detailEn || item.detail : item.detail || item.detailEn) ?? "").trim();
    const ctx =
      capexContextFor(head, body || null) ??
      capexContextFor(item.title || item.titleEn, body || null);
    if (!ctx) continue;
    const match = ctx.match;
    seen.add(item.id);
    out.push({
      id: item.id,
      title: head || body,
      kind: match.kind,
      kindLabel: en ? STRATEGIC_KIND_LABEL[match.kind].en : STRATEGIC_KIND_LABEL[match.kind].ko,
      scale: match.scale,
      at: item.at,
      referenceTickers: ctx.tickers,
      focusName: en ? ctx.focus.nameEn : ctx.focus.nameKo,
    });
  }
  return out;
}

/** 「+0.3%p」·「-0.2%p」 — 값이 없으면 빈 문자열 */
export function signedPctPt(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "";
  if (Math.abs(value) < 0.05) return "0.0%p";
  return `${value > 0 ? "+" : "-"}${Math.abs(value).toFixed(1)}%p`;
}

/**
 * EU 가스 저장고 한 줄 — "EU 72.4% (+0.3%p)".
 * 자료가 없거나 키가 없으면 null(화면은 이 줄을 비운다).
 */
export function euGasHeadline(payload: EuGasStoragePayload | null | undefined): string | null {
  if (!payload || payload.ok !== true || payload.available === false) return null;
  const eu = payload.eu;
  if (!eu || eu.fillPct == null || !Number.isFinite(eu.fillPct)) return null;
  const change = signedPctPt(eu.fillChangePctPt);
  return change ? `EU ${eu.fillPct.toFixed(1)}% (${change})` : `EU ${eu.fillPct.toFixed(1)}%`;
}

/**
 * 영국·독일 전력 도매가 한 줄 — "영국 £92.10 · 독일 €104.20 /MWh".
 * 받은 시장만 적고, 하나도 없으면 null.
 */
export function powerGridHeadline(payload: PowerGridPayload | null | undefined, en: boolean): string | null {
  if (!payload || payload.ok !== true || !Array.isArray(payload.markets)) return null;
  const parts: string[] = [];
  for (const market of payload.markets) {
    if (market.price == null || !Number.isFinite(market.price)) continue;
    const name = market.id === "uk" ? (en ? "UK" : "영국") : en ? "Germany" : "독일";
    const symbol = market.currency === "GBP" || market.unit.startsWith("£") ? "£" : "€";
    parts.push(`${name} ${symbol}${market.price.toFixed(2)}/MWh`);
  }
  if (parts.length === 0) return null;
  return parts.join(" · ");
}

/** 전력 도매가 경보(마이너스 가격·스파이크·급변)를 단 시장 수 */
export function powerGridAlertCount(payload: PowerGridPayload | null | undefined): number {
  if (!payload || payload.ok !== true || !Array.isArray(payload.markets)) return 0;
  return payload.markets.filter((market) => (market.alerts?.length ?? 0) > 0).length;
}

/**
 * BGP 라우팅 한 줄 — 경보가 있으면 "경보 2건 · 우크라이나 1, 대만 1",
 * 경보가 없으면 "최근 48시간 기준을 넘은 변화 없음". 자료가 없으면 null.
 */
export function bgpHeadline(payload: BgpRoutingPayload | null | undefined, en: boolean): string | null {
  if (!payload || payload.ok !== true || !Array.isArray(payload.countries)) return null;
  const alertCount = payload.alertCount ?? 0;
  if (alertCount > 0) {
    const hit = payload.countries
      .filter((country) => (country.alerts?.length ?? 0) > 0)
      .map((country) => `${en ? country.nameEn : country.nameKo} ${country.alerts.length}`);
    const label = en ? `Alerts ${alertCount}` : `경보 ${alertCount}건`;
    return hit.length > 0 ? `${label} · ${hit.join(", ")}` : label;
  }
  if (payload.countries.length === 0) return null;
  return en
    ? "No move above the threshold in the last 48 hours"
    : "최근 48시간, 기준을 넘은 변화 없음";
}

/**
 * 1차 공식 원문 A4에 세울 순서 — BIS 수출통제 → 급한 항목(계약·제재·핵) →
 * 국방부 조달·UN·IAEA → 일반 관보 순. 같은 등급이면 최신순.
 * 데스크톱 `selectOfficialRecordsForStrip`과 같은 규칙을 폰에서도 쓴다.
 */
const NEW_OFFICIAL_SOURCES = new Set(["dod-contracts", "unsc", "iaea"]);

export function mobileOfficialRecordsOrder<T extends {
  tier: number;
  bisExportControl?: { matched?: boolean } | null;
  urgent?: boolean;
  sourceId: string;
  publishedAt: string;
}>(records: readonly T[]): T[] {
  const rank = (r: T): number => {
    if (r.bisExportControl?.matched) return 0;
    if (r.urgent) return 1;
    if (NEW_OFFICIAL_SOURCES.has(r.sourceId)) return 2;
    return 3;
  };
  return records
    .filter((r) => r.tier === 1)
    .map((r, idx) => ({ r, idx }))
    .sort((a, b) => rank(a.r) - rank(b.r) || b.r.publishedAt.localeCompare(a.r.publishedAt) || a.idx - b.idx)
    .map((x) => x.r);
}
