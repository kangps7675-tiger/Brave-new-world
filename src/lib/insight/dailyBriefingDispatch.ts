import {
  EMAIL_DIGEST_CRON,
  buildDigest,
  digestWindow,
  emailActionUrl,
  type DigestLang,
} from "../emailDigest";
import {
  pickDigestIncidents,
  pickDigestQuotes,
  type NgaDigestRow,
  type QuoteDigestRow,
  type UkmtoDigestRow,
} from "../emailDigestPick";
import { briefForEmail } from "./briefForEmail";
import { buildBriefFromFeeds, docsFromPayload, newsFromPayload, primarySourcesFromDocs } from "./briefFeeds";
import { resolveBriefRef } from "./briefEmailResolve";
import type { KoreaBrief } from "./koreaBrief";
import { buildBriefMail, countBriefItems } from "./koreaBriefMail";
import type { PrimarySourceInput } from "./primarySources";

/**
 * 하루 한 번 가는 메일의 발송 순서 — 접수·확인·해지와 분리해 여기서만 정한다.
 *
 * 1. 같은 한국시간 날짜의 실행 기록을 먼저 잡는다(email_digest_runs). 화면·워커가 같이 돌아도 하루 한 번.
 * 2. 사이트의 읽기 API에서 화면과 같은 뉴스·공식 문서를 받아 「매일 아침 브리핑」을 만든다.
 * 3. 못 만들면(원천 장애·새 소식 없음) 해상 요약으로 대신하고, 그것도 없으면 빈 메일을 보내지 않는다.
 * 4. 구독자마다 다른 해지 링크와 List-Unsubscribe 헤더를 달고, 같은 날짜·같은 주소에는 한 번만 보낸다.
 *
 * D1·Resend·fetch는 부르는 쪽이 넣는다(워커는 실제 서비스, 테스트는 가짜) — 이 파일은 그 셋만 쓰는 순수한 순서다.
 */

export { EMAIL_DIGEST_CRON };

const RETRY_GAP_MS = 15 * 60 * 1000;
const GIVE_UP_MS = 6 * 3_600_000;

type ResultList<T> = { results?: T[] };

export type DispatchStmt = {
  bind(...values: unknown[]): DispatchStmt;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<ResultList<T>>;
  run(): Promise<{ meta?: { changes?: number } }>;
};

export type DispatchDb = { prepare(sql: string): DispatchStmt };

export type OutgoingMail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers: Record<string, string>;
  idempotencyKey: string;
};

export type DispatchOptions = {
  db: DispatchDb;
  /** 확인·해지·웹 보기 링크의 공개 주소 */
  publicBase: string;
  /** Resend 키와 보내는 주소가 갖춰졌는가 */
  canSend: boolean;
  send: (mail: OutgoingMail) => Promise<{ ok: boolean; error?: string }>;
  /** 브리핑 재료를 받아 올 사이트. 비우면 publicBase */
  feedBase?: string;
  now?: number;
  force?: boolean;
  retryOnly?: boolean;
  briefEnabled?: boolean;
  digestEnabled?: boolean;
  fetchImpl?: typeof fetch;
  log?: (message: string) => void;
};

export type DailyDispatchResult = {
  skipped: boolean;
  reason?: string;
  dateKey?: string;
  /** 이번 발송의 본문: 매일 아침 브리핑(brief) 또는 대체 해상 요약(maritime) */
  mode?: "brief" | "maritime";
  /** 브리핑에 실린 새 소식·공식 문서 수 */
  news?: number;
  docs?: number;
  incidents?: number;
  quotes?: number;
  recipients?: number;
  sent?: number;
  failed?: number;
  /** 브리핑 원천을 못 받았을 때의 이유(해상 요약으로 대신 나갔다는 뜻) */
  briefError?: string;
};

type SubRow = { email: string; lang: string; status: string; unsub_token: string };
type RunRow = { window_date: string; started_at: string; finished_at: string | null };

type BriefLoad = {
  brief: KoreaBrief | null;
  primarySources: PrimarySourceInput[];
  error: string | null;
};

const langOf = (raw: unknown): DigestLang => (raw === "en" ? "en" : "ko");
const trimBase = (base: string) => base.replace(/\/+$/, "");

async function emailKey(email: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

async function fetchJson(url: string, fetchImpl: typeof fetch, timeoutMs = 15_000): Promise<unknown> {
  const res = await fetchImpl(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`feed ${res.status} ${new URL(url).pathname}`);
  return res.json();
}

/**
 * 사이트의 읽기 API에서 화면과 같은 뉴스·공식 문서를 받아 브리핑을 세운다.
 * 원천이 죽어 있으면 error만 남기고 brief=null — 부르는 쪽이 해상 요약으로 대신한다(메일을 통째로 건너뛰지 않는다).
 */
async function loadDailyBrief(
  base: string,
  now: number,
  fetchImpl: typeof fetch,
): Promise<BriefLoad> {
  try {
    const [newsRaw, docsRaw] = await Promise.all([
      fetchJson(`${base}/api/news-stream?lang=ko`, fetchImpl),
      // 메일은 최신 24시간만 싣는다 — 하루치만 받아 오고, 정확한 24시간 문턱은 briefForEmail이 다시 긋는다.
      fetchJson(`${base}/api/official-docs?days=1`, fetchImpl),
    ]);
    const news = newsFromPayload(newsRaw);
    const docs = docsFromPayload(docsRaw);
    const brief = buildBriefFromFeeds({ news, docs, now });
    return { brief, primarySources: primarySourcesFromDocs(docs, now, { days: 1, max: 12 }), error: null };
  } catch (error) {
    return {
      brief: null,
      primarySources: [],
      error: (error instanceof Error ? error.message : "brief feed failed").slice(0, 180),
    };
  }
}

async function loadIncidents(
  db: DispatchDb,
  window: { startMs: number; endMs: number },
  lang: DigestLang,
) {
  const since = new Date(window.startMs - 3_600_000).toISOString();
  const uk = await db
    .prepare(
      `SELECT id, incident_type_name, place, region, vessel_name, vessel_type,
              utc_date_of_incident, utc_date_created, first_seen_at, lat, lng
       FROM ukmto_incidents
       WHERE first_seen_at IS NOT NULL AND first_seen_at >= ?1
       ORDER BY first_seen_at DESC
       LIMIT 80`,
    )
    .bind(since)
    .all<{
      id: string;
      incident_type_name: string;
      place: string | null;
      region: string | null;
      vessel_name: string | null;
      vessel_type: string | null;
      utc_date_of_incident: string | null;
      utc_date_created: string | null;
      first_seen_at: string | null;
      lat: number;
      lng: number;
    }>();
  const nga = await db
    .prepare(
      `SELECT id, description, warning_date, lat, lng
       FROM navarea_features
       WHERE source = 'nga' AND warning_date >= ?1
       ORDER BY warning_date DESC
       LIMIT 200`,
    )
    .bind(since)
    .all<{
      id: string;
      description: string;
      warning_date: string;
      lat: number | null;
      lng: number | null;
    }>();
  const ukmto: UkmtoDigestRow[] = (uk.results ?? []).map((r) => ({
    id: r.id,
    incidentTypeName: r.incident_type_name,
    place: r.place,
    region: r.region,
    vesselName: r.vessel_name,
    vesselType: r.vessel_type,
    utcDateOfIncident: r.utc_date_of_incident,
    utcDateCreated: r.utc_date_created,
    firstSeenAt: r.first_seen_at,
    lat: r.lat,
    lng: r.lng,
  }));
  const ngaRows: NgaDigestRow[] = (nga.results ?? []).map((r) => ({
    id: r.id,
    description: r.description,
    warningDate: r.warning_date,
    lat: r.lat,
    lng: r.lng,
  }));
  return pickDigestIncidents(ukmto, ngaRows, window, lang);
}

async function loadQuotes(db: DispatchDb, window: { startMs: number; endMs: number }) {
  const since = new Date(window.startMs).toISOString();
  const until = new Date(window.endMs).toISOString();
  const rows = await db
    .prepare(
      `SELECT region, rate_pct, rate_high_pct, rate_prev_pct, direction, outlet, headline, url,
              published_at, ingested_at
       FROM war_risk_quotes
       WHERE ingested_at >= ?1 AND ingested_at < ?2 AND rate_pct IS NOT NULL`,
    )
    .bind(since, until)
    .all<{
      region: string;
      rate_pct: number | null;
      rate_high_pct: number | null;
      rate_prev_pct: number | null;
      direction: string | null;
      outlet: string | null;
      headline: string;
      url: string;
      published_at: string | null;
      ingested_at: string | null;
    }>();
  const mapped: QuoteDigestRow[] = (rows.results ?? []).map((r) => ({
    region: r.region,
    ratePct: r.rate_pct,
    rateHighPct: r.rate_high_pct,
    ratePrevPct: r.rate_prev_pct,
    direction: r.direction,
    outlet: r.outlet,
    headline: r.headline,
    url: r.url,
    publishedAt: r.published_at,
    ingestedAt: r.ingested_at,
  }));
  return pickDigestQuotes(mapped, window);
}

/** 하루 한 번의 발송을 끝까지 진행한다. 같은 날짜에 두 번 불러도 두 번째는 아무것도 보내지 않는다. */
export async function runDailyBriefing(options: DispatchOptions): Promise<DailyDispatchResult> {
  const { db, publicBase } = options;
  const log = options.log ?? (() => {});
  if (options.digestEnabled === false) return { skipped: true, reason: "disabled" };
  if (!publicBase) return { skipped: true, reason: "no_public_base" };
  const base = trimBase(publicBase);
  if (!options.canSend) return { skipped: true, reason: "not_configured" };

  const now = options.now ?? Date.now();
  const fetchImpl = options.fetchImpl ?? fetch;
  const window = digestWindow(now);

  if (options.retryOnly) {
    const existing = await db
      .prepare(`SELECT window_date, started_at, finished_at FROM email_digest_runs WHERE window_date = ?1`)
      .bind(window.dateKey)
      .first<RunRow>();
    if (!existing || existing.finished_at) return { skipped: true, reason: "nothing-to-retry" };
  }

  if (options.force) {
    await db.prepare(`DELETE FROM email_digest_runs WHERE window_date = ?1`).bind(window.dateKey).run();
  }

  const nowIso = new Date(now).toISOString();
  const claim = await db
    .prepare(
      `INSERT INTO email_digest_runs (window_date, started_at) VALUES (?1, ?2)
     ON CONFLICT(window_date) DO NOTHING`,
    )
    .bind(window.dateKey, nowIso)
    .run();
  const claimed = ((claim.meta as { changes?: number } | undefined)?.changes ?? 0) > 0;
  if (!claimed) {
    const existing = await db
      .prepare(`SELECT window_date, started_at, finished_at FROM email_digest_runs WHERE window_date = ?1`)
      .bind(window.dateKey)
      .first<RunRow>();
    if (!existing) return { skipped: true, reason: "claim-failed", dateKey: window.dateKey };
    if (existing.finished_at) return { skipped: true, reason: "already-sent", dateKey: window.dateKey };
    const started = Date.parse(existing.started_at);
    if (Number.isFinite(started) && now - started < RETRY_GAP_MS) {
      return { skipped: true, reason: "in-progress", dateKey: window.dateKey };
    }
    if (Number.isFinite(started) && now - started > GIVE_UP_MS) {
      await db
        .prepare(`UPDATE email_digest_runs SET finished_at = ?1, error = 'gave-up' WHERE window_date = ?2 AND finished_at IS NULL`)
        .bind(nowIso, window.dateKey)
        .run();
      return { skipped: true, reason: "gave-up", dateKey: window.dateKey };
    }
    await db
      .prepare(`UPDATE email_digest_runs SET started_at = ?1, error = NULL WHERE window_date = ?2 AND finished_at IS NULL`)
      .bind(nowIso, window.dateKey)
      .run();
  }

  const finish = async (patch: {
    incidents: number;
    quotes: number;
    recipients: number;
    sent: number;
    error: string | null;
    done: boolean;
  }) => {
    await db
      .prepare(
        `UPDATE email_digest_runs
       SET finished_at = ?1, incident_count = ?2, quote_count = ?3,
           recipient_count = ?4, sent = ?5, error = ?6
       WHERE window_date = ?7`,
      )
      .bind(
        patch.done ? new Date().toISOString() : null,
        patch.incidents,
        patch.quotes,
        patch.recipients,
        patch.sent,
        patch.error,
        window.dateKey,
      )
      .run();
  };

  try {
    // 1) 오늘의 브리핑 — 화면(/korea)과 같은 재료로 만든 한국어 본문. 영어 구독자는 해상 요약을 받는다(브리핑 빌더는 한국어만).
    const loaded: BriefLoad =
      options.briefEnabled === false
        ? { brief: null, primarySources: [], error: "brief_disabled" }
        : await loadDailyBrief(options.feedBase ? trimBase(options.feedBase) : base, now, fetchImpl);
    if (loaded.error) log(`brief unavailable: ${loaded.error}`);

    // 제목·기록에 남기는 건수는 메일에 실제로 실릴 것(최신 24시간·관보 제외)만 센 것이다
    const briefCounts = loaded.brief
      ? countBriefItems(briefForEmail(loaded.brief, now))
      : { news: 0, docs: 0, sections: 0 };
    // 실을 내용이 있는지 먼저 확인한다 — 빈 브리핑으로 발송을 시작하지 않는다.
    const probe = loaded.brief
      ? buildBriefMail({
          brief: loaded.brief,
          publicBase: base,
          resolve: resolveBriefRef,
          primarySources: loaded.primarySources,
          unsubscribeUrl: emailActionUrl(base, "unsubscribe", "0".repeat(64)),
          now,
        })
      : null;
    const useBrief = probe !== null;

    const subs = await db
      .prepare(`SELECT email, lang, status, unsub_token FROM email_subscribers WHERE status = 'active'`)
      .all<SubRow>();
    const recipients = subs.results ?? [];

    // 2) 대체 본문 — 브리핑을 못 만든 날, 또는 영어 구독자가 있을 때만 해상 요약을 만든다.
    //    (브리핑 빌더는 한국어만이라 영어 구독자의 하루 한 통은 해상 요약이 맡는다. 둘 다 있는 날에도 같은 날 한 통씩.)
    const hasEnglish = recipients.some((sub) => langOf(sub.lang) === "en");
    let koIncidents: Awaited<ReturnType<typeof loadIncidents>> = [];
    let enIncidents: Awaited<ReturnType<typeof loadIncidents>> = [];
    let quotes: Awaited<ReturnType<typeof loadQuotes>> = [];
    if (!useBrief || hasEnglish) {
      [koIncidents, enIncidents, quotes] = await Promise.all([
        loadIncidents(db, window, "ko"),
        loadIncidents(db, window, "en"),
        loadQuotes(db, window),
      ]);
    }
    const incidentCount = Math.max(koIncidents.length, enIncidents.length);

    if (!useBrief && incidentCount === 0 && quotes.length === 0) {
      await finish({ incidents: 0, quotes: 0, recipients: recipients.length, sent: 0, error: loaded.error, done: true });
      return {
        skipped: false,
        reason: loaded.error ? "brief_unavailable" : "empty",
        dateKey: window.dateKey,
        mode: "maritime",
        briefError: loaded.error ?? undefined,
        incidents: 0,
        quotes: 0,
        recipients: recipients.length,
        sent: 0,
        failed: 0,
      };
    }
    if (recipients.length === 0) {
      await finish({ incidents: incidentCount, quotes: quotes.length, recipients: 0, sent: 0, error: loaded.error, done: true });
      return {
        skipped: false,
        reason: "no-recipients",
        dateKey: window.dateKey,
        mode: useBrief ? "brief" : "maritime",
        news: briefCounts.news,
        docs: briefCounts.docs,
        incidents: incidentCount,
        quotes: quotes.length,
        recipients: 0,
        sent: 0,
        failed: 0,
      };
    }

    let sent = 0;
    let failed = 0;
    let lastError: string | null = null;
    for (const sub of recipients) {
      const lang = langOf(sub.lang);
      const unsub = emailActionUrl(base, "unsubscribe", sub.unsub_token);
      let mail: { subject: string; text: string; html: string } | null = null;
      if (useBrief && lang === "ko" && loaded.brief) {
        mail = buildBriefMail({
          brief: loaded.brief,
          publicBase: base,
          resolve: resolveBriefRef,
          primarySources: loaded.primarySources,
          unsubscribeUrl: unsub,
          now,
        });
      }
      // 영어 구독자·브리핑 대체일·브리핑 렌더 실패 → 해상 요약(있을 때만)
      if (!mail) {
        mail = buildDigest(
          { incidents: lang === "en" ? enIncidents : koIncidents, quotes, unsubscribeUrl: unsub, now },
          lang,
        );
      }
      if (!mail) continue;
      const result = await options.send({
        to: sub.email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        headers: {
          "List-Unsubscribe": `<${unsub}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        // 같은 날짜·같은 주소로는 한 번만. 브리핑과 대체 본문이 같은 키를 쓴다(하루 한 통).
        idempotencyKey: `straitdesk-daily-${window.dateKey}-${await emailKey(sub.email)}`,
      });
      if (result.ok) sent += 1;
      else {
        failed += 1;
        lastError = result.error ?? "send_failed";
      }
    }
    const done = failed === 0;
    await finish({
      incidents: incidentCount,
      quotes: quotes.length,
      recipients: recipients.length,
      sent,
      error: lastError ?? loaded.error,
      done,
    });
    return {
      skipped: false,
      dateKey: window.dateKey,
      mode: useBrief ? "brief" : "maritime",
      news: briefCounts.news,
      docs: briefCounts.docs,
      incidents: incidentCount,
      quotes: quotes.length,
      recipients: recipients.length,
      sent,
      failed,
      reason: !done ? "partial" : useBrief ? "sent" : "sent-maritime-fallback",
      briefError: loaded.error ?? undefined,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "digest failed";
    await finish({ incidents: 0, quotes: 0, recipients: 0, sent: 0, error: message.slice(0, 300), done: false });
    return { skipped: false, reason: "error", dateKey: window.dateKey, failed: 1 };
  }
}
