"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCountryBriefData } from "@/hooks/useCountryBriefData";
import { usePhoneUi } from "@/hooks/usePhoneUi";
import { countryChoices, isCountryCode } from "@/lib/countryBrief/build";
import { COUNTRY_PROFILE_BY_CODE } from "@/lib/countryBrief/profiles";
import { resolveInitialCountry } from "@/lib/countryBrief/resolveCountry";
import type { CountryAxisResult, CountryBrief, CountryCode } from "@/lib/countryBrief/types";
import { ageLabel } from "@/lib/insight/koreaBrief";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { zc } from "@/lib/uiStack";

type Props = {
  lang: LabelLanguage;
  /** 나라를 고르면 지구본을 그 나라로 옮긴다 */
  onFocus?: (lat: number, lng: number, altitude: number) => void;
  /**
   * 왼쪽 시장 기둥 안에 쌓는다 — 고정(fixed) 대신 제자리(relative)로 앉아
   * 시장 카드·왼쪽 도크와 서로 가리지 않는다(2026-12-19 HUD 겹침 수정).
   */
  stacked?: boolean;
};

/**
 * 「내 나라에 닿는 것」 — 지구본을 보다가 자기 나라(또는 고른 나라)의 파장을 바로 펼치는 칸.
 *
 * 처음 펼칠 나라는 요청 헤더나 브라우저 언어로 고르고, 위 칩에서 아홉 나라를 자유롭게 오간다.
 * 나라를 바꿔도 서버를 다시 부르지 않는다. 받아 둔 속보·문서에서 그 자리에서 다시 고른다.
 * 한국을 고르면 이 칸에서도 전체 브리핑(/korea)으로 넘어갈 수 있다.
 */
export function CountryImpactPanel({ lang, onFocus, stacked = false }: Props) {
  const en = lang === "en";
  const isPhone = usePhoneUi();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  /** 방문자가 직접 고른 뒤에는 서버가 알려 준 나라로 덮어쓰지 않는다 */
  const [pickedByUser, setPickedByUser] = useState(false);
  /** 창을 닫을 때 지구본을 옮길 자리 — 나라를 고를 때마다 지구본을 날리면 창 뒤에서 화면이 버벅인다 */
  const pendingFocusRef = useRef<{ lat: number; lng: number; altitude: number } | null>(null);
  const [country, setCountry] = useState<CountryCode>(() => {
    if (typeof navigator === "undefined") return lang === "en" ? "US" : "KR";
    const languages = navigator.languages?.length ? [...navigator.languages] : [navigator.language];
    return resolveInitialCountry({ languages, lang });
  });
  const { brief, loading, failed } = useCountryBriefData(country, lang, open);

  /** 창을 닫으면서, 고른 나라가 있으면 지구본을 그 나라로 옮긴다.
   *  나라를 고를 때마다 지구본을 날리면 창 뒤에서 화면이 버벅이므로 닫을 때 한 번만 옮긴다. */
  const close = useCallback(() => {
    setOpen(false);
    const focus = pendingFocusRef.current;
    pendingFocusRef.current = null;
    if (focus) onFocus?.(focus.lat, focus.lng, focus.altitude);
  }, [onFocus]);

  useEffect(() => setMounted(true), []);

  // 첫 진입에 한 번 — 접속 국가(CF-IPCountry 등)는 서버만 안다. 브라우저 언어로 고른 값은 그 전까지의 기본값이다.
  useEffect(() => {
    if (!open || pickedByUser) return;
    let cancelled = false;
    fetch("/api/country-brief?meta=1")
      .then((r) => (r.ok ? (r.json() as Promise<{ country?: string }>) : null))
      .then((meta) => {
        if (cancelled || !meta?.country) return;
        if (isCountryCode(meta.country)) setCountry(meta.country);
      })
      .catch(() => {
        /* 접속 국가를 모르면 브라우저 언어로 고른 값을 그대로 둔다 */
      });
    return () => {
      cancelled = true;
    };
  }, [open, pickedByUser]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-country-impact-open
        className={`pointer-events-auto ${
          stacked
            ? "relative shrink-0"
            : `fixed bottom-[7.5rem] left-3 ${zc("mapControl")}`
        } flex w-fit max-w-[min(20rem,84vw)] items-center gap-2 rounded-[2px] border border-cv-termLine/70 bg-cv-termBg px-2.5 py-1.5 text-left shadow-lg transition hover:border-cv-focus hover:bg-cv-amber/10`}
        aria-label={en ? "Open what reaches your country" : "내 나라에 닿는 것 열기"}
      >
        <span aria-hidden className="text-cv-text2">
          ◎
        </span>
        <span className="font-mono text-micro font-semibold uppercase tracking-[0.1em] text-cv-text2">
          {en ? "My country" : "내 나라 영향"}
        </span>
        <span className="text-micro text-cv-termMuted" aria-hidden>
          {COUNTRY_PROFILE_BY_CODE[country].name[lang]} ›
        </span>
      </button>
    );
  }

  const pick = (code: CountryCode) => {
    setPickedByUser(true);
    setCountry(code);
    pendingFocusRef.current = COUNTRY_PROFILE_BY_CODE[code].focus;
  };

  // 지구본 컨트롤 묶음은 사건 파일이 열리면 통째로 밀려난다. 이 칸은 그 영향을 받지 않도록 body에 붙인다.
  const modal = (
    <>
      <div
        className={`pointer-events-auto fixed inset-0 bg-black/35 ${zc("panelScrim")}`}
        onClick={close}
        aria-hidden
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={en ? "What reaches your country" : "내 나라에 닿는 것"}
        data-country-impact-panel
        className={`pointer-events-auto fixed flex flex-col overflow-hidden border border-cv-termLine/70 bg-cv-termBg text-cv-termText shadow-2xl ${zc("panel")} ${
          isPhone
            ? "inset-x-2 bottom-2 max-h-[86dvh] rounded-t-[3px]"
            : "left-1/2 top-1/2 max-h-[86vh] w-[min(27rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-[2px]"
        }`}
      >
        <header className="flex items-start justify-between gap-2 border-b border-cv-termLine/70 px-3 py-2">
          <div>
            <h2 className="text-caption font-semibold text-cv-termText">{en ? "What reaches your country" : "내 나라에 닿는 것"}</h2>
            <p className="text-micro text-cv-termMuted">
              {en ? "News and official documents that touch this country, sorted by rule." : "이 나라에 닿는 소식과 공식 문서만 규칙으로 골랐습니다."}
            </p>
          </div>
          <button
            type="button"
            autoFocus
            onClick={close}
            aria-label={en ? "Close" : "닫기"}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-[2px] border border-cv-termLine/70 bg-cv-termPanel px-3 text-caption font-semibold text-cv-termText hover:border-cv-focus hover:bg-cv-amber/10 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
          >
            <span>{en ? "Close" : "닫기"}</span>
            <span aria-hidden>×</span>
          </button>
        </header>

        <nav aria-label={en ? "Country" : "나라"} className="flex flex-wrap gap-1 border-b border-cv-termLine/70 px-2 py-1.5">
          {countryChoices(lang).map((choice) => (
            <button
              key={choice.code}
              type="button"
              onClick={() => pick(choice.code)}
              aria-current={choice.code === country ? "true" : undefined}
              className={`rounded-[2px] px-2 py-1 text-micro ${
                choice.code === country
                  ? "bg-cv-focus/15 font-semibold text-cv-termText"
                  : "bg-cv-termBg text-cv-text2 hover:bg-cv-amber/10 hover:text-cv-termText"
              }`}
            >
              {choice.name}
            </button>
          ))}
        </nav>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
          {loading && !brief ? <p className="text-meta text-cv-termText/70">{en ? "Loading…" : "불러오는 중…"}</p> : null}
          {failed.news || failed.docs ? (
            <p className="rounded-[2px] bg-cv-danger/10 px-2 py-1 text-micro text-cv-text2">
              {failed.news && failed.docs
                ? en
                  ? "Could not load news or official documents. Showing what is cached."
                  : "속보와 공식 문서를 받지 못했습니다. 받아 둔 것만 보여 줍니다."
                : failed.news
                  ? en
                    ? "Could not load the news feed. Official documents only."
                    : "속보를 받지 못했습니다. 공식 문서만 보여 줍니다."
                  : en
                    ? "Could not load official documents. News only."
                    : "공식 문서를 받지 못했습니다. 소식만 보여 줍니다."}
            </p>
          ) : null}
          {brief ? <BriefBody brief={brief} lang={lang} /> : null}
        </div>

        <footer className="space-y-1 border-t border-cv-termLine/70 px-3 py-2">
          <p className="text-micro leading-snug text-cv-termMuted">
            {en
              ? "Selected by rule from headlines and official documents. No model writes these lines. Judgement sentences are our reading."
              : "제목과 공식 문서를 규칙으로 골랐습니다. 고르는 데 모델을 쓰지 않습니다. 판단 문장은 우리 해석입니다."}
          </p>
          {brief?.fullPage ? (
            <a
              href={brief.fullPage}
              className="inline-block text-micro font-semibold text-cv-focus underline decoration-cv-line hover:decoration-cv-focus"
            >
              {en ? "Open the full South Korea brief ↗" : "한국 시사점 브리핑 전체 보기 ↗"}
            </a>
          ) : null}
        </footer>
      </aside>
    </>
  );

  return mounted ? createPortal(modal, document.body) : null;
}

function BriefBody({ brief, lang }: { brief: CountryBrief; lang: LabelLanguage }) {
  const en = lang === "en";
  return (
    <>
      <div className="space-y-1">
        <p className="text-meta font-semibold text-cv-termText">{brief.headline}</p>
        {brief.newestAt ? (
          <p className="text-micro text-cv-termMuted">
            {en ? "Newest item " : "가장 새 소식 "}
            {ageLabel(brief.newestAt, brief.generatedAt)}
          </p>
        ) : null}
        {brief.ownDocs.note ? (
          <p className="rounded-[2px] border border-cv-warn/50 bg-cv-warn/10 px-2 py-1 text-micro leading-snug text-cv-text2">{brief.ownDocs.note}</p>
        ) : null}
      </div>

      {brief.axes.map((axis) => (
        <AxisBlock key={axis.id} axis={axis} lang={lang} />
      ))}
    </>
  );
}

function AxisBlock({ axis, lang }: { axis: CountryAxisResult; lang: LabelLanguage }) {
  const en = lang === "en";
  return (
    <section className="rounded-[2px] border border-cv-termLine/70 bg-cv-termBg p-2" data-country-axis={axis.id}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-caption font-semibold text-cv-termText">{axis.title}</h3>
        <span className="shrink-0 font-mono text-micro text-cv-termMuted">
          {axis.newsCount}
          {en ? "" : "건"}
        </span>
      </div>
      <p className="mt-0.5 text-micro leading-snug text-cv-text2">{axis.why}</p>

      {axis.news.length > 0 ? (
        <ul className="mt-1.5 space-y-1">
          {axis.news.map((n) => (
            <li key={n.id} className="text-meta leading-snug">
              <a
                href={n.link}
                target="_blank"
                rel="noreferrer"
                className="text-cv-termText underline decoration-cv-line hover:decoration-cv-focus"
              >
                {n.title}
              </a>
              <span className="ml-1 text-micro text-cv-termMuted">
                {n.source} · {n.age}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-micro text-cv-termMuted">{en ? "No fresh report here right now." : "이 갈래에 새 소식이 아직 없습니다."}</p>
      )}

      {axis.docs.length > 0 ? (
        <ul className="mt-1.5 space-y-1 border-t border-cv-termLine/70 pt-1.5">
          {axis.docs.map((d) => (
            <li key={d.id} className="text-micro leading-snug">
              <a href={d.link} target="_blank" rel="noreferrer" className="text-cv-termText/90 underline decoration-cv-line hover:decoration-cv-focus">
                {d.title}
              </a>
              <span className="ml-1 text-cv-termMuted">
                {d.issuer} · {d.date}
                {d.own ? (en ? " · this country" : " · 자국 발표") : ""}
                {d.past ? (en ? " · older context" : " · 과거 근거") : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {axis.deep ? (
        <div className="mt-1.5 space-y-1 border-t border-cv-termLine/70 pt-1.5">
          {axis.deep.facts.slice(0, 2).map((f, i) => (
            <p key={i} className="text-micro leading-snug text-cv-text2">
              <span className="mr-1 rounded-[2px] bg-cv-termPanel px-1 text-cv-text2">{f.tag}</span>
              {f.text}
            </p>
          ))}
          <p className="text-micro leading-snug text-cv-ok">
            {en ? "Gain · " : "얻는 것 · "}
            {axis.deep.gain}
          </p>
          <p className="text-micro leading-snug text-cv-danger">
            {en ? "Risk · " : "잃는 것 · "}
            {axis.deep.risk}
          </p>
        </div>
      ) : (
        <p className="mt-1.5 border-t border-cv-termLine/70 pt-1.5 text-micro leading-snug text-cv-danger">
          {en ? "First loss · " : "먼저 잃는 것 · "}
          {axis.risk}
        </p>
      )}

      <p className="mt-1 text-micro leading-snug text-cv-termMuted">
        {en ? "Watch · " : "볼 곳 · "}
        {axis.watch}
      </p>
    </section>
  );
}
