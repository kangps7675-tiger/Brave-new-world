"use client";

import { useEffect, useId, useState } from "react";
import { NATIONAL_CONSTITUTIONS } from "@/data/nationalConstitutions";
import { BranchDesk } from "@/components/globe/BranchDesk";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import { zc } from "@/lib/uiStack";

type Props = {
  lang: LabelLanguage;
  now?: number;
  /** note 창의 「분기점」 탭이 연결 기사를 읽을 때 쓰는 뉴스 풀. */
  items?: readonly NewsStreamItem[];
  /**
   * inline: 목록이 제자리에서 펼쳐진다(휴대폰 목록용).
   * note: 접힌 상태는 가로로 긴 쪽지 하나이고, 눌러야 창이 열린다.
   *       창은 쪽지 아래에 떠서 위쪽 크롬 높이를 바꾸지 않는다(지구본이 밀려 내려가지 않는다).
   */
  variant?: "inline" | "note";
  /**
   * 메뉴 안에 넣을 때 — 창을 쪽지 아래에 띄우지 않고 **제자리에서 펼친다**.
   * 메뉴 판은 overflow-hidden이라 뜬 창은 오른쪽이 잘린다. 메뉴 몸통은 이미 스크롤되므로
   * 안에서 펼치는 편이 잘리지 않고, 크롬 높이도 바꾸지 않는다.
   */
  embedded?: boolean;
};

type NoteTab = "branch" | "laws";

function ConstitutionList({ en }: { en: boolean }) {
  return (
    <>
      <p className="mt-1.5 px-1 text-micro leading-snug text-cv-termMuted">
        {en
          ? "Constitutions of the main countries. The text opens on an official site. Where there is no single constitution, only the basic document named in that country's law is opened."
          : "주요 나라의 헌법입니다. 원문은 공식 사이트에서 엽니다. 한 권의 헌법전이 없는 나라는 그 법에 적힌 기본 문서만 엽니다."}
      </p>
      <ul className="mt-1.5 grid gap-1.5">
        {[...NATIONAL_CONSTITUTIONS]
          .sort((a, b) => (en ? a.countryEn : a.countryKo).localeCompare(en ? b.countryEn : b.countryKo, en ? "en" : "ko"))
          .map((row) => (
            <li key={row.id} className="rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2 py-1.5 text-cv-termText">
              <p className="text-micro font-semibold">
                {en ? row.countryEn : row.countryKo}
                {" · "}
                {en ? row.titleEn : row.titleKo}
              </p>
              {row.noteKo || row.noteEn ? (
                <p className="mt-0.5 text-micro leading-snug text-cv-termMuted">{en ? row.noteEn : row.noteKo}</p>
              ) : null}
              <p className="mt-0.5 text-micro text-cv-termMuted">
                {en ? row.sourceNameEn : row.sourceNameKo}
                {row.links.map((link) => (
                  <span key={link.url}>
                    {" · "}
                    <a href={link.url} target="_blank" rel="noreferrer" className="underline hover:text-cv-amberText">
                      {en ? link.labelEn : link.labelKo}
                    </a>
                  </span>
                ))}
              </p>
            </li>
          ))}
      </ul>
    </>
  );
}

/**
 * 지정학 화면의 분기점·헌법 쪽지. 지도 핀은 만들지 않는다.
 * 선거·당대회 날짜는 정보 브리핑 판의 「이번 주 일정」으로 옮겼다(2026-12-12). 같은 일정이 두 군데 나오지 않게 한다.
 */
export function MajorScheduleDesk({ lang, now = Date.now(), variant = "inline", items = [], embedded = false }: Props) {
  const en = lang === "en";
  const windowId = useId();

  // inline: 헌법 목록을 펼쳤는지
  const [lawsOpen, setLawsOpen] = useState(false);

  // note: 창이 열렸는지, 열렸다면 어느 탭인지
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<NoteTab>("branch");

  useEffect(() => {
    if (variant !== "note" || !open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [variant, open]);

  if (variant === "note") {
    const label = en ? "Branch points · constitutions" : "분기점·헌법 바로보기";
    return (
      <section className="pointer-events-auto relative shrink-0" aria-label={en ? "Branch points and constitutions" : "분기점과 헌법"} data-major-schedules>
        {/* 접힌 상태: 크기가 늘 고정인 쪽지. 창이 열려도 높이가 바뀌지 않는다. */}
        <button
          type="button"
          className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-cv-amber/45 bg-cv-termBg px-3 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-cv-amberText transition hover:border-cv-amber/80 hover:bg-cv-amber/10 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          aria-expanded={open}
          aria-controls={windowId}
          onClick={() => setOpen((value) => !value)}
          data-major-schedules-note
        >
          {label}
        </button>
        {open ? (
          <div
            id={windowId}
            role="dialog"
            aria-label={en ? "Branch points and constitutions" : "분기점과 헌법"}
            className={`${
              embedded
                ? "relative mt-1 max-h-[min(46vh,26rem)] w-full"
                : `absolute left-0 top-full ${zc("panel")} mt-1 max-h-[min(70vh,40rem)] w-[min(44rem,calc(100vw-2rem))]`
            } overflow-y-auto rounded-[2px] border border-cv-termLine bg-cv-termBg p-2 text-cv-termText shadow-[0_12px_32px_rgba(0,0,0,0.65)]`}
            data-major-schedules-window
          >
            <div className="flex items-start justify-between gap-2">
              <p className="px-1 text-micro font-semibold leading-snug text-cv-termText">
                {en
                  ? "Election and party congress dates are in the briefing's This week tab."
                  : "선거·당대회 날짜는 정보 브리핑의 「이번 주 일정」에 있습니다."}
              </p>
              <button
                type="button"
                className="-mt-0.5 shrink-0 rounded-[2px] px-2 py-0.5 text-sm leading-none text-cv-termMuted transition-colors hover:bg-cv-termLine/40 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
                aria-label={en ? "Close" : "닫기"}
                onClick={() => setOpen(false)}
                data-major-schedules-close
              >
                ✕
              </button>
            </div>
            <div className="mt-1.5 flex gap-1" role="tablist">
              {(["branch", "laws"] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  className={`rounded-[2px] border px-2 py-0.5 font-mono text-micro uppercase tracking-[0.06em] transition-colors ${
                    tab === id
                      ? "border-cv-amber/60 bg-cv-amber/10 text-cv-amberText"
                      : "border-cv-termLine text-cv-termMuted hover:text-cv-termText"
                  }`}
                  onClick={() => setTab(id)}
                >
                  {id === "branch" ? (en ? "Branch points" : "분기점") : en ? "Constitutions" : "헌법"}
                </button>
              ))}
            </div>
            {tab === "branch" ? <BranchDesk lang={lang} items={[...items]} now={now} embedded /> : null}
            {tab === "laws" ? <ConstitutionList en={en} /> : null}
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <section
      className="pointer-events-auto w-full max-w-3xl rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 text-cv-termText"
      aria-label={en ? "Constitutions" : "헌법"}
      data-major-schedules
    >
      {/* 접힌 한 줄 — 제목만 있는 빈 껍데기 상자로 보이지 않게 설명과 화살표를 붙인다(2026-12-20) */}
      <button
        type="button"
        className="flex min-h-[44px] w-full items-center gap-2 text-left"
        aria-expanded={lawsOpen}
        onClick={() => setLawsOpen((value) => !value)}
        data-major-schedules-toggle
      >
        <span className="shrink-0 text-meta font-bold" style={{ color: "rgb(var(--cv-term-text))" }}>
          {en ? "Constitutions" : "헌법"}
        </span>
        <span className="min-w-0 flex-1 truncate text-micro text-cv-termMuted">
          {en ? "Official texts of major countries" : "주요 나라 헌법 원문 보기"}
        </span>
        <span aria-hidden className="shrink-0 text-micro text-cv-termMuted">
          {lawsOpen ? "▴" : "▾"}
        </span>
      </button>
      {lawsOpen ? <ConstitutionList en={en} /> : null}
    </section>
  );
}
