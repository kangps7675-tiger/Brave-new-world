import {
  categoryForWeekday,
  normalizeDeepCategories,
  type DeepReportCategoryId,
} from "../deepReportCategories";
import { isValidEmail } from "../emailDigest";
import { resolveBriefLang } from "../emailGeo";
import type { DispatchDb, OutgoingMail } from "./dailyBriefingDispatch";
import type { DeepDraftStore, DeepNarrativeWriter } from "./deepReportAiNarrative";
import { deepDraftKeyOf } from "./deepReportDraftCache";
import { emailKey, loadDeepReportFeeds, loadDeepReportResearch, type DeepReportFeeds } from "./deepReportDispatch";
import type { NarrativeResearch } from "./deepReportNarrative";
import { buildDeepReportMail, buildGroundedDeepReportMail, deepReportCategory } from "./deepReportMail";
import type { DeepDigestStore } from "./morningDeepDigest";
import type { UkraineEventSummary } from "../ukraineEvents/summary";

/**
 * 요일마다 한 분야씩 가는 정기 심층 보고서 — 하루 한 번(한국시간 07:30) 도는 크론의 순서.
 *
 * 1. 한국시간 오늘 요일의 분야를 고른다(월=외교·동맹 … 일=국내정치·지도부, `DEEP_REPORT_CATEGORIES`).
 * 2. 그 분야를 고른 구독자만 고른다 — `deep_report=1` + `deep_categories`에 그 분야.
 *    분야를 아직 안 고른 사람, 심층을 끈 사람, 확인 전(pending)인 사람에게는 가지 않는다.
 *    모닝 브리핑 상태(status)는 보지 않는다. 모닝 브리핑을 해지해도 심층 보고서는 계속 간다.
 * 3. 사이트의 읽기 API에서 화면과 같은 소식·공식 문서를 **언어별로 한 번만** 받아 메일을 만든다
 *    (`buildDeepReportMail` — 원문 링크가 있는 것만, 없으면 「현재 확인된 신규 항목 없음」).
 * 4. 같은 날짜·같은 분야·같은 구독자에게는 한 번만 보낸다. 두 겹으로 막는다:
 *    - Resend `Idempotency-Key: deep-weekly-{YYYY-MM-DD}-{category}-{subscriberKey}`
 *    - D1 `deep_report_sends`(date_key, category, email_key) — 보낸 뒤에만 한 줄 남긴다.
 *    실행 자체도 `deep_report_runs`(date_key, category)로 하루 한 번만 잡는다(10분 크론의 재시도 포함).
 * 5. 소식 원천을 **아예 못 받은** 언어는 그 언어 구독자에게 아무것도 보내지 않는다. 자료가 없어서인지
 *    우리가 못 받아서인지 받는 사람이 구별할 수 없기 때문이다(빈 보고서를 '신규 없음'으로 위장하지 않는다).
 *
 * D1·Resend·fetch는 부르는 쪽이 넣는다 — 이 파일은 그 셋만 쓰는 순수한 순서다(테스트는 가짜).
 */

export const DEEP_REPORT_CRON = "30 22 * * *";

/** 정기 보고서가 보는 창 — 지난 일주일(지난 같은 요일 이후) */
export const DEEP_REPORT_WINDOW_DAYS = 7;

const RETRY_GAP_MS = 15 * 60 * 1000;
const GIVE_UP_MS = 6 * 3_600_000;

export type DeepSubscriberRow = {
  email: string;
  /** 구독자가 저장한 언어 */
  lang: string;
  /** 접속 국가 — 판(한국어/영어)을 가른다 */
  country?: string | null;
  /** 받기로 한 분야(쉼표로 이은 id) */
  deep_categories?: string | null;
  /** 심층 보고서만 해지하는 열쇠 — 해지·분야 변경 링크에 쓴다 */
  deep_unsub_token?: string | null;
  /** 모닝 브리핑 상태 — active 면 아침 한 통에 심층 절로 실린다(따로 보내지 않는다) */
  status?: string | null;
};

export type WeeklyRunRow = {
  date_key: string;
  category: string;
  started_at: string;
  finished_at: string | null;
};

export type WeeklyDeepReportOptions = {
  db: DispatchDb;
  /** 확인·해지·웹 보기 링크의 공개 주소 */
  publicBase: string;
  /** Resend 키와 보내는 주소가 갖춰졌는가 */
  canSend: boolean;
  send: (mail: OutgoingMail) => Promise<{ ok: boolean; error?: string }>;
  /** 재료를 받아 올 사이트. 비우면 publicBase */
  feedBase?: string;
  now?: number;
  /** 같은 날짜·분야의 실행 기록과 발송 장부를 지우고 다시 보낸다(수동 재발송) */
  force?: boolean;
  /** 오늘 분야를 직접 지정한다(수동 발송·시험). 없으면 한국시간 요일로 정한다 */
  category?: DeepReportCategoryId;
  /** 보내지 않고 대상·제목만 확인한다(실행 기록도 남기지 않는다) */
  dryRun?: boolean;
  /** 아직 끝나지 않은 오늘 실행만 이어서 한다(10분 크론) */
  retryOnly?: boolean;
  fetchImpl?: typeof fetch;
  retryDelayMs?: number;
  log?: (message: string) => void;
  /** 내부 워커→사이트 읽기 API 인증 시크릿(INGEST_CRON_SECRET). 브라우저 호출은 비운다 */
  internalApiSecret?: string | null;
  /** 첨부한 근거로 7단 줄글을 쓰는 모델 호출 — 없으면 규칙 조립으로 내려간다 */
  narrativeWriter?: DeepNarrativeWriter;
  /** 같은 날·분야·언어의 원고를 재사용하는 저장소 — 구독자가 여럿이어도 호출은 한 번 */
  draftStore?: DeepDraftStore;
  /**
   * 아침 1통 통합 — 모닝 브리핑을 받는(active) 구독자에게는 따로 보내지 않고,
   * 원고·요약만 D1(`digestStore`)에 남겨 같은 시각 아침 메일의 절로 싣게 한다.
   * 기본 꺼짐(직접 부르는 테스트·수동 발송은 지금처럼 모두에게 한 통).
   */
  consolidateActive?: boolean;
  /** 아침 한 통이 읽을 심층 보고서 요약 — 없으면 저장하지 않는다 */
  digestStore?: DeepDigestStore;
  /**
   * 우크라이나 사건 지도의 숫자 요약을 읽어 오는 함수(VIINA). 전장·분쟁 분야 날에만 한 번 부른다.
   * 없거나 null을 돌려주면 지도 없이 나간다.
   */
  loadUkraineEvents?: () => Promise<UkraineEventSummary | null>;
};

export type WeeklyDeepReportResult = {
  skipped: boolean;
  reason?: string;
  dateKey?: string;
  /** 한국시간 요일(0=일) */
  weekday?: number;
  category?: DeepReportCategoryId;
  recipients?: number;
  sent?: number;
  failed?: number;
  /** 메일에 실린 소식·공식 문서 수(첫 통 기준) */
  news?: number;
  docs?: number;
  /** 언어별로 나간 통 수 */
  locales?: Record<string, number>;
  /** 아침 한 통으로 옮겨진(따로 보내지 않은) active 구독자 수 — consolidateActive 일 때만 */
  embedded?: number;
  /** 미리보기(dryRun)에서만 — 이번에 나갈 제목 예시 */
  preview?: { lang: "ko" | "en"; subject: string; news: number; docs: number }[];
  feedError?: string;
};

/** 한국시간 날짜 키와 요일 — 크론 시각(22:30 UTC)은 이미 다음 날 07:30 KST다 */
export function kstDay(now: number): { dateKey: string; weekday: number } {
  const kst = new Date(now + 9 * 3_600_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    dateKey: `${kst.getUTCFullYear()}-${pad(kst.getUTCMonth() + 1)}-${pad(kst.getUTCDate())}`,
    weekday: kst.getUTCDay(),
  };
}

/** 오늘 보낼 분야 — 한국시간 요일 하나에 분야 하나 */
export function weeklyCategoryFor(weekday: number): DeepReportCategoryId {
  return categoryForWeekday(weekday);
}

/**
 * 오늘 분야를 고른 구독자만 남긴다.
 * 분야 비교는 쉼표 문자열이 아니라 정규화한 목록으로 한다 — 'military'가 다른 낱말 안에 걸리는 일을 막는다.
 * 해지 열쇠가 없는 행(옛 데이터)은 링크를 만들 수 없으니 보내지 않는다.
 */
export function selectWeeklyRecipients(
  rows: readonly DeepSubscriberRow[],
  category: DeepReportCategoryId,
): DeepSubscriberRow[] {
  return rows.filter(
    (row) =>
      isValidEmail(row.email) &&
      Boolean(row.deep_unsub_token) &&
      normalizeDeepCategories(row.deep_categories).includes(category),
  );
}

/** 같은 날짜·분야·구독자에게는 한 통 — Resend 키와 D1 장부가 같은 값을 쓴다 */
export function weeklyIdempotencyKey(
  dateKey: string,
  category: DeepReportCategoryId,
  subscriberKey: string,
): string {
  return `deep-weekly-${dateKey}-${category}-${subscriberKey}`;
}

function trimBase(base: string): string {
  return base.replace(/\/+$/, "");
}

/** 해지 링크 — 일간 브리핑 열쇠와 다른 심층 전용 열쇠를 쓴다 */
function unsubscribeUrlFor(base: string, token: string): string {
  const url = new URL("/email/unsubscribe", base);
  url.searchParams.set("token", token);
  return url.toString();
}

/** 분야를 바꾸는 링크 — 정기 보고서 맨 아래에 둔다 */
function prefsUrlFor(base: string, token: string): string {
  const url = new URL("/email/deep-prefs", base);
  url.searchParams.set("token", token);
  return url.toString();
}

type Lang = "ko" | "en";

export async function runWeeklyDeepReports(
  options: WeeklyDeepReportOptions,
): Promise<WeeklyDeepReportResult> {
  const log = options.log ?? (() => {});
  if (!options.publicBase) return { skipped: true, reason: "no_public_base" };
  const base = trimBase(options.publicBase);
  const now = options.now ?? Date.now();
  const { dateKey, weekday } = kstDay(now);
  const category = options.category ?? weeklyCategoryFor(weekday);

  if (!options.dryRun && !options.canSend) {
    return { skipped: true, reason: "not_configured", dateKey, weekday, category };
  }

  if (!options.dryRun && options.retryOnly) {
    const existing = await options.db
      .prepare(
        `SELECT date_key, category, started_at, finished_at FROM deep_report_runs WHERE date_key = ?1 AND category = ?2`,
      )
      .bind(dateKey, category)
      .first<WeeklyRunRow>();
    // 오늘 실행 기록이 없거나 이미 끝났으면 이어서 할 것이 없다
    if (!existing || existing.finished_at) {
      return { skipped: true, reason: "nothing-to-retry", dateKey, weekday, category };
    }
  }

  // 1) 구독자 — 오늘 분야를 고른 사람만. 심층 보고서는 모닝 브리핑과 해지가 따로라 status로 자르지 않는다
  //    (모닝 브리핑을 해지한 사람도 deep_report=1이면 계속 받는다).
  //    consolidateActive(07:30 크론)일 때만: active(모닝 브리핑을 받는) 구독자는 따로 보내지 않고
  //    원고·요약을 남겨 같은 시각 아침 한 통의 심층 보고서 절로 옮긴다 — 아침에 두 통이 가지 않게.
  const subs = await options.db
    .prepare(
      `SELECT email, lang, country, status, deep_categories, deep_unsub_token
       FROM email_subscribers
       WHERE deep_report = 1`,
    )
    .all<DeepSubscriberRow>();
  const allRecipients = selectWeeklyRecipients(subs.results ?? [], category);
  const consolidate = options.consolidateActive === true;
  const embedded = consolidate ? allRecipients.filter((sub) => sub.status === "active") : [];
  const recipients = consolidate ? allRecipients.filter((sub) => sub.status !== "active") : allRecipients;

  // 2) 언어별 재료 — 받는 사람이 있는 언어만 부른다(없는 언어는 비용 0원)
  const fetchImpl = options.fetchImpl ?? fetch;
  const feedBase = trimBase(options.feedBase || base);
  const byLang: Record<Lang, DeepSubscriberRow[]> = {
    ko: allRecipients.filter((sub) => resolveBriefLang(sub.country, sub.lang) === "ko"),
    en: allRecipients.filter((sub) => resolveBriefLang(sub.country, sub.lang) !== "ko"),
  };
  const feeds = new Map<Lang, DeepReportFeeds>();
  for (const lang of ["ko", "en"] as const) {
    if (byLang[lang].length === 0) continue;
    feeds.set(
      lang,
      await loadDeepReportFeeds({
        base: feedBase,
        fetchImpl,
        lang,
        now,
        retryDelayMs: options.retryDelayMs,
        internalApiSecret: options.internalApiSecret,
      }),
    );
  }
  const feedOk = (lang: Lang) => feeds.get(lang)?.newsOk === true;
  // 같은 사안을 다룬 연구기관 인용 — 메일 2~4번 절이 쓴다. 못 받아도 메일은 나가고 그 자리를 비운다
  const ukraineEvents = category === "battlefield" && options.loadUkraineEvents ? await options.loadUkraineEvents().catch(() => null) : null;
  const researchByLang = new Map<Lang, NarrativeResearch>();
  for (const lang of ["ko", "en"] as const) {
    if (byLang[lang].length === 0 || feeds.get(lang)?.newsOk !== true) continue;
    researchByLang.set(
      lang,
      await loadDeepReportResearch({
        base: feedBase,
        fetchImpl,
        category,
        days: DEEP_REPORT_WINDOW_DAYS,
        retryDelayMs: options.retryDelayMs,
        internalApiSecret: options.internalApiSecret,
      }),
    );
  }
  const feedError = [...feeds.entries()]
    .filter(([, f]) => !f.newsOk)
    .map(([lang]) => `${lang} news feed unavailable`)
    .join("; ");

  // 3) 미리보기 — 아무것도 쓰지 않는다
  if (options.dryRun) {
    const preview: NonNullable<WeeklyDeepReportResult["preview"]> = [];
    for (const lang of ["ko", "en"] as const) {
      const f = feeds.get(lang);
      if (!f || byLang[lang].length === 0) continue;
      const mail = buildDeepReportMail({
        category,
        lang,
        news: f.news,
        docs: f.docs,
        now,
        publicBase: base,
        unsubscribeUrl: unsubscribeUrlFor(base, byLang[lang][0]!.deep_unsub_token ?? "0".repeat(64)),
        prefsUrl: prefsUrlFor(base, byLang[lang][0]!.deep_unsub_token ?? "0".repeat(64)),
        windowDays: DEEP_REPORT_WINDOW_DAYS,
        research: researchByLang.get(lang),
        ukraineEvents,
      });
      preview.push({ lang, subject: mail.subject, news: mail.pick.news, docs: mail.pick.docs });
    }
    return {
      skipped: false,
      reason: "dry-run",
      dateKey,
      weekday,
      category,
      recipients: recipients.length,
      sent: 0,
      failed: 0,
      locales: { ko: byLang.ko.length, en: byLang.en.length },
      preview,
      feedError: feedError || undefined,
    };
  }

  // 4) 오늘 실행 잠금 — 같은 날짜·분야는 한 번만. (10분 크론은 끝난 실행을 다시 잡지 않는다)
  if (options.force) {
    await options.db
      .prepare(`DELETE FROM deep_report_sends WHERE date_key = ?1 AND category = ?2`)
      .bind(dateKey, category)
      .run();
    await options.db
      .prepare(`DELETE FROM deep_report_runs WHERE date_key = ?1 AND category = ?2`)
      .bind(dateKey, category)
      .run();
  }
  const nowIso = new Date(now).toISOString();
  const claim = await options.db
    .prepare(
      `INSERT INTO deep_report_runs (date_key, category, started_at)
       VALUES (?1, ?2, ?3)
       ON CONFLICT(date_key, category) DO NOTHING`,
    )
    .bind(dateKey, category, nowIso)
    .run();
  const claimed = ((claim.meta as { changes?: number } | undefined)?.changes ?? 0) > 0;
  if (!claimed) {
    const existing = await options.db
      .prepare(
        `SELECT date_key, category, started_at, finished_at FROM deep_report_runs WHERE date_key = ?1 AND category = ?2`,
      )
      .bind(dateKey, category)
      .first<WeeklyRunRow>();
    if (!existing) {
      return { skipped: true, reason: "claim-failed", dateKey, weekday, category };
    }
    if (existing.finished_at) {
      return { skipped: true, reason: "already-sent", dateKey, weekday, category };
    }
    const started = Date.parse(existing.started_at);
    if (Number.isFinite(started) && now - started < RETRY_GAP_MS) {
      return { skipped: true, reason: "in-progress", dateKey, weekday, category };
    }
    if (Number.isFinite(started) && now - started > GIVE_UP_MS) {
      await options.db
        .prepare(
          `UPDATE deep_report_runs SET finished_at = ?1, error = 'gave-up'
           WHERE date_key = ?2 AND category = ?3 AND finished_at IS NULL`,
        )
        .bind(nowIso, dateKey, category)
        .run();
      return { skipped: true, reason: "gave-up", dateKey, weekday, category };
    }
    await options.db
      .prepare(
        `UPDATE deep_report_runs SET started_at = ?1, error = NULL
         WHERE date_key = ?2 AND category = ?3 AND finished_at IS NULL`,
      )
      .bind(nowIso, dateKey, category)
      .run();
  }

  const finish = async (patch: {
    recipients: number;
    sent: number;
    failed: number;
    news: number;
    docs: number;
    error: string | null;
    done: boolean;
  }) => {
    await options.db
      .prepare(
        `UPDATE deep_report_runs
         SET finished_at = ?1, recipient_count = ?2, sent = ?3, failed = ?4,
             news_count = ?5, doc_count = ?6, error = ?7
         WHERE date_key = ?8 AND category = ?9`,
      )
      .bind(
        patch.done ? new Date().toISOString() : null,
        patch.recipients,
        patch.sent,
        patch.failed,
        patch.news,
        patch.docs,
        patch.error,
        dateKey,
        category,
      )
      .run();
  };

  let sent = 0;
  let failed = 0;
  let lastError: string | null = null;
  let newsCount = 0;
  let docCount = 0;
  const locales: Record<string, number> = {};

  try {
    if (recipients.length === 0 && embedded.length === 0) {
      await finish({ recipients: 0, sent: 0, failed: 0, news: 0, docs: 0, error: null, done: true });
      return {
        skipped: false,
        reason: "no-recipients",
        dateKey,
        weekday,
        category,
        recipients: 0,
        sent: 0,
        failed: 0,
      };
    }
    // 소식을 하나도 못 받았으면 아무도 받지 않는다 — 못 받은 것을 '신규 없음'으로 적지 않는다
    if (!feedOk("ko") && !feedOk("en")) {
      await finish({
        recipients: recipients.length,
        sent: 0,
        failed: 0,
        news: 0,
        docs: 0,
        error: feedError || "feed_unavailable",
        done: false,
      });
      log(`deep report: ${feedError || "feed unavailable"} — nothing sent`);
      return {
        skipped: false,
        reason: "feed_unavailable",
        dateKey,
        weekday,
        category,
        recipients: recipients.length,
        sent: 0,
        failed: 0,
        feedError: feedError || "feed_unavailable",
      };
    }


    const digestTitle = (lang: Lang) => {
      const def = deepReportCategory(category);
      return lang === "ko" ? def.ko : def.en;
    };
    const saveDigest = async (lang: Lang, from: "ai" | "cache" | "rules", narrative: { summary: string; sections: unknown[] }) => {
      if (!options.digestStore) return;
      await options.digestStore.put({
        dateKey,
        category,
        lang,
        title: digestTitle(lang),
        summary: narrative.summary.slice(0, 600),
        sections: narrative.sections.length,
        source: from === "rules" ? "rules" : "ai",
      });
    };

    // 모닝 브리핑(active)으로 옮겨진 구독자만 있는 언어 — 따로 보내지 않고 원고·요약만 남긴다.
    // 같은 날·분야·언어 원고는 초안 저장소에서 다시 쓰므로 구독자가 여럿이어도 모델 호출은 한 번이다.
    for (const lang of ["ko", "en"] as const) {
      const hasStandalone = recipients.some(
        (sub) => (resolveBriefLang(sub.country, sub.lang) === "ko" ? "ko" : "en") === lang,
      );
      if (hasStandalone || byLang[lang].length === 0) continue;
      const feed = feeds.get(lang);
      if (!feed || !feed.newsOk) continue;
      const first = byLang[lang][0]!;
      const token = first.deep_unsub_token!;
      const built = await buildGroundedDeepReportMail(
        {
          category,
          lang,
          news: feed.news,
          docs: feed.docs,
          now,
          publicBase: base,
          unsubscribeUrl: unsubscribeUrlFor(base, token),
          prefsUrl: prefsUrlFor(base, token),
          windowDays: DEEP_REPORT_WINDOW_DAYS,
          research: researchByLang.get(lang),
          ukraineEvents,
        },
        {
          writer: options.narrativeWriter,
          store: options.draftStore,
          draftKey: deepDraftKeyOf(now, category, lang),
          log,
        },
      );
      await saveDigest(lang, built.narrativeFrom, built.narrative);
      newsCount = Math.max(newsCount, built.mail.pick.news);
      docCount = Math.max(docCount, built.mail.pick.docs);
    }

    for (const sub of recipients) {
      const lang: Lang = resolveBriefLang(sub.country, sub.lang) === "ko" ? "ko" : "en";
      const feed = feeds.get(lang);
      if (!feed || !feed.newsOk) {
        failed += 1;
        lastError = `${lang} news feed unavailable`;
        continue;
      }
      const token = sub.deep_unsub_token!;
      const key = await emailKey(sub.email);
      // 이미 보낸 구독자는 건너뛴다(장부). Resend가 같은 키를 한 번 더 막는다
      const done = await options.db
        .prepare(
          `SELECT sent_at FROM deep_report_sends WHERE date_key = ?1 AND category = ?2 AND email_key = ?3`,
        )
        .bind(dateKey, category, key)
        .first<{ sent_at: string }>();
      if (done) continue;

      const prefsUrl = prefsUrlFor(base, token);
      // 같은 날·분야·언어의 원고는 저장소에서 다시 쓴다 — 구독자마다 모델을 부르지 않는다
      const { mail, narrativeFrom, narrative } = await buildGroundedDeepReportMail(
        {
          category,
          lang,
          news: feed.news,
          docs: feed.docs,
          now,
          publicBase: base,
          unsubscribeUrl: unsubscribeUrlFor(base, token),
          prefsUrl,
          windowDays: DEEP_REPORT_WINDOW_DAYS,
          research: researchByLang.get(lang),
          ukraineEvents,
        },
        {
          writer: options.narrativeWriter,
          store: options.draftStore,
          draftKey: deepDraftKeyOf(now, category, lang),
          log,
        },
      );
      await saveDigest(lang, narrativeFrom, narrative);
      if (lang === "ko") {
        newsCount = Math.max(newsCount, mail.pick.news);
        docCount = Math.max(docCount, mail.pick.docs);
      } else if (newsCount === 0 && docCount === 0) {
        newsCount = mail.pick.news;
        docCount = mail.pick.docs;
      }
      const result = await options.send({
        to: sub.email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        headers: {
          "List-Unsubscribe": `<${unsubscribeUrlFor(base, token)}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        idempotencyKey: weeklyIdempotencyKey(dateKey, category, key),
      });
      if (!result.ok) {
        failed += 1;
        lastError = result.error ?? "send_failed";
        log(`deep report send failed (${category}): ${lastError}`);
        continue;
      }
      sent += 1;
      locales[lang] = (locales[lang] ?? 0) + 1;
      // 보낸 뒤에만 장부에 남긴다 — 실패한 통은 다음 재시도가 다시 보낼 수 있어야 한다
      await options.db
        .prepare(
          `INSERT INTO deep_report_sends
             (date_key, category, email_key, sent_at, subject, idempotency_key, news_count, doc_count)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
           ON CONFLICT(date_key, category, email_key) DO NOTHING`,
        )
        .bind(
          dateKey,
          category,
          key,
          new Date().toISOString(),
          mail.subject,
          weeklyIdempotencyKey(dateKey, category, key),
          mail.pick.news,
          mail.pick.docs,
        )
        .run();
    }

    const done = failed === 0;
    const totalRecipients = recipients.length + embedded.length;
    await finish({
      recipients: totalRecipients,
      sent,
      failed,
      news: newsCount,
      docs: docCount,
      error: lastError,
      done,
    });
    return {
      skipped: false,
      reason: !done ? "partial" : "sent",
      dateKey,
      weekday,
      category,
      recipients: totalRecipients,
      sent,
      failed,
      embedded: embedded.length > 0 ? embedded.length : undefined,
      news: newsCount,
      docs: docCount,
      locales: Object.keys(locales).length > 0 ? locales : undefined,
      feedError: feedError || undefined,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "deep report failed";
    await finish({
      recipients: recipients.length,
      sent,
      failed,
      news: newsCount,
      docs: docCount,
      error: message.slice(0, 300),
      done: false,
    });
    log(`deep report: ${message}`);
    return {
      skipped: false,
      reason: "error",
      dateKey,
      weekday,
      category,
      recipients: recipients.length,
      sent,
      failed,
    };
  }
}
