"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { EMAIL_CONSENT } from "@/lib/emailConsent";
import { EMAIL_HONEYPOT_FIELD, EMAIL_HONEYPOT_PROPS } from "@/lib/emailHoneypot";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  BETA_FUNNEL,
  markEarlyBirdReserved,
  polarCheckoutUrl,
  type EarlyBirdMode,
} from "@/lib/betaFunnel";
import {
  trackProCheckoutClick,
  trackProEarlyBirdModalOpen,
  trackProWaitlistSubmit,
} from "@/lib/proFunnelClient";

/**
 * 3·4단 · 얼리버드 창(무료 vs 베타 Pro 비교 + Polar.sh 체크아웃 자리).
 *
 * 확정 조건: 얼리버드 첫 2개월 $29/월, 그 뒤 정가 $49/월.
 *  - `NEXT_PUBLIC_POLAR_CHECKOUT_URL` 이 있으면 그 주소로 Polar.sh 체크아웃을 연다.
 *  - 아직 없으면 이메일 예약(웨이트리스트)으로 받는다 — 기존 `/api/email/subscribe`(이중 동의 확인 메일)를
 *    그대로 타고 `tier: "earlybird"` 값을 함께 보낸다. 예약 완료는 이 기기에도 남긴다.
 *
 * Escape·닫기·초점 가둠은 `useDialog`가 맡는다(BriefingSignupDialog와 같은 창 결).
 */

const LABEL = "font-mono text-micro uppercase tracking-[0.14em] text-cv-termMuted";
const FIELD =
  "w-full rounded-[2px] border border-cv-termLine bg-cv-termBg px-2.5 py-2 font-mono text-meta text-cv-termText outline-none placeholder:text-cv-termMuted focus:border-cv-amber/70";

type Phase = "idle" | "sending" | "sent" | "consent" | "invalid" | "down";

const COMPARE_ROWS: ReadonlyArray<{ ko: string; en: string; free: string; pro: string }> = [
  { ko: "지구본 · 실시간 항공 · 화재", en: "Globe · live aircraft · fires", free: "✓", pro: "✓" },
  { ko: "예측시장 확률 · 속보", en: "Prediction-market odds · flash news", free: "✓", pro: "✓" },
  { ko: "1차 공식 원문 A4", en: "Primary-source A4 dispatches", free: "✓", pro: "✓" },
  { ko: "달러 유동성 · COT 요약", en: "Dollar liquidity · COT summary", free: "✓", pro: "✓" },
  { ko: "매크로 데스크 지표 줄", en: "Macro desk indicator rows", free: "✓", pro: "✓" },
  { ko: "달러 유동성 · COT 전체 목록", en: "Dollar liquidity · full COT list", free: "—", pro: "✓" },
  { ko: "매크로 데스크 레짐 래더 · 1년 추이", en: "Macro desk regime ladder · 1Y trend", free: "—", pro: "✓" },
];

export function ProEarlyBirdModal({
  open,
  onClose,
  lang,
}: {
  open: boolean;
  onClose: () => void;
  lang: LabelLanguage;
}) {
  const ref = useDialog<HTMLDivElement>({ open, onClose });
  const [phase, setPhase] = useState<Phase>("idle");
  const [consent, setConsent] = useState(false);
  const checkoutUrl = polarCheckoutUrl();
  const mode: EarlyBirdMode = checkoutUrl ? "checkout" : "waitlist";
  const labelLang = lang === "en" ? "en" : "ko";

  // 창이 열릴 때마다 한 번 — 상단 PRO 배지·잠금 줄 어디서 열었든 여기서 잡힌다(익명, 실패해도 무시)
  useEffect(() => {
    if (!open) return;
    trackProEarlyBirdModalOpen(mode, labelLang);
  }, [open, mode, labelLang]);

  if (!open) return null;

  const en = lang === "en";
  const safeCheckoutUrl = safeHttpUrl(checkoutUrl);
  const copy = EMAIL_CONSENT[en ? "en" : "ko"];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase === "sending") return;
    const form = event.currentTarget;
    if (!consent) {
      setPhase("consent");
      return;
    }
    trackProWaitlistSubmit(labelLang);
    const data = new FormData(form);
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
          tier: "earlybird",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (json.error === "consent_required") return setPhase("consent");
      if (res.status === 400 || json.error === "invalid email") return setPhase("invalid");
      if (!res.ok || json.ok === false) return setPhase("down");
      markEarlyBirdReserved();
      setPhase("sent");
    } catch {
      setPhase("down");
    }
  }

  return (
    <div
      ref={ref}
      tabIndex={-1}
      className={`pointer-events-auto fixed inset-0 flex items-start justify-center overflow-y-auto bg-[#05080d]/80 px-3 py-6 outline-none ${zc("toast")}`}
      role="dialog"
      aria-modal="true"
      aria-label={en ? "Beta Early Bird — Pro plan" : "베타 얼리버드 — Pro 요금제"}
      data-pro-earlybird-modal
      data-earlybird-mode={mode}
    >
      <div className="relative my-auto w-full max-w-[42rem]">
        <div className="flex flex-wrap items-center gap-x-2 border border-b-0 border-cv-termLine bg-cv-termBg px-3 py-2 font-mono text-micro uppercase tracking-[0.12em] text-cv-termText">
          <span className="border border-cv-termLine px-1 font-bold">VERDICTGLOBE</span>
          <span aria-hidden className="text-[#22d3ee]">
            {"//"}
          </span>
          <span className="font-bold tracking-[0.14em] text-cv-amberText">
            {en ? "BETA EARLY BIRD" : "베타 얼리버드"}
          </span>
          <span className="ml-auto normal-case tracking-[0.04em] text-cv-termMuted">
            {en ? "first 2 months $29/mo → $49/mo" : "첫 2개월 $29/월 → $49/월"}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={en ? "Close the Early Bird window" : "얼리버드 창 닫기"}
          className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-[2px] border border-cv-termLine bg-cv-termBg text-base leading-none text-cv-termText2 hover:border-cv-amber/70 hover:bg-cv-amber/10 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
        >
          ×
        </button>

        <div className="space-y-3 border border-cv-termLine bg-cv-termBg px-4 py-4 sm:px-5">
          {/* 가격 */}
          <div className="flex flex-wrap items-end gap-x-3 gap-y-1 border border-cv-amber/35 bg-cv-termPanel/70 px-3 py-2.5">
            <div className="flex items-baseline gap-1">
              <span className="font-mono text-[28px] font-bold leading-none text-cv-amberText">
                {`$${BETA_FUNNEL.earlyBirdPriceUsd}`}
              </span>
              <span className="font-mono text-meta text-cv-termText2">{en ? "/mo" : "/월"}</span>
            </div>
            <div className="font-mono text-micro uppercase tracking-[0.08em] text-cv-termMuted">
              {en
                ? `× first ${BETA_FUNNEL.earlyBirdMonths} months`
                : `× 첫 ${BETA_FUNNEL.earlyBirdMonths}개월`}
            </div>
            <div className="flex items-baseline gap-1 font-mono text-meta text-cv-termText2">
              <span aria-hidden className="text-cv-termMuted">→</span>
              <span>{`$${BETA_FUNNEL.regularPriceUsd}`}</span>
              <span className="text-cv-termMuted">{en ? "/mo after" : "/월 이후"}</span>
            </div>
          </div>

          {/* 무료 vs 베타 Pro */}
          <div className="border border-cv-termLine/70">
            <div className="grid grid-cols-[1fr_4rem_5rem] items-center gap-x-2 border-b border-cv-termLine/70 bg-cv-termPanel/60 px-2.5 py-1.5 sm:grid-cols-[1fr_4.5rem_6rem]">
              <span className={LABEL}>{en ? "What you get" : "무엇이 열리나"}</span>
              <span className={`${LABEL} text-center`}>{en ? "Free" : "무료"}</span>
              <span className="text-center font-mono text-micro font-bold uppercase tracking-[0.1em] text-cv-amberText">
                {en ? "Beta Pro" : "베타 Pro"}
              </span>
            </div>
            <ul className="divide-y divide-cv-termLine/40">
              {COMPARE_ROWS.map((row) => {
                const locked = row.pro === "✓" && row.free === "—";
                return (
                  <li
                    key={row.ko}
                    className="grid grid-cols-[1fr_4rem_5rem] items-center gap-x-2 px-2.5 py-1 font-mono text-micro sm:grid-cols-[1fr_4.5rem_6rem]"
                    data-earlybird-row={locked ? "pro" : "free"}
                  >
                    <span className="min-w-0 text-cv-termText2">{en ? row.en : row.ko}</span>
                    <span className="text-center text-cv-termMuted">{row.free}</span>
                    <span
                      className={`text-center font-bold ${locked ? "text-cv-amberText" : "text-cv-ok"}`}
                    >
                      {row.pro}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {safeCheckoutUrl ? (
            /* 4단 · Polar.sh 체크아웃 자리 */
            <div className="space-y-2" data-earlybird-checkout>
              <p className="text-meta leading-relaxed text-cv-termText2">
                {en
                  ? "Checkout, cards and receipts are handled by Polar.sh. The Early Bird price applies to the first two months, then $49/mo. You can cancel any time from the Polar receipt."
                  : "결제·카드·영수증은 Polar.sh가 처리합니다. 얼리버드 가격은 첫 2개월에 적용되고 그 뒤에는 $49/월입니다. 해지는 Polar 영수증의 링크에서 언제든 할 수 있습니다."}
              </p>
              <a
                href={safeCheckoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-earlybird-checkout-link
                onClick={() => trackProCheckoutClick(labelLang)}
                className="inline-flex items-center gap-2 rounded-[2px] border border-cv-amber bg-cv-amber/20 px-3 py-2 font-mono text-meta font-bold uppercase tracking-[0.08em] text-cv-amberText transition hover:bg-cv-amber/30 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
              >
                {en ? "Start Early Bird on Polar.sh" : "Polar.sh에서 얼리버드 시작"} →
              </a>
            </div>
          ) : (
            /* 4단 · 이메일 예약(웨이트리스트) */
            <div className="space-y-2 border-t border-cv-termLine/70 pt-2.5" data-earlybird-waitlist>
              <p className={LABEL}>{en ? "Reserve Early Bird" : "얼리버드 예약"}</p>
              {phase === "sent" ? (
                <div
                  data-earlybird-reserved
                  className="space-y-1.5 border border-cv-ok/50 bg-cv-ok/10 px-2.5 py-2"
                >
                  <p className="text-meta font-semibold text-cv-termText">
                    {en
                      ? "Your Early Bird spot is noted."
                      : "얼리버드 예약을 받았습니다."}
                  </p>
                  <p className="text-micro leading-snug text-cv-termMuted">
                    {en
                      ? "Click the link in the confirmation email to finish signing up. We will send the checkout link when Polar.sh opens."
                      : "확인 메일의 링크를 누르면 신청이 끝납니다. Polar.sh 결제가 열리면 그 링크를 보내 드립니다."}
                  </p>
                </div>
              ) : (
                <form onSubmit={onSubmit} noValidate={false} data-earlybird-form>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="earlybird-email" className={LABEL}>
                      {en ? "Email" : "이메일"}
                    </label>
                    <input
                      id="earlybird-email"
                      name="email"
                      type="email"
                      required
                      maxLength={254}
                      autoComplete="email"
                      placeholder="you@desk.com"
                      onChange={() => phase !== "sending" && setPhase("idle")}
                      className={FIELD}
                    />
                    <input
                      {...EMAIL_HONEYPOT_PROPS}
                      className="absolute -left-[9999px] h-0 w-0 opacity-0"
                    />
                  </div>
                  <p className="mt-1.5 text-micro leading-snug text-cv-termMuted">
                    {en
                      ? "Early Bird reservations use the same morning-briefing sign-up and confirmation email. Checkout is not charged here — nothing is billed until Polar.sh opens."
                      : "얼리버드 예약도 아침 브리핑 신청과 같은 확인 메일로 마무리됩니다. 여기서는 결제하지 않고, Polar.sh가 열리기 전에는 청구되지 않습니다."}
                  </p>
                  <label className="mt-2 flex items-start gap-2 text-micro leading-snug text-cv-termText2">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => {
                        setConsent(e.target.checked);
                        if (phase === "consent") setPhase("idle");
                      }}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#f59e0b]"
                    />
                    <span>{copy.label}</span>
                  </label>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-micro leading-snug text-cv-termMuted">
                    {copy.items.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  {phase === "consent" ? (
                    <p className="mt-1.5 text-micro text-cv-warn" role="alert">
                      {en ? "Please tick the consent box." : "동의에 체크해 주세요."}
                    </p>
                  ) : null}
                  {phase === "invalid" ? (
                    <p className="mt-1.5 text-micro text-cv-danger" role="alert">
                      {en ? "That email address does not look right." : "이메일 주소를 다시 확인해 주세요."}
                    </p>
                  ) : null}
                  {phase === "down" ? (
                    <p className="mt-1.5 text-micro text-cv-danger" role="alert">
                      {en
                        ? "The sign-up service did not answer. Try again in a moment."
                        : "신청 서버가 응답하지 않았습니다. 잠시 뒤 다시 시도해 주세요."}
                    </p>
                  ) : null}
                  <button
                    type="submit"
                    disabled={phase === "sending"}
                    data-earlybird-submit
                    className="mt-2 inline-flex items-center gap-2 rounded-[2px] border border-cv-amber bg-cv-amber/20 px-3 py-2 font-mono text-meta font-bold uppercase tracking-[0.08em] text-cv-amberText transition hover:bg-cv-amber/30 disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
                  >
                    {phase === "sending"
                      ? en
                        ? "Sending…"
                        : "보내는 중…"
                      : en
                        ? `Reserve Early Bird $${BETA_FUNNEL.earlyBirdPriceUsd}`
                        : `얼리버드 $${BETA_FUNNEL.earlyBirdPriceUsd} 예약`}
                  </button>
                </form>
              )}
            </div>
          )}

          <p className="text-micro leading-snug text-cv-termMuted">
            {en
              ? "VerdictGlobe shows data and probabilities, not investment advice. Beta features may change before general release."
              : "VerdictGlobe는 자료와 확률을 보여 줄 뿐 투자 조언이 아닙니다. 베타 기능은 정식 출시 전에 바뀔 수 있습니다."}
          </p>
        </div>
      </div>
    </div>
  );
}

export default ProEarlyBirdModal;
