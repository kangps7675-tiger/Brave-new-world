"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useKoreaBriefData } from "@/components/korea/useKoreaBriefData";
import { buildKoreaBrief } from "@/lib/insight/koreaBrief";
import { EXPORT_CONTROL_CARD } from "@/lib/insight/koreaCard";
import {
  KOREA_LESSONS,
  learningDayKey,
  learningDoneCount,
  learningFigures,
  lessonFor,
  readLearningProgress,
  sourceGrade,
  toggleLearning,
  writeLearningProgress,
  type LearningLang,
  type LearningProgress,
} from "./mobileCountryLearning";

const PAPER = "#F5EFE4";
const CARD = "#FBF6EA";
const INK = "#141310";
const BODY = "#3A3327";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";
const ALERT = "#8E2A20";

/** 영어 화면에서 쓰는 전선 이름 — 브리핑 데이터의 전선 이름은 한국어다 */
const SECTION_LABEL_EN: Record<string, string> = {
  ukraine: "Russia · Ukraine front",
  "middle-east": "Middle East",
  "china-taiwan": "Taiwan Strait · China",
  "korea-japan": "Korean peninsula · Japan",
};

function clock(t: number | null): string {
  if (!t) return "";
  return new Date(t).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
}

/** 화면 문구 — 학습 화면 자체의 말이므로 데이터와 따로 둔다 */
const UI = {
  ko: {
    refreshed: (at: string | null, loading: boolean) =>
      at ? `마지막 갱신 ${at} · 5분마다` : loading ? "불러오는 중" : "아직 받지 못했습니다",
    refresh: "새로고침",
    englishNote: "브리핑 본문은 아직 한국어로만 씁니다. 학습 가이드는 영어로도 볼 수 있습니다.",
    failed: (parts: string) => `${parts}을(를) 이번에 받지 못했습니다. 마지막으로 받은 내용입니다.`,
    progressLabel: "오늘 학습",
    progressHint: "카드를 펼쳐 읽고 「읽음」을 눌러 두면 오늘 몇 개를 짚었는지 남습니다. 자정에 새로 시작합니다.",
    allDone: "오늘 6개를 다 읽었습니다. 내일 새 브리핑으로 다시 시작합니다.",
    markRead: "읽음",
    markedRead: "읽음 ✓",
    expand: "학습 가이드 펼치기",
    collapse: "학습 가이드 접기",
    whatTitle: "이 칸은 무엇을 보나",
    whyTitle: "왜 내 생활에 닿나 (환율·물류·안보)",
    termsTitle: "헷갈리는 말",
    figuresTitle: "이 숫자만 기억하세요",
    basis: "기준",
    judgeTitle: "브리핑의 판단 — 얻는 것과 잃는 것",
    gain: "얻는 것",
    risk: "잃는 것",
    confidence: "확신",
    askTitle: "스스로 확인",
    answer: "답",
    openBrief: "브리핑에서 원문 보기",
    noNews: "최근 72시간 새 소식 없음",
    noDocs: "받아 둔 공식 문서 없음",
    newNews: (n: number) => `새 소식 ${n}건`,
    docs: (n: number) => `공식 문서 ${n}건`,
    recentCases: (n: number) => `확인된 사례 ${n}건`,
    full: "한국 시사점 브리핑 전체 보기",
    disclaimer:
      "시사점은 우리 해석이며 검수 전입니다. 기사 사진은 그 기사의 대표 사진이고 현장 사진으로 확인된 것은 아닙니다.",
    dataNote:
      "학습 가이드의 숫자는 한국 연결 지도에 적힌 값과 기준 시점을 그대로 옮겼습니다. 확인되지 않은 값은 넣지 않았습니다.",
    section: "내 나라",
  },
  en: {
    refreshed: (at: string | null, loading: boolean) =>
      at ? `Updated ${at} · every 5 min` : loading ? "Loading" : "Nothing received yet",
    refresh: "Refresh",
    englishNote: "The briefing itself is still written in Korean. The learning guide is available in English.",
    failed: (parts: string) => `Could not fetch ${parts} this time. Showing what was last received.`,
    progressLabel: "Today's lesson",
    progressHint: "Open a card, read it and press “Read” to keep count. It starts over at midnight.",
    allDone: "All six read today. A new briefing starts tomorrow.",
    markRead: "Read",
    markedRead: "Read ✓",
    expand: "Open the learning guide",
    collapse: "Close the learning guide",
    whatTitle: "What this card shows",
    whyTitle: "How it reaches daily life (rates, freight, security)",
    termsTitle: "Words that get in the way",
    figuresTitle: "Remember just these numbers",
    basis: "as of",
    judgeTitle: "The briefing's call — what Korea gains and loses",
    gain: "Gains",
    risk: "Loses",
    confidence: "confidence",
    askTitle: "Check yourself",
    answer: "Answer",
    openBrief: "Read the sources in the briefing",
    noNews: "No fresh news in the last 72 hours",
    noDocs: "No official documents on hand",
    newNews: (n: number) => `${n} fresh reports`,
    docs: (n: number) => `${n} official documents`,
    recentCases: (n: number) => `${n} documented cases`,
    full: "Open the full Korea briefing",
    disclaimer:
      "Implications are our reading and not yet reviewed. Article photos are the publisher's lead images, not verified on the ground.",
    dataNote:
      "Every number here is copied from the Korea link map with its own as-of date. Values we could not verify are left out.",
    section: "My country",
  },
} as const;

export type MobileCountryTabProps = {
  en: boolean;
};type Row = {
  id: string;
  label: string;
  meta: string;
  line: string;
  /** 브리핑 시사점의 얻는 것·잃는 것(있을 때만) */
  gain?: { text: string; confidence: string };
  risk?: string;
};

/**
 * 내 나라 칸 — 사건이 한국에 무엇을 바꾸는지 한 줄씩 먼저 보여 주고,
 * 카드마다 「무엇을 보는 칸인지 · 왜 내 생활에 닿는지 · 헷갈리는 말 · 기억할 숫자」를 붙여
 * 처음 보는 사람도 짚어 가며 읽게 한다. 오늘 몇 개를 읽었는지는 기기에 남긴다.
 * 데스크톱의 /korea 브리핑과 같은 데이터(`useKoreaBriefData`)를 쓰므로 숫자와 문장이 갈라지지 않는다.
 */
export function MobileCountryTab({ en }: MobileCountryTabProps) {
  const t = en ? UI.en : UI.ko;
  const lang: LearningLang = en ? "en" : "ko";

  const data = useKoreaBriefData();
  const brief = useMemo(
    () => buildKoreaBrief({ news: data.news, docs: data.docs, now: data.now }),
    [data.news, data.docs, data.now],
  );

  const rows = useMemo<Row[]>(() => {
    const sectionRows = brief.sections.map((s) => ({
      id: s.id as string,
      label: en ? SECTION_LABEL_EN[s.id] ?? s.title : s.title,
      meta: `${t.newNews(s.news.length)} · ${t.docs(s.docs.length)}`,
      line: s.news.length
        ? s.implication
          ? `${s.news[0]!.title} ${en ? "→ Korea:" : "▸ 한국에는:"} ${s.implication.title}`
          : s.news[0]!.title
        : t.noNews,
      gain: s.implication ? { text: s.implication.gain.text, confidence: s.implication.gain.confidence } : undefined,
      risk: s.implication?.risk.text,
    }));
    return [
      {
        id: "economy",
        label: en ? "Economy · export controls and sanctions" : "경제 · 수출통제·제재",
        meta: t.recentCases(EXPORT_CONTROL_CARD.recent.length),
        line: EXPORT_CONTROL_CARD.exposure[0]?.text ?? "",
      },
      ...sectionRows,
      {
        id: "diplomacy",
        label: en ? "Diplomacy · official documents" : "외교 · 공식 문서",
        meta: t.docs(brief.diplomacy.docs.length),
        line: brief.diplomacy.docs.length
          ? `${brief.diplomacy.docs[0]!.title}`
          : t.noDocs,
        gain: brief.diplomacy.implication
          ? { text: brief.diplomacy.implication.gain.text, confidence: brief.diplomacy.implication.gain.confidence }
          : undefined,
        risk: brief.diplomacy.implication?.risk.text,
      },
    ];
  }, [brief, en, t]);

  const total = KOREA_LESSONS.length;
  const [day, setDay] = useState(() => learningDayKey(new Date()));
  const [progress, setProgress] = useState<LearningProgress>({ day: "", done: [] });
  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const today = learningDayKey(new Date());
    setDay(today);
    setProgress(readLearningProgress(today));
  }, []);

  const doneCount = useMemo(() => {
    const ids = KOREA_LESSONS.map((l) => l.id);
    return learningDoneCount(progress, day, ids);
  }, [progress, day]);

  const isDone = (id: string) => progress.day === day && progress.done.includes(id);

  const onToggleRead = (id: string) => {
    const today = learningDayKey(new Date());
    const next = toggleLearning(progress.day === today ? progress : { day: today, done: [] }, id, today);
    setDay(today);
    setProgress(next);
    writeLearningProgress(next);
  };

  const failedParts = [data.failed.news ? (en ? "news" : "뉴스") : null, data.failed.docs ? (en ? "official documents" : "공식 문서") : null].filter(
    Boolean,
  ) as string[];

  const barPct = total ? Math.round((doneCount / total) * 100) : 0;

  return (
    <div className="h-full overflow-y-auto px-3 pb-4 pt-2.5" data-mobile-country-tab>
      <div className="flex items-baseline gap-2">
        <p className="text-micro" style={{ color: MUTED }}>
          {t.refreshed(data.fetchedAt ? clock(data.fetchedAt) : null, data.loading)}
        </p>
        <button
          type="button"
          onClick={data.refresh}
          disabled={data.loading}
          className="tap-target ml-auto shrink-0 rounded-sm border px-2 py-0.5 text-micro font-semibold"
          style={{ borderColor: RULE, color: INK }}
        >
          {t.refresh}
        </button>
      </div>

      {/* 오늘 학습 진도 — 기기에 남기고, 날짜가 바뀌면 새로 센다 */}
      <div
        className="mt-2 rounded-sm border px-3 py-2"
        style={{ borderColor: RULE, background: CARD }}
        data-mobile-country-progress
      >
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-micro font-bold" style={{ color: INK }}>
            {t.progressLabel}
          </p>
          <p className="font-mono text-caption font-bold tabular-nums" style={{ color: INK }} aria-live="polite">
            {doneCount}/{total}
          </p>
        </div>
        <div
          className="mt-1.5 h-1 w-full overflow-hidden rounded-full"
          style={{ background: RULE }}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={doneCount}
          aria-label={t.progressLabel}
        >
          <div className="h-full rounded-full" style={{ width: `${barPct}%`, background: INK }} />
        </div>
        <p className="mt-1.5 text-micro leading-relaxed" style={{ color: MUTED }}>
          {doneCount >= total && total > 0 ? t.allDone : t.progressHint}
        </p>
      </div>

      {en ? (
        <p className="mt-2 rounded-sm border px-2 py-1.5 text-micro leading-relaxed" style={{ borderColor: RULE, color: MUTED }}>
          {t.englishNote}
        </p>
      ) : null}
      {failedParts.length > 0 ? (
        <p className="mt-2 text-micro" style={{ color: ALERT }} role="status">
          {t.failed(failedParts.join(en ? ", " : "·"))}
        </p>
      ) : null}

      <ol className="mt-2.5 space-y-2" data-mobile-country-rows>
        {rows.map((r, i) => {
          const lesson = lessonFor(r.id);
          const read = isDone(r.id);
          const panelId = `country-lesson-${r.id}`;
          const expanded = Boolean(open[r.id]);
          const figures = lesson ? learningFigures(lesson, lang) : [];
          return (
            <li key={r.id} data-mobile-country-lesson={r.id}>
              <div className="rounded-sm border px-3 py-2" style={{ borderColor: RULE, background: CARD, color: INK }}>
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 font-mono text-micro tabular-nums" style={{ color: MUTED }}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-caption font-bold">{r.label}</p>
                    <p className="mt-0.5 text-micro" style={{ color: MUTED }}>
                      {r.meta}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleRead(r.id)}
                    aria-pressed={read}
                    data-mobile-country-read={r.id}
                    className="tap-target shrink-0 rounded-sm border px-2 py-0.5 text-micro font-semibold"
                    style={{
                      borderColor: read ? INK : RULE,
                      background: read ? INK : PAPER,
                      color: read ? PAPER : MUTED,
                    }}
                  >
                    {read ? t.markedRead : t.markRead}
                  </button>
                </div>

                {r.line ? (
                  <p className="mt-1.5 line-clamp-3 font-parchment text-meta leading-relaxed" style={{ color: BODY }}>
                    {r.line}
                  </p>
                ) : null}

                {lesson ? (
                  <p className="mt-1.5 text-micro leading-relaxed" style={{ color: MUTED }}>
                    <span aria-hidden style={{ color: INK }}>
                      ▸{" "}
                    </span>
                    {lesson.copy[lang].line}
                  </p>
                ) : null}

                <button
                  type="button"
                  onClick={() => setOpen((prev) => ({ ...prev, [r.id]: !prev[r.id] }))}
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  className="mt-1.5 flex w-full items-center gap-1 text-micro font-semibold"
                  style={{ color: INK }}
                >
                  <span aria-hidden>{expanded ? "▴" : "▾"}</span>
                  {expanded ? t.collapse : t.expand}
                </button>

                {expanded && lesson ? (
                  <div id={panelId} className="mt-1.5 space-y-2 border-t pt-2" style={{ borderColor: RULE }}>
                    <section>
                      <h4 className="text-micro font-bold" style={{ color: INK }}>
                        {t.whatTitle}
                      </h4>
                      <p className="mt-0.5 font-parchment text-meta leading-relaxed" style={{ color: BODY }}>
                        {lesson.copy[lang].what}
                      </p>
                    </section>

                    <section>
                      <h4 className="text-micro font-bold" style={{ color: INK }}>
                        {t.whyTitle}
                      </h4>
                      <p className="mt-0.5 font-parchment text-meta leading-relaxed" style={{ color: BODY }}>
                        {lesson.copy[lang].why}
                      </p>
                    </section>

                    {lesson.terms.length ? (
                      <section>
                        <h4 className="text-micro font-bold" style={{ color: INK }}>
                          {t.termsTitle}
                        </h4>
                        <dl className="mt-0.5 space-y-1">
                          {lesson.terms.map((term) => (
                            <div key={term.term}>
                              <dt className="text-micro font-semibold" style={{ color: INK }}>
                                {term.term}
                              </dt>
                              <dd className="text-micro leading-relaxed" style={{ color: MUTED }}>
                                {term[lang]}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                    ) : null}

                    {figures.length ? (
                      <section data-mobile-country-figures={r.id}>
                        <h4 className="text-micro font-bold" style={{ color: INK }}>
                          {t.figuresTitle}
                        </h4>
                        <ul className="mt-0.5 space-y-1">
                          {figures.map((f) => (
                            <li key={f.id} className="rounded-sm border px-2 py-1" style={{ borderColor: RULE, background: PAPER }}>
                              <p className="font-mono text-micro font-semibold leading-snug tabular-nums" style={{ color: INK }}>
                                {f.text}
                              </p>
                              <p className="mt-0.5 text-micro leading-snug" style={{ color: MUTED }}>
                                {t.basis} {f.when}
                                {f.source ? ` · ${f.source}` : ""} · {sourceGrade(f.verified, lang)}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ) : null}

                    {r.gain && r.risk ? (
                      <section>
                        <h4 className="text-micro font-bold" style={{ color: INK }}>
                          {t.judgeTitle}
                        </h4>
                        <p className="mt-0.5 text-micro leading-relaxed" style={{ color: BODY }}>
                          <span style={{ color: INK }}>+ {t.gain}</span> {r.gain.text}{" "}
                          <span style={{ color: MUTED }}>
                            ({t.confidence} {r.gain.confidence})
                          </span>
                        </p>
                        <p className="mt-0.5 text-micro leading-relaxed" style={{ color: BODY }}>
                          <span style={{ color: INK }}>− {t.risk}</span> {r.risk}
                        </p>
                      </section>
                    ) : null}

                    <details className="rounded-sm border px-2 py-1" style={{ borderColor: RULE }} data-mobile-country-check={r.id}>
                      <summary className="text-micro font-semibold" style={{ color: INK }}>
                        {t.askTitle}: {lesson.copy[lang].ask}
                      </summary>
                      <p className="mt-1 text-micro leading-relaxed" style={{ color: BODY }}>
                        <span style={{ color: INK }}>{t.answer}. </span>
                        {lesson.copy[lang].answer}
                      </p>
                    </details>

                    <Link
                      href={`/korea#${r.id}`}
                      className="flex items-center justify-between rounded-sm border px-2 py-1 text-micro font-semibold"
                      style={{ borderColor: RULE, color: INK }}
                    >
                      <span>{t.openBrief}</span>
                      <span aria-hidden>→</span>
                    </Link>
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      <Link
        href="/korea"
        className="mt-3 flex items-center justify-between rounded-sm border-2 px-3 py-2.5 text-caption font-bold"
        style={{ borderColor: INK, background: PAPER, color: INK }}
        data-mobile-country-full
      >
        <span>{t.full}</span>
        <span aria-hidden>→</span>
      </Link>

      <p className="mt-2.5 text-micro leading-relaxed" style={{ color: MUTED }}>
        {t.dataNote}
      </p>
      <p className="mt-1.5 text-micro leading-relaxed" style={{ color: MUTED }}>
        {t.disclaimer}
      </p>
    </div>
  );
}

export default MobileCountryTab;
