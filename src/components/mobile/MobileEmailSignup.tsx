"use client";

import { useEffect, useState, type FormEvent } from "react";
import { EMAIL_CONSENT } from "@/lib/emailConsent";
import {
  EMAIL_LANGS,
  LANG_NATIVE,
  langOptionLabel,
  normalizeEmailLang,
  type EmailLang,
} from "@/lib/emailGeo";
import { haptic } from "@/lib/mobileApp/haptics";

const CARD = "#FBF6EA";
const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";
const BODY = "#3A3327";

export type MobileEmailSignupProps = {
  en: boolean;
};

type Phase = "idle" | "sending" | "sent" | "invalid" | "down" | "consent";

/**
 * 폰에서 아침 브리핑 메일을 신청하는 칸.
 *
 * 랜딩 하단과 같은 `/api/email/subscribe`를 쓴다. 확인 링크를 한 번 눌러야 실제로
 * 발송이 시작되는 이중 동의 방식이라, 신청 직후 화면에서 받은편지함을 확인하라고 알린다.
 * 받을 언어는 접속 국가·화면 언어로 먼저 골라 주고, 원하면 여기서 바꾼다.
 */
export function MobileEmailSignup({ en }: MobileEmailSignupProps) {
  const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [country, setCountry] = useState<string | null>(null);
  const [detected, setDetected] = useState<EmailLang | null>(null);
  const [picked, setPicked] = useState<EmailLang | null>(null);

  const copy = EMAIL_CONSENT[en ? "en" : "ko"];
  const lang: EmailLang = picked ?? detected ?? (en ? "en" : "ko");

  useEffect(() => {
    let alive = true;
    fetch("/api/email/subscribe", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { country?: string | null; lang?: string } | null) => {
        if (!alive || !json) return;
        const next = normalizeEmailLang(json.lang);
        if (next) setDetected(next);
        if (json.country) setCountry(json.country);
      })
      .catch(() => {
        // 감지를 못 해도 신청은 된다
      });
    return () => {
      alive = false;
    };
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase === "sending") return;
    if (!consent) {
      setPhase("consent");
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    haptic("tap");
    setPhase("sending");
    try {
      const res = await fetch("/api/email/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(data.get("email") ?? ""),
          lang,
          country: country ?? undefined,
          company: String(data.get("company") ?? ""),
          consent: true,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (json.error === "consent_required") return setPhase("consent");
      if (res.status === 400 || json.error === "invalid email") return setPhase("invalid");
      if (!res.ok || json.ok === false) return setPhase("down");
      setPhase("sent");
      form.reset();
      setConsent(false);
    } catch {
      setPhase("down");
    }
  }

  return (
    <section
      className="border-b px-3 py-2.5"
      style={{ borderColor: RULE, background: CARD }}
      aria-label={en ? "Morning briefing email" : "아침 브리핑 메일"}
      data-mobile-email-signup
    >
      <h2 className="text-micro font-bold uppercase tracking-wider" style={{ color: MUTED }}>
        {en ? "Morning briefing email" : "아침 브리핑 메일"}
      </h2>
      <p className="mt-1 text-meta leading-snug" style={{ color: BODY }}>
        {en
          ? "One email at 7 a.m. New front-by-front news and the primary documents behind it, in the language you choose."
          : "매일 아침 7시, 전선별 새 소식과 공식 문서 원문을 고른 언어로 한 통에 보내 드립니다."}
      </p>

      <form onSubmit={onSubmit} className="mt-2 flex flex-col gap-1.5">
        {country ? (
          <p className="text-micro" style={{ color: MUTED }}>
            {en
              ? `Edition picked from your connection country (${country}). You can change the language below.`
              : `접속 국가(${country})와 화면 언어로 판을 골랐습니다. 아래에서 바꿀 수 있어요.`}
          </p>
        ) : null}

        <label htmlFor="mobile-email-lang" className="flex items-center gap-2 text-micro" style={{ color: MUTED }}>
          {en ? "Language" : "받을 언어"}
          <select
            id="mobile-email-lang"
            value={lang}
            onChange={(e) => {
              const next = normalizeEmailLang(e.target.value);
              if (next) setPicked(next);
            }}
            className="rounded-sm border px-1.5 py-0.5 text-meta"
            style={{ borderColor: RULE, background: "#FFFDF7", color: INK }}
          >
            {EMAIL_LANGS.map((code) => (
              <option key={code} value={code}>
                {langOptionLabel(code)}
              </option>
            ))}
          </select>
          {lang !== "ko" && lang !== "en" ? (
            <span className="min-w-0 truncate">
              {en ? `Translated into ${LANG_NATIVE[lang]}` : `${LANG_NATIVE[lang]}로 번역해 보냅니다`}
            </span>
          ) : null}
        </label>

        <input
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          inputMode="email"
          placeholder={en ? "you@example.com" : "메일 주소"}
          aria-label={en ? "Email address" : "메일 주소"}
          onChange={() => phase !== "sending" && setPhase("idle")}
          className="w-full rounded-sm border px-2 py-1.5 text-meta"
          style={{ borderColor: RULE, background: "#FFFDF7", color: INK }}
        />

        <input
          tabIndex={-1}
          name="company"
          autoComplete="off"
          aria-hidden="true"
          className="pointer-events-none absolute h-0 w-0 opacity-0"
        />

        <label className="flex items-start gap-1.5 text-micro leading-snug" style={{ color: BODY }}>
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => {
              setConsent(e.target.checked);
              if (phase === "consent") setPhase("idle");
            }}
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
          />
          <span>{copy.label}</span>
        </label>
        <details className="text-micro" style={{ color: MUTED }}>
          <summary className="cursor-pointer select-none">{en ? "What we collect" : "무엇을 모으고 어떻게 쓰나"}</summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 leading-relaxed">
            {copy.items.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>

        <button
          type="submit"
          disabled={phase === "sending"}
          className="mt-0.5 w-full rounded-sm border py-2 text-caption font-bold disabled:opacity-60"
          style={{ borderColor: INK, background: INK, color: "#F5EFE4" }}
          data-mobile-email-submit
        >
          {phase === "sending"
            ? en
              ? "Sending…"
              : "보내는 중…"
            : en
              ? "Get the morning briefing"
              : "매일 아침 브리핑 받기"}
        </button>

        <p aria-live="polite" className="min-h-[1.1rem] text-micro leading-relaxed">
          {phase === "sent" ? (
            <span style={{ color: "#1F4630" }}>
              {en
                ? "Open the confirmation link in your inbox to start. If you already signed up, we will not send it again."
                : "받은편지함에서 확인 링크를 눌러 주세요. 이미 신청하셨다면 메일이 다시 가지 않습니다."}
            </span>
          ) : null}
          {phase === "consent" ? <span style={{ color: "#8A2F2A" }}>{copy.required}</span> : null}
          {phase === "invalid" ? (
            <span style={{ color: "#8A2F2A" }}>
              {en ? "Check the email address and try again." : "메일 주소를 다시 확인해 주세요."}
            </span>
          ) : null}
          {phase === "down" ? (
            <span style={{ color: "#8A2F2A" }}>
              {en
                ? "Sign-up is unavailable right now. Try again in a moment."
                : "지금은 신청을 받지 못하고 있어요. 잠시 뒤 다시 시도해 주세요."}
            </span>
          ) : null}
        </p>
      </form>
    </section>
  );
}

export default MobileEmailSignup;
