/**
 * 교차 조건 경보(PR #967)를 창을 닫아도 울리게 — 서버 구독 저장·해지·크론 판정·발송.
 *
 * 브라우저의 감시자(`ConditionalAlertsWatcher`)가 하는 일을 서버 크론이 대신한다:
 *  1. `conditional_alert_subscriptions`에서 쿨다운이 끝난 활성 구독을 읽는다.
 *  2. 구독된 규칙이 쓰는 갈래(예측시장·해협·전력·가스·매크로·자산·공고)만 사이트의
 *     기존 읽기 API에서 받아 `ConditionalAlertFeed`를 만든다 — 화면이 쓰는 것과 같은
 *     캐시·같은 응답이라 추가 유료 API 호출이 없다.
 *  3. 화면과 같은 순수 판정 함수(`evaluateConditionalRule`)로 조건을 본다. 자료가 없는
 *     갈래는 «안 맞았다»가 아니라 «판단할 수 없다»라서 발동하지 않는다.
 *  4. 조건이 맞으면 Web Push(`push_subscriptions`의 키) 또는 Resend 메일로 한 통 보내고,
 *     `cooldown_until`을 6시간 뒤로 옮겨 중복 폭탄을 막는다. 한 번 발동 규칙(cooldownMs=0)은
 *     보낸 뒤 구독을 끈다. 404·410으로 사라진 푸시 구독은 정리한다.
 *
 * 남용 방어: 구독자(client_key)당 활성 규칙 5개, 이메일 주소당 5개, 표 전체 5,000행,
 * 크론 1회 평가 500행. 발송이 실패하면 30분 뒤에 다시 시도한다.
 */
import type { IngestEnv } from "./env";
import {
  EMPTY_CONDITIONAL_FEED,
  evaluateConditionalRule,
  parseConditionalRuleObject,
  shouldTriggerConditionalRule,
  type ConditionalAlertFeed,
  type ConditionalDispatchQuote,
  type ConditionalRule,
  type ConditionalRuleEvaluation,
} from "../../../src/lib/conditionalAlertRules";
import {
  escapeHtml,
  isValidEmail,
  normalizeEmail,
  randomToken,
  type DigestLang,
} from "../../../src/lib/emailDigest";
import { C, EMAIL_CSS, FONT, a, mailBand, mailShell } from "../../../src/lib/emailTheme";
import { sendMail } from "./emailSub";
import { sendPushToSubscription } from "./push";

/** 발송 뒤 서버 쪽 최소 쉼 — 화면 규칙의 기본 4시간보다 길게 잡아 중복 발송을 막는다 */
export const CONDITIONAL_ALERT_COOLDOWN_MS = 6 * 60 * 60 * 1000;
/** 발송·수집 실패 뒤 다음 시도까지 */
export const CONDITIONAL_ALERT_RETRY_MS = 30 * 60 * 1000;
export const CONDITIONAL_ALERT_MAX_PER_CLIENT = 5;
export const CONDITIONAL_ALERT_MAX_PER_EMAIL = 5;
export const CONDITIONAL_ALERT_MAX_ROWS = 5000;
export const CONDITIONAL_ALERT_EVAL_LIMIT = 500;

export const CONDITIONAL_ALERT_TOKEN_RE = /^[a-f0-9]{64}$/;
export const CONDITIONAL_ALERT_CLIENT_KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;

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

export function isAllowedPushEndpoint(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return false;
    return ALLOWED_PUSH_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

export type ConditionalAlertRow = {
  id: string;
  client_key: string;
  rule_id: string;
  rule_json: string;
  channel: string;
  push_endpoint: string | null;
  email: string | null;
  lang: string;
  unsubscribe_token: string;
  enabled: number;
  last_triggered_at: string | null;
  cooldown_until: string | null;
};

type Result = { status: number; body: Record<string, unknown> };

function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at <= 0) return "***";
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const head = local.slice(0, Math.min(2, local.length));
  return `${head}***@${domain}`;
}

function nowIsoOf(now: number): string {
  return new Date(now).toISOString();
}

/* ── 구독 저장·목록·해지 ───────────────────────────────────────── */

export async function subscribeConditionalAlert(
  db: D1Database,
  input: {
    clientKey?: unknown;
    rule?: unknown;
    channel?: unknown;
    pushEndpoint?: unknown;
    email?: unknown;
    lang?: unknown;
  },
): Promise<Result> {
  const clientKey = typeof input.clientKey === "string" ? input.clientKey.trim() : "";
  if (!CONDITIONAL_ALERT_CLIENT_KEY_RE.test(clientKey)) {
    return { status: 400, body: { ok: false, error: "invalid clientKey" } };
  }
  const rule = parseConditionalRuleObject(input.rule);
  if (!rule) return { status: 400, body: { ok: false, error: "invalid rule" } };
  const channel = input.channel === "push" || input.channel === "email" ? input.channel : null;
  if (!channel) return { status: 400, body: { ok: false, error: "invalid channel" } };
  const lang = input.lang === "en" ? "en" : "ko";

  let pushEndpoint: string | null = null;
  let email: string | null = null;
  if (channel === "push") {
    pushEndpoint = typeof input.pushEndpoint === "string" ? input.pushEndpoint.trim() : "";
    if (!isAllowedPushEndpoint(pushEndpoint)) {
      return { status: 400, body: { ok: false, error: "invalid pushEndpoint" } };
    }
    const pushSub = await db
      .prepare(`SELECT endpoint FROM push_subscriptions WHERE endpoint = ?`)
      .bind(pushEndpoint)
      .first<{ endpoint: string }>();
    if (!pushSub) {
      return { status: 400, body: { ok: false, error: "push_subscription_missing" } };
    }
  } else {
    const rawEmail = typeof input.email === "string" ? input.email : "";
    if (!isValidEmail(rawEmail)) return { status: 400, body: { ok: false, error: "invalid email" } };
    email = normalizeEmail(rawEmail);
  }

  // 서버가 판정할 규칙은 화면 상태(발동 기록·끄기)를 들고 오지 않는다 — 쉼은 cooldown_until이 맡는다
  const stored: ConditionalRule = {
    ...rule,
    enabled: true,
    lastTriggeredAt: null,
    triggerCount: 0,
  };
  const ruleJson = JSON.stringify(stored);
  if (ruleJson.length > 4000) return { status: 400, body: { ok: false, error: "rule too large" } };

  const existing = await db
    .prepare(
      `SELECT id, unsubscribe_token FROM conditional_alert_subscriptions
       WHERE client_key = ?1 AND rule_id = ?2 AND channel = ?3`,
    )
    .bind(clientKey, stored.id, channel)
    .first<{ id: string; unsubscribe_token: string }>();

  if (!existing) {
    const clientCount = await db
      .prepare(`SELECT COUNT(*) AS c FROM conditional_alert_subscriptions WHERE client_key = ? AND enabled = 1`)
      .bind(clientKey)
      .first<{ c: number }>();
    if ((clientCount?.c ?? 0) >= CONDITIONAL_ALERT_MAX_PER_CLIENT) {
      return {
        status: 409,
        body: { ok: false, error: "limit_reached", limit: CONDITIONAL_ALERT_MAX_PER_CLIENT },
      };
    }
    if (channel === "email" && email) {
      const emailCount = await db
        .prepare(`SELECT COUNT(*) AS c FROM conditional_alert_subscriptions WHERE email = ? AND enabled = 1`)
        .bind(email)
        .first<{ c: number }>();
      if ((emailCount?.c ?? 0) >= CONDITIONAL_ALERT_MAX_PER_EMAIL) {
        return {
          status: 409,
          body: { ok: false, error: "limit_reached", limit: CONDITIONAL_ALERT_MAX_PER_EMAIL },
        };
      }
    }
    const total = await db
      .prepare(`SELECT COUNT(*) AS c FROM conditional_alert_subscriptions`)
      .first<{ c: number }>();
    if ((total?.c ?? 0) >= CONDITIONAL_ALERT_MAX_ROWS) {
      return { status: 503, body: { ok: false, error: "busy" } };
    }
  }

  const nowIso = new Date().toISOString();
  const id = existing?.id ?? crypto.randomUUID();
  const token = existing?.unsubscribe_token ?? randomToken();
  await db
    .prepare(
      `INSERT INTO conditional_alert_subscriptions
         (id, client_key, rule_id, rule_json, channel, push_endpoint, email, lang,
          unsubscribe_token, enabled, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 1, ?10, ?10)
       ON CONFLICT(client_key, rule_id, channel) DO UPDATE SET
         rule_json = excluded.rule_json,
         push_endpoint = excluded.push_endpoint,
         email = excluded.email,
         lang = excluded.lang,
         enabled = 1,
         updated_at = excluded.updated_at`,
    )
    .bind(id, clientKey, stored.id, ruleJson, channel, pushEndpoint, email, lang, token, nowIso)
    .run();

  return { status: 200, body: { ok: true, id, ruleId: stored.id, channel } };
}

export async function listConditionalAlerts(db: D1Database, clientKeyRaw: unknown): Promise<Result> {
  const clientKey = typeof clientKeyRaw === "string" ? clientKeyRaw.trim() : "";
  if (!CONDITIONAL_ALERT_CLIENT_KEY_RE.test(clientKey)) {
    return { status: 400, body: { ok: false, error: "invalid clientKey" } };
  }
  const res = await db
    .prepare(
      `SELECT id, rule_id, channel, push_endpoint, email, lang, last_triggered_at, cooldown_until, created_at
       FROM conditional_alert_subscriptions
       WHERE client_key = ? AND enabled = 1
       ORDER BY created_at ASC
       LIMIT 50`,
    )
    .bind(clientKey)
    .all<{
      id: string;
      rule_id: string;
      channel: string;
      push_endpoint: string | null;
      email: string | null;
      lang: string;
      last_triggered_at: string | null;
      cooldown_until: string | null;
      created_at: string;
    }>();
  const subscriptions = (res.results ?? []).map((row) => ({
    id: row.id,
    ruleId: row.rule_id,
    channel: row.channel,
    email: row.email ? maskEmail(row.email) : null,
    push: row.channel === "push" && Boolean(row.push_endpoint),
    lang: row.lang,
    lastTriggeredAt: row.last_triggered_at,
    cooldownUntil: row.cooldown_until,
    createdAt: row.created_at,
  }));
  return { status: 200, body: { ok: true, subscriptions } };
}

/** 화면에서 규칙을 지우거나 끄면 그 구독을 끈다(행은 남겨 쿨다운·발동 기록을 보존) */
export async function disableConditionalAlerts(
  db: D1Database,
  input: { clientKey?: unknown; ruleId?: unknown; channel?: unknown },
): Promise<Result> {
  const clientKey = typeof input.clientKey === "string" ? input.clientKey.trim() : "";
  if (!CONDITIONAL_ALERT_CLIENT_KEY_RE.test(clientKey)) {
    return { status: 400, body: { ok: false, error: "invalid clientKey" } };
  }
  const ruleId = typeof input.ruleId === "string" && input.ruleId.trim() ? input.ruleId.trim().slice(0, 64) : null;
  const channel = input.channel === "push" || input.channel === "email" ? input.channel : null;
  const where = ["client_key = ?", "enabled = 1"];
  const binds: unknown[] = [new Date().toISOString(), clientKey];
  if (ruleId) {
    where.push("rule_id = ?");
    binds.push(ruleId);
  }
  if (channel) {
    where.push("channel = ?");
    binds.push(channel);
  }
  const res = await db
    .prepare(`UPDATE conditional_alert_subscriptions SET enabled = 0, updated_at = ? WHERE ${where.join(" AND ")}`)
    .bind(...binds)
    .run();
  const changes = ((res.meta as { changes?: number } | undefined)?.changes) ?? 0;
  return { status: 200, body: { ok: true, changes } };
}

export type ConditionalUnsubscribeResult =
  | { state: "unsubscribed"; lang: DigestLang; ruleLabel: string | null }
  | { state: "invalid"; lang: DigestLang; ruleLabel: null };

/** 메일 원클릭 해지 — 그 열쇠의 구독 하나만 끈다 */
export async function unsubscribeConditionalAlert(
  db: D1Database,
  token: string,
): Promise<ConditionalUnsubscribeResult> {
  if (!CONDITIONAL_ALERT_TOKEN_RE.test(token)) {
    return { state: "invalid", lang: "ko", ruleLabel: null };
  }
  const row = await db
    .prepare(
      `SELECT id, lang, rule_json FROM conditional_alert_subscriptions WHERE unsubscribe_token = ?`,
    )
    .bind(token)
    .first<{ id: string; lang: string; rule_json: string }>();
  if (!row) return { state: "invalid", lang: "ko", ruleLabel: null };

  await db
    .prepare(`UPDATE conditional_alert_subscriptions SET enabled = 0, updated_at = ? WHERE unsubscribe_token = ?`)
    .bind(new Date().toISOString(), token)
    .run();

  let ruleLabel: string | null = null;
  try {
    const parsed = JSON.parse(row.rule_json) as { label?: unknown };
    if (typeof parsed.label === "string" && parsed.label.trim()) ruleLabel = parsed.label.trim().slice(0, 80);
  } catch {
    ruleLabel = null;
  }
  return { state: "unsubscribed", lang: row.lang === "en" ? "en" : "ko", ruleLabel };
}

/* ── 피드 — 사이트의 기존 읽기 API를 그대로 쓴다 ─────────────────── */

export type ConditionalFeedNeeds = {
  markets: boolean;
  straits: boolean;
  power: boolean;
  gas: boolean;
  macro: boolean;
  assets: boolean;
  official: boolean;
  arms: boolean;
};

export function conditionalFeedNeedsForRules(rules: readonly ConditionalRule[]): ConditionalFeedNeeds {
  const needs: ConditionalFeedNeeds = {
    markets: false,
    straits: false,
    power: false,
    gas: false,
    macro: false,
    assets: false,
    official: false,
    arms: false,
  };
  for (const rule of rules) {
    for (const leg of rule.legs) {
      if (!leg) continue;
      switch (leg.kind) {
        case "market":
          needs.markets = true;
          break;
        case "strait":
          needs.straits = true;
          break;
        case "power":
          needs.power = true;
          break;
        case "gas":
          needs.gas = true;
          break;
        case "macro":
          needs.macro = true;
          break;
        case "asset":
          needs.assets = true;
          break;
        case "dispatch":
          if (leg.topic === "arms") needs.arms = true;
          else needs.official = true;
          break;
        default:
          break;
      }
    }
  }
  return needs;
}

async function fetchJsonSafe(
  fetchImpl: typeof fetch,
  url: string,
  timeoutMs = 10_000,
): Promise<unknown | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        headers: { Accept: "application/json", "User-Agent": "CrossCheckGlobe/1.0 conditional alerts" },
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

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

/**
 * 화면 감시자(`ConditionalAlertsWatcher`)와 같은 규칙으로 응답을 `ConditionalAlertFeed`로 옮긴다.
 * 받지 못한 갈래는 availability=false로 두어 «판단 불가»로 남긴다 — 빈 값을 지어내지 않는다.
 */
export function buildConditionalAlertFeedFromResponses(sources: {
  markets: unknown;
  straits: unknown;
  power: unknown;
  gas: unknown;
  macro: unknown;
  stocks: unknown;
  official: unknown;
  arms: unknown;
}): ConditionalAlertFeed {
  const feed: ConditionalAlertFeed = {
    ...EMPTY_CONDITIONAL_FEED,
    received: { ...EMPTY_CONDITIONAL_FEED.received },
    markets: [],
    straits: [],
    power: [],
    gas: [],
    macro: [],
    assets: [],
    dispatches: [],
  };
  const received = { ...feed.received };
  const markets: ConditionalAlertFeed["markets"][number][] = [];
  const straits: ConditionalAlertFeed["straits"][number][] = [];
  const power: ConditionalAlertFeed["power"][number][] = [];
  const gas: ConditionalAlertFeed["gas"][number][] = [];
  const macro: ConditionalAlertFeed["macro"][number][] = [];
  const assets: ConditionalAlertFeed["assets"][number][] = [];

  const marketsJson = sources.markets as {
    markets?: Array<Record<string, unknown>>;
  } | null;
  if (marketsJson && Array.isArray(marketsJson.markets)) {
    received.markets = true;
    for (const row of marketsJson.markets) {
      const id = str(row.id);
      const question = str(row.question);
      const probability = num(row.probability);
      if (!id || !question || probability == null) continue;
      markets.push({
        id,
        question,
        probability,
        change24h: num(row.change24h),
        tags: str(row.tags),
        eventTitle: str(row.eventTitle),
      });
    }
  }

  const straitsJson = sources.straits as {
    ok?: boolean;
    straits?: Array<{
      id?: unknown;
      latestDate?: unknown;
      status?: unknown;
      total?: { changePct?: unknown };
    }>;
  } | null;
  if (straitsJson && straitsJson.ok === true && Array.isArray(straitsJson.straits)) {
    received.straits = true;
    for (const row of straitsJson.straits) {
      if (typeof row.id !== "string") continue;
      straits.push({
        id: row.id,
        changePct: num(row.total?.changePct),
        latestDate: typeof row.latestDate === "string" ? row.latestDate : null,
        status: typeof row.status === "string" ? row.status : "unknown",
      });
    }
  }

  const powerJson = sources.power as {
    ok?: boolean;
    markets?: Array<{ id?: unknown; price?: unknown; change24hPct?: unknown; observedAt?: unknown }>;
  } | null;
  if (powerJson && powerJson.ok === true && Array.isArray(powerJson.markets)) {
    received.power = true;
    for (const row of powerJson.markets) {
      if (row.id !== "uk" && row.id !== "de") continue;
      power.push({
        market: row.id,
        price: num(row.price),
        change24hPct: num(row.change24hPct),
        observedAt: typeof row.observedAt === "string" ? row.observedAt : null,
      });
    }
  }

  const gasJson = sources.gas as {
    ok?: boolean;
    eu?: { fillPct?: unknown; fillChangePctPt?: unknown; gasDay?: unknown };
    countries?: Array<{ code?: unknown; fillPct?: unknown; fillChangePctPt?: unknown; gasDay?: unknown }>;
  } | null;
  if (gasJson && gasJson.ok === true && gasJson.eu && typeof gasJson.eu === "object") {
    received.gas = true;
    gas.push({
      scope: "eu",
      fillPct: num(gasJson.eu.fillPct),
      fillChangePctPt: num(gasJson.eu.fillChangePctPt),
      gasDay: typeof gasJson.eu.gasDay === "string" ? gasJson.eu.gasDay : null,
    });
    if (Array.isArray(gasJson.countries)) {
      for (const row of gasJson.countries) {
        if (row.code !== "DE" && row.code !== "IT" && row.code !== "FR" && row.code !== "NL") continue;
        gas.push({
          scope: row.code,
          fillPct: num(row.fillPct),
          fillChangePctPt: num(row.fillChangePctPt),
          gasDay: typeof row.gasDay === "string" ? row.gasDay : null,
        });
      }
    }
  }

  const macroJson = sources.macro as {
    indicators?: Array<{
      series?: Array<{ sourceId?: unknown; value?: unknown; date?: unknown }>;
    }>;
  } | null;
  if (macroJson && Array.isArray(macroJson.indicators)) {
    for (const [sourceId, series] of [
      ["yahoo-move", "move"],
      ["derived-net-liquidity", "net_liquidity"],
    ] as const) {
      for (const indicator of macroJson.indicators) {
        const hit = indicator.series?.find((row) => row.sourceId === sourceId);
        if (hit) {
          macro.push({
            series,
            value: num(hit.value),
            date: typeof hit.date === "string" ? hit.date : null,
          });
          break;
        }
      }
    }
    if (macro.length > 0) received.macro = true;
  }

  const stockJson = sources.stocks as { tickers?: Array<{ symbol?: unknown; changePercent?: unknown }> } | null;
  if (stockJson && Array.isArray(stockJson.tickers)) {
    received.assets = true;
    for (const row of stockJson.tickers) {
      if (typeof row.symbol !== "string") continue;
      assets.push({ symbol: row.symbol, changePercent: num(row.changePercent) });
    }
  }

  const dispatches: ConditionalDispatchQuote[] = [];
  const officialJson = sources.official as {
    records?: Array<{
      id?: unknown;
      title?: unknown;
      publishedAt?: unknown;
      source?: unknown;
      sourceId?: unknown;
      bisExportControl?: { matched?: unknown };
    }>;
  } | null;
  const officialReady = Boolean(officialJson && Array.isArray(officialJson.records));
  if (officialJson && Array.isArray(officialJson.records)) {
    for (const record of officialJson.records) {
      if (typeof record.id !== "string" || typeof record.title !== "string") continue;
      const publishedAt = typeof record.publishedAt === "string" ? record.publishedAt : null;
      const source = typeof record.source === "string" ? record.source : "Official record";
      if (record.bisExportControl?.matched) {
        dispatches.push({ topic: "bis", id: record.id, title: record.title, publishedAt, source });
      }
      if (record.sourceId === "ofac") {
        dispatches.push({ topic: "ofac", id: record.id, title: record.title, publishedAt, source });
      }
    }
  }

  const armsJson = sources.arms as {
    ok?: boolean;
    items?: Array<{
      id?: unknown;
      system?: unknown;
      title?: unknown;
      purchaser?: unknown;
      publishedDate?: unknown;
    }>;
  } | null;
  const armsReady = Boolean(armsJson && armsJson.ok === true && Array.isArray(armsJson.items));
  if (armsJson && armsJson.ok === true && Array.isArray(armsJson.items)) {
    for (const item of armsJson.items) {
      if (typeof item.id !== "string") continue;
      dispatches.push({
        topic: "arms",
        id: item.id,
        title: str(item.system) ?? str(item.title) ?? str(item.purchaser) ?? "Arms sales notice",
        publishedAt: typeof item.publishedDate === "string" ? item.publishedDate : null,
        source: "US Arms Sales Notices",
      });
    }
  }

  received.dispatches = officialReady || armsReady;
  received.officialDispatches = officialReady;
  received.armsDispatches = armsReady;

  return {
    received,
    markets,
    straits,
    power,
    gas,
    macro,
    assets,
    dispatches,
  };
}

export async function fetchConditionalAlertFeed(
  base: string,
  needs: ConditionalFeedNeeds,
  fetchImpl: typeof fetch = fetch,
): Promise<ConditionalAlertFeed> {
  const root = base.trim().replace(/\/+$/, "");
  const none: ConditionalFeedNeeds = {
    markets: false,
    straits: false,
    power: false,
    gas: false,
    macro: false,
    assets: false,
    official: false,
    arms: false,
  };
  if (JSON.stringify(needs) === JSON.stringify(none)) {
    return { ...EMPTY_CONDITIONAL_FEED, received: { ...EMPTY_CONDITIONAL_FEED.received } };
  }

  const [markets, straits, power, gas, macro, stocks, official, arms] = await Promise.all([
    needs.markets ? fetchJsonSafe(fetchImpl, `${root}/api/polymarket?topic=all&limit=20`) : null,
    needs.straits ? fetchJsonSafe(fetchImpl, `${root}/api/layers/strait-transit`) : null,
    needs.power ? fetchJsonSafe(fetchImpl, `${root}/api/power-grid`) : null,
    needs.gas ? fetchJsonSafe(fetchImpl, `${root}/api/eu-gas-storage`) : null,
    needs.macro ? fetchJsonSafe(fetchImpl, `${root}/api/macro-desk`) : null,
    needs.assets ? fetchJsonSafe(fetchImpl, `${root}/api/stock-tickers`) : null,
    needs.official ? fetchJsonSafe(fetchImpl, `${root}/api/official-records?tier=1`) : null,
    needs.arms ? fetchJsonSafe(fetchImpl, `${root}/api/dsca-fms`) : null,
  ]);

  return buildConditionalAlertFeedFromResponses({ markets, straits, power, gas, macro, stocks, official, arms });
}

/* ── 문구·메일 ────────────────────────────────────────────────── */

function compactValue(value: string | null): string {
  if (!value) return "";
  return value.split(" · ")[0] ?? value;
}

export type ConditionalAlertMessage = {
  pushTitle: string;
  pushBody: string;
  emailSubject: string;
  text: string;
};

export function composeConditionalAlertMessage(
  rule: ConditionalRule,
  evaluation: ConditionalRuleEvaluation,
  lang: "ko" | "en",
): ConditionalAlertMessage {
  const en = lang === "en";
  const legs = evaluation.legs;
  const values = legs.map((leg) => compactValue(en ? leg.currentEn : leg.currentKo)).join(" / ");
  const clauses = legs
    .map((leg) =>
      en
        ? `${leg.conditionEn} → ${leg.currentEn ?? "no data"}`
        : `${leg.conditionKo} → ${leg.currentKo ?? "자료 없음"}`,
    )
    .join(en ? " and " : " 그리고 ");

  const pushTitle = en
    ? `Condition triggered · ${rule.label} — ${values}`
    : `조건 발동 · ${rule.label} — ${values}`;
  const emailSubject = en
    ? `[CrossCheckGlobe] Condition triggered — ${rule.label}`
    : `[CrossCheckGlobe] 조건 발동 — ${rule.label}`;
  return {
    pushTitle: pushTitle.slice(0, 120),
    pushBody: clauses.slice(0, 400),
    emailSubject: emailSubject.slice(0, 160),
    text: clauses,
  };
}

export function renderConditionalAlertEmail(input: {
  rule: ConditionalRule;
  evaluation: ConditionalRuleEvaluation;
  lang: "ko" | "en";
  publicBase: string;
  unsubscribeUrl: string;
  now: number;
}): { subject: string; html: string; text: string } {
  const { rule, evaluation, lang, publicBase, unsubscribeUrl, now } = input;
  const en = lang === "en";
  const message = composeConditionalAlertMessage(rule, evaluation, lang);
  const dateLabel = new Date(now).toISOString().slice(0, 16).replace("T", " ") + " UTC";
  const ko = !en;

  const rows = evaluation.legs
    .map((leg) => {
      const condition = en ? leg.conditionEn : leg.conditionKo;
      const value = en ? leg.currentEn : leg.currentKo;
      return (
        `<div ${a("sumRow")}><strong>${leg.legIndex === 0 ? "A" : "B"}</strong> · ${escapeHtml(condition)} → ` +
        `<span style="font-weight:700;color:${C.warn}">${escapeHtml(value ?? (ko ? "자료 없음" : "no data"))}</span></div>`
      );
    })
    .join("");

  const lead = ko
    ? "연결해 둔 교차 조건이 지금 맞았습니다. 아래는 방금 판정한 조건과 받은 값 그대로입니다."
    : "A cross-condition alert you connected just fired. Below are the condition and the values exactly as received.";
  const openLabel = ko ? "지구본 열기" : "Open the globe";
  const unsubLabel = ko ? "이 경보 수신 해지" : "Unsubscribe from this alert";
  const foot = ko
    ? "CrossCheckGlobe · 창을 닫아도 서버가 5분마다 조건을 보고 한 번만 보냅니다. 매매 지시가 아닙니다."
    : "CrossCheckGlobe · the server checks your condition every five minutes while your window is closed, and sends once. Not a trade instruction.";

  const html =
    `<!doctype html><html lang="${en ? "en" : "ko"}"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex">` +
    `<meta name="color-scheme" content="dark only"><meta name="supported-color-schemes" content="dark only"><title>${escapeHtml(message.emailSubject)}</title>` +
    `${EMAIL_CSS}<style>body{margin:0}@media (prefers-color-scheme:dark){body{background:#0b0f17!important}}</style></head>` +
    `<body style="margin:0;background:${C.page};font-family:${FONT}">` +
    `<main style="max-width:600px;margin:0 auto;padding:20px 8px 44px">` +
    mailShell(
      `${mailBand("CONDITIONAL ALERT", dateLabel)}` +
        `<div ${a("body")}>` +
        `<h1 ${a("mailTitle")}>${escapeHtml(rule.label)}</h1>` +
        `<p ${a("mailLead")}>${escapeHtml(lead)}</p>` +
        `<div ${a("sumBox")}><div ${a("sumTitle")}>${ko ? "지금 판정" : "Verdict now"}</div>${rows}</div>` +
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" ${a("ctaWrap")}>` +
        `<a href="${escapeHtml(publicBase)}" ${a("cta")}>${escapeHtml(openLabel)} →</a></td></tr></table>` +
        `</div>`,
    ) +
    `<p ${a("foot")}>${escapeHtml(foot)}</p>` +
    `<p ${a("note")}><a href="${escapeHtml(unsubscribeUrl)}" ${a("sumLink")}>${escapeHtml(unsubLabel)}</a></p>` +
    `</main></body></html>`;

  const text = [
    message.text,
    "",
    ko ? `지금 보기: ${publicBase}` : `Open: ${publicBase}`,
    ko ? `수신 해지: ${unsubscribeUrl}` : `Unsubscribe: ${unsubscribeUrl}`,
  ].join("\n");

  return { subject: message.emailSubject, html, text };
}

/** 해지 링크를 바로 연 사람에게 보여 주는 쪽지 — 메일과 같은 터미널 헤더 + 다크 가독성 카드 */
export function renderConditionalUnsubscribePage(result: ConditionalUnsubscribeResult): string {
  const ko = result.lang === "ko";
  const title =
    result.state === "unsubscribed"
      ? ko
        ? "경보 수신을 해지했습니다"
        : "Alert unsubscribed"
      : ko
        ? "링크가 유효하지 않습니다"
        : "This link is not valid";
  const body =
    result.state === "unsubscribed"
      ? ko
        ? `이 주소로 가던 교차 조건 경보가 더 이상 울리지 않습니다.${result.ruleLabel ? ` («${result.ruleLabel}»)` : ""} 다시 받으려면 지구본의 교차 조건 경보 패널에서 연결하세요.`
        : `No further cross-condition alerts will be sent to this address.${result.ruleLabel ? ` (“${result.ruleLabel}”)` : ""} To get them again, reconnect from the cross-condition alerts panel on the globe.`
      : ko
        ? "이미 해지했거나 주소가 바뀌었을 수 있습니다."
        : "It may already have been used, or the alert may have changed.";
  return (
    `<!doctype html><html lang="${ko ? "ko" : "en"}"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex">` +
    `<meta name="color-scheme" content="dark only"><meta name="supported-color-schemes" content="dark only"><title>${escapeHtml(title)} · CrossCheckGlobe</title>` +
    `${EMAIL_CSS}<style>body{margin:0}@media (prefers-color-scheme:dark){body{background:#0b0f17!important}}</style></head>` +
    `<body style="margin:0;background:${C.page};font-family:${FONT}">` +
    `<main style="max-width:600px;margin:0 auto;padding:20px 8px 44px">` +
    mailShell(
      `${mailBand("CONDITIONAL ALERTS", ko ? "수신 해지" : "Unsubscribe")}` +
        `<div ${a("body")}><h1 ${a("mailTitle")}>${escapeHtml(title)}</h1>` +
        `<p ${a("mailLead")}>${escapeHtml(body)}</p></div>`,
    ) +
    `<p ${a("foot")}>${ko ? "CrossCheckGlobe · 교차 조건 경보" : "CrossCheckGlobe · conditional alerts"}</p>` +
    `</main></body></html>`
  );
}

/* ── 크론 판정 ────────────────────────────────────────────────── */

export type ConditionalAlertRunResult = {
  evaluated: number;
  triggered: number;
  pushSent: number;
  pushGone: number;
  emailSent: number;
  failed: number;
  disabled: number;
  corrupt: number;
  skipped?: string;
};

async function disableSubscriptionRow(db: D1Database, id: string, nowIso: string): Promise<void> {
  await db
    .prepare(`UPDATE conditional_alert_subscriptions SET enabled = 0, updated_at = ? WHERE id = ?`)
    .bind(nowIso, id)
    .run();
}

async function markConditionalTriggered(
  db: D1Database,
  row: ConditionalAlertRow,
  rule: ConditionalRule,
  now: number,
  nowIso: string,
): Promise<void> {
  if (rule.cooldownMs <= 0) {
    // 한 번 발동 규칙 — 보냈으면 구독을 끈다
    await db
      .prepare(
        `UPDATE conditional_alert_subscriptions
         SET enabled = 0, last_triggered_at = ?1, cooldown_until = NULL, updated_at = ?1
         WHERE id = ?2`,
      )
      .bind(nowIso, row.id)
      .run();
    return;
  }
  const until = new Date(now + CONDITIONAL_ALERT_COOLDOWN_MS).toISOString();
  await db
    .prepare(
      `UPDATE conditional_alert_subscriptions
       SET last_triggered_at = ?1, cooldown_until = ?2, updated_at = ?1
       WHERE id = ?3`,
    )
    .bind(nowIso, until, row.id)
    .run();
}

async function backoffRow(db: D1Database, id: string, now: number, nowIso: string): Promise<void> {
  const until = new Date(now + CONDITIONAL_ALERT_RETRY_MS).toISOString();
  await db
    .prepare(`UPDATE conditional_alert_subscriptions SET cooldown_until = ?1, updated_at = ?2 WHERE id = ?3`)
    .bind(until, nowIso, id)
    .run();
}

export async function runConditionalAlerts(
  env: IngestEnv,
  opts?: { now?: number; dryRun?: boolean; fetchImpl?: typeof fetch },
): Promise<ConditionalAlertRunResult> {
  const now = opts?.now ?? Date.now();
  const nowIso = nowIsoOf(now);
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const db = env.DB;
  const result: ConditionalAlertRunResult = {
    evaluated: 0,
    triggered: 0,
    pushSent: 0,
    pushGone: 0,
    emailSent: 0,
    failed: 0,
    disabled: 0,
    corrupt: 0,
  };

  const due = await db
    .prepare(
      `SELECT id, client_key, rule_id, rule_json, channel, push_endpoint, email, lang,
              unsubscribe_token, enabled, last_triggered_at, cooldown_until
       FROM conditional_alert_subscriptions
       WHERE enabled = 1 AND (cooldown_until IS NULL OR cooldown_until <= ?1)
       ORDER BY created_at ASC
       LIMIT ?2`,
    )
    .bind(nowIso, CONDITIONAL_ALERT_EVAL_LIMIT)
    .all<ConditionalAlertRow>();
  const rows = due.results ?? [];
  if (rows.length === 0) return result;

  const parsed: Array<{ row: ConditionalAlertRow; rule: ConditionalRule }> = [];
  for (const row of rows) {
    let rule: ConditionalRule | null = null;
    try {
      rule = parseConditionalRuleObject(JSON.parse(row.rule_json));
    } catch {
      rule = null;
    }
    if (!rule) {
      result.corrupt += 1;
      if (!opts?.dryRun) await disableSubscriptionRow(db, row.id, nowIso);
      continue;
    }
    parsed.push({
      row,
      rule: { ...rule, enabled: true, lastTriggeredAt: null, triggerCount: 0 },
    });
  }
  if (parsed.length === 0) return result;

  // 푸시 구독 키 — push_subscriptions 에서 그대로 읽는다
  const pushEndpoints = [
    ...new Set(
      parsed
        .filter((item) => item.row.channel === "push" && item.row.push_endpoint)
        .map((item) => item.row.push_endpoint as string),
    ),
  ];
  const pushKeys = new Map<string, { endpoint: string; p256dh: string; auth: string }>();
  for (let i = 0; i < pushEndpoints.length; i += 40) {
    const chunk = pushEndpoints.slice(i, i + 40);
    const placeholders = chunk.map((_, idx) => `?${idx + 1}`).join(",");
    const res = await db
      .prepare(`SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE endpoint IN (${placeholders})`)
      .bind(...chunk)
      .all<{ endpoint: string; p256dh: string; auth: string }>();
    for (const row of res.results ?? []) pushKeys.set(row.endpoint, row);
  }

  const live: Array<{ row: ConditionalAlertRow; rule: ConditionalRule }> = [];
  for (const item of parsed) {
    if (item.row.channel === "push") {
      const endpoint = item.row.push_endpoint;
      if (!endpoint || !pushKeys.has(endpoint)) {
        // 만료되어 지워진 푸시 구독 — 더 보낼 곳이 없다
        result.disabled += 1;
        if (!opts?.dryRun) await disableSubscriptionRow(db, item.row.id, nowIso);
        continue;
      }
    } else if (item.row.channel !== "email" || !item.row.email) {
      result.disabled += 1;
      if (!opts?.dryRun) await disableSubscriptionRow(db, item.row.id, nowIso);
      continue;
    }
    live.push(item);
  }
  if (live.length === 0) return result;

  const base = (env.CONDITIONAL_ALERT_FEED_BASE || env.EMAIL_BRIEF_FEED_BASE || env.EMAIL_PUBLIC_BASE || "").trim();
  if (!base) {
    result.skipped = "no_feed_base";
    return result;
  }

  const needs = conditionalFeedNeedsForRules(live.map((item) => item.rule));
  const feed = await fetchConditionalAlertFeed(base, needs, fetchImpl);
  const publicBase = ((env.EMAIL_PUBLIC_BASE || "").trim() || base).replace(/\/+$/, "");

  for (const { row, rule } of live) {
    result.evaluated += 1;
    const evaluation = evaluateConditionalRule(rule, feed, now);
    if (!shouldTriggerConditionalRule(rule, evaluation)) continue;
    if (row.cooldown_until && row.cooldown_until > nowIso) continue;
    result.triggered += 1;
    if (opts?.dryRun) continue;

    const lang: "ko" | "en" = row.lang === "en" ? "en" : "ko";
    const message = composeConditionalAlertMessage(rule, evaluation, lang);

    if (row.channel === "push") {
      const sub = pushKeys.get(row.push_endpoint as string);
      if (!sub) continue;
      const outcome = await sendPushToSubscription(
        env,
        sub,
        {
          title: message.pushTitle,
          body: message.pushBody,
          url: "/",
          tag: `cv-cond-${row.rule_id}`.slice(0, 64),
        },
        { urgency: "high" },
      );
      if (outcome === "sent") {
        result.pushSent += 1;
        await markConditionalTriggered(db, row, rule, now, nowIso);
      } else if (outcome === "gone") {
        result.pushGone += 1;
        result.disabled += 1;
        await disableSubscriptionRow(db, row.id, nowIso);
      } else {
        result.failed += 1;
        await backoffRow(db, row.id, now, nowIso);
      }
      continue;
    }

    const unsubscribeUrl = `${publicBase}/api/conditional-alerts/unsubscribe?token=${row.unsubscribe_token}`;
    const mail = renderConditionalAlertEmail({
      rule,
      evaluation,
      lang,
      publicBase,
      unsubscribeUrl,
      now,
    });
    const sent = await sendMail(env, {
      to: row.email as string,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      headers: {
        "List-Unsubscribe": `<${unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
      idempotencyKey: `cond-${row.id}-${Math.floor(now / 60000)}`,
    });
    if (sent.ok) {
      result.emailSent += 1;
      await markConditionalTriggered(db, row, rule, now, nowIso);
    } else {
      result.failed += 1;
      await backoffRow(db, row.id, now, nowIso);
    }
  }

  return result;
}
