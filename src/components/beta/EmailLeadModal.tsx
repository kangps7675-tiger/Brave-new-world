"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { useDialog } from "@/hooks/useDialog";
import { trackEmailLeadModal } from "@/lib/analyticsEvents";
import {
  dismissEmailLeadPrompt,
  getBetaFunnelServerSnapshot,
  getBetaFunnelSnapshot,
  markEmailLeadHandled,
  subscribeBetaFunnel,
} from "@/lib/betaFunnel";
import { EMAIL_CONSENT } from "@/lib/emailConsent";
import { EMAIL_HONEYPOT_FIELD, EMAIL_HONEYPOT_PROPS } from "@/lib/emailHoneypot";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { flashVerdictLabel, type FlashVerdict } from "@/lib/news/flashVerdict";
import { zc } from "@/lib/uiStack";

type Phase = "idle" | "sending" | "sent" | "consent" | "invalid" | "down";

const VERDICTS: readonly string[] = ["confirmed", "likely", "solo", "nodata"];

/**
 * 2단 · 가운데 이메일 창.
 *
 * 사건 파일을 한 번 열었다 닫은 사람에게(또는 A4 1차 원문을 3번 연 사람에게, 또는 「알림·브리핑 받기」
 * 손잡이로) 화면 가운데에 한 번 뜬다. 방금 본 사건의 제목과 판정을 한 줄로 적고, 그 자리에서 이메일을
 * 받는다. 닫으면 7일 동안 다시 묻지 않고, 신청하면 다시 묻지 않는다.
 * 신청은 랜딩과 같은 `/api/email/subscribe`, 같은 동의 문구, 같은 확인 메일(이중 동의)을 쓴다.
 */
export function EmailLeadModal({
  lang,
  forceOpen = false,
}: {
  lang: LabelLanguage;
  /** 테스트·시안용 — 저장소 상태와 상관없이 띄운다 */
  forceOpen?: boolean;
}) {
  const snapshot = useSyncExternalStore(
    subscribeBetaFunnel,
    getBetaFunnelSnapshot,
    getBetaFunnelServerSnapshot,
  );
  const open = snapshot.leadPromptOpen || forceOpen;
  const [phase, setPhase] = useState<Phase>("idle");
  const [consent, setConsent] = useState(false);
  const hasCase = snapshot.leadCase != null;

  function close() {
    trackEmailLeadModal("close", hasCase);
    dismissEmailLeadPrompt();
  }
  const ref = useDialog<HTMLDivElement>({ open, onClose: close });

  useEffect(() => {
    if (open) trackEmailLeadModal("view", hasCase);
  }, [open, hasCase]);

  if (!open) return null;
  const en = lang === "en";
  const copy = EMAIL_CONSENT[en ? "en" : "ko"];
  const verdict = snapshot.leadCase?.verdict;
  const verdictText =
    verdict && VERDICTS.includes(verdict)
      ? flashVerdictLabel(verdict as FlashVerdict, en ? "en" : "ko")
      : null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase === "sending") return;
    if (!consent) {
      setPhase("consent");
      trackEmailLeadModal("consent", hasCase);
      return;
    }
    const data = new FormData(event.currentTarget);
    setPhase("sending");
    try {
      const res = await fetch("/api/email/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(data.get("email") ?? ""),
          lang: en ? "en" : "ko",
          // 숨은 칸 이름은 cv_hp_ref 지만 서버 스팸 필터는 company 를 본다
          company: String(data.get(EMAIL_HONEYPOT_FIELD) ?? ""),
          consent: true,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (json.error === "consent_required") {
        setPhase("consent");
        return;
      }
      if (res.status === 400 || json.error === "invalid email") {
        setPhase("invalid");
        trackEmailLeadModal("invalid", hasCase);
        return;
      }
      if (!res.ok || json.ok === false) {
        setPhase("down");
        trackEmailLeadModal("down", hasCase);
        return;
      }
      markEmailLeadHandled();
      setPhase("sent");
      trackEmailLeadModal("sent", hasCase);
    } catch {
      setPhase("down");
      trackEmailLeadModal("down", hasCase);
    }
  }

  const message =
    phase === "sent"
      ? en
        ? "Check your inbox and tap the confirmation link."
        : "받은편지함에서 확인 링크를 눌러 주세요."
      : phase === "consent"
        ? copy.required
        : phase === "invalid"
          ? en
            ? "That email address does not look right."
            : "이메일 주소를 다시 확인해 주세요."
          : phase === "down"
            ? en
              ? "Could not send it just now. Try again in a moment."
              : "지금은 보내지 못했습니다. 잠시 뒤에 다시 해 주세요."
            : null;

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={en ? "Morning email briefing" : "매일 아침 브리핑 메일"}
      data-email-lead-modal
      className={`pointer-events-auto fixed inset-0 flex items-center justify-center overflow-y-auto bg-cv-void/80 px-3 py-6 outline-none ${zc("alert")}`}
    >
      <div className="relative w-full max-w-[30rem] rounded-[2px] border border-cv-lineStrong bg-cv-bg p-5 font-mono shadow-[0_18px_48px_rgba(0,0,0,0.6)] sm:p-6">
        <button
          type="button"
          data-email-lead-dismiss
          onClick={close}
          aria-label={en ? "Close for 7 days" : "7일간 닫기"}
          title={en ? "Close for 7 days" : "7일간 닫기"}
          className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-[2px] border border-cv-line text-lg leading-none text-cv-text2 hover:border-cv-focus hover:bg-cv-layer2 hover:text-cv-text focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
        >
          ×
        </button>

        <p className="pr-10 text-micro uppercase tracking-[0.14em] text-cv-text3">
          {en ? "Morning briefing" : "매일 아침 브리핑"}
        </p>
        <h2 className="mt-2 pr-10 text-lg font-semibold leading-snug text-cv-text">
          {en
            ? "Get the next one like this by email"
            : "이런 사건을 매일 아침 메일로 받아 보세요"}
        </h2>

        {snapshot.leadCase ? (
          <p
            data-email-lead-case
            className="mt-3 border-l-2 border-cv-lineStrong pl-3 text-meta leading-snug text-cv-text2"
          >
            {en ? "You just read: " : "방금 본 사건: "}
            <span className="text-cv-text">{snapshot.leadCase.title}</span>
            {verdictText ? <span className="text-cv-text3">{` · ${verdictText}`}</span> : null}
          </p>
        ) : null}

        <p className="mt-3 text-meta leading-relaxed text-cv-text2">
          {en
            ? "Each morning: the prediction markets that moved most in 24 hours, plus the official source documents behind them."
            : "예측시장이 24시간 안에 크게 움직인 사안과, 그 뒤의 공식 원문을 한 통에 담아 보냅니다."}
        </p>

        {phase === "sent" ? (
          <p
            role="status"
            data-email-lead-status
            className="mt-4 rounded-[2px] border border-cv-ok/50 bg-cv-layer px-3 py-3 text-meta text-cv-text"
          >
            {message}
          </p>
        ) : (
          <form onSubmit={onSubmit} className="mt-4 space-y-3" noValidate>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              inputMode="email"
              data-email-lead-input
              placeholder={en ? "you@example.com" : "이메일 주소"}
              aria-label={en ? "Email address" : "이메일 주소"}
              className="h-11 w-full rounded-[2px] border border-cv-lineStrong bg-cv-layer px-3 text-sm text-cv-text placeholder:text-cv-text3 focus:border-cv-focus focus:outline-none"
            />
            <input
              {...EMAIL_HONEYPOT_PROPS}
              defaultValue=""
              className="absolute -left-[9999px] h-0 w-0 opacity-0"
            />
            <label className="flex items-start gap-2 text-meta leading-snug text-cv-text2">
              <input
                type="checkbox"
                checked={consent}
                data-email-lead-consent
                onChange={(e) => {
                  setConsent(e.target.checked);
                  if (phase === "consent") setPhase("idle");
                }}
                className="mt-0.5 h-4 w-4 shrink-0 accent-cv-focus"
              />
              <span>{copy.label}</span>
            </label>
            <details className="text-micro leading-relaxed text-cv-text3">
              <summary className="cursor-pointer">{en ? "What we collect" : "수집 내용 보기"}</summary>
              <ul className="mt-1 list-disc space-y-1 pl-4">
                {copy.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </details>
            {message ? (
              <p role="alert" data-email-lead-status className="text-meta text-cv-warn">
                {message}
              </p>
            ) : null}
            <div className="flex items-center gap-3">
              <button
                type="submit"
                data-email-lead-submit
                disabled={phase === "sending"}
                className="h-11 flex-1 rounded-[2px] border border-cv-focus bg-cv-focus/20 text-sm font-semibold text-cv-text transition hover:bg-cv-focus/30 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus disabled:opacity-60"
              >
                {phase === "sending" ? (en ? "Sending…" : "보내는 중…") : en ? "Send me the briefing" : "브리핑 받기"}
              </button>
              <button
                type="button"
                onClick={close}
                className="h-11 shrink-0 px-3 text-meta text-cv-text3 hover:text-cv-text"
              >
                {en ? "Not now" : "나중에"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default EmailLeadModal;
