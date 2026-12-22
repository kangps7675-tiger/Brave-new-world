"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { pick } from "@/components/landing/landingCopy";
import { formatPinTime, sparklinePoints } from "@/lib/breakingMarketLink";
import {
  trackLandingProofEmail,
  trackLandingProofOpen,
  trackLandingProofView,
} from "@/lib/analyticsEvents";
import { EMAIL_CONSENT } from "@/lib/emailConsent";
import { EMAIL_HONEYPOT_FIELD, EMAIL_HONEYPOT_PROPS } from "@/lib/emailHoneypot";
import {
  LANDING_PROOF_CHART_HEIGHT,
  LANDING_PROOF_CHART_WIDTH,
  landingProofFor,
  proofEligible,
  type LandingProof,
  type LandingProofChip,
} from "@/lib/landingProof";
import type { LandingCaseCard } from "@/lib/landingLiveCase";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { loadStockTickers } from "@/lib/stockTickersClient";

/**
 * 히어로 「오늘 확인된 사건」 줄 아래 증거 카드.
 *
 * 판정이 확인·유력인 실제 사건에만 선다. 같은 시간대에 걸린 자산의 일봉 종가 차트와 기사 시각 핀을
 * 보여 주고(시세를 못 받았거나 핀을 못 찍으면 차트 칸만 빠진다), 그 아래에 일간 브리핑 이메일 칸을 둔다.
 * 시세는 같은 시간대에 걸린 값일 뿐이고 원인은 따지지 않는다. 사라·팔라는 말도 쓰지 않는다.
 *
 * 메일 신청은 기존 `/api/email/subscribe`(확인 링크 이중 동의)를 그대로 쓴다.
 */

const LABEL = "font-mono text-micro uppercase tracking-[0.14em] text-cv-text/55";
const FIELD =
  "min-w-0 flex-1 border border-cv-hairline bg-cv-void px-3 py-2 text-cv-text outline-none placeholder:text-cv-text/20 focus:border-cv-neon/60";

type EmailPhase = "idle" | "sending" | "sent" | "invalid" | "consent" | "down";

function signedPercent(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value).toFixed(1)}%`;
}

function ProofChart({ item, lang }: { item: LandingProofChip; lang: LabelLanguage }) {
  const points = sparklinePoints(item.chip.sparkline, LANDING_PROOF_CHART_WIDTH, LANDING_PROOF_CHART_HEIGHT);
  if (!points) return null;
  const line = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate text-caption text-cv-text/80">{item.label}</span>
        <span className="shrink-0 font-mono text-micro text-cv-text/70">
          {pick(lang, "전일 대비 ", "vs prev. day ")}
          {signedPercent(item.chip.changePercent)}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${LANDING_PROOF_CHART_WIDTH} ${LANDING_PROOF_CHART_HEIGHT}`}
        className="mt-1.5 h-12 w-full text-cv-text/70"
        role="img"
        aria-label={pick(
          lang,
          `${item.label} 일봉 종가 차트, 기사 시각에 표시`,
          `${item.label} daily close chart, marked at the report time`,
        )}
      >
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth={1.4} />
        <line
          x1={item.pin.x}
          x2={item.pin.x}
          y1={0}
          y2={LANDING_PROOF_CHART_HEIGHT}
          className="text-cv-warn"
          stroke="currentColor"
          strokeWidth={1}
          strokeDasharray="3 3"
        />
        <circle cx={item.pin.x} cy={item.pin.y} r={3} className="text-cv-warn" fill="currentColor" />
      </svg>
    </div>
  );
}

function ProofEmail({ lang, verdict }: { lang: LabelLanguage; verdict: string }) {
  const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<EmailPhase>("idle");
  const copy = EMAIL_CONSENT[lang === "en" ? "en" : "ko"];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase === "sending") return;
    if (!consent) {
      setPhase("consent");
      trackLandingProofEmail("consent");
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
          lang: lang === "en" ? "en" : "ko",
          // 숨은 칸 이름은 cv_hp_ref지만 서버의 스팸 필터는 company를 본다
          company: String(data.get(EMAIL_HONEYPOT_FIELD) ?? ""),
          consent: true,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (json.error === "consent_required") {
        setPhase("consent");
        trackLandingProofEmail("consent");
        return;
      }
      if (res.status === 400 || json.error === "invalid email") {
        setPhase("invalid");
        trackLandingProofEmail("invalid");
        return;
      }
      if (!res.ok || json.ok === false) {
        setPhase("down");
        trackLandingProofEmail("down");
        return;
      }
      setPhase("sent");
      trackLandingProofEmail("sent");
    } catch {
      setPhase("down");
      trackLandingProofEmail("down");
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 border-t border-cv-hairline/70 pt-4" data-landing-proof-email data-verdict={verdict}>
      <p className="m-0 text-meta leading-relaxed text-cv-text/70">
        {pick(
          lang,
          "매일 아침 7시에 전선별 새 소식, 공식 원문, 예측시장 24시간 급변을 한 통으로 보냅니다.",
          "One email at 7 a.m. KST: front-by-front news, official dispatches and 24-hour prediction-market movers.",
        )}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <label htmlFor="landing-proof-email" className="sr-only">
          {pick(lang, "이메일", "Email")}
        </label>
        <input
          id="landing-proof-email"
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          placeholder="you@desk.com"
          onChange={() => phase !== "sending" && setPhase("idle")}
          className={`${FIELD} font-mono text-meta`}
        />
        <span aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
          <input {...EMAIL_HONEYPOT_PROPS} defaultValue="" />
        </span>
        <button
          type="submit"
          disabled={phase === "sending"}
          className="shrink-0 border border-cv-neon/60 px-4 py-2 font-mono text-micro uppercase tracking-[0.12em] text-cv-neon transition-colors hover:bg-cv-neon/10 disabled:opacity-50 motion-reduce:transition-none"
        >
          {phase === "sending" ? pick(lang, "보내는 중…", "Sending…") : pick(lang, "받아 보기", "Subscribe")}
        </button>
      </div>
      <label className="mt-3 flex items-start gap-2 text-meta leading-snug text-cv-text/70">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => {
            setConsent(e.target.checked);
            if (phase === "consent") setPhase("idle");
          }}
          className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[rgb(var(--cv-neon))]"
        />
        <span>{copy.label}</span>
      </label>
      <details className="mt-2 text-meta text-cv-text/55">
        <summary className="cursor-pointer">{pick(lang, "수집 항목과 보관 기간", "What is collected and for how long")}</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 leading-relaxed">
          {copy.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </details>
      <p className="mt-2 min-h-[1.25rem] text-meta" role="status" aria-live="polite">
        {phase === "sent" && (
          <span className="text-cv-ok">
            {pick(
              lang,
              "받은편지함에서 확인 링크를 눌러 주세요. 이미 신청하셨다면 메일이 다시 가지 않습니다.",
              "Open the confirmation link in your inbox. If you already signed up, we will not send it again.",
            )}
          </span>
        )}
        {phase === "consent" && <span className="text-cv-warn">{copy.required}</span>}
        {phase === "invalid" && (
          <span className="text-cv-warn">{pick(lang, "이메일 주소를 다시 확인해 주세요.", "Please check the email address.")}</span>
        )}
        {phase === "down" && (
          <span className="text-cv-warn">
            {pick(lang, "지금은 신청을 받지 못했습니다. 잠시 뒤에 다시 눌러 주세요.", "We could not take your request right now. Please try again shortly.")}
          </span>
        )}
      </p>
    </form>
  );
}

export function LandingProofCard({ card, lang }: { card: LandingCaseCard; lang: LabelLanguage }) {
  const eligible = proofEligible(card);
  const [proof, setProof] = useState<LandingProof | null>(null);
  const [settled, setSettled] = useState(false);
  const viewed = useRef(false);

  useEffect(() => {
    if (!eligible) return undefined;
    let alive = true;
    setSettled(false);
    loadStockTickers()
      .then((snapshot) => {
        if (!alive) return;
        setProof(landingProofFor(card, snapshot.tickers, snapshot.receivedAt));
        setSettled(true);
      })
      .catch(() => {
        if (!alive) return;
        // 시세를 못 받으면 차트 칸만 빠지고 이메일 칸은 그대로 선다
        setProof(null);
        setSettled(true);
      });
    return () => {
      alive = false;
    };
  }, [card, eligible]);

  useEffect(() => {
    if (!eligible || !settled || viewed.current) return;
    viewed.current = true;
    trackLandingProofView(card.verdict, proof != null);
  }, [card.verdict, eligible, proof, settled]);

  if (!eligible) return null;

  return (
    <section
      aria-label={pick(lang, "사건과 같은 시간대의 시세", "Prices around the time of this case")}
      className="mt-3 border border-cv-hairline bg-white/[0.02] p-3 sm:p-4"
      data-landing-proof
      data-with-chart={proof ? "true" : "false"}
      onClickCapture={(event) => {
        const target = event.target as HTMLElement | null;
        if (target?.closest("a,button")) trackLandingProofOpen(card.verdict, proof != null);
      }}
    >
      {proof ? (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span className={LABEL}>{pick(lang, "같은 시간대 시세", "Prices at the same time")}</span>
            <span className="font-mono text-micro text-cv-text/55">
              {pick(lang, "일봉 종가 · 점선은 기사 시각 ", "Daily close · dashed line = report time ")}
              {formatPinTime(proof.eventAt)}
            </span>
          </div>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {proof.chips.map((item) => (
              <ProofChart key={item.chip.symbol} item={item} lang={lang} />
            ))}
          </div>
          <p className="mb-0 mt-3 text-meta leading-relaxed text-cv-text/55">
            {pick(
              lang,
              "시세는 같은 시간대에 걸린 값입니다. 원인은 따지지 않았습니다.",
              "These prices fall in the same time window. Cause was not assessed.",
            )}
          </p>
        </>
      ) : null}
      <ProofEmail lang={lang} verdict={card.verdict} />
    </section>
  );
}
