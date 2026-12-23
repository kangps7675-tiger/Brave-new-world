/**
 * 모바일 「알림」 탭(증시·거시 알림창)의 순수 데이터 정리 — 2026-12-21.
 *
 * 첫 화면은 거시경제 뉴스 · 기업 뉴스 · 관련 중요 1차 원문이다.
 * 여기서는 값을 지어내지 않고 주어진 응답만 자른다:
 *  - 거시 뉴스: `/api/market-macro-news`의 `items`·`urgent` 그대로(이미 매체·광고성 필터 통과).
 *  - 기업 뉴스: `/api/company-news`가 확인 매체만 골라 준 목록을 합치고 최신순으로 자른다.
 *  - 1차 원문: SEC EDGAR 공시(8-K 중대 사건 · Form 4 내부자)와 연방관보 정책 문서.
 */

import type { CompanyNewsItem } from "@/lib/companyNews";
import type { NewsStreamItem } from "@/lib/news/types";
import type { SecFinancialsResponse } from "@/lib/secFinancials";
import type { StockTickerItem } from "@/lib/stockTickers";
import type { TraderWatchPin } from "@/lib/traderWatchlist";
import { buildMarketAssetGroups, topMovingAssets } from "@/lib/marketAssetBoard";
import type { StackItem } from "@/lib/incidentStack/build";
import {
  classifyHardCatalyst,
  type HardCatalystKind,
} from "@/lib/liveDesk/inboxEligibility";

/** 기업 뉴스 후보 티커 — 워치리스트에 핀 고정한 티커를 먼저, 모자라면 오늘 많이 움직인 티커 */
export function candidateAlertTickers(
  pins: readonly TraderWatchPin[],
  tickers: readonly StockTickerItem[],
  max = 3,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const pin of pins) {
    if (pin.kind !== "ticker") continue;
    const symbol = pin.id.trim().toUpperCase();
    if (!symbol || seen.has(symbol)) continue;
    seen.add(symbol);
    out.push(symbol);
    if (out.length >= max) return out;
  }
  const moving = topMovingAssets(
    buildMarketAssetGroups(tickers, "all").flatMap((group) => group.rows),
    max + 4,
  );
  for (const row of moving) {
    const symbol = row.symbol.trim().toUpperCase();
    if (!symbol || seen.has(symbol)) continue;
    seen.add(symbol);
    out.push(symbol);
    if (out.length >= max) break;
  }
  return out;
}

export type CompanyNewsFeedItem = CompanyNewsItem & {
  ticker: string;
  companyName: string | null;
};

function newsTime(item: Pick<CompanyNewsItem, "publishedAt">): number {
  if (!item.publishedAt) return 0;
  const t = Date.parse(item.publishedAt);
  return Number.isFinite(t) ? t : 0;
}

/** 여러 티커의 기업 뉴스를 합쳐 최신순 · 링크 중복 제거로 자른다 */
export function mergeCompanyNews(
  inputs: readonly { ticker: string; companyName?: string | null; items: readonly CompanyNewsItem[] }[],
  limit = 8,
): CompanyNewsFeedItem[] {
  const merged: CompanyNewsFeedItem[] = [];
  const seenLinks = new Set<string>();
  for (const input of inputs) {
    const ticker = input.ticker.trim().toUpperCase();
    for (const item of input.items) {
      const key = (item.link || item.title || item.id).trim().toLowerCase();
      if (!key || seenLinks.has(key)) continue;
      seenLinks.add(key);
      merged.push({ ...item, ticker, companyName: input.companyName ?? null });
    }
  }
  merged.sort((a, b) => newsTime(b) - newsTime(a));
  return merged.slice(0, Math.max(0, limit));
}

/**
 * 기업 뉴스 신선도 창 — 7일.
 *
 * 2026-12-22 실측 감사: 폰 첫 화면 「기업 뉴스」에 11일 전(12.11) 영문 기사가
 * 지금 벌어지는 소식처럼 버티고 있었다. 확인 매체 보도라도 이 창보다 오래된 것은
 * 「지금 알림」으로 싣지 않고 빈 상태(「최근 7일 새 기업 뉴스 없음」)로 정직하게 둔다.
 */
export const COMPANY_NEWS_MAX_AGE_HOURS = 168;

/** 기업 뉴스에서 신선도 창 안에 든 것만 남긴다 — 날짜를 확인할 수 없는 기사는 뺀다 */
export function filterFreshCompanyNews<T extends Pick<CompanyNewsItem, "publishedAt">>(
  items: readonly T[],
  now: number,
  maxAgeHours = COMPANY_NEWS_MAX_AGE_HOURS,
): T[] {
  if (!Number.isFinite(now) || !Number.isFinite(maxAgeHours) || maxAgeHours <= 0) return [];
  const maxAgeMs = maxAgeHours * 3_600_000;
  return items.filter((item) => {
    const t = newsTime(item);
    // 날짜가 없거나 깨진 기사는 신선도를 증명할 수 없으므로 싣지 않는다
    if (t <= 0) return false;
    return now - t <= maxAgeMs;
  });
}

export type FilingAlertCategory = "material" | "insider" | "policy";

export type FilingAlertRow = {
  id: string;
  ticker: string;
  companyName: string | null;
  category: FilingAlertCategory;
  /** 8-K · Form 4 · Federal Register 등 */
  form: string;
  /** 중대 사건 공시(8-K) · 내부자 공시(Form 4) · 정책·규제 */
  kindLabelKo: string;
  kindLabelEn: string;
  /** 공시 항목 코드(8-K item 2.02 등) — 없으면 빈 배열 */
  items: string[];
  title: string;
  date: string;
  url: string;
};

const KIND_LABEL: Record<FilingAlertCategory, { ko: string; en: string }> = {
  material: { ko: "중대 사건 · 8-K", en: "Material · 8-K" },
  insider: { ko: "내부자 · Form 4", en: "Insider · Form 4" },
  policy: { ko: "정책·규제 · 연방관보", en: "Policy · Federal Register" },
};

function dayValue(date: string | null | undefined): number {
  if (!date) return 0;
  const t = Date.parse(date);
  return Number.isFinite(t) ? t : 0;
}

/**
 * SEC EDGAR 공시 응답들에서 「중요 1차 원문」 줄만 모은다.
 * 정기 보고서(10-K/10-Q)는 기본값이 재무 요약 쪽에 쓰이므로 여기서는 8-K·Form 4·정책 문서만 세운다.
 */
export function collectSecFilingAlerts(
  inputs: readonly { ticker: string; payload: SecFinancialsResponse | null | undefined }[],
  limit = 8,
): FilingAlertRow[] {
  const rows: FilingAlertRow[] = [];
  const seen = new Set<string>();
  for (const input of inputs) {
    const payload = input.payload;
    if (!payload || payload.ok !== true) continue;
    const ticker = (input.ticker || payload.ticker || "").trim().toUpperCase();
    const companyName = payload.companyName ?? null;
    for (const filing of payload.filings ?? []) {
      if (filing.category !== "material" && filing.category !== "insider") continue;
      const url = filing.documentUrl || filing.indexUrl || "";
      const key = `${ticker}:${filing.id}:${url}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({
        id: filing.id,
        ticker,
        companyName,
        category: filing.category,
        form: filing.form,
        kindLabelKo: KIND_LABEL[filing.category].ko,
        kindLabelEn: KIND_LABEL[filing.category].en,
        items: filing.items ?? [],
        title: filing.items?.length ? `${filing.form} · ${filing.items.join(" ")}` : filing.form,
        date: filing.filingDate || filing.reportDate || "",
        url,
      });
    }
    for (const doc of payload.policyDocs ?? []) {
      const url = doc.url || "";
      const key = `${ticker}:policy:${doc.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({
        id: doc.id,
        ticker,
        companyName,
        category: "policy",
        form: doc.type || "Federal Register",
        kindLabelKo: KIND_LABEL.policy.ko,
        kindLabelEn: KIND_LABEL.policy.en,
        items: doc.bisExportControl ? ["BIS"] : [],
        title: doc.title,
        date: doc.publishedDate || "",
        url,
      });
    }
  }
  const order: Record<FilingAlertCategory, number> = { material: 0, insider: 1, policy: 2 };
  rows.sort((a, b) => order[a.category] - order[b.category] || dayValue(b.date) - dayValue(a.date));
  return rows.slice(0, Math.max(0, limit));
}

/** 거시 뉴스 한 줄 제목 — 한국어 화면에서는 번역 제목이 있으면 그것을 쓴다 */
export function macroAlertTitle(item: Pick<NewsStreamItem, "title" | "titleKo">, en: boolean): string {
  if (!en && item.titleKo && item.titleKo.trim()) return item.titleKo.trim();
  return item.title;
}

/** ISO 시각 → 「12.21 09:30 UTC」 — 값이 없으면 빈 문자열 */
export function alertStamp(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const d = new Date(t);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${mm}.${dd} ${hh}:${mi}Z`;
}

/** ISO 시각 → 「12.21」 짧은 날짜 */
export function alertDay(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso;
  const d = new Date(t);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${mm}.${dd}`;
}


/* ─────────────── 시장에 꽂히는 지정학 급보 (2026-12-21 추가 지시) ─────────────── */

export const GEO_CATALYST_KIND_LABEL: Record<HardCatalystKind, { ko: string; en: string }> = {
  shipping_halt: { ko: "해협·운하 중단·우회", en: "Shipping halt · reroute" },
  supply_sanction: { ko: "에너지·공급 불가항력·수출통제", en: "Supply · export controls" },
  rates_sanctions: { ko: "긴급 금리·제재·SWIFT", en: "Rates · sanctions" },
  evacuation_closure: { ko: "대사관 철수·공항·원전 폐쇄", en: "Evacuation · closure" },
  alliance_nuclear_strike: { ko: "NATO 4·5조·핵·ICBM·확전", en: "NATO 4·5 · nuclear · ICBM" },
};

export type GeoCatalystRow = {
  id: string;
  title: string;
  at: number;
  url: string | null;
  kinds: HardCatalystKind[];
  kindLabelKo: string;
  kindLabelEn: string;
};

/**
 * 사건 목록에서 «자산·예측시장 가격에 직접 꽂히는» 지정학 급보만 고른다.
 *
 * 판별은 속보수신함의 트레이더 급보 필터(`classifyHardCatalyst`)를 그대로 쓴다.
 * 해협 봉쇄·운하 우회, Tier-1 에너지·인프라 불가항력, ICBM·핵실험, 제재·수출통제 발효,
 * NATO 4·5조·공식 긴급 외교·휴전처럼 실행이 확인된 것만 통과하고, 단순 국지 교전·루머·전망은 뺀다.
 */
export function selectMarketMovingGeopolitics(
  items: readonly StackItem[],
  limit = 5,
): GeoCatalystRow[] {
  const sorted = items
    .slice()
    .sort((a, b) => (Number.isFinite(b.at) ? b.at : 0) - (Number.isFinite(a.at) ? a.at : 0));
  const rows: GeoCatalystRow[] = [];
  const seen = new Set<string>();
  for (const item of sorted) {
    if (seen.has(item.id)) continue;
    const match = classifyHardCatalyst({
      title: item.titleEn ?? item.title,
      titleKo: item.title,
      summary: item.detailEn ?? item.detail ?? null,
      bodyKo: item.detail ?? null,
      link: item.url ?? null,
      source: item.source,
      publisher: item.sourceLabel ?? null,
      sourceLabel: item.sourceLabel ?? null,
      category: item.feedTopic ?? null,
      outletVetted: item.outletVetted,
      trustTier: item.trustTier ?? null,
    });
    if (!match) continue;
    seen.add(item.id);
    rows.push({
      id: item.id,
      title: item.title,
      at: item.at,
      url: item.url ?? null,
      kinds: match.kinds,
      kindLabelKo: match.kinds.map((k) => GEO_CATALYST_KIND_LABEL[k].ko).join(" · "),
      kindLabelEn: match.kinds.map((k) => GEO_CATALYST_KIND_LABEL[k].en).join(" · "),
    });
    if (rows.length >= limit) break;
  }
  return rows;
}
