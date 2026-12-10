import { normalizeDeepCategories, type DeepReportCategoryId } from "../deepReportCategories";
import { mergeDocLists, recentDocsQuery, standingDocsQuery } from "../officialDocs/docWindows";
import { resolveBriefLang } from "../emailGeo";
import type { NewsStreamItem } from "../news/types";
import type { PolledDoc } from "../officialDocs/matchPolled";
import { docsFromPayload, newsFromPayload } from "./briefFeeds";
import { fetchJson, type OutgoingMail } from "./dailyBriefingDispatch";
import { buildDeepReportMail } from "./deepReportMail";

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
}): Promise<DeepReportFeeds> {
  const base = input.base.replace(/\/+$/, "");
  const retryDelayMs = input.retryDelayMs ?? 500;
  const [newsRaw, docsRaw, standingRaw] = await Promise.all([
    fetchJson(`${base}/api/news-stream?lang=${input.lang}`, input.fetchImpl, 12_000, 2, retryDelayMs).catch(() => null),
    fetchJson(`${base}${recentDocsQuery(DOC_DAYS)}`, input.fetchImpl, 12_000, 2, retryDelayMs).catch(() => null),
    fetchJson(`${base}${standingDocsQuery()}`, input.fetchImpl, 12_000, 1, retryDelayMs).catch(() => null),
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
  });
  if (!feeds.newsOk) {
    log("deep report: news feed unavailable — nothing sent");
    return { sent: 0, failed: 0, categories: [], lang, reason: "feed_unavailable" };
  }
  if (!feeds.docsOk) log("deep report: docs feed unavailable — sending without documents");

  const key = await emailKey(target.email);
  const out: DeepReportSendResult = { sent: 0, failed: 0, categories: [], lang };
  for (const category of categories) {
    const mail = buildDeepReportMail({
      category,
      lang,
      news: feeds.news,
      docs: feeds.docs,
      now,
      publicBase: options.publicBase,
      unsubscribeUrl: target.unsubscribeUrl,
      first: true,
    });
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
