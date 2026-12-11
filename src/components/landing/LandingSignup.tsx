"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { pick } from "@/components/landing/landingCopy";
import { useLandingLanguage } from "@/lib/landingLanguage";
import { EMAIL_CONSENT, EMAIL_CONSENT_DEEP } from "@/lib/emailConsent";
import { DEEP_REPORT_CATEGORIES, weekdayLabel } from "@/lib/deepReportCategories";
import { EMAIL_LANGS, LANG_NATIVE, langOptionLabel, normalizeEmailLang, type EmailLang } from "@/lib/emailGeo";
import { EMAIL_HONEYPOT_FIELD, EMAIL_HONEYPOT_PROPS } from "@/lib/emailHoneypot";

/**
 * 랜딩 하단 메일 신청. 기존 `/api/email/subscribe`(하루 한 번 메일, 확인 링크 이중 동의)를 그대로 쓴다.
 * `cv_hp_ref` 칸은 봇 걸러내기용 숨은 칸이다 — 실제 회사명 입력으로 쓰지 말고, 이름을 `company`로
 * 되돌리지 말 것(모바일 자동완성이 회사명을 채워 신청이 조용히 스팸으로 걸린다).
 *
 * 브리핑은 두 판이다(한국어 KR · 글로벌). 접속 국가·브라우저 언어로 서버가 기본 언어를 정해 주고
 * (`GET /api/email/subscribe`), 여기서 작게 보여 준 뒤 원하면 바꾸게 한다 — 바꾼 값이 있으면 그것을 보낸다.
 * 글로벌 판은 영어가 원문이고, 그 밖의 언어를 고르면 같은 브리핑을 그 언어로 번역해 보낸다.
 */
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
      <div id="deep-report" className="flex scroll-mt-24 flex-col gap-2 rounded-lg border border-[#f5c451]/30 bg-[#f5c451]/[0.04] p-4" data-deep-report-signup>
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="m-0 text-[16px] font-semibold text-white">{pick(lang, "심층 보고서도 받아 보기", "Also get in-depth reports")}</h4>
          <span className="rounded border border-[#f5c451]/60 px-1.5 py-0.5 text-micro font-semibold text-[#f5c451]">{pick(lang, "확인하면 바로", "Sent on confirm")}</span>
        </div>
        <p className="m-0 text-caption leading-relaxed text-[#a3b3bf]">
          {pick(
            lang,
            "한 주제를 줄글로 깊이 풀고, 근거를 인용과 주석으로 달아 보내는 보고서입니다. 분야는 7개이고 요일마다 한 분야씩이라, 고른 분야의 요일에 한 통이 옵니다. 확인 링크를 누르면 고르신 분야를 한 번씩 바로 보내 드리고, 그 뒤로는 이 요일 일정으로 이어집니다. 매일 아침 브리핑에 더해 신청한 분께만 보냅니다. 무료 범위는 아직 정해지지 않았습니다.",
            "Long-form reports on one topic, written as prose with sources quoted and footnoted. There are 7 topics, one per weekday, and you get one report on the weekday of each topic you pick. Right after you press the confirmation link, every topic you picked is sent once; after that the weekday schedule takes over. Sent only to people who request them, on top of the morning briefing. The free scope is not decided.",
          )}
        </p>
        <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
          <legend className="mb-1 p-0 text-[15px] font-semibold text-white">{pick(lang, "받을 분야 (요일마다 한 분야)", "Topics (one per weekday)")}</legend>
          {DEEP_REPORT_CATEGORIES.map((c) => {
            const on = deepCats.includes(c.id);
            return (
              <label key={c.id} className="flex items-center gap-2 text-[15px] text-[#d7e0e6]">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => {
                    setDeepCats(on ? deepCats.filter((id) => id !== c.id) : [...deepCats, c.id]);
                    if (phase === "deepCategories") setPhase("idle");
                  }}
                  className="h-4 w-4 shrink-0 accent-[#f5c451]"
                />
                <span className="w-6 text-[#f5c451]">{weekdayLabel(c.weekday, lang === "ko" ? "ko" : "en")}</span>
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
            className="mt-1 self-start bg-transparent p-0 text-caption text-[#f5c451] underline underline-offset-2"
          >
            {deepCats.length === DEEP_REPORT_CATEGORIES.length ? pick(lang, "전체 해제", "Clear all") : pick(lang, "7개 전체 선택 (매일 한 통)", "Select all 7 (one a day)")}
          </button>
        </fieldset>
        <label className="flex items-start gap-2 text-[15px] leading-snug text-[#d7e0e6]">
          <input
            type="checkbox"
            checked={deepConsent}
            onChange={(e) => {
              setDeepConsent(e.target.checked);
              if (phase === "deepConsent") setPhase("idle");
            }}
            className="mt-1 h-4 w-4 shrink-0 accent-[#f5c451]"
          />
          <span>{deepCopy.label}</span>
        </label>
        <ul className="m-0 list-disc space-y-1 pl-5 text-caption leading-relaxed text-[#8796a3]">
          {deepCopy.items.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <button
          type="button"
          onClick={onDeepRequest}
          disabled={phase === "sending"}
          className="h-[48px] rounded-md border border-[#f5c451]/70 bg-transparent text-[16px] font-semibold text-[#f5c451] hover:bg-[#f5c451]/10 disabled:opacity-60"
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
        {phase === "sentDeep" && (
          <span className="text-[#5eead4]">
            {pick(
              lang,
              "받은편지함의 확인 링크를 누르면 아침 브리핑과 고르신 심층 보고서가 한 통씩 바로 도착하고, 그 뒤로는 정해진 요일 일정으로 이어집니다. 이미 구독 중이셨다면 심층 보고서 확인 메일이 따로 갑니다.",
              "Open the confirmation link in your inbox and both the briefing and one report per topic you picked arrive right away; after that the weekday schedule takes over. If you were already subscribed, you will get a separate confirmation for the reports.",
            )}
          </span>
        )}
        {phase === "consent" && <span className="text-[#fca5a5]">{copy.required}</span>}
        {phase === "deepCategories" && (
          <span className="text-[#fca5a5]">{pick(lang, "심층 보고서로 받을 분야를 하나 이상 골라 주세요.", "Pick at least one topic for the in-depth reports.")}</span>
        )}
        {phase === "deepConsent" && (
          <span className="text-[#fca5a5]">{pick(lang, "심층 보고서 신청에 동의해 주세요.", "Please tick the in-depth report consent box.")}</span>
        )}
        {phase === "invalid" && <span className="text-[#fca5a5]">{pick(lang, "이메일 주소를 다시 확인해 주세요.", "Check the email address and try again.")}</span>}
        {phase === "down" && (
          <span className="text-[#fca5a5]">{pick(lang, "지금은 신청을 받지 못하고 있어요. 잠시 뒤 다시 시도해 주세요.", "Sign-up is unavailable right now. Please try again in a moment.")}</span>
        )}
      </p>
    </form>
  );
}
