import { normalizeDeepCategories, type DeepReportCategoryId } from "../deepReportCategories";
import { mergeDocLists, recentDocsQuery, standingDocsQuery } from "../officialDocs/docWindows";
import { resolveBriefLang } from "../emailGeo";
import type { NewsStreamItem } from "../news/types";
import type { PolledDoc } from "../officialDocs/matchPolled";
import { docsFromPayload, newsFromPayload } from "./briefFeeds";
import { fetchJson, type DispatchDb, type OutgoingMail } from "./dailyBriefingDispatch";
import type { DeepDraftStore, DeepNarrativeWriter } from "./deepReportAiNarrative";
import { deepDraftKeyOf, d1DeepDraftStore } from "./deepReportDraftCache";
import { buildGroundedDeepReportMail } from "./deepReportMail";
import type { NarrativeResearch, NarrativeResearchQuote } from "./deepReportNarrative";

/**
 * 확인 직후 보내는 심층 보고서 묶음 — 고른 분야마다 한 통씩.
 *
 * 재료는 화면과 같은 읽기 API 두 곳(`/api/news-stream`, `/api/official-docs`)에서 한 번만 받아
 * 모든 분야가 나눠 쓴다(분야가 7개여도 사이트는 두 번만 부른다).
 *
 * 원천을 아예 못 받으면 **아무것도 보내지 않는다**. 그때 「현재 확인된 신규 항목 없음」을 보내면
 * 자료가 없어서가 아니라 우리가 못 받아서인데, 받는 사람은 그 둘을 구별할 수 없기 때문이다.
 *
 * 보내는 쪽(D1·Resend)은 부르는 쪽이 넣는다 — 여기는 순서만 있는 순수 함수다.
 */

export type DeepReportFeeds = {
  news: NewsStreamItem[];
  docs: PolledDoc[];
  /** 소식 원천을 받았는가 — 못 받았으면 발송하지 않는다 */
  newsOk: boolean;
  /** 문서 원천을 받았는가 — 못 받아도 문서 칸만 비고 발송은 한다 */
  docsOk: boolean;
};

export type DeepReportSendOptions = {
  /** 사이트 주소(확인·해지 링크와 같은 곳) */
  publicBase: string;
  /** 재료를 받아 올 사이트 주소. 비우면 publicBase */
  feedBase?: string;
  canSend: boolean;
  send: (mail: OutgoingMail) => Promise<{ ok: boolean; error?: string }>;
  now?: number;
  fetchImpl?: typeof fetch;
  retryDelayMs?: number;
  log?: (message: string) => void;
  /** 내부 워커→사이트 읽기 API 인증 시크릿(INGEST_CRON_SECRET). 브라우저 호출은 비운다 */
  internalApiSecret?: string | null;
  /** 첨부한 근거로 7단 줄글을 쓰는 모델 호출 — 없으면 규칙 조립으로 내려간다 */
  narrativeWriter?: DeepNarrativeWriter;
  /** 같은 날·분야·언어의 원고를 재사용하는 저장소 — 없으면 매번 쓴다 */
  draftStore?: DeepDraftStore;
  /** 원고 저장소를 직접 만들 때 쓰는 D1 — 없으면 저장하지 않는다 */
  db?: DispatchDb;
};

export type DeepReportSendTarget = {
  email: string;
  /** 구독자가 저장한 언어(국가와 함께 판을 가른다) */
  lang: string;
  country?: string | null;
  /** 저장된 분야(쉼표로 이은 id 또는 배열) */
  categories: unknown;
  /** 심층 보고서만 해지하는 링크 */
  unsubscribeUrl: string;
};

export type DeepReportSendResult = {
  /** 실제로 나간 통 수 */
  sent: number;
  failed: number;
  /** 분야별 결과 — ok=false면 이유가 error에 있다 */
  categories: { category: DeepReportCategoryId; ok: boolean; error?: string }[];
  /** 받는 사람에게 간 언어 */
  lang?: "ko" | "en";
  reason?: string;
};

const DOC_DAYS = 30;

/** 사이트가 돌려주는 연구기관 글 한 건 — 모양이 뭐든 여기서 걸러 쓴다 */
type ResearchMember = {
  source?: unknown;
  title?: unknown;
  url?: unknown;
  at?: unknown;
  citations?: { quote?: unknown }[];
  /** 글에 붙은 요약 — 메일 본문이 문장의 앞뒤 맥락을 읽는 재료 */
  summary?: unknown;
};

/** 한 글에 붙는 요약의 한도. 메일의 주석과 모델 프롬프트가 같이 쓴다 */
const MAX_RESEARCH_SUMMARY = 900;

/** 구독자 키 — 주소를 그대로 키에 싣지 않으려고 해시 앞 16바이트만 쓴다(하루 1통 잠금·재발송 방지에 쓴다) */
export async function emailKey(email: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/** 분야가 7개여도 사이트는 두 번만 부른다 — 한 번 받아 모든 분야가 나눠 쓴다 */
export async function loadDeepReportFeeds(input: {
  base: string;
  fetchImpl: typeof fetch;
  lang: "ko" | "en";
  now: number;
  retryDelayMs?: number;
  /** 내부 워커→사이트 읽기 API 인증 시크릿(INGEST_CRON_SECRET). 브라우저 호출은 비운다 */
  internalApiSecret?: string | null;
}): Promise<DeepReportFeeds> {
  const base = input.base.replace(/\/+$/, "");
  const retryDelayMs = input.retryDelayMs ?? 500;
  const [newsRaw, docsRaw, standingRaw] = await Promise.all([
    // live=1 — 사이트가 아직 모으는 중(warming)이면 빈 목록이 온다. 메일은 기다릴 수 있으니 실제 기사를 받아 온다
    fetchJson(`${base}/api/news-stream?lang=${input.lang}&live=1`, input.fetchImpl, 20_000, 2, retryDelayMs, input.internalApiSecret).catch(() => null),
    fetchJson(`${base}${recentDocsQuery(DOC_DAYS)}`, input.fetchImpl, 12_000, 2, retryDelayMs, input.internalApiSecret).catch(() => null),
    fetchJson(`${base}${standingDocsQuery()}`, input.fetchImpl, 12_000, 1, retryDelayMs, input.internalApiSecret).catch(() => null),
  ]);
  const news = newsRaw ? newsFromPayload(newsRaw) : [];
  const docs = mergeDocLists(docsFromPayload(docsRaw), docsFromPayload(standingRaw ?? { docs: [] }));
  return {
    news,
    docs,
    // 200인데 기사가 0건인 날은 정상이다(조용한 날). 못 받은 것(null)만 실패로 본다.
    newsOk: newsRaw !== null,
    docsOk: docsRaw !== null,
  };
}

/**
 * 같은 사안을 서로 다른 기관이 다룬 글 묶음 — 메일 2~4번 절의 인용이 여기서 온다.
 * 사이트의 `/api/deep-report-sources?cluster=1`이 이미 낱말 겹침과 기관 수를 확인해 돌려준다.
 *
 * 묶음(기관 2곳 이상)이 없으면 분야의 최근 연구기관 글 1~3건을 인용문과 함께 받아 온다.
 * 기관 한 곳만으로는 교차 분석이라 부르지 않지만, 그 글을 통째로 비우는 것보다는 낫다 —
 * 메일이 「한 곳의 분석이므로 다른 기관과 교차 비교는 아직 못 했습니다」라고 밝힌다.
 *
 * 못 받으면 `unavailable`, 받았는데 쓸 글이 없으면 `empty` — 둘을 같은 '자료 없음'으로 뭉개지 않는다.
 */
export async function loadDeepReportResearch(input: {
  base: string;
  fetchImpl: typeof fetch;
  category: DeepReportCategoryId;
  days: number;
  retryDelayMs?: number;
  /** 사이트가 연구기관 피드를 모으는 시간. 확인 직후 묶음은 짧게 기다리고 비워 둔다 */
  timeoutMs?: number;
  /** 내부 워커→사이트 읽기 API 인증 시크릿(INGEST_CRON_SECRET). 브라우저 호출은 비운다 */
  internalApiSecret?: string | null;
}): Promise<NarrativeResearch> {
  const base = input.base.replace(/\/+$/, "");
  const days = Math.max(1, Math.min(60, Math.round(input.days)));
  const timeoutMs = input.timeoutMs ?? 20_000;
  const retryDelayMs = input.retryDelayMs ?? 500;
  const clusterUrl = `${base}/api/deep-report-sources?category=${encodeURIComponent(input.category)}&days=${days}&cluster=1&minOrgs=2`;

  /** 같은 기관 글은 한 줄로 — 기관마다 첫 글의 인용문만 쓴다 */
  const collect = (members: readonly ResearchMember[]): NarrativeResearchQuote[] => {
    const quotes: NarrativeResearchQuote[] = [];
    for (const member of members) {
      const source = typeof member.source === "string" ? member.source.trim() : "";
      const title = typeof member.title === "string" ? member.title.trim() : "";
      const link = typeof member.url === "string" ? member.url.trim() : "";
      const at = typeof member.at === "string" ? member.at : "";
      if (!source || !title || !/^https?:\/\//i.test(link) || !Number.isFinite(Date.parse(at))) continue;
      if (quotes.some((q) => q.org === source)) continue;
      const sentences = (member.citations ?? [])
        .map((c) => (typeof c?.quote === "string" ? c.quote.trim() : ""))
        .filter(Boolean)
        .slice(0, 3);
      // 글이 실어 온 요약이 있으면 문장마다 같이 넘긴다. 인용 표지는 확인된 문장에만 붙는다
      const summary = typeof member.summary === "string" ? member.summary.trim().slice(0, MAX_RESEARCH_SUMMARY) : "";
      for (const quote of sentences) quotes.push({ org: source, title, url: link, at, quote, ...(summary ? { summary } : {}) });
      if (new Set(quotes.map((q) => q.org)).size >= 3) break;
    }
    return quotes;
  };

  try {
    // 첫 호출은 사이트가 연구기관 피드 40여 곳을 모으느라 늦다. 한 번만 기다리고, 실패하면 그 자리를 비운다
    const payload = (await fetchJson(clusterUrl, input.fetchImpl, timeoutMs, 1, retryDelayMs, input.internalApiSecret)) as {
      clusters?: { orgs?: unknown; members?: ResearchMember[] }[];
    };
    const clusters = Array.isArray(payload?.clusters) ? payload.clusters : [];
    const ranked = clusters
      .map((cluster) => ({ cluster, orgs: typeof cluster.orgs === "number" ? cluster.orgs : 0 }))
      .sort((a, b) => b.orgs - a.orgs || (b.cluster.members?.length ?? 0) - (a.cluster.members?.length ?? 0));
    const quotes = collect(ranked[0]?.cluster.members ?? []);
    if (quotes.length > 0) return { state: "ok", quotes };

    // 묶음이 없다 — 분야의 최근 글 1~3건이라도 인용문이 있으면 싣는다(한 곳 분석임을 메일이 밝힌다)
    const plainUrl = `${base}/api/deep-report-sources?category=${encodeURIComponent(input.category)}&days=${days}`;
    let plain: { items?: ResearchMember[] };
    try {
      plain = (await fetchJson(plainUrl, input.fetchImpl, timeoutMs, 1, retryDelayMs, input.internalApiSecret)) as { items?: ResearchMember[] };
    } catch {
      // 묶음도 없고 한 곳 목록도 못 받았다 — '자료 없음'이 아니라 '못 받음'이다
      return { state: "unavailable", quotes: [] };
    }
    const single = collect(Array.isArray(plain?.items) ? plain.items : []);
    return single.length > 0
      ? { state: "ok", quotes: single, singleOrg: new Set(single.map((q) => q.org)).size < 2 }
      : { state: "empty", quotes: [] };
  } catch {
    return { state: "unavailable", quotes: [] };
  }
}

/** 고른 분야마다 한 통씩 만들이 보낸다. 원천을 아예 못 받았으면 보내지 않고 이유를 돌려준다. */
export async function sendDeepReportBatch(
  options: DeepReportSendOptions,
  target: DeepReportSendTarget,
): Promise<DeepReportSendResult> {
  const log = options.log ?? (() => {});
  if (!options.canSend) return { sent: 0, failed: 0, categories: [], reason: "not_configured" };
  if (!options.publicBase) return { sent: 0, failed: 0, categories: [], reason: "no_public_base" };
  const categories = normalizeDeepCategories(target.categories);
  if (categories.length === 0) return { sent: 0, failed: 0, categories: [], reason: "no_categories" };

  const now = options.now ?? Date.now();
  const lang: "ko" | "en" = resolveBriefLang(target.country, target.lang) === "ko" ? "ko" : "en";
  const base = (options.feedBase || options.publicBase).replace(/\/+$/, "");
  const feeds = await loadDeepReportFeeds({
    base,
    fetchImpl: options.fetchImpl ?? fetch,
    lang,
    now,
    retryDelayMs: options.retryDelayMs,
    internalApiSecret: options.internalApiSecret,
  });
  if (!feeds.newsOk) {
    log("deep report: news feed unavailable — nothing sent");
    return { sent: 0, failed: 0, categories: [], lang, reason: "feed_unavailable" };
  }
  if (!feeds.docsOk) log("deep report: docs feed unavailable — sending without documents");

  const key = await emailKey(target.email);
  const out: DeepReportSendResult = { sent: 0, failed: 0, categories: [], lang };
  for (const category of categories) {
    const research = await loadDeepReportResearch({
      base,
      fetchImpl: options.fetchImpl ?? fetch,
      category,
      days: 7,
      retryDelayMs: options.retryDelayMs,
      timeoutMs: 6_000,
      internalApiSecret: options.internalApiSecret,
    });
    // 첨부하는 보도·문서·연구기관 인용만 넘겨 7단 줄글을 쓴다. 같은 날·분야·언어의 원고는 저장소에서 다시 쓴다
    const { mail } = await buildGroundedDeepReportMail(
      {
        category,
        lang,
        news: feeds.news,
        docs: feeds.docs,
        now,
        publicBase: options.publicBase,
        unsubscribeUrl: target.unsubscribeUrl,
        first: true,
        research,
      },
      {
        writer: options.narrativeWriter,
        store: options.draftStore ?? (options.db ? d1DeepDraftStore(options.db, log) : undefined),
        draftKey: deepDraftKeyOf(now, category, lang),
        log,
      },
    );
    const result = await options.send({
      to: target.email,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      headers: {
        "List-Unsubscribe": `<${target.unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
      // 같은 주소·같은 분야는 한 번만 — 확인 링크를 다시 눌러도 두 통이 되지 않게.
      idempotencyKey: `straitdesk-deep-welcome-${key}-${category}`,
    });
    if (result.ok) out.sent += 1;
    else {
      out.failed += 1;
      log(`deep report send failed (${category}): ${result.error ?? "unknown"}`);
    }
    out.categories.push({ category, ok: result.ok, error: result.ok ? undefined : result.error ?? "send_failed" });
  }
  return out;
}
