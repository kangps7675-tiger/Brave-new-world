"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { pick } from "@/components/landing/landingCopy";
import { useLandingLanguage } from "@/lib/landingLanguage";
import { EMAIL_CONSENT, EMAIL_CONSENT_DEEP } from "@/lib/emailConsent";
import { DEEP_REPORT_CATEGORIES, weekdayLabel } from "@/lib/deepReportCategories";
import { EMAIL_LANGS, LANG_NATIVE, langOptionLabel, normalizeEmailLang, type EmailLang } from "@/lib/emailGeo";
import { EMAIL_HONEYPOT_FIELD, EMAIL_HONEYPOT_PROPS } from "@/lib/emailHoneypot";

/**
 * 랜딩 메일 신청. 기존 `/api/email/subscribe`(하루 한 번 메일, 확인 링크 이중 동의)를 그대로 쓴다.
 * `cv_hp_ref` 칸은 봇 걸러내기용 숨은 칸이다 — 실제 회사명 입력으로 쓰지 말고, 이름을 `company`로
 * 되돌리지 말 것(모바일 자동완성이 회사명을 채워 신청이 조용히 스팸으로 걸린다).
 *
 * 브리핑은 두 판이다(한국어 KR · 글로벌). 접속 국가·브라우저 언어로 서버가 기본 언어를 정해 주고
 * (`GET /api/email/subscribe`), 여기서 작게 보여 준 뒤 원하면 바꾸게 한다 — 바꾼 값이 있으면 그것을 보낸다.
 * 글로벌 판은 영어가 원문이고, 그 밖의 언어를 고르면 같은 브리핑을 그 언어로 번역해 보낸다.
 *
 * 2026-12-15: 겉모습만 랜딩의 관제판 톤(각진 테두리, 모노 라벨, 형광 초록 단추)으로 바꿨다.
 * 칸 이름·전송 본문·동의 문구는 손대지 않았다.
 */

const LABEL = "font-mono text-micro uppercase tracking-[0.14em] text-cv-text/55";
const FIELD =
  "w-full border border-cv-hairline bg-cv-void px-3 py-2.5 text-cv-text outline-none placeholder:text-cv-text/20 focus:border-cv-neon/60";
const MUTED = "text-cv-text/55";

export function LandingSignup() {
  const [consent, setConsent] = useState(false);
  const [deepConsent, setDeepConsent] = useState(false);
  const [deepCats, setDeepCats] = useState<string[]>([]);
  const [phase, setPhase] = useState<"idle" | "sending" | "sent" | "sentDeep" | "invalid" | "down" | "consent" | "deepConsent" | "deepCategories">("idle");
  const formRef = useRef<HTMLFormElement>(null);
  const lang = useLandingLanguage();
  const copy = EMAIL_CONSENT[lang];
  const deepCopy = EMAIL_CONSENT_DEEP[lang];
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

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(event.currentTarget, false);
  }

  /** 심층 보고서 신청 — 일간 브리핑 신청에 더해 따로 동의를 받고, 같은 확인 메일로 마무리한다 */
  function onDeepRequest() {
    const form = formRef.current;
    if (!form || !form.reportValidity()) return;
    void send(form, true);
  }

  async function send(form: HTMLFormElement, deepReport: boolean) {
    if (phase === "sending") return;
    if (!consent) {
      setPhase("consent");
      return;
    }
    if (deepReport && deepCats.length === 0) {
      setPhase("deepCategories");
      return;
    }
    if (deepReport && !deepConsent) {
      setPhase("deepConsent");
      return;
    }
    const data = new FormData(form);
    setPhase("sending");
    try {
      const res = await fetch("/api/email/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(data.get("email") ?? ""),
          lang: emailLang,
          country: detected?.country ?? undefined,
          // 숨은 칸 이름은 cv_hp_ref지만 서버의 스팸 필터는 company를 본다
          company: String(data.get(EMAIL_HONEYPOT_FIELD) ?? ""),
          consent: true,
          deepReport,
          deepCategories: deepReport ? deepCats : [],
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (json.error === "consent_required") return setPhase("consent");
      if (res.status === 400 || json.error === "invalid email") return setPhase("invalid");
      if (!res.ok || json.ok === false) return setPhase("down");
      setPhase(deepReport ? "sentDeep" : "sent");
    } catch {
      setPhase("down");
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      className="relative flex min-w-0 flex-col gap-[18px] border border-cv-hairline bg-[#0B0D0F]/90 p-5 sm:p-6"
    >
      <div>
        <p className={LABEL}>{pick(lang, "신청", "Subscribe")}</p>
        <h3 className="mt-3 text-lg font-medium text-cv-text">
          {pick(lang, "아침마다 한 통", "One email each morning")}
        </h3>
        <p className={`mt-2 text-meta leading-relaxed ${MUTED}`}>
          {pick(
            lang,
            "예측시장 24시간 급변과 이유 한 줄, 선행 물리·매크로 신호, 1차 공식 원문(A4)을 고르신 언어로 매일 아침 7시에 한 통 보내 드려요. 전선별 새 소식과 한국어 판 한국 시사점이 뒤에 붙습니다.",
            "Polymarket / Kalshi top movers with a one-line cause, leading physical & macro signals, first-party official dispatches (A4) and front-by-front news — one email at 7 a.m. KST, in the language you choose.",
          )}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <label htmlFor="landing-email-lang" className={LABEL}>
            {pick(lang, "받으실 언어", "Your language")}
          </label>
          <select
            id="landing-email-lang"
            value={emailLang}
            onChange={(e) => {
              const next = normalizeEmailLang(e.target.value);
              if (next) setPicked(next);
            }}
            className={`${FIELD} h-9 w-auto cursor-pointer appearance-none font-mono text-meta`}
          >
            {EMAIL_LANGS.map((code) => (
              <option key={code} value={code}>
                {langOptionLabel(code, lang)}
              </option>
            ))}
          </select>
          {emailLang !== "ko" && emailLang !== "en" && (
            <span className="text-meta text-cv-text/55">
              {pick(
                lang,
                `글로벌 브리핑을 ${LANG_NATIVE[emailLang]}로 번역해 보냅니다`,
                `The global briefing, translated into ${LANG_NATIVE[emailLang]}`,
              )}
            </span>
          )}
        </div>
        {detected?.country && (
          <p className="m-0 text-meta leading-relaxed text-cv-text/55">
            {pick(
              lang,
              `접속 국가 ${detected.country} 기준으로 골랐습니다. 언제든 메일 맨 아래에서 바꿀 수 있어요.`,
              `Chosen from your connection country (${detected.country}). You can change it at the bottom of any email.`,
            )}
          </p>
        )}
        <label htmlFor="landing-email" className={`${LABEL} mt-1`}>
          {pick(lang, "이메일", "Email")}
        </label>
        <input
          id="landing-email"
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          placeholder="you@desk.com"
          onChange={() => phase !== "sending" && setPhase("idle")}
          className={`${FIELD} font-mono text-meta`}
        />
      </div>
      <label className="flex items-start gap-2 text-meta leading-snug text-cv-text/70">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => {
            setConsent(e.target.checked);
            if (phase === "consent") setPhase("idle");
          }}
          className="mt-0.5 h-4 w-4 shrink-0 accent-cv-neon"
        />
        <span>{copy.label}</span>
      </label>
      <ul className={`m-0 list-disc space-y-1 pl-5 text-micro leading-relaxed ${MUTED}`}>
        {copy.items.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div id="deep-report" className="flex scroll-mt-24 flex-col gap-2 border border-cv-warn/40 bg-cv-warn/[0.05] p-4" data-deep-report-signup>
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="m-0 text-body font-medium text-cv-text">
            {pick(lang, "심층 보고서도 받아 보기", "Also get in-depth reports")}
          </h4>
          <span className="border border-cv-warn/50 px-1.5 py-0.5 font-mono text-micro uppercase tracking-[0.12em] text-cv-warn">
            {pick(lang, "확인하면 바로", "Sent on confirm")}
          </span>
        </div>
        <p className={`m-0 text-meta leading-relaxed ${MUTED}`}>
          {pick(
            lang,
            "한 주제를 줄글로 깊이 다루고, 근거를 인용과 각주로 붙이는 보고서입니다. 분야는 7개이고 요일마다 한 분야씩이라, 고른 분야의 요일에 한 통이 옵니다. 확인 링크를 누르면 고르신 분야를 한 번씩 바로 보내 드리고, 그 뒤로는 이 요일 일정으로 이어집니다. 매일 아침 브리핑에 더해 신청한 분께만 보냅니다. Pro 요금은 첫 2개월 $29/월, 이후 $49/월로 준비 중이고 결제는 아직 열리지 않았습니다.",
            "Long-form reports on one topic, written as prose with sources quoted and footnoted. There are 7 topics, one per weekday, and you get one report on the weekday of each topic you pick. Right after you press the confirmation link, every topic you picked is sent once; after that the weekday schedule takes over. Sent only to people who request them, on top of the morning briefing. Pro is being prepared at $29/mo for the first two months, then $49/mo, and checkout is not open yet.",
          )}
        </p>
        <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
          <legend className="mb-1 p-0 text-meta font-medium text-cv-text/80">
            {pick(lang, "받을 분야 (요일마다 한 분야)", "Topics (one per weekday)")}
          </legend>
          {DEEP_REPORT_CATEGORIES.map((c) => {
            const on = deepCats.includes(c.id);
            return (
              <label key={c.id} className="flex items-center gap-2 text-meta text-cv-text/70">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => {
                    setDeepCats(on ? deepCats.filter((id) => id !== c.id) : [...deepCats, c.id]);
                    if (phase === "deepCategories") setPhase("idle");
                  }}
                  className="h-4 w-4 shrink-0 accent-cv-warn"
                />
                <span className="w-6 font-mono text-micro uppercase text-cv-warn">{weekdayLabel(c.weekday, lang === "ko" ? "ko" : "en")}</span>
                <span>{lang === "ko" ? c.ko : c.en}</span>
              </label>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setDeepCats(deepCats.length === DEEP_REPORT_CATEGORIES.length ? [] : DEEP_REPORT_CATEGORIES.map((c) => c.id));
              if (phase === "deepCategories") setPhase("idle");
            }}
            className="mt-1 self-start bg-transparent p-0 font-mono text-micro uppercase tracking-[0.1em] text-cv-warn underline underline-offset-2"
          >
            {deepCats.length === DEEP_REPORT_CATEGORIES.length ? pick(lang, "전체 해제", "Clear all") : pick(lang, "7개 전체 선택 (매일 한 통)", "Select all 7 (one a day)")}
          </button>
        </fieldset>
        <label className="flex items-start gap-2 text-meta leading-snug text-cv-text/70">
          <input
            type="checkbox"
            checked={deepConsent}
            onChange={(e) => {
              setDeepConsent(e.target.checked);
              if (phase === "deepConsent") setPhase("idle");
            }}
            className="mt-0.5 h-4 w-4 shrink-0 accent-cv-warn"
          />
          <span>{deepCopy.label}</span>
        </label>
        <ul className={`m-0 list-disc space-y-1 pl-5 text-micro leading-relaxed ${MUTED}`}>
          {deepCopy.items.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <button
          type="button"
          onClick={onDeepRequest}
          disabled={phase === "sending"}
          className="mt-1 inline-flex items-center justify-center gap-2 border border-cv-warn/60 px-4 py-2.5 font-mono text-meta uppercase tracking-[0.12em] text-cv-warn transition-colors hover:bg-cv-warn/10 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
        >
          {pick(lang, "심층 보고서도 함께 신청", "Request in-depth reports too")}
        </button>
      </div>
      <input
        {...EMAIL_HONEYPOT_PROPS}
        className="absolute -left-[9999px] h-0 w-0 opacity-0"
      />
      <button
        type="submit"
        disabled={phase === "sending"}
        className="group inline-flex w-full items-center justify-center gap-2 bg-cv-neon px-4 py-3 font-mono text-meta font-semibold uppercase tracking-[0.12em] text-cv-void transition-all hover:bg-cv-neon/90 hover:shadow-[0_0_32px_-8px_rgb(var(--cv-neon)/0.65)] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
      >
        {phase === "sending" ? pick(lang, "보내는 중…", "Sending…") : pick(lang, "매일 아침 브리핑 받기", "Get the briefing")}
      </button>
      {/* 한 칸에서만 알린다 — 화면 읽기 도구가 바뀐 상태를 한 번에 읽도록 */}
      <p aria-live="polite" className="m-0 text-meta leading-relaxed">
        {phase === "sent" && (
          <span className="text-cv-neon">
            {pick(lang, "받은편지함에서 확인 링크를 눌러 주세요. 이미 신청하셨다면 메일이 다시 가지 않습니다.", "Open the confirmation link in your inbox. If you already signed up, we will not send it again.")}
          </span>
        )}
        {phase === "sentDeep" && (
          <span className="text-cv-neon">
            {pick(
              lang,
              "받은편지함의 확인 링크를 누르면 아침 브리핑과 고르신 심층 보고서가 한 통씩 바로 도착하고, 그 뒤로는 정해진 요일 일정으로 이어집니다. 이미 구독 중이셨다면 심층 보고서 확인 메일이 따로 갑니다.",
              "Open the confirmation link in your inbox and both the briefing and one report per topic you picked arrive right away; after that the weekday schedule takes over. If you were already subscribed, you will get a separate confirmation for the reports.",
            )}
          </span>
        )}
        {phase === "consent" && <span className="text-[#ff6b6f]">{copy.required}</span>}
        {phase === "deepCategories" && (
          <span className="text-[#ff6b6f]">{pick(lang, "심층 보고서로 받을 분야를 하나 이상 골라 주세요.", "Pick at least one topic for the in-depth reports.")}</span>
        )}
        {phase === "deepConsent" && (
          <span className="text-[#ff6b6f]">{pick(lang, "심층 보고서 신청에 동의해 주세요.", "Please tick the in-depth report consent box.")}</span>
        )}
        {phase === "invalid" && (
          <span className="text-[#ff6b6f]">{pick(lang, "이메일 주소를 다시 확인해 주세요.", "Check the email address and try again.")}</span>
        )}
        {phase === "down" && (
          <span className="text-[#ff6b6f]">{pick(lang, "지금은 신청을 받지 못하고 있어요. 잠시 뒤 다시 시도해 주세요.", "Sign-up is unavailable right now. Please try again in a moment.")}</span>
        )}
      </p>
      <p className="m-0 text-center font-mono text-micro uppercase tracking-[0.12em] text-cv-text/55">
        {pick(lang, "확인 링크 필요 · 언제든 해지", "Confirm link required · unsubscribe anytime")}
      </p>
    </form>
  );
}
