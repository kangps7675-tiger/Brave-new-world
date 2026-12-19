"use client";

import { useEffect, useRef, useState } from "react";
import {
  baseConditionalDeliveryState,
  connectConditionalDelivery,
  disconnectConditionalDelivery,
  loadConditionalDeliveryState,
  maskEmail,
  reconcileConditionalDelivery,
  refreshConditionalDelivery,
  saveConditionalDeliveryState,
  type ConditionalDeliveryState,
} from "@/lib/conditionalAlertDelivery";
import type { ConditionalRule } from "@/lib/conditionalAlertRules";
import { isValidEmail, normalizeEmail } from "@/lib/emailDigest";
import { ensurePushSubscription } from "@/lib/pushClient";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { LineIcon } from "@/components/ui/LineIcon";

/**
 * 「창 닫아도 알림 받기」 — 지금 켜 둔 교차 조건 규칙을 서버(ingest Worker)가 대신 보도록 연결한다.
 *
 * - 웹 푸시: 기존 브라우저 푸시 구독 흐름(`ensurePushSubscription`)을 그대로 재사용해 endpoint를
 *   얻은 뒤, 켜 둔 규칙마다 서버 구독을 올린다. 권한 요청은 이 버튼을 눌렀을 때만 한다.
 * - 이메일: 주소 한 줄 + 동의 확인. 조건이 맞으면 그 주소로 경보 메일이 가고, 메일마다
 *   원클릭 해지 링크가 붙는다.
 * - 연결한 뒤 규칙을 새로 켜거나 끄면 서버 구독도 따라 바뀐다.
 * - 서버 쪽에서 해지(메일 링크)되면 다음 확인 때 끊김을 알리고 스스로 다시 올리지 않는다.
 */

type Busy = "push" | "email" | "disconnect" | null;

function pushErrorText(reason: "unsupported" | "no-key" | "denied" | "sw" | "network", en: boolean): string {
  switch (reason) {
    case "denied":
      return en
        ? "Browser notification permission is required. Allow notifications for this site and try again."
        : "브라우저 알림 권한이 필요합니다. 주소창의 사이트 설정에서 알림을 허용으로 바꿔 주세요.";
    case "unsupported":
      return en
        ? "This browser does not support web push. Use email instead."
        : "이 브라우저는 웹 푸시를 지원하지 않습니다. 이메일로 받아 보세요.";
    case "no-key":
      return en
        ? "Web push is not configured yet. Use email instead."
        : "웹 푸시 설정이 아직 없습니다. 이메일로 받아 보세요.";
    case "sw":
      return en
        ? "Could not create the push subscription. Try again in a moment."
        : "푸시 구독을 만들지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
    default:
      return en
        ? "Could not reach the server. Try again in a moment."
        : "서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
  }
}

function syncErrorText(error: string | undefined, en: boolean): string {
  switch (error) {
    case "no_rules":
      return en ? "Turn on at least one rule first." : "먼저 켜 둔 규칙이 있어야 합니다.";
    case "limit_reached":
      return en
        ? "Server alerts hold up to 5 rules. Turn one off and try again."
        : "서버 알림은 규칙 5개까지 연결됩니다. 하나를 끄고 다시 시도해 주세요.";
    case "push_subscription_missing":
      return en
        ? "The push subscription was not saved. Try connecting again."
        : "푸시 구독이 저장되지 않았습니다. 다시 연결해 주세요.";
    case "invalid email":
      return en ? "That email address does not look right." : "이메일 주소를 다시 확인해 주세요.";
    default:
      return en
        ? "Could not connect. Try again in a moment."
        : "연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
  }
}

export function ConditionalAlertsDeliveryPanel({
  rules,
  lang,
}: {
  rules: readonly ConditionalRule[];
  lang: LabelLanguage;
}) {
  const en = lang === "en";
  const langKey = en ? "en" : "ko";

  const [delivery, setDelivery] = useState<ConditionalDeliveryState | null>(null);
  const [emailInput, setEmailInput] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [message, setMessage] = useState<string | null>(null);

  const stateRef = useRef<ConditionalDeliveryState | null>(null);
  const rulesRef = useRef(rules);
  rulesRef.current = rules;
  const hydratedRef = useRef(false);
  const signatureRef = useRef("");
  const rulesSignature = rules.map((rule) => `${rule.id}:${rule.enabled ? 1 : 0}`).join(",");

  const commit = (next: ConditionalDeliveryState) => {
    stateRef.current = next;
    saveConditionalDeliveryState(next);
    setDelivery(next);
  };

  // 마운트: 저장된 연결을 읽고, 서버와 상태를 맞춘 뒤 바뀐 규칙만 따라 올린다
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stored = loadConditionalDeliveryState() ?? baseConditionalDeliveryState();
      let next = stored;
      if (next.channel) {
        next = await refreshConditionalDelivery(next);
        if (next.channel) {
          next = await reconcileConditionalDelivery(next, rulesRef.current, langKey);
        }
      }
      if (cancelled) return;
      stateRef.current = next;
      saveConditionalDeliveryState(next);
      setDelivery(next);
      if (next.email) setEmailInput((prev) => prev || next.email || "");
      hydratedRef.current = true;
      signatureRef.current = rulesSignature;
    })();
    return () => {
      cancelled = true;
    };
    // 마운트 때 한 번만 — 이후 규칙 변화는 아래 효과가 따라간다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 규칙을 새로 켜거나 끄면 서버 구독을 맞춘다
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (signatureRef.current === rulesSignature) return;
    signatureRef.current = rulesSignature;
    const current = stateRef.current;
    if (!current?.channel) return;
    let cancelled = false;
    void (async () => {
      const next = await reconcileConditionalDelivery(current, rulesRef.current, langKey);
      if (cancelled) return;
      if (next !== current) commit(next);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rulesSignature, langKey]);

  const connectPush = async () => {
    if (busy) return;
    setBusy("push");
    setMessage(null);
    try {
      const push = await ensurePushSubscription({ requestIfNeeded: true, lang: langKey });
      if (!push.ok) {
        setMessage(pushErrorText(push.reason, en));
        return;
      }
      const current = stateRef.current ?? baseConditionalDeliveryState();
      const result = await connectConditionalDelivery({
        state: current,
        rules: rulesRef.current,
        channel: "push",
        pushEndpoint: push.endpoint,
        lang: langKey,
      });
      commit(result.state);
      if (result.ok) {
        setMessage(
          en
            ? `Web push connected · ${result.syncedCount} rule${result.syncedCount === 1 ? "" : "s"} watched on the server.`
            : `웹 푸시 연결됨 · 규칙 ${result.syncedCount}개를 서버가 감시합니다.`,
        );
      } else {
        setMessage(syncErrorText(result.error, en));
      }
    } finally {
      setBusy(null);
    }
  };

  const connectEmail = async () => {
    if (busy) return;
    const email = normalizeEmail(emailInput);
    if (!isValidEmail(email)) {
      setMessage(syncErrorText("invalid email", en));
      return;
    }
    if (!consent) {
      setMessage(en ? "Please confirm that we may email this alert to that address." : "이 주소로 경보 메일을 받는 것에 동의해 주세요.");
      return;
    }
    setBusy("email");
    setMessage(null);
    try {
      const current = stateRef.current ?? baseConditionalDeliveryState();
      const result = await connectConditionalDelivery({
        state: current,
        rules: rulesRef.current,
        channel: "email",
        email,
        lang: langKey,
      });
      commit(result.state);
      if (result.ok) {
        setMessage(
          en
            ? `Email connected · ${result.syncedCount} rule${result.syncedCount === 1 ? "" : "s"}. Every alert email has a one-click unsubscribe link.`
            : `이메일 연결됨 · 규칙 ${result.syncedCount}개. 보내는 메일마다 원클릭 해지 링크가 붙습니다.`,
        );
      } else {
        setMessage(syncErrorText(result.error, en));
      }
    } finally {
      setBusy(null);
    }
  };

  const disconnect = async () => {
    if (busy) return;
    setBusy("disconnect");
    setMessage(null);
    try {
      const current = stateRef.current ?? baseConditionalDeliveryState();
      const next = await disconnectConditionalDelivery(current);
      commit(next);
      setMessage(en ? "Disconnected. The server no longer watches your rules." : "연결을 끊었습니다. 서버가 더 이상 규칙을 보지 않습니다.");
    } finally {
      setBusy(null);
    }
  };

  const state = delivery;
  const connected = Boolean(state?.channel);
  const enabledCount = rules.filter((rule) => rule.enabled).length;
  const selectClass =
    "w-full rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-1 font-mono text-micro text-cv-termText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber";

  return (
    <div data-conditional-delivery className="border-t border-cv-termLine/40 px-2.5 py-1.5">
      <div className="flex items-center gap-1.5">
        <LineIcon name="bell" size={12} />
        <span className="min-w-0 flex-1 font-mono text-micro uppercase tracking-[0.1em] text-cv-termMuted">
          {en ? "Alert with the window closed" : "창 닫아도 알림 받기"}
        </span>
        {connected ? (
          <span className="shrink-0 font-mono text-micro font-bold text-cv-ok" data-conditional-delivery-state>
            {en ? "Connected" : "연결됨"}
          </span>
        ) : null}
      </div>

      {connected && state ? (
        <div className="mt-1 space-y-1" data-conditional-delivery-connected>
          <p className="font-mono text-micro leading-snug text-cv-text2">
            {state.channel === "push"
              ? en
                ? `Web push · ${state.syncedRuleIds.length} rule${state.syncedRuleIds.length === 1 ? "" : "s"} watched on the server`
                : `웹 푸시 · 규칙 ${state.syncedRuleIds.length}개를 서버가 감시 중`
              : en
                ? `Email · ${state.email ? maskEmail(state.email) : "—"} · ${state.syncedRuleIds.length} rule${state.syncedRuleIds.length === 1 ? "" : "s"}`
                : `이메일 · ${state.email ? maskEmail(state.email) : "—"} · 규칙 ${state.syncedRuleIds.length}개`}
          </p>
          <button
            type="button"
            onClick={() => void disconnect()}
            disabled={busy !== null}
            className="rounded-[2px] border border-cv-termLine px-1.5 py-0.5 font-mono text-micro text-cv-text2 transition hover:border-cv-down/60 hover:text-cv-down disabled:cursor-not-allowed disabled:text-cv-termMuted"
            data-conditional-delivery-disconnect
          >
            {busy === "disconnect" ? (en ? "Disconnecting…" : "끊는 중…") : en ? "Disconnect" : "연결 끊기"}
          </button>
        </div>
      ) : (
        <div className="mt-1 space-y-1.5" data-conditional-delivery-options>
          {state?.notice === "unsubscribed" ? (
            <p className="font-mono text-micro leading-snug text-cv-amberText" data-conditional-delivery-notice>
              {en
                ? "This alert was unsubscribed on the server. Connect again to receive it."
                : "서버에서 수신이 해지되었습니다. 다시 받으려면 연결하세요."}
            </p>
          ) : null}
          <p className="font-mono text-micro leading-snug text-cv-termMuted">
            {en
              ? "While the tab is closed, the server checks your enabled rules every 5 minutes and sends once by web push or email."
              : "탭을 닫아도 서버가 5분마다 켜 둔 규칙을 보고 웹 푸시 또는 이메일로 한 번 보냅니다."}
          </p>
          <button
            type="button"
            onClick={() => void connectPush()}
            disabled={busy !== null || enabledCount === 0}
            className="w-full rounded-[2px] border border-cv-termLine px-1.5 py-1 text-left font-mono text-micro text-cv-text2 transition hover:border-cv-amber/60 hover:text-cv-amberText disabled:cursor-not-allowed disabled:text-cv-termMuted"
            data-conditional-delivery-push
          >
            {busy === "push"
              ? en
                ? "Requesting push…"
                : "푸시 연결 중…"
              : en
                ? "Web push to this device"
                : "웹 푸시로 받기 (이 기기)"}
          </button>
          <div className="space-y-1 rounded-[2px] border border-cv-termLine/70 bg-cv-termPanel/40 p-1.5" data-conditional-delivery-email-box>
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              value={emailInput}
              onChange={(event) => setEmailInput(event.target.value)}
              maxLength={254}
              placeholder={en ? "you@example.com" : "이메일 주소"}
              aria-label={en ? "Email address for alerts" : "경보 받을 이메일 주소"}
              className={selectClass}
              data-conditional-delivery-email
            />
            <label className="flex items-start gap-1.5 font-mono text-micro leading-snug text-cv-text2">
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                data-conditional-delivery-consent
              />
              <span>
                {en
                  ? "Email me when a connected rule is met. Every email includes a one-click unsubscribe link."
                  : "연결한 규칙이 맞으면 이 주소로 경보 메일을 받는 것에 동의합니다. 모든 메일 아래에 한 번에 해지하는 링크가 있습니다."}
              </span>
            </label>
            <button
              type="button"
              onClick={() => void connectEmail()}
              disabled={busy !== null || enabledCount === 0 || !consent || emailInput.trim() === ""}
              className="w-full rounded-[2px] border border-cv-amber/70 bg-cv-amber/15 px-2 py-1 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-cv-amberText transition hover:border-cv-amber hover:bg-cv-amber/25 disabled:cursor-not-allowed disabled:border-cv-termLine disabled:bg-transparent disabled:text-cv-termMuted"
              data-conditional-delivery-email-submit
            >
              {busy === "email" ? (en ? "Connecting…" : "연결 중…") : en ? "Get alerts by email" : "이메일로 받기"}
            </button>
          </div>
          {enabledCount === 0 ? (
            <p className="font-mono text-micro leading-snug text-cv-termMuted" data-conditional-delivery-norules>
              {en ? "Turn on a rule first." : "먼저 규칙을 켜 주세요."}
            </p>
          ) : null}
        </div>
      )}

      {message ? (
        <p className="mt-1 font-mono text-micro leading-snug text-cv-amberText" role="status" data-conditional-delivery-message>
          {message}
        </p>
      ) : null}
    </div>
  );
}
