/**
 * 「창 닫아도 알림 받기」 연결 상태 — 웹 푸시·이메일 구독을 서버(ingest Worker D1)와 맞춘다.
 *
 * localStorage 규칙(`vg_conditional_rules_v1`)은 그대로 원본이고, 여기에는 «서버로도 받겠다»고
 * 연결한 채널·주소·동기화된 규칙 id만 남긴다. 로그인이 없으므로 브라우저가 만든 무작위
 * `clientKey`가 구독 식별자다(서버는 이 값으로 그 브라우저의 구독만 묶는다).
 *
 * - 연결: 켜 둔 규칙마다 `POST /api/conditional-alerts` (channel=push|email)
 * - 규칙 변경: 새로 켠 규칙은 올리고, 끄거나 지운 규칙은 내린다(`reconcile`)
 * - 끊기: 이 clientKey의 구독을 모두 내린다(`DELETE`)
 * - 메일 해지 링크로 서버에서 꺼졌으면 다음 확인 때 `notice: "unsubscribed"`로 알리고
 *   스스로 다시 올리지 않는다 — 다시 받을지는 사람이 누른다.
 */

import type { ConditionalRule } from "@/lib/conditionalAlertRules";

export const CONDITIONAL_DELIVERY_STORAGE_KEY = "vg_conditional_alert_delivery_v1";
export const CONDITIONAL_DELIVERY_VERSION = 1;

export type ConditionalDeliveryChannel = "push" | "email";

export type ConditionalDeliveryState = {
  version: 1;
  clientKey: string;
  channel: ConditionalDeliveryChannel | null;
  email: string | null;
  pushEndpoint: string | null;
  /** 서버에 활성으로 올라가 있는 규칙 id */
  syncedRuleIds: string[];
  /** 메일 해지 등으로 서버에서 꺼진 것을 확인했을 때. 다시 연결하면 지운다 */
  notice: "unsubscribed" | null;
};

export type ConditionalDeliveryStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const CLIENT_KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;

export function newClientKey(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID().replace(/-/g, "");
    }
  } catch {
    // 아래로 떨어진다
  }
  const bytes = new Uint8Array(16);
  try {
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
  } catch {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function baseConditionalDeliveryState(clientKey: string = newClientKey()): ConditionalDeliveryState {
  return {
    version: CONDITIONAL_DELIVERY_VERSION,
    clientKey,
    channel: null,
    email: null,
    pushEndpoint: null,
    syncedRuleIds: [],
    notice: null,
  };
}

export function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at <= 0) return "***";
  const local = email.slice(0, at);
  const head = local.slice(0, Math.min(2, local.length));
  return `${head}***@${email.slice(at + 1)}`;
}

function stringArray(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === "string" && item.trim() && !out.includes(item.trim())) out.push(item.trim());
    if (out.length >= max) break;
  }
  return out;
}

export function parseConditionalDelivery(raw: string | null | undefined): ConditionalDeliveryState | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const box = parsed as Record<string, unknown>;
  const clientKey = typeof box.clientKey === "string" ? box.clientKey.trim() : "";
  if (!CLIENT_KEY_RE.test(clientKey)) return null;
  const channel = box.channel === "push" || box.channel === "email" ? box.channel : null;
  return {
    version: CONDITIONAL_DELIVERY_VERSION,
    clientKey,
    channel,
    email: typeof box.email === "string" && box.email.trim() ? box.email.trim().slice(0, 254) : null,
    pushEndpoint: typeof box.pushEndpoint === "string" && box.pushEndpoint.trim() ? box.pushEndpoint.trim().slice(0, 2048) : null,
    syncedRuleIds: stringArray(box.syncedRuleIds, 20),
    notice: box.notice === "unsubscribed" ? "unsubscribed" : null,
  };
}

function defaultStorage(): ConditionalDeliveryStorage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadConditionalDeliveryState(
  storage: ConditionalDeliveryStorage | null = defaultStorage(),
): ConditionalDeliveryState | null {
  if (!storage) return null;
  try {
    return parseConditionalDelivery(storage.getItem(CONDITIONAL_DELIVERY_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveConditionalDeliveryState(
  state: ConditionalDeliveryState,
  storage: ConditionalDeliveryStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(CONDITIONAL_DELIVERY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 저장이 막혀도 이번 방문 동안은 메모리 상태로 돈다
  }
}

export function clearConditionalDeliveryState(
  storage: ConditionalDeliveryStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(CONDITIONAL_DELIVERY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/* ── API — 같은 출처의 Next 라우트만 부른다 ─────────────────────── */

type ApiJson = { ok?: boolean; error?: string; [key: string]: unknown };

async function callApi(
  url: string,
  init: { method: "GET" | "POST" | "DELETE"; body?: unknown },
): Promise<{ status: number; json: ApiJson }> {
  try {
    const res = await fetch(url, {
      method: init.method,
      headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as ApiJson;
    return { status: res.status, json };
  } catch {
    return { status: 0, json: { ok: false, error: "network" } };
  }
}

/** 서버에 넘길 규칙 — 화면의 발동 기록·끄기 상태는 서버가 모른다 */
export function ruleDeliveryPayload(rule: ConditionalRule): ConditionalRule {
  return {
    id: rule.id,
    label: rule.label,
    enabled: true,
    createdAt: rule.createdAt,
    cooldownMs: rule.cooldownMs,
    lastTriggeredAt: null,
    triggerCount: 0,
    presetId: rule.presetId,
    legs: rule.legs,
  };
}

export async function subscribeDeliveryRule(input: {
  clientKey: string;
  rule: ConditionalRule;
  channel: ConditionalDeliveryChannel;
  pushEndpoint?: string | null;
  email?: string | null;
  lang: "ko" | "en";
}): Promise<{ ok: boolean; error?: string }> {
  const { json } = await callApi("/api/conditional-alerts", {
    method: "POST",
    body: {
      clientKey: input.clientKey,
      rule: ruleDeliveryPayload(input.rule),
      channel: input.channel,
      pushEndpoint: input.channel === "push" ? (input.pushEndpoint ?? null) : null,
      email: input.channel === "email" ? (input.email ?? null) : null,
      lang: input.lang,
    },
  });
  return { ok: json.ok === true, error: typeof json.error === "string" ? json.error : undefined };
}

export async function unsubscribeDeliveryRule(input: {
  clientKey: string;
  ruleId?: string;
  channel?: ConditionalDeliveryChannel;
}): Promise<{ ok: boolean; error?: string }> {
  const { json } = await callApi("/api/conditional-alerts", {
    method: "DELETE",
    body: {
      clientKey: input.clientKey,
      ruleId: input.ruleId,
      channel: input.channel,
    },
  });
  return { ok: json.ok === true, error: typeof json.error === "string" ? json.error : undefined };
}

export async function fetchDeliveryStatus(
  clientKey: string,
): Promise<{ ok: boolean; ruleIds: string[] }> {
  const { json } = await callApi(
    `/api/conditional-alerts?clientKey=${encodeURIComponent(clientKey)}`,
    { method: "GET" },
  );
  if (json.ok !== true || !Array.isArray(json.subscriptions)) return { ok: false, ruleIds: [] };
  const ruleIds: string[] = [];
  for (const item of json.subscriptions as Array<{ ruleId?: unknown; channel?: unknown }>) {
    if (item && typeof item.ruleId === "string" && !ruleIds.includes(item.ruleId)) ruleIds.push(item.ruleId);
  }
  return { ok: true, ruleIds };
}

/** 채널을 새로 연결한다 — 이전 채널이 다르면 먼저 내리고, 켜 둔 규칙을 모두 올린다 */
export async function connectConditionalDelivery(input: {
  state: ConditionalDeliveryState;
  rules: readonly ConditionalRule[];
  channel: ConditionalDeliveryChannel;
  pushEndpoint?: string | null;
  email?: string | null;
  lang: "ko" | "en";
}): Promise<{
  ok: boolean;
  state: ConditionalDeliveryState;
  error?: string;
  syncedCount: number;
}> {
  const enabled = input.rules.filter((rule) => rule.enabled);
  let base: ConditionalDeliveryState = { ...input.state };
  if (enabled.length === 0) {
    return { ok: false, state: base, error: "no_rules", syncedCount: 0 };
  }
  if (base.channel && base.channel !== input.channel) {
    await unsubscribeDeliveryRule({ clientKey: base.clientKey });
    base = { ...base, syncedRuleIds: [] };
  }
  const next: ConditionalDeliveryState = {
    ...base,
    channel: input.channel,
    email: input.channel === "email" ? (input.email ?? null) : base.email,
    pushEndpoint: input.channel === "push" ? (input.pushEndpoint ?? null) : null,
    syncedRuleIds: [],
    notice: null,
  };

  let firstError: string | undefined;
  // 이전에 올라간 규칙 가운데 지금은 꺼진 것이 있으면 내린다
  const enabledIds = new Set(enabled.map((rule) => rule.id));
  for (const oldId of base.syncedRuleIds) {
    if (!enabledIds.has(oldId)) {
      await unsubscribeDeliveryRule({ clientKey: base.clientKey, ruleId: oldId, channel: input.channel });
    }
  }
  for (const rule of enabled) {
    const res = await subscribeDeliveryRule({
      clientKey: base.clientKey,
      rule,
      channel: input.channel,
      pushEndpoint: next.pushEndpoint,
      email: next.email,
      lang: input.lang,
    });
    if (res.ok) {
      next.syncedRuleIds.push(rule.id);
    } else if (!firstError) {
      firstError = res.error ?? "sync_failed";
    }
  }
  return {
    ok: next.syncedRuleIds.length === enabled.length,
    state: next,
    error: firstError,
    syncedCount: next.syncedRuleIds.length,
  };
}

/** 규칙 목록이 바뀌었을 때 서버 구독을 맞춘다 — 새로 켠 것은 올리고, 끈 것은 내린다 */
export async function reconcileConditionalDelivery(
  state: ConditionalDeliveryState,
  rules: readonly ConditionalRule[],
  lang: "ko" | "en",
): Promise<ConditionalDeliveryState> {
  if (!state.channel) return state;
  const channel = state.channel;
  const enabled = rules.filter((rule) => rule.enabled);
  const enabledIds = new Set(enabled.map((rule) => rule.id));
  let changed = false;
  const synced = new Set(state.syncedRuleIds);

  for (const oldId of state.syncedRuleIds) {
    if (!enabledIds.has(oldId)) {
      const res = await unsubscribeDeliveryRule({ clientKey: state.clientKey, ruleId: oldId, channel });
      if (res.ok) {
        synced.delete(oldId);
        changed = true;
      }
    }
  }
  for (const rule of enabled) {
    if (synced.has(rule.id)) continue;
    const res = await subscribeDeliveryRule({
      clientKey: state.clientKey,
      rule,
      channel,
      pushEndpoint: state.pushEndpoint,
      email: state.email,
      lang,
    });
    if (res.ok) {
      synced.add(rule.id);
      changed = true;
    }
  }
  if (!changed) return state;
  return { ...state, syncedRuleIds: [...synced] };
}

/** 서버와 상태를 맞춘다 — 메일 해지 링크로 꺼졌으면 끊김을 알리고 다시 올리지 않는다 */
export async function refreshConditionalDelivery(
  state: ConditionalDeliveryState,
): Promise<ConditionalDeliveryState> {
  if (!state.channel) return state;
  const status = await fetchDeliveryStatus(state.clientKey);
  if (!status.ok) return state;
  if (state.syncedRuleIds.length > 0 && status.ruleIds.length === 0) {
    return {
      ...state,
      channel: null,
      pushEndpoint: null,
      syncedRuleIds: [],
      notice: "unsubscribed",
    };
  }
  const same =
    status.ruleIds.length === state.syncedRuleIds.length &&
    status.ruleIds.every((id) => state.syncedRuleIds.includes(id));
  if (same) return state;
  return { ...state, syncedRuleIds: status.ruleIds };
}

/** 연결 끊기 — 서버 구독을 모두 내린다(푸시 구독 자체는 다른 알림이 쓰므로 건드리지 않는다) */
export async function disconnectConditionalDelivery(
  state: ConditionalDeliveryState,
): Promise<ConditionalDeliveryState> {
  await unsubscribeDeliveryRule({ clientKey: state.clientKey });
  return {
    ...state,
    channel: null,
    pushEndpoint: null,
    syncedRuleIds: [],
    notice: null,
  };
}
