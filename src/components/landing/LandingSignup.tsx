"use client";

import { useEffect, useState, type FormEvent } from "react";
import { pick } from "@/components/landing/landingCopy";
import { useLandingLanguage } from "@/lib/landingLanguage";
import { EMAIL_CONSENT } from "@/lib/emailConsent";
import { EMAIL_LANGS, LANG_NATIVE, langOptionLabel, normalizeEmailLang, type EmailLang } from "@/lib/emailGeo";

/**
 * 랜딩 하단 메일 신청. 기존 `/api/email/subscribe`(하루 한 번 메일, 확인 링크 이중 동의)를 그대로 쓴다.
 * `company` 칸은 봇 걸러내기용 숨은 칸이다 — 실제 회사명 입력으로 쓰지 말 것.
 *
 * 브리핑은 두 판이다(한국어 KR · 글로벌). 접속 국가·브라우저 언어로 서버가 기본 언어를 정해 주고
 * (`GET /api/email/subscribe`), 여기서 작게 보여 준 뒤 원하면 바꾸게 한다 — 바꾼 값이 있으면 그것을 보낸다.
 * 글로벌 판은 영어가 원문이고, 그 밖의 언어를 고르면 같은 브리핑을 그 언어로 번역해 보낸다.
 */
export function LandingSignup() {
  const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<"idle" | "sending" | "sent" | "invalid" | "down" | "consent">("idle");
  const lang = useLandingLanguage();
  const copy = EMAIL_CONSENT[lang];
  /** 서버가 감지한 국가·언어 — 첫 그림 전에는 비운다 */
  const [detected, setDetected] = useState<{ country: string | null; lang: EmailLang } | null>(null);
  /** 유저가 직접 고른 언어(없으면 감지값) */
  const [picked, setPicked] = useState<EmailLang | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/email/subscribe", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { country?: string | null; lang?: string } | null) => {
        if (!alive || !json) return;
        const detectedLang = normalizeEmailLang(json.lang);
        if (!detectedLang) return;
        setDetected({ country: json.country ?? null, lang: detectedLang });
      })
      .catch(() => {
        // 감지를 못 해도 신청은 된다 — 화면 언어를 기본값으로 쓴다
      });
    return () => {
      alive = false;
    };
  }, []);

  const emailLang: EmailLang = picked ?? detected?.lang ?? (lang === "en" ? "en" : "ko");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase === "sending") return;
    if (!consent) {
      setPhase("consent");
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
          lang: emailLang,
          country: detected?.country ?? undefined,
          company: String(data.get("company") ?? ""),
          consent: true,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (json.error === "consent_required") return setPhase("consent");
      if (res.status === 400 || json.error === "invalid email") return setPhase("invalid");
      if (!res.ok || json.ok === false) return setPhase("down");
      setPhase("sent");
    } catch {
      setPhase("down");
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="relative flex min-w-0 flex-[1_1_380px] flex-col gap-[18px] rounded-xl border border-white/12 bg-[#0a141f] p-8"
    >
      <div>
        <h3 className="m-0 text-xl font-semibold text-white">{pick(lang, "매일 아침, 브리핑 한 통", "One briefing, every morning")}</h3>
        <p className="mt-2 text-[15px] leading-relaxed text-[#a3b3bf]">
          {pick(
            lang,
            "전선별 새 소식과 공식 문서 원문을 매일 아침 7시에 한 통으로, 고른 언어로 보내 드려요. 한국어 판에는 한국 시사점이 붙습니다.",
            "Front-by-front news and the primary documents behind it, one email at 7 a.m. KST, in the language you choose.",
          )}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-caption text-[#8796a3]">
          <label htmlFor="landing-email-lang" className="text-caption text-[#8796a3]">
            {pick(lang, "받으실 언어", "Your language")}
          </label>
          <select
            id="landing-email-lang"
            value={emailLang}
            onChange={(e) => {
              const next = normalizeEmailLang(e.target.value);
              if (next) setPicked(next);
            }}
            className="h-9 cursor-pointer rounded-md border border-white/25 bg-[#05080d] px-2 text-caption text-[#d7e0e6] outline-none focus:border-[#5eead4]"
          >
            {EMAIL_LANGS.map((code) => (
              <option key={code} value={code}>
                {langOptionLabel(code)}
              </option>
            ))}
          </select>
          {emailLang !== "ko" && emailLang !== "en" && (
            <span className="text-[#d7e0e6]">
              {pick(
                lang,
                `글로벌 브리핑을 ${LANG_NATIVE[emailLang]}로 번역해 보냅니다`,
                `The global briefing, translated into ${LANG_NATIVE[emailLang]}`,
              )}
            </span>
          )}
        </div>
        {detected?.country && (
          <p className="m-0 text-caption leading-relaxed text-[#6b7b88]">
            {pick(
              lang,
              `접속 국가 ${detected.country} 기준으로 골랐습니다. 언제든 메일 맨 아래에서 바꿀 수 있어요.`,
              `Chosen from your connection country (${detected.country}). You can change it at the bottom of any email.`,
            )}
          </p>
        )}
        <label htmlFor="landing-email" className="text-[15px] font-semibold text-white">
          {pick(lang, "업무용 이메일", "Work email")}
        </label>
        <input
          id="landing-email"
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          placeholder="name@company.com"
          onChange={() => phase !== "sending" && setPhase("idle")}
          className="h-[50px] rounded-md border border-white/25 bg-[#05080d] px-3.5 text-base text-white outline-none placeholder:text-[#6b7b88] focus:border-[#5eead4]"
        />
      </div>
      <label className="flex items-start gap-2 text-[15px] leading-snug text-[#d7e0e6]">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => {
            setConsent(e.target.checked);
            if (phase === "consent") setPhase("idle");
          }}
          className="mt-1 h-4 w-4 shrink-0 accent-[#f5c451]"
        />
        <span>{copy.label}</span>
      </label>
      <ul className="m-0 list-disc space-y-1 pl-5 text-caption leading-relaxed text-[#8796a3]">
        {copy.items.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <input
        tabIndex={-1}
        name="company"
        autoComplete="off"
        aria-hidden="true"
        className="absolute -left-[9999px] h-0 w-0 opacity-0"
      />
      <button
        type="submit"
        disabled={phase === "sending"}
        className="h-[54px] rounded-md border border-white/25 bg-transparent text-[17px] font-semibold text-white hover:border-white/60 disabled:opacity-60"
      >
        {phase === "sending" ? pick(lang, "보내는 중…", "Sending…") : pick(lang, "매일 아침 브리핑 받기", "Get the daily briefing")}
      </button>
      <p aria-live="polite" className="m-0 min-h-[1.25rem] text-sm leading-relaxed">
        {phase === "sent" && (
          <span className="text-[#5eead4]">
            {pick(lang, "받은편지함에서 확인 링크를 눌러 주세요. 이미 신청하셨다면 메일이 다시 가지 않습니다.", "Open the confirmation link in your inbox. If you already signed up, we will not send it again.")}
          </span>
        )}
        {phase === "consent" && <span className="text-[#fca5a5]">{copy.required}</span>}
        {phase === "invalid" && <span className="text-[#fca5a5]">{pick(lang, "이메일 주소를 다시 확인해 주세요.", "Check the email address and try again.")}</span>}
        {phase === "down" && (
          <span className="text-[#fca5a5]">{pick(lang, "지금은 신청을 받지 못하고 있어요. 잠시 뒤 다시 시도해 주세요.", "Sign-up is unavailable right now. Please try again in a moment.")}</span>
        )}
      </p>
    </form>
  );
}
