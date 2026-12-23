"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { EMAIL_CONSENT, EMAIL_CONSENT_DEEP } from "@/lib/emailConsent";
import { DEEP_REPORT_CATEGORIES, weekdayLabel } from "@/lib/deepReportCategories";
import {
  EMAIL_LANGS,
  LANG_NATIVE,
  langOptionLabel,
  normalizeEmailLang,
  type EmailLang,
} from "@/lib/emailGeo";
import { haptic } from "@/lib/mobileApp/haptics";
import { EMAIL_HONEYPOT_FIELD, EMAIL_HONEYPOT_PROPS } from "@/lib/emailHoneypot";

/**
 * 2026-12-19 1번 시안(다크바 + 라이트 카드)을 2026-12-21에 터미널 한 벌로 맞췄다.
 * 맨 위 #02040a 터미널 바, 아래는 #0f172a 표면 · 1px 헤어라인 #334155 · 호박색 강조.
 */
const HEAD = "#02040A";
const CARD = "#0f172a";
const INK = "#f1f5f9";
const MUTED = "#94a3b8";
const RULE = "#334155";
const BODY = "#cbd5e1";
const DEEP_CARD = "#02040a";
const ACCENT = "#f59e0b";
const OK = "#34d399";
const ERR = "#ef4444";

export type MobileEmailSignupProps = {
  en: boolean;
  /**
   * 더보기 탭처럼 목록 안에 놓일 때 — 기본은 한 줄 배너로 접어 두고, 눌러야 신청 칸이 펼쳐진다(2026-12-20).
   * 접힌 채로도 신청 칸은 DOM에 남는다(검사가 안쪽 칸을 그대로 찾는다).
   */
  collapsible?: boolean;
};

type Phase =
  | "idle"
  | "sending"
  | "sent"
  | "sentDeep"
  | "invalid"
  | "down"
  | "consent"
  | "deepConsent"
  | "deepCategories";

/**
 * 폰에서 아침 브리핑 메일과 7개 분야 심층 보고서 메일을 신청하는 칸.
 *
 * 랜딩 하단과 같은 `/api/email/subscribe`를 쓴다. 확인 링크를 한 번 눌러야 실제로
 * 발송이 시작되는 이중 동의 방식이라, 신청 직후 화면에서 받은편지함을 확인하라고 알린다.
 * 받을 언어는 접속 국가·화면 언어로 먼저 골라 주고, 원하면 여기서 바꾼다.
 *
 * 심층 보고서는 아침 브리핑 신청에 얹는 선택 사항이라 접힌 칸으로 둔다. 접힌 채로도
 * 아침 브리핑 신청은 그대로 되고, 펴면 분야(요일마다 하나)와 심층 보고서 동의를 받는다.
 * 심층 보고서는 아직 만드는 중이므로 보내는 중이라고 적지 않고 신청만 받는다.
 */
export function MobileEmailSignup({ en, collapsible = false }: MobileEmailSignupProps) {
  const [cardOpen, setCardOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [deepConsent, setDeepConsent] = useState(false);
  const [deepCats, setDeepCats] = useState<string[]>([]);
  const [deepOpen, setDeepOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [country, setCountry] = useState<string | null>(null);
  const [detected, setDetected] = useState<EmailLang | null>(null);
  const [picked, setPicked] = useState<EmailLang | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const lang = picked ?? detected ?? (en ? "en" : "ko");
  const langKey = en ? "en" : "ko";
  const copy = EMAIL_CONSENT[langKey];
  const deepCopy = EMAIL_CONSENT_DEEP[langKey];
  const allPicked = deepCats.length === DEEP_REPORT_CATEGORIES.length;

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

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(event.currentTarget, false);
  }

  /** 심층 보고서 신청 — 아침 브리핑과 같은 확인 메일로 마무리한다 */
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
      setDeepOpen(true);
      setPhase("deepCategories");
      return;
    }
    if (deepReport && !deepConsent) {
      setDeepOpen(true);
      setPhase("deepConsent");
      return;
    }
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
      if (deepReport) {
        setPhase("sentDeep");
        setDeepCats([]);
        setDeepConsent(false);
        setConsent(false);
      } else {
        setPhase("sent");
        form.reset();
        setConsent(false);
      }
    } catch {
      setPhase("down");
    }
  }

  return (
    <section
      className="m-2 overflow-hidden rounded-[2px] border"
      style={{ borderColor: RULE, background: CARD }}
      aria-label={en ? "Morning briefing email" : "아침 브리핑 메일"}
      data-mobile-email-signup
    >
      {collapsible ? (
        <button
          type="button"
          onClick={() => setCardOpen((v) => !v)}
          aria-expanded={cardOpen}
          aria-controls="mobile-email-signup-body"
          data-mobile-email-banner
          className="flex min-h-[44px] w-full items-center gap-2 px-3 py-2 text-left active:bg-cv-termLine/40 motion-reduce:transition-none"
          style={{ background: HEAD, color: "#F8FAFC" }}
        >
          <span className="shrink-0 font-mono text-micro font-bold uppercase tracking-[0.12em]" style={{ color: ACCENT }}>
            {en ? "MORNING BRIEF" : "아침 브리핑 메일"}
          </span>
          <span className="min-w-0 flex-1 truncate text-micro" style={{ color: "#CBD5E1" }}>
            {en ? "One email at 7 a.m." : "매일 아침 7시 한 통"}
          </span>
          <span className="shrink-0 font-mono text-micro font-semibold" style={{ color: "#F8FAFC" }}>
            {cardOpen ? (en ? "Close ▴" : "접기 ▴") : en ? "Open ▾" : "펼치기 ▾"}
          </span>
        </button>
      ) : null}
      <div id="mobile-email-signup-body" className={collapsible && !cardOpen ? "hidden" : undefined}>
      <div
        className="flex flex-wrap items-center gap-x-2 border-b px-3 py-2 font-mono text-micro uppercase tracking-[0.12em]"
        style={{ borderColor: "#334155", background: HEAD, color: "#F8FAFC" }}
      >
        <span className="border px-1 font-bold" style={{ borderColor: "#334155" }}>
          CROSSCHECKGLOBE
        </span>
        <span aria-hidden style={{ color: "#22D3EE" }}>
          {"//"}
        </span>
        <span className="font-bold tracking-[0.14em]" style={{ color: ACCENT }}>
          MORNING BRIEF
        </span>
      </div>
      <div className="px-3 py-2.5">
      <h2 className="font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: ACCENT }}>
        {en ? "Trader intelligence email" : "트레이더 인텔리전스 메일"}
      </h2>
      <p className="mt-1 text-meta leading-snug" style={{ color: BODY }}>
        {en
          ? "One email at 7 a.m. — Polymarket / Kalshi top movers with their cause, leading physical & macro signals, first-party official dispatches, and front-by-front news, in the language you choose."
          : "매일 아침 7시, 폴리마켓·칼시 급변 상위 3과 이유 한 줄, 선행 물리·매크로 신호, 1차 공식 원문(DoD·OFAC·BIS·UN·IAEA), 전선별 새 소식을 고른 언어로 한 통에 보내 드립니다."}
      </p>

      <form ref={formRef} onSubmit={onSubmit} className="mt-2 flex flex-col gap-1.5">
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
            className="rounded-[2px] border px-1.5 py-1 text-meta"
            style={{ borderColor: RULE, background: DEEP_CARD, color: INK }}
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
          className="w-full rounded-[2px] border px-2 py-2 text-meta placeholder:text-slate-500"
          style={{ borderColor: RULE, background: DEEP_CARD, color: INK }}
        />

        <input
          {...EMAIL_HONEYPOT_PROPS}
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
            className="mt-0.5 h-4 w-4 shrink-0 accent-amber-500"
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

        <details
          open={deepOpen}
          onToggle={(e) => setDeepOpen(e.currentTarget.open)}
          className="mt-1 rounded-[2px] border"
          style={{ borderColor: RULE, background: DEEP_CARD }}
          data-mobile-deep-report
        >
          <summary className="cursor-pointer select-none px-2 py-2">
            <span className="block text-caption font-bold" style={{ color: INK }}>
              {en ? "In-depth report emails too" : "심층 보고서 메일도 받기"}
            </span>
            <span className="mt-0.5 block text-micro leading-snug" style={{ color: MUTED }}>
              {en
                ? "7 topics, one per weekday — one email on the weekday of each topic you pick. Press the confirmation link and what you picked is sent right away."
                : "분야 7개, 요일마다 하나 — 고른 분야의 요일에 한 통. 확인 링크를 누르면 고른 분야를 바로 보내 드립니다."}
            </span>
          </summary>

          <div className="px-2 pb-2">
            <p className="text-micro leading-relaxed" style={{ color: BODY }}>
              {en
                ? "Long-form reports on one topic, written as prose with sources quoted and footnoted. One topic is a weekly email; all seven is one a day. After you confirm, every topic you picked is sent once, then the weekday schedule takes over. The free scope is not decided yet."
                : "한 주제를 글로 깊이 풀고 근거를 원문 인용과 주석으로 단 보고서입니다. 하나만 고르면 주 1통, 일곱 개를 다 고르면 매일 한 통이 옵니다. 확인 링크를 누르면 고르신 분야를 한 번씩 바로 보내 드리고, 그 뒤로는 요일 일정을 따릅니다. 무료 범위는 아직 정하지 않았습니다."}
            </p>

            <fieldset className="mt-2 flex flex-col gap-1 border-0 p-0">
              <legend className="p-0 text-micro font-bold" style={{ color: INK }}>
                {en ? "Topics (one per weekday)" : "받을 분야 (요일마다 하나)"}
              </legend>
              {DEEP_REPORT_CATEGORIES.map((c) => {
                const on = deepCats.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className="flex items-center gap-1.5 text-meta leading-snug"
                    style={{ color: INK }}
                    data-mobile-deep-category={c.id}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => {
                        setDeepCats(on ? deepCats.filter((id) => id !== c.id) : [...deepCats, c.id]);
                        if (phase === "deepCategories") setPhase("idle");
                      }}
                      className="h-4 w-4 shrink-0 accent-amber-500"
                    />
                    <span className="w-5 shrink-0 text-micro tabular-nums" style={{ color: MUTED }}>
                      {weekdayLabel(c.weekday, langKey)}
                    </span>
                    <span>{en ? c.en : c.ko}</span>
                  </label>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setDeepCats(allPicked ? [] : DEEP_REPORT_CATEGORIES.map((c) => c.id));
                  if (phase === "deepCategories") setPhase("idle");
                }}
                className="mt-0.5 self-start text-micro underline underline-offset-2"
                style={{ color: MUTED }}
              >
                {allPicked
                  ? en
                    ? "Clear all topics"
                    : "전체 해제"
                  : en
                    ? "Select all seven (one a day)"
                    : "일곱 개 다 고르기 (매일 한 통)"}
              </button>
            </fieldset>

            <label className="mt-2 flex items-start gap-1.5 text-micro leading-snug" style={{ color: BODY }}>
              <input
                type="checkbox"
                checked={deepConsent}
                onChange={(e) => {
                  setDeepConsent(e.target.checked);
                  if (phase === "deepConsent") setPhase("idle");
                }}
                className="mt-0.5 h-4 w-4 shrink-0 accent-amber-500"
              />
              <span>{deepCopy.label}</span>
            </label>
            <details className="mt-1 text-micro" style={{ color: MUTED }}>
              <summary className="cursor-pointer select-none">
                {en ? "What this consent covers" : "심층 보고서 동의 내용"}
              </summary>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 leading-relaxed">
                {deepCopy.items.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </details>

            <button
              type="button"
              onClick={onDeepRequest}
              disabled={phase === "sending"}
              className="mt-2 min-h-[44px] w-full rounded-[2px] border text-caption font-bold disabled:opacity-60"
              style={{ borderColor: "rgba(245,158,11,0.65)", background: "transparent", color: ACCENT }}
              data-mobile-deep-submit
            >
              {en ? "Request in-depth reports too" : "심층 보고서도 함께 신청"}
            </button>
          </div>
        </details>

        <button
          type="submit"
          disabled={phase === "sending"}
          className="mt-0.5 min-h-[44px] w-full rounded-[2px] border py-2 font-mono text-caption font-bold uppercase tracking-[0.08em] transition-colors active:opacity-80 disabled:opacity-60 motion-reduce:transition-none"
          style={{ borderColor: ACCENT, background: ACCENT, color: HEAD }}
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
            <span style={{ color: OK }}>
              {en
                ? "Open the confirmation link in your inbox to start. If you already signed up, we will not send it again."
                : "받은편지함에서 확인 링크를 눌러 주세요. 이미 신청하셨다면 메일이 다시 가지 않습니다."}
            </span>
          ) : null}
          {phase === "sentDeep" ? (
            <span style={{ color: OK }}>
              {en
                ? "Open the confirmation link in your inbox and both the briefing and one report per topic you picked arrive right away; after that the weekday schedule takes over."
                : "받은편지함의 확인 링크를 누르면 아침 브리핑과 고르신 심층 보고서가 한 통씩 바로 도착하고, 그 뒤로는 정해진 요일 일정으로 이어집니다."}
            </span>
          ) : null}
          {phase === "consent" ? <span style={{ color: ERR }}>{copy.required}</span> : null}
          {phase === "deepCategories" ? (
            <span style={{ color: ERR }}>
              {en ? "Pick at least one topic for the in-depth reports." : "심층 보고서로 받을 분야를 하나 이상 골라 주세요."}
            </span>
          ) : null}
          {phase === "deepConsent" ? (
            <span style={{ color: ERR }}>
              {en ? "Please tick the in-depth report consent box." : "심층 보고서 신청에 동의해 주세요."}
            </span>
          ) : null}
          {phase === "invalid" ? (
            <span style={{ color: ERR }}>
              {en ? "Check the email address and try again." : "메일 주소를 다시 확인해 주세요."}
            </span>
          ) : null}
          {phase === "down" ? (
            <span style={{ color: ERR }}>
              {en
                ? "Sign-up is unavailable right now. Try again in a moment."
                : "지금은 신청을 받지 못하고 있어요. 잠시 뒤 다시 시도해 주세요."}
            </span>
          ) : null}
        </p>
      </form>
      </div>
      </div>
    </section>
  );
}

export default MobileEmailSignup;
