/**
 * 원인 미상 선행신호 → 후속 속보 교차확인 재알림 — 창을 닫아 둔 유저에게도 웹 푸시.
 *
 * 브라우저(`retroactiveFollowupStore`)가 아직 안 울린 신호(pending)만 D1
 * `retroactive_followup_watches`에 올린다. 5분 크론(`runFastAlerts`)이 이 표를 읽어
 * 사이트의 기존 읽기 API(`/api/news-stream`)에서 최근 속보를 받고, 화면과 **같은 순수 판정
 * 함수**(`retroFollowupMatch`)로 후속 속보를 찾는다. 추가 유료 API 호출은 없다.
 *
 *  - 인과를 단정하지 않는다 — 푸시 문구는 `composeRetroPushMessage`(화면과 같은 RETRO_COPY)를 쓴다.
 *  - 한 신호는 한 번만: 발동하면 `fired_at`을 남기고 다시 보지 않는다.
 *  - 404·410으로 사라진 푸시 구독은 지우고 그 대기열 줄도 닫는다.
 *  - 남용 방어: 구독자(client_key)당 24개, 한 번 평가 200행, 푸시 endpoint는 허용 호스트만.
 */

import type { IngestEnv } from "./env";
import {
  RETRO_FOLLOWUP_TTL_MS,
  RETRO_QUEUE_MAX,
  composeRetroPushMessage,
  isRetroNewsVerified,
  parseRetroFollowupEntry,
  retroFollowupMatch,
  type RetroFollowupEntry,
  type RetroNewsItem,
  type RetroNewsVerdict,
} from "../../../src/lib/retroactiveFollowup";
import { sendPushToSubscription } from "./push";

export const RETRO_WATCH_EVAL_LIMIT = 200;
export const RETRO_WATCH_CLIENT_KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;

/** push_subscriptions 와 같은 허용 목록 — 임의 URL로 서버가 요청을 보내지 않게 */
const ALLOWED_PUSH_HOSTS = [
  /\.google\.com$/i,
  /\.googleapis\.com$/i,
  /\.mozilla\.com$/i,
  /\.mozaws\.net$/i,
  /\.windows\.com$/i,
  /\.microsoft\.com$/i,
  /\.apple\.com$/i,
];

export function isAllowedRetroPushEndpoint(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return false;
    return ALLOWED_PUSH_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

export type RetroWatchRow = {
  id: string;
  client_key: string;
  watch_id: string;
  watch_json: string;
  push_endpoint: string;
  lang: string;
  expires_at: string;
};

export type RetroSyncResult = { status: number; body: Record<string, unknown> };

function sanitizePending(raw: unknown): RetroFollowupEntry | null {
  const entry = parseRetroFollowupEntry(raw);
  if (!entry) return null;
  return { ...entry, status: "pending", firedAt: null, firedNewsId: null, firedNews: null };
}

/**
 * 이 브라우저의 대기 중 신호 목록으로 서버 대기열을 맞춘다(교체).
 * 이미 발동한 기록(fired_at)은 남겨 두어 같은 신호로 다시 울리지 않게 한다.
 */
export async function syncRetroactiveFollowups(
  db: D1Database,
  input: { clientKey?: unknown; pushEndpoint?: unknown; lang?: unknown; watches?: unknown },
  now: number = Date.now(),
): Promise<RetroSyncResult> {
  const clientKey = typeof input.clientKey === "string" ? input.clientKey.trim() : "";
  if (!RETRO_WATCH_CLIENT_KEY_RE.test(clientKey)) {
    return { status: 400, body: { ok: false, error: "invalid clientKey" } };
  }
  const pushEndpoint = typeof input.pushEndpoint === "string" ? input.pushEndpoint.trim() : "";
  if (!isAllowedRetroPushEndpoint(pushEndpoint)) {
    return { status: 400, body: { ok: false, error: "invalid pushEndpoint" } };
  }
  const pushSub = await db
    .prepare(`SELECT endpoint FROM push_subscriptions WHERE endpoint = ?`)
    .bind(pushEndpoint)
    .first<{ endpoint: string }>();
  if (!pushSub) {
    return { status: 400, body: { ok: false, error: "push_subscription_missing" } };
  }
  const lang = input.lang === "en" ? "en" : "ko";
  const rawWatches = Array.isArray(input.watches) ? input.watches.slice(0, RETRO_QUEUE_MAX) : [];
  const watches: RetroFollowupEntry[] = [];
  for (const raw of rawWatches) {
    const entry = sanitizePending(raw);
    if (!entry) continue;
    if (!Number.isFinite(entry.signaledAt)) continue;
    // 너무 오래됐거나 미래인 신호는 받지 않는다
    if (now - entry.signaledAt > RETRO_FOLLOWUP_TTL_MS) continue;
    if (entry.signaledAt - now > 60_000) continue;
    watches.push(entry);
  }

  // 이 브라우저·이 endpoint의 아직 안 울린 신호는 지금 목록으로 교체한다
  await db
    .prepare(
      `DELETE FROM retroactive_followup_watches
       WHERE client_key = ? AND push_endpoint = ? AND fired_at IS NULL`,
    )
    .bind(clientKey, pushEndpoint)
    .run();

  const nowIso = new Date(now).toISOString();
  for (const entry of watches) {
    const expiresIso = new Date(entry.signaledAt + RETRO_FOLLOWUP_TTL_MS).toISOString();
    await db
      .prepare(
        `INSERT INTO retroactive_followup_watches
           (id, client_key, watch_id, watch_json, push_endpoint, lang, enabled, fired_at, fired_news_json, expires_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, NULL, NULL, ?, ?, ?)
         ON CONFLICT(client_key, watch_id) DO UPDATE SET
           watch_json = excluded.watch_json,
           push_endpoint = excluded.push_endpoint,
           lang = excluded.lang,
           enabled = 1,
           fired_at = NULL,
           fired_news_json = NULL,
           expires_at = excluded.expires_at,
           updated_at = excluded.updated_at`,
      )
      .bind(
        `${clientKey.slice(0, 24)}:${entry.id}`.slice(0, 200),
        clientKey,
        entry.id,
        JSON.stringify(entry),
        pushEndpoint,
        lang,
        expiresIso,
        nowIso,
        nowIso,
      )
      .run();
  }
  return { status: 200, body: { ok: true, count: watches.length } };
}

async function fetchJsonSafe(
  fetchImpl: typeof fetch,
  url: string,
  timeoutMs = 12_000,
): Promise<unknown | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        headers: { Accept: "application/json", "User-Agent": "CrossCheckGlobe/1.0 retro follow-up" },
        signal: controller.signal,
      });
      if (!res.ok) return null;
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * `/api/news-stream` 응답 → 매칭할 속보 목록.
 * 매칭 글은 원문 제목·번역 제목·요약·번역 본문을 모두 합친다(화면의 `newsItemMatchText`와 같은 재료).
 *
 * 검증 근거도 함께 옮긴다 — `hero`·`flashHeroes`는 `verdict`(확인·유력·단독·없음)를,
 * `verified` 목록은 검증된 매체(trustTier 1~2)에서 온 속보라 `verified: true`를 단다.
 * `stateMedia`(Tier 3)는 `verified: false`. 발동 판정은 `isRetroNewsVerified`가 가른다 —
 * 미검증 속보로는 푸시를 보내지 않고, D1 발동 기록(Track Record)에도 넣지 않는다.
 */
export function buildRetroNewsFromStream(payload: unknown): RetroNewsItem[] {
  const root = asRecord(payload);
  if (!root) return [];
  const hero = asRecord(root.hero);
  const buckets: Array<{ items: unknown[]; source: "hero" | "verified" | "stateMedia" }> = [
    { items: hero ? [hero] : [], source: "hero" },
    { items: Array.isArray(root.flashHeroes) ? root.flashHeroes : [], source: "hero" },
    { items: Array.isArray(root.verified) ? root.verified : [], source: "verified" },
    { items: Array.isArray(root.stateMedia) ? root.stateMedia : [], source: "stateMedia" },
  ];
  const out: RetroNewsItem[] = [];
  const seen = new Set<string>();
  for (const bucket of buckets) {
    for (const entry of bucket.items) {
      const item = asRecord(entry);
      if (!item) continue;
      const id = asText(item.id);
      const title = asText(item.title);
      const pubDate = asText(item.pubDate);
      if (!id || !title || !pubDate) continue;
      if (seen.has(id)) continue;
      const at = Date.parse(pubDate);
      if (!Number.isFinite(at)) continue;
      seen.add(id);
      const titleKo = asText(item.titleKo);
      const summary = asText(item.summary);
      const bodyKo = asText(item.bodyKo);
      const text = [title, titleKo, summary, bodyKo].filter(Boolean).join("\n");
      const verdict = asRecord(item.verdict);
      const verdictName = asText(verdict?.verdict);
      const trustTier = asNumber(item.trustTier);
      const outletVetted = typeof item.outletVetted === "boolean" ? item.outletVetted : null;
      // verified 목록은 파이프라인이 trustTier 1~2만 남긴 목록이다. stateMedia 는 Tier 3 라 단독으로는 미검증이다
      const verified =
        bucket.source === "verified"
        ? (trustTier == null || trustTier <= 2) && outletVetted !== false
          ? true
          : null
        : bucket.source === "stateMedia"
          ? false
          : null;
      out.push({
        id,
        title: titleKo ?? title,
        text,
        at,
        source: asText(item.publisher) ?? asText(item.source),
        url: asText(item.link),
        lat: asNumber(item.lat),
        lng: asNumber(item.lng),
        publishedAt: pubDate,
        verdict:
          verdictName === "confirmed" || verdictName === "likely" || verdictName === "solo" || verdictName === "nodata"
            ? (verdictName as RetroNewsVerdict)
            : null,
        tier1Confirmed: typeof verdict?.tier1Confirmed === "boolean" ? verdict.tier1Confirmed : null,
        independentCount: asNumber(verdict?.independentCount),
        trustTier: trustTier == null ? null : trustTier,
        outletVetted,
        verified,
      });
    }
  }
  return out;
}

/**
 * 5분 크론이 대기열을 훑은 시각을 `lead_time_scan_state`에 한 줄로 남긴다.
 * 대기열이 비어 아무것도 쓰지 않는 실행에서도 「루프가 돌고 있음」이 보이게 하려는 것이다.
 * 표가 없으면(마이그레이션 0065 전) 조용히 건너뛴다 — 스캔 자체를 막지 않는다.
 */
export async function recordLeadTimeScan(db: D1Database, now: number = Date.now()): Promise<void> {
  const nowIso = new Date(now).toISOString();
  try {
    await db
      .prepare(
        `INSERT INTO lead_time_scan_state (id, last_scan_at, updated_at)
         VALUES ('retro_followup', ?1, ?1)
         ON CONFLICT(id) DO UPDATE SET
           last_scan_at = excluded.last_scan_at,
           updated_at = excluded.updated_at`,
      )
      .bind(nowIso)
      .run();
  } catch {
    /* 표 없음 등 — 이 기록 때문에 크론이 멈추면 안 된다 */
  }
}

export type RetroactiveFollowupRunResult = {
  evaluated: number;
  triggered: number;
  pushSent: number;
  pushGone: number;
  failed: number;
  skipped?: string;
};

/**
 * 5분 크론 — 대기 중인 신호와 최근 속보를 맞춰 웹 푸시를 한 통 보낸다.
 * 대기열이 비어 있으면 D1 한 번 읽고 끝난다(외부 호출 0).
 */
export async function runRetroactiveFollowups(
  env: IngestEnv,
  opts?: { now?: number; dryRun?: boolean; fetchImpl?: typeof fetch },
): Promise<RetroactiveFollowupRunResult> {
  const now = opts?.now ?? Date.now();
  const nowIso = new Date(now).toISOString();
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const db = env.DB;
  const result: RetroactiveFollowupRunResult = {
    evaluated: 0,
    triggered: 0,
    pushSent: 0,
    pushGone: 0,
    failed: 0,
  };

  // 대기열이 비어도 이번 실행이 「스캔했다」는 사실을 남긴다(드라이런 제외)
  if (!opts?.dryRun) await recordLeadTimeScan(db, now);

  const due = await db
    .prepare(
      `SELECT id, client_key, watch_id, watch_json, push_endpoint, lang, expires_at
       FROM retroactive_followup_watches
       WHERE enabled = 1 AND fired_at IS NULL AND expires_at > ?1
       ORDER BY created_at ASC
       LIMIT ?2`,
    )
    .bind(nowIso, RETRO_WATCH_EVAL_LIMIT)
    .all<RetroWatchRow>();
  const rows = due.results ?? [];
  if (rows.length === 0) return result;

  const base = (
    env.CONDITIONAL_ALERT_FEED_BASE ||
    env.EMAIL_BRIEF_FEED_BASE ||
    env.EMAIL_PUBLIC_BASE ||
    ""
  ).trim();
  if (!base) {
    result.skipped = "no_feed_base";
    return result;
  }

  const parsed: Array<{ row: RetroWatchRow; entry: RetroFollowupEntry }> = [];
  for (const row of rows) {
    let entry: RetroFollowupEntry | null = null;
    try {
      entry = sanitizePending(JSON.parse(row.watch_json));
    } catch {
      entry = null;
    }
    if (!entry) {
      // 깨진 줄은 닫는다 — 매 주기 다시 읽지 않게
      if (!opts?.dryRun) {
        await db
          .prepare(`UPDATE retroactive_followup_watches SET enabled = 0, updated_at = ? WHERE id = ?`)
          .bind(nowIso, row.id)
          .run();
      }
      continue;
    }
    parsed.push({ row, entry });
  }
  if (parsed.length === 0) return result;

  const stream = await fetchJsonSafe(fetchImpl, `${base.replace(/\/+$/, "")}/api/news-stream`);
  const news = buildRetroNewsFromStream(stream);
  if (news.length === 0) {
    result.skipped = "no_news";
    return result;
  }
  const ordered = [...news].sort((a, b) => a.at - b.at);

  // 푸시 구독 키 — push_subscriptions 에서 그대로 읽는다
  const endpoints = [...new Set(parsed.map((item) => item.row.push_endpoint).filter(Boolean))];
  const pushKeys = new Map<string, { endpoint: string; p256dh: string; auth: string }>();
  for (let i = 0; i < endpoints.length; i += 40) {
    const chunk = endpoints.slice(i, i + 40);
    const placeholders = chunk.map((_, idx) => `?${idx + 1}`).join(",");
    const res = await db
      .prepare(`SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE endpoint IN (${placeholders})`)
      .bind(...chunk)
      .all<{ endpoint: string; p256dh: string; auth: string }>();
    for (const row of res.results ?? []) pushKeys.set(row.endpoint, row);
  }

  for (const { row, entry } of parsed) {
    result.evaluated += 1;
    // 검증된 후속 속보만 발동·푸시한다 — 미검증(단독·Tier3·근거 누락) 속보는 지나가고,
    // 워치는 pending으로 남아 검증된 속보가 나중에 오면 그때 발동한다.
    const hit = ordered.find((item) => isRetroNewsVerified(item) && retroFollowupMatch(entry, item, now));
    if (!hit) continue;
    result.triggered += 1;
    if (opts?.dryRun) continue;

    const sub = pushKeys.get(row.push_endpoint);
    if (!sub) {
      // 만료되어 지워진 푸시 구독 — 더 보낼 곳이 없다
      result.pushGone += 1;
      await db
        .prepare(`UPDATE retroactive_followup_watches SET enabled = 0, updated_at = ? WHERE id = ?`)
        .bind(nowIso, row.id)
        .run();
      continue;
    }

    const lang = row.lang === "en" ? "en" : "ko";
    const message = composeRetroPushMessage(
      entry,
      {
        id: hit.id,
        title: hit.title,
        source: hit.source,
        at: hit.at,
        url: hit.url,
        publishedAt: hit.publishedAt ?? null,
        // 화면과 같은 1줄 인사이트(거리·시간차·키워드)를 푸시 본문에도 실을 근거
        text: hit.text,
        lat: hit.lat,
        lng: hit.lng,
      },
      lang,
      now,
    );
    const outcome = await sendPushToSubscription(
      env,
      sub,
      {
        title: message.title,
        body: message.body,
        url: "/",
        tag: `cv-retro-${row.watch_id}`.slice(0, 64),
      },
      { urgency: "high" },
    );
    if (outcome === "sent") {
      result.pushSent += 1;
      await db
        .prepare(
          `UPDATE retroactive_followup_watches
           SET fired_at = ?, fired_news_json = ?, updated_at = ?
           WHERE id = ?`,
        )
        .bind(nowIso, JSON.stringify(hit), nowIso, row.id)
        .run();
    } else if (outcome === "gone") {
      result.pushGone += 1;
      await db
        .prepare(`UPDATE retroactive_followup_watches SET enabled = 0, updated_at = ? WHERE id = ?`)
        .bind(nowIso, row.id)
        .run();
    } else {
      result.failed += 1;
    }
  }

  return result;
}
