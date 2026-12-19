/**
 * 실시간 논문형 심층 보고서 — 오늘 가장 크게 움직인 예측시장 질문 하나를 중심에 두고
 * 예측시장 가격(Polymarket·Kalshi) · 실물·거시 지표 · 1차 공식 원문 · 연구기관 글을
 * 같은 번호 근거(`WebBriefInput`)로 묶는다.
 *
 * 재료는 트레이더 인텔리전스 로더(`traderBriefLoad`)가 받아 온 원응답(`TraderIntelRaw`)과
 * `/api/deep-report-sources`의 연구기관 글이다. 새 사실을 만들지 않고, 이미 판별된 값만 옮긴다.
 *  - 급변 상위 3건 가운데 하나를 고르면 그 질문이 중심 질문이 되고, 나머지 급변은 시장 맥락으로 붙는다.
 *  - 보도는 그 질문의 근거 응답(`/api/polymarket/evidence`)에서만 가져오고, 넓혀 셈(fallback)은 쓰지 않는다.
 *  - 공식 문서·연구기관 글은 질문·보도·공식 문서 낱말이 겹치는 것만 고른다. 겹치는 것이 없으면 비운다.
 *  - 받지 못한 자료는 상태(`marketState`·`signalState`)로 남기고 0이나 추정치로 채우지 않는다.
 */

import { buildTraderIntel, type TraderAnomaly, type TraderIntelRaw, type TraderMover } from "@/lib/insight/traderBrief";
import type { ResearchItem } from "@/lib/mobileApp/deepReport";
import { formatDay } from "@/lib/mobileApp/deepReport";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import type { PolymarketEvidencePayload, PolymarketMarket } from "@/lib/polymarket/types";
import type { OfficialRecord } from "@/lib/officialRecords";
import {
  MAX_SOURCES,
  type WebBriefInput,
  type WebBriefLang,
  type WebBriefMarketRow,
  type WebBriefSectionState,
  type WebBriefSignalRow,
} from "./webBrief";
import { alliedNuclearResearchItemsForText } from "@/lib/alliedNuclear";

const MAX_MARKETS = 3;
const MAX_SIGNALS = 4;
const MAX_ARTICLES = 2;
const MAX_OFFICIAL = 3;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** 0~1 비율을 소수 첫째 자리 퍼센트로 */
const toPct = (v: number | null): number | null => (v === null ? null : Math.round(v * 1000) / 10);
/** 0~1 변화 비율을 소수 첫째 자리 %p로 */
const toPp = (v: number | null): number | null => (v === null ? null : Math.round(v * 1000) / 10);

const STOP = new Set([
  "the", "and", "for", "with", "from", "this", "that", "will", "what", "when", "have", "has", "are", "was", "were",
  "its", "into", "over", "after", "before", "than", "then", "not", "but", "any", "all", "out", "about", "could",
  "would", "should", "been", "their", "there", "which", "who", "whom", "while", "does", "did", "doing", "how", "why",
  "where", "yes", "no", "may", "might", "must", "more", "most", "any", "by", "on", "in", "at", "to", "of", "is",
]);

function tokens(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.toLowerCase().split(/[^a-z0-9가-힣]+/)) {
    if (!raw) continue;
    if (/^\d+$/.test(raw)) continue;
    if (/^[a-z]+$/.test(raw)) {
      if (raw.length < 3 || STOP.has(raw)) continue;
    } else if (raw.length < 2) continue;
    out.add(raw);
  }
  return out;
}

function overlap(query: ReadonlySet<string>, text: string): number {
  let score = 0;
  for (const token of tokens(text)) if (query.has(token)) score += 1;
  return score;
}

function hashId(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return (hash >>> 0).toString(36);
}

/** 한국시간 표기 — 2026-12-19 16:20 KST */
export function kstSnapshotLabel(now: number): string {
  const d = new Date(now + 9 * 3_600_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} KST`;
}

function moverToMarketRow(m: TraderMover): WebBriefMarketRow {
  return {
    venue: "Polymarket",
    question: m.question,
    url: m.url,
    probabilityPct: toPct(m.probability),
    changePp24h: toPp(m.change24h),
    volumeUsd: m.volume24h,
    causeKind: m.cause.kind,
    cause: m.cause.text,
    kalshiProbabilityPct: m.kalshi ? toPct(m.kalshi.kalshiProbability) : null,
    kalshiSpreadPp: m.kalshi ? Math.round(m.kalshi.spreadPp * 10) / 10 : null,
    kalshiUrl: m.kalshi ? m.kalshi.url : null,
    daysToClose: m.daysToClose,
  };
}

/** 지표 하나가 속한 계열 — 같은 계열에서 먼저 하나씩 고르려고 묶는다 */
function anomalyFamily(id: string): string {
  if (id.startsWith("chokepoint:")) return "chokepoint";
  if (id === "eu-gas") return "gas";
  if (id.startsWith("power:")) return "power";
  if (id === "us-net-liquidity" || id === "us-dollar-liquidity") return "liquidity";
  if (id === "bond-move") return "move";
  if (id.startsWith("treasury:")) return "treasury";
  return id;
}

/** 실물·거시 지표를 계열마다 돌아가며 고른다 — 한 계열이 네 자리를 다 차지하지 않게 */
export function pickSignalRows(anomalies: readonly TraderAnomaly[], limit = MAX_SIGNALS): WebBriefSignalRow[] {
  const buckets = new Map<string, TraderAnomaly[]>();
  for (const row of anomalies) {
    const key = anomalyFamily(row.id);
    const list = buckets.get(key) ?? [];
    list.push(row);
    buckets.set(key, list);
  }
  const ordered: TraderAnomaly[] = [];
  const seen = new Set<string>();
  let added = true;
  while (added && ordered.length < limit) {
    added = false;
    for (const list of buckets.values()) {
      const next = list.find((row) => !seen.has(row.id));
      if (!next) continue;
      seen.add(next.id);
      ordered.push(next);
      added = true;
      if (ordered.length >= limit) break;
    }
  }
  return ordered.map((row) => ({
    label: row.label,
    value: row.value,
    detail: row.detail,
    source: row.source,
    url: row.url,
    tone: row.tone,
  }));
}

type EvidenceItem = { org: string; title: string; date: string; url: string | null; summary: string | null };

function evidenceOf(raw: TraderIntelRaw, id: string): PolymarketEvidencePayload | null {
  const entry = raw.evidence[id];
  if (!entry || !isObj(entry.evidence)) return null;
  const payload = entry.evidence as Partial<PolymarketEvidencePayload>;
  return Array.isArray(payload.press?.samples) || Array.isArray(payload.press?.items) ? (payload as PolymarketEvidencePayload) : null;
}

/** 급변 질문에 붙은 보도 — 근거 API가 엄격하게 맞춘 것만 쓴다(넓혀 셈은 버린다) */
export function pressArticlesOf(evidence: PolymarketEvidencePayload | null, lang: WebBriefLang): EvidenceItem[] {
  const press = evidence?.press;
  if (!press || press.match === "fallback") return [];
  const rows = Array.isArray(press.items) && press.items.length > 0 ? press.items : Array.isArray(press.samples) ? press.samples : [];
  const en = lang === "en";
  const out: EvidenceItem[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const url = str(row.url);
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    const title = (en ? str(row.title) : str(row.titleKo) || str(row.title)) || str(row.title);
    if (!title) continue;
    seen.add(url);
    out.push({
      org: str(row.source) || (en ? "Outlet" : "매체"),
      title,
      date: formatDay(str(row.at), en),
      url,
      summary: null,
    });
    if (out.length >= MAX_ARTICLES) break;
  }
  return out;
}

function issuerName(issuerId: string, en: boolean): string {
  const id = issuerId.trim();
  if (!id) return "";
  try {
    const name = en ? issuerNameEn(id) : issuerNameKo(id);
    return name && name !== id ? name : id;
  } catch {
    return id;
  }
}

/** 질문에 맞물린 1차 공식 문서 — 근거 응답의 공식 문서 → 전체 1등급 원문 가운데 낱말이 겹치는 것 */
export function officialDocsOf(
  evidence: PolymarketEvidencePayload | null,
  records: readonly OfficialRecord[] | null,
  query: ReadonlySet<string>,
  lang: WebBriefLang,
  now: number,
): EvidenceItem[] {
  const en = lang === "en";
  const out: EvidenceItem[] = [];
  const seen = new Set<string>();
  const push = (row: EvidenceItem) => {
    const key = row.url ?? `${row.org}:${row.title}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(row);
  };
  const docs = evidence?.official?.docs ?? [];
  for (const doc of docs) {
    const url = str(doc.url);
    push({
      org: issuerName(str(doc.issuerId), en) || (en ? "Official source" : "공식 기관"),
      title: (en ? str(doc.title) : str(doc.titleKo) || str(doc.title)) || str(doc.title),
      date: str(doc.publishedAt),
      url: /^https?:\/\//i.test(url) ? url : null,
      summary: null,
    });
    if (out.length >= 2) break;
  }
  if (out.length >= MAX_OFFICIAL || !records) return out.slice(0, MAX_OFFICIAL);
  // 최근 7일 1등급 원문 가운데 질문과 낱말이 겹치는 것만 고른다
  const since = now - 7 * 86_400_000;
  const candidates = records
    .filter((r) => r && r.tier === 1 && /^https?:\/\//i.test(r.sourceUrl ?? ""))
    .map((r) => ({ r, ts: Date.parse(r.publishedAt ?? "") }))
    .filter((x) => Number.isFinite(x.ts) && x.ts >= since && x.ts <= now + 3_600_000)
    .map((x) => ({ ...x, score: overlap(query, `${x.r.title} ${x.r.summary ?? ""} ${x.r.agency ?? ""}`) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.ts - a.ts);
  for (const { r } of candidates) {
    push({
      org: r.agency || r.source || (en ? "Official source" : "공식 기관"),
      title: r.title,
      date: (r.publishedAt ?? "").slice(0, 10),
      url: r.sourceUrl,
      summary: null,
    });
    if (out.length >= MAX_OFFICIAL) break;
  }
  return out.slice(0, MAX_OFFICIAL);
}

/** 질문에 맞물린 연구기관 글 — 낱말이 겹치고 확인된 인용이 있는 것을 먼저 고른다 */
export function researchItemsOf(
  research: readonly ResearchItem[],
  query: ReadonlySet<string>,
  lang: WebBriefLang,
  limit: number,
): WebBriefInput["researchItems"] {
  const en = lang === "en";
  const scored = research
    .map((item) => {
      const quote = item.citations.find((c) => c && typeof c.quote === "string" && c.quote.trim().length > 0)?.quote ?? null;
      const text = `${item.title} ${item.citations.map((c) => c.quote).join(" ")}`;
      return {
        item,
        quote,
        score: overlap(query, text),
        ts: Date.parse(item.at ?? "") || 0,
      };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || (b.quote ? 1 : 0) - (a.quote ? 1 : 0) || b.ts - a.ts)
    .slice(0, Math.max(0, limit));
  return scored.map(({ item, quote }) => ({
    org: item.source || (en ? "Research group" : "연구기관"),
    title: item.title,
    date: formatDay(item.at, en),
    url: /^https?:\/\//i.test(item.url) ? item.url : null,
    quote: quote ? quote.trim() : null,
    bodySeen: false,
    ...(item.at ? { at: item.at } : {}),
  }));
}

export type LivePaperOption = { id: string; title: string; question: string };

export type LivePapersResult = {
  /** `options`와 같은 순서의 입력 */
  papers: WebBriefInput[];
  options: LivePaperOption[];
  snapshotId: string;
  intel: ReturnType<typeof buildTraderIntel>;
};

export type LivePapersArgs = {
  raw: TraderIntelRaw;
  research: readonly ResearchItem[];
  lang: WebBriefLang;
  now: number;
  publicBase: string;
};

/**
 * 실시간 논문 입력을 만든다. 급변 질문마다 한 편이고, 첫 번째가 기본 지면(가장 크게 움직인 질문)이다.
 * 급변이 없으면 실물·거시 지표와 1차 공식 원문만으로 한 편을 만든다.
 * 세 자료가 모두 받지 못함이면 null — 화면은 아카이브를 안내한다.
 */
export function buildLivePapers({ raw, research, lang, now, publicBase }: LivePapersArgs): LivePapersResult | null {
  const en = lang === "en";
  const intel = buildTraderIntel(raw, { lang, now, publicBase });
  const anyData =
    intel.moversState !== "unavailable" || intel.anomaliesState !== "unavailable" || intel.dispatchesState !== "unavailable";
  if (!anyData) return null;
  if (intel.movers.length === 0 && intel.anomalies.length === 0 && intel.dispatches.length === 0) {
    // 받긴 했으나 오늘 아무 신호도 없다 — 빈 보고서를 만들지 않고 화면이 그렇다고 적게 한다
    return null;
  }

  const signalRows = pickSignalRows(intel.anomalies, MAX_SIGNALS);
  const dateLabel = kstSnapshotLabel(now);
  const records = isObj(raw.officialRecords) && Array.isArray(raw.officialRecords.records)
    ? (raw.officialRecords.records as OfficialRecord[])
    : null;

  const marketState: WebBriefSectionState = intel.moversState;
  const signalState: WebBriefSectionState = intel.anomaliesState;
  const snapshotBase = [
    intel.movers.map((m) => `${m.id}:${m.probability}:${m.change24h}:${m.kalshi?.spreadPp ?? ""}`).join(","),
    intel.anomalies.map((a) => `${a.id}:${a.value}`).join(","),
    intel.dispatches.map((d) => d.id).join(","),
  ].join("|");

  const papers: WebBriefInput[] = [];
  const options: LivePaperOption[] = [];

  if (intel.movers.length > 0) {
    for (const primary of intel.movers.slice(0, MAX_MARKETS)) {
      const others = intel.movers.filter((m) => m.id !== primary.id);
      const marketRows = [primary, ...others].slice(0, MAX_MARKETS).map(moverToMarketRow);
      const evidence = evidenceOf(raw, primary.id);
      const articles = pressArticlesOf(evidence, lang);
      const queryText = [
        primary.question,
        ...articles.map((a) => a.title),
        ...(evidence?.official?.docs ?? []).map((d) => `${d.title} ${d.titleKo ?? ""}`),
        ...(evidence?.press?.items ?? []).map((p) => `${p.title} ${p.titleKo ?? ""}`),
      ].join(" ");
      const query = tokens(queryText);
      const officialDocs = officialDocsOf(evidence, records, query, lang, now);
      const researchBudget = Math.max(0, MAX_SOURCES - marketRows.length - signalRows.length - articles.length - officialDocs.length);
      const baseResearch = researchItemsOf(research, query, lang, Math.min(3, researchBudget));
      const alliedBudget = Math.max(0, Math.min(3, researchBudget - baseResearch.length));
      const baseUrls = new Set(baseResearch.map((row) => row.url).filter((url): url is string => Boolean(url)));
      const alliedResearch = alliedNuclearResearchItemsForText(queryText, en, alliedBudget).filter(
        (row) => !baseUrls.has(row.url),
      );
      const researchItems = [...baseResearch, ...alliedResearch];

      const gaps: string[] = [];
      if (marketState === "unavailable") gaps.push(en ? "Prediction-market data was unavailable." : "예측시장 자료를 받지 못했습니다.");
      if (signalState === "unavailable") gaps.push(en ? "Physical and macro feeds were unavailable." : "실물·거시 자료를 받지 못했습니다.");
      if (primary.cause.kind === "unknown") gaps.push(en ? "The trigger (report or whale fill) was not confirmed." : "촉발 요인(보도·큰손 체결)이 확인되지 않았습니다.");
      if (officialDocs.length === 0) gaps.push(en ? "No first-party official document tied to this question was found." : "이 질문에 맞물린 1차 공식 문서를 찾지 못했습니다.");
      if (researchItems.length === 0) gaps.push(en ? "No research piece tied to this question was found." : "이 질문에 맞물린 연구기관 글을 찾지 못했습니다.");

      const checks = en
        ? [
            "Whether the prediction market holds this probability or returns to the level before the move.",
            "The next update of chokepoint transit, EU gas storage, power prices, Federal Reserve net liquidity, the MOVE index or Treasury auctions.",
            "Whether a new first-party official document or research piece on this question appears.",
          ]
        : [
            "예측시장 확률이 이번 변동 이전 수준으로 되돌아가는지, 아니면 이 수준을 유지하는지.",
            "해협 통과량, EU 가스 저장고, 전력 도매가, 미 연방준비제도 순유동성, MOVE 지수, 미 국채 입찰의 다음 갱신.",
            "이 질문에 걸린 1차 공식 문서나 연구기관 글이 새로 나오는지.",
          ];

      papers.push({
        lang,
        anchorKind: "live",
        title: primary.question,
        place: en ? "Live market, physical and macro snapshot" : "실시간 시장·실물·거시 스냅샷",
        dateLabel,
        verdict: null,
        counts: {
          checked: 0,
          confirmed: 0,
          likely: 0,
          noData: gaps.length,
          articles: articles.length,
          official: officialDocs.length,
          research: researchItems.length,
          markets: marketRows.length,
          signals: signalRows.length,
        },
        marketRows,
        signalRows,
        marketState,
        signalState,
        snapshotId: `live:${primary.id}:${hashId(`${snapshotBase}|${primary.id}|${articles.map((a) => a.url).join(",")}|${officialDocs.map((d) => d.url).join(",")}|${researchItems.map((r) => r.url).join(",")}`)}`,
        officialDocs: officialDocs.map((d) => ({ org: d.org, title: d.title, date: d.date, url: d.url, summary: d.summary })),
        researchItems,
        articles: articles.map((a) => ({ org: a.org, title: a.title, date: a.date, url: a.url, summary: a.summary })),
        gaps,
        checks,
      });
      options.push({ id: primary.id, title: primary.question, question: primary.question });
    }
    return { papers, options, snapshotId: `live:${hashId(snapshotBase)}`, intel };
  }

  // 급변 질문이 없을 때 — 실물·거시 지표와 1차 공식 원문만으로 한 편
  const queryText = [
    ...signalRows.map((s) => `${s.label} ${s.detail}`),
    ...intel.dispatches.map((d) => `${d.title} ${d.agency}`),
  ].join(" ");
  const query = tokens(queryText);
  const officialDocs = officialDocsOf(null, records, query, lang, now);
  const baseResearch = researchItemsOf(research, query, lang, 2);
  const baseUrls = new Set(baseResearch.map((row) => row.url).filter((url): url is string => Boolean(url)));
  const alliedResearch = alliedNuclearResearchItemsForText(queryText, en, 2).filter((row) => !baseUrls.has(row.url));
  const researchItems = [...baseResearch, ...alliedResearch];
  const gaps: string[] = [];
  if (marketState === "unavailable") gaps.push(en ? "Prediction-market data was unavailable." : "예측시장 자료를 받지 못했습니다.");
  if (marketState === "empty") gaps.push(en ? "No prediction market moved beyond the threshold in the last 24 hours." : "최근 24시간 안에 기준을 넘어 움직인 예측시장 질문이 없습니다.");
  if (signalState === "unavailable") gaps.push(en ? "Physical and macro feeds were unavailable." : "실물·거시 자료를 받지 못했습니다.");
  if (signalState === "empty") gaps.push(en ? "No physical or macro indicator crossed its threshold." : "기준을 넘는 실물·거시 이상 신호가 없습니다.");
  if (researchItems.length === 0) gaps.push(en ? "No research piece tied to today's signals was found." : "오늘 지표에 맞물린 연구기관 글을 찾지 못했습니다.");
  const checks = en
    ? [
        "Whether a prediction-market question moves beyond the threshold in the next 24 hours.",
        "The next update of chokepoint transit, EU gas storage, power prices, Federal Reserve net liquidity, the MOVE index or Treasury auctions.",
        "Whether a new first-party official document appears in the coming days.",
      ]
    : [
        "다음 24시간 안에 기준을 넘어 움직이는 예측시장 질문이 나오는지.",
        "해협 통과량, EU 가스 저장고, 전력 도매가, 미 연방준비제도 순유동성, MOVE 지수, 미 국채 입찰의 다음 갱신.",
        "며칠 안에 새 1차 공식 문서가 나오는지.",
      ];
  papers.push({
    lang,
    anchorKind: "live",
    title: en ? "Today's physical, macro and official record" : "오늘의 실물·거시·공식 원문 기록",
    place: en ? "Live market, physical and macro snapshot" : "실시간 시장·실물·거시 스냅샷",
    dateLabel,
    verdict: null,
    counts: {
      checked: 0,
      confirmed: 0,
      likely: 0,
      noData: gaps.length,
      articles: 0,
      official: officialDocs.length,
      research: researchItems.length,
      markets: 0,
      signals: signalRows.length,
    },
    marketRows: [],
    signalRows,
    marketState,
    signalState,
    snapshotId: `live:none:${hashId(`${snapshotBase}|${officialDocs.map((d) => d.url).join(",")}|${researchItems.map((r) => r.url).join(",")}`)}`,
    officialDocs: officialDocs.map((d) => ({ org: d.org, title: d.title, date: d.date, url: d.url, summary: d.summary })),
    researchItems,
    articles: [],
    gaps,
    checks,
  });
  options.push({ id: "overview", title: papers[0]!.title, question: "" });
  return { papers, options, snapshotId: `live:none:${hashId(snapshotBase)}`, intel };
}

/** 급변 마켓 목록에서 선택지 열쇠를 만든다 — 테스트·화면 공용 */
export function liveMoverKey(m: Pick<PolymarketMarket, "id">): string {
  return String(m.id);
}

/** 화면이 「실시간」 탭인지 가릴 때 쓰는 값 */
export function isLiveAnchor(kind: string | null | undefined): boolean {
  return kind === "live";
}
