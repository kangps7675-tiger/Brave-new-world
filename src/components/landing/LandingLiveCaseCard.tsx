"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { pick } from "@/components/landing/landingCopy";
import { useLandingLanguage } from "@/lib/landingLanguage";
import { GLOBE_ENTER_HREF } from "@/lib/navExits";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { flashVerdictLabel } from "@/lib/news/flashVerdict";
import type { NewsStreamPayload } from "@/lib/news/types";
import {
  exampleLandingCase,
  formatCaseTime,
  pickLandingCase,
  type LandingCaseCard as LandingCaseCardData,
} from "@/lib/landingLiveCase";
import { fetchSettledNewsStream } from "@/lib/news/newsPendingRetry";

/**
 * 첫 화면 맨 위에 거는 「오늘의 대표 사건」 한 장.
 *
 * ── 왜 여기 있나 ──────────────────────────────────────────────────
 * X·스레드 링크로 온 사람은 지구본이 뜨기를 기다리지 않는다. 첫 화면에서 글자로
 * 읽을 것이 하나도 없으면 3D 로딩 화면만 보고 나간다. 그래서 히어로 버튼 바로 아래,
 * 폰 390px에서도 첫 스크롤 안에 제목과 확인 상태가 함께 들어오는 자리에 둔다.
 *
 * ── 무엇을 보여 주나 ──────────────────────────────────────────────
 * `/api/news-stream`의 속보 중 판정(확인·유력·단독 보도·자료 없음)이 붙은 한 건.
 * 고르는 규칙은 `@/lib/landingLiveCase`에 있고, 여기서는 그리기만 한다.
 * 아직 못 받았거나 쓸 사건이 없으면 같은 자리에 예시를 그리되 「예시」라고 적는다.
 *
 * 카드의 버튼 두 개는 세게 만들지 않는다.
 *  - 지구본에서 보고서 열기: 사건을 지구본에서 다시 보게 한다. 첫 화면 막(커튼)에서는
 *    막을 걷는 동작이어야 하므로 부모가 `renderOpen`으로 그 버튼을 갈아 끼운다.
 *  - 매일 아침 메일 받기: 같은 화면 아래 구독 폼으로 내려간다(확인을 누르면 바로 한 통, 그 뒤로는 매일 아침).
 */

const MUTED = "text-[#a3b3bf]";
const MONO = "font-[family-name:var(--font-jetbrains-mono)]";

/** 판정 칩 색 — 양피지 사건 파일·지구본 콜아웃과 같은 잉크를 쓴다 */
const VERDICT_CHIP: Record<LandingCaseCardData["verdict"], string> = {
  confirmed: "bg-[#1F4630] text-[#F2EFE6]",
  likely: "bg-[#8A5A12] text-[#FBF3E2]",
  solo: "bg-[#5E4E3A] text-[#F2EFE6]",
  nodata: "bg-[#4b463d] text-[#F2EFE6]",
};

const PRIMARY_CLASS =
  "inline-flex h-11 items-center justify-center rounded-md bg-[#f5c451] px-4 text-[15px] font-bold text-[#05080d] no-underline hover:bg-[#ffd772]";
const SECONDARY_CLASS =
  "inline-flex h-11 items-center justify-center rounded-md border border-white/25 px-4 text-[15px] font-semibold text-white no-underline hover:border-white/60";

export type RenderOpen = (className: string, children: ReactNode) => ReactNode;

/** 카드 한 장의 그림 — 상태(state)가 없어 단독으로 그려 볼 수 있다 */
export function LandingCaseCardView({
  card,
  lang,
  loaded = true,
  renderOpen,
}: {
  card: LandingCaseCardData;
  lang: LabelLanguage;
  /** 아직 뉴스를 못 받았는가 — 화면 읽기 도구에만 알린다 */
  loaded?: boolean;
  renderOpen?: RenderOpen;
}) {
  const isExample = card.kind === "example";
  const timeText = isExample ? null : formatCaseTime(card.at, lang);
  const sourceText =
    card.sourceNames.length > 0
      ? card.sourceNames.slice(0, 3).join(" · ")
      : pick(lang, "출처 확인 중", "Sources pending");

  const openLabel = pick(lang, "지구본에서 보고서 열기", "Open the report on the globe");
  const openButton = renderOpen ? (
    renderOpen(PRIMARY_CLASS, <>{openLabel}</>)
  ) : (
    <Link href={GLOBE_ENTER_HREF} className={PRIMARY_CLASS}>
      {openLabel}
    </Link>
  );

  return (
    <aside
      aria-label={pick(lang, "오늘의 대표 사건", "Today’s lead case")}
      aria-busy={!loaded}
      className="mt-9 w-full max-w-[560px] rounded-xl border border-[#f5c451]/35 bg-[#0a141f] p-5 shadow-[0_18px_50px_rgba(0,0,0,0.35)] sm:p-6"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span
          className={
            isExample
              ? "inline-flex items-center rounded px-2.5 py-1 text-caption font-bold bg-white/10 text-[#c9d5dd]"
              : `inline-flex items-center rounded px-2.5 py-1 text-caption font-bold ${VERDICT_CHIP[card.verdict]}`
          }
          title={
            isExample
              ? pick(lang, "짜임을 보여 주는 예시입니다", "An example to show the layout")
              : pick(lang, "독립 매체 수를 센 것입니다", "This counts independent outlets, not truth")
          }
        >
          {isExample ? pick(lang, "예시", "Example") : flashVerdictLabel(card.verdict, lang)}
        </span>
        <span className={`text-caption ${MUTED}`}>
          {isExample
            ? pick(lang, "실제 사건 아님", "Not a real event")
            : card.verdict === "nodata"
              ? pick(lang, "독립 보도 없음", "No independent report")
              : pick(
                  lang,
                  `독립 매체 ${card.independentCount}곳`,
                  `${card.independentCount} independent outlet${card.independentCount === 1 ? "" : "s"}`,
                )}
        </span>
        <span className={`ml-auto text-caption font-semibold text-[#f5c451] ${MONO}`}>
          {isExample
            ? pick(lang, "오늘의 대표 사건 자리", "Today’s lead case")
            : card.todayKst
              ? pick(lang, "오늘의 대표 사건", "Today’s lead case")
              : pick(lang, "최근 확인된 사건", "Recently checked")}
        </span>
      </div>

      {card.titleUntranslated ? (
        <p className={`mb-0 mt-3 text-caption ${MUTED}`}>
          {pick(lang, "영문 원문 제목 · 번역 전", "Original title · not translated")}
        </p>
      ) : null}
      <h2 className="mb-0 mt-3 line-clamp-3 text-[19px] font-bold leading-snug tracking-[-0.01em] text-white sm:text-[22px]">
        {card.title}
      </h2>
      {card.line ? (
        <p className={`mb-0 mt-2 line-clamp-3 text-[15px] leading-[1.65] ${MUTED}`}>{card.line}</p>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {openButton}
        <a href="#email-signup" className={SECONDARY_CLASS}>
          {pick(lang, "매일 아침 메일 받기", "Get it by email each morning")}
        </a>
      </div>

      <p className="mb-0 mt-3 text-caption leading-relaxed text-[#8796a3]">
        {isExample
          ? pick(
              lang,
              "화면 짜임을 보여 주려고 만든 예시입니다. 오늘 사건은 잠시 뒤 자동으로 채워집니다.",
              "An example of the layout. Today’s real case fills in here shortly.",
            )
          : [sourceText, timeText].filter(Boolean).join(" · ")}
      </p>
    </aside>
  );
}

export function LandingLiveCaseCard({ renderOpen }: { renderOpen?: RenderOpen }) {
  const lang = useLandingLanguage();
  const [payload, setPayload] = useState<NewsStreamPayload | null>(null);
  const [loaded, setLoaded] = useState(false);

  // 언어가 바뀌면 그 언어의 제목·요약을 다시 받는다(번역은 서버가 한다).
  useEffect(() => {
    const ctrl = new AbortController();
    let alive = true;
    // 「모으는 중」이면 사본이 찰 때까지 다시 묻는다. 그동안은 예시 카드가 서 있다
    fetchSettledNewsStream<NewsStreamPayload>(`/api/news-stream?lang=${lang}`, { signal: ctrl.signal })
      .then((json: NewsStreamPayload | null) => {
        if (!alive) return;
        setPayload(json);
        setLoaded(true);
      })
      .catch(() => {
        if (!alive) return;
        setLoaded(true);
      });
    return () => {
      alive = false;
      ctrl.abort();
    };
  }, [lang]);

  const card = pickLandingCase(payload, lang) ?? exampleLandingCase(lang);
  return <LandingCaseCardView card={card} lang={lang} loaded={loaded} renderOpen={renderOpen} />;
}
