"use client";

import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import { pick } from "@/components/landing/landingCopy";
import { useLandingLanguage } from "@/lib/landingLanguage";
import { BRAND_NAME } from "@/lib/brand";

/**
 * 이메일 브리핑 예시 — 실제로 만들어 둔 메일(koreaBriefEmail)과 같은 짜임을 보여 준다.
 * 1층 결론(맨 위 요약 상자와 책갈피) → 2층 본문(분야 대표 사진, 기사 링크 카드, 한국 시사점) → 3층 근거(점선 상자의 출처 카드).
 * 실제 메일이 아니라 우리가 만든 화면이고, 사건·사진 자리도 짜임을 보여 주려는 가상의 예시다(화면에 그렇게 적는다).
 * 메일 발송은 준비 중이다. 이 화면은 발송을 약속하지 않는다.
 * 스크롤로 지면이 화면에 들어오면 도장이 찍힌다. 자동 재생은 하지 않는다(히어로 지구본과 겹쳐 산만해지지 않게).
 */

const INK = "#1a150e";
const RED = "#9b2a1c";
const GREEN = "#1f5d4a";
const AMBER = "#8a5a12";

const SERIF = { fontFamily: "var(--font-merriweather), 'Noto Serif KR', Georgia, serif" } as const;

function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, seen };
}

function Stamp({ on, color, children, delay = 0 }: { on: boolean; color: string; children: React.ReactNode; delay?: number }) {
  return (
    <span
      className={`inline-block px-2.5 py-0.5 text-[15px] font-extrabold tracking-[0.06em] ${on ? "landing-stamp" : "opacity-0"}`}
      style={{ color, borderColor: color, animationDelay: `${delay}ms` }}
    >
      {children}
    </span>
  );
}

export function LandingFrontPage() {
  const lang = useLandingLanguage();
  const { ref, seen } = useSeen<HTMLDivElement>();
  const ko = lang !== "en";

  const chips = [
    pick(lang, "① 중동", "① Middle East"),
    pick(lang, "② 중국·대만", "② China–Taiwan"),
    pick(lang, "③ 경제", "③ Economy"),
  ];

  return (
    <div
      ref={ref}
      className="mx-auto max-w-[640px] rounded-md p-3 shadow-[0_24px_70px_rgba(0,0,0,0.55)] sm:p-5"
      style={{ background: "#d8d2c0", color: INK }}
      role="img"
      aria-label={pick(lang, "이메일 브리핑 예시 화면", "Example of the email briefing")}
    >
      <div className="overflow-hidden rounded-sm" style={{ background: "#fff" }}>
        {/* 머리띠 */}
        <div className="px-5 py-3 text-center" style={{ background: "#2a1c0a", color: "#efe0bc" }}>
          <p className="m-0 text-micro font-semibold tracking-[0.3em]">{pick(lang, "예시 화면 · 실제 사건 아님", "EXAMPLE · NOT A REAL EVENT")}</p>
          <p className="m-0 mt-1 text-[22px] font-black leading-none" style={SERIF}>
            {BRAND_NAME[ko ? "ko" : "en"]}
          </p>
          <p className="m-0 mt-1 text-meta tracking-[0.15em]" style={{ opacity: 0.8 }}>
            {pick(lang, "오늘의 지정학 · 한국 시점", "TODAY’S GEOPOLITICS · KOREA VIEW")}
          </p>
        </div>

        <div className="px-5 pb-6 pt-5">
          {/* 1층 결론 */}
          <div className="rounded-sm px-4 py-3" style={{ background: "#f1eddc", borderLeft: `4px solid ${INK}` }}>
            <p className="m-0 text-micro font-bold tracking-[0.12em]" style={{ color: RED }}>
              {pick(lang, "한 줄 결론", "BOTTOM LINE")}
            </p>
            <ol className="m-0 mt-1.5 list-none p-0 text-[14.5px] font-semibold leading-[1.7]">
              <li>{pick(lang, "① 걸프 정유시설 폭발은 출처 셋이 맞아 ‘유력’", "① Gulf refinery blast: three sources line up, so ‘likely’")}</li>
              <li>{pick(lang, "② 대만 인근 훈련은 한쪽 발표뿐이라 ‘자료 없음’", "② Drills near Taiwan: one side only, so ‘no data’")}</li>
              <li>{pick(lang, "③ 한국엔 유가가 먼저, 수출통제는 지켜볼 일", "③ For Korea, oil first; export controls to watch")}</li>
            </ol>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {chips.map((c) => (
              <span key={c} className="rounded-full px-2.5 py-0.5 text-caption font-semibold" style={{ background: "#e4ecf4", color: "#1f4e79" }}>
                {c}
              </span>
            ))}
          </div>

          {/* 2층 본문 */}
          <h3 className="mb-0 mt-6 text-[18px] font-extrabold leading-snug" style={SERIF}>
            <span className="mr-2 inline-block rounded-full px-2 text-caption text-white" style={{ background: INK }}>1</span>
            {pick(lang, "중동 ", "Middle East ")}
            <span className="text-caption font-medium" style={{ color: `${INK}90` }}>{pick(lang, "새 소식 2건", "2 new items")}</span>
          </h3>

          {/* 분야 대표 사진 자리 */}
          <div className="mt-3 overflow-hidden rounded-sm">
            <div
              className="flex h-[150px] items-center justify-center text-caption font-semibold sm:h-[190px]"
              style={{ background: "linear-gradient(135deg,#7b5f3a 0%,#2a1c0a 100%)", color: "#efe0bc" }}
            >
              {pick(lang, "분야 대표 사진 자리 (기사 사진)", "Section photo goes here (from the article)")}
            </div>
            <p className="m-0 px-0.5 pt-1 text-micro" style={{ color: `${INK}a0` }}>
              {pick(lang, "기사 사진이며 현장 사진으로 확인된 것은 아닙니다", "An article photo; not confirmed as an on-site photo")}
            </p>
          </div>

          <div className="mt-3">
            <Stamp on={seen} color={AMBER} delay={250}>
              {pick(lang, "유력", "LIKELY")}
            </Stamp>
          </div>

          {/* 기사 링크 카드 */}
          <div className="mt-3 flex flex-col gap-2">
            {[
              [pick(lang, "정유시설 폭발, 통신사 보도와 위성 열 감지 일치", "Refinery blast: wire report and satellite heat agree"), "wire-a.example"],
              [pick(lang, "현지 매체 “폭발 시각은 한 시간 늦다”", "Local outlet: “blast was an hour later”"), "local-b.example"],
            ].map(([title, domain]) => (
              <div key={domain} className="flex overflow-hidden rounded-sm border" style={{ borderColor: `${INK}25` }}>
                <div className="w-[84px] shrink-0" style={{ background: "linear-gradient(135deg,#c9c1a8,#a89f84)" }} aria-hidden />
                <div className="min-w-0 px-3 py-2">
                  <p className="m-0 text-micro font-semibold" style={{ color: `${INK}90` }}>{domain}</p>
                  <p className="m-0 mt-0.5 text-[13.5px] font-bold leading-snug">{title}</p>
                  <p className="m-0 mt-1 text-micro font-semibold" style={{ color: "#1f4e79" }}>{pick(lang, "원문 보기 ↗", "Read original ↗")}</p>
                </div>
              </div>
            ))}
          </div>

          {/* 한국 시사점 */}
          <div className="mt-4 rounded-sm px-4 py-3" style={{ background: "#f7f5ee" }}>
            <p className="m-0 text-micro font-bold tracking-[0.12em]" style={{ color: GREEN }}>
              {pick(lang, "한국에 미치는 영향 (예시)", "WHAT IT MEANS FOR KOREA (EXAMPLE)")}
            </p>
            <p className="m-0 mt-1 text-[14px] font-bold leading-snug">
              {pick(lang, "원유 수입 가격이 먼저 움직일 수 있다", "Crude import prices could move first")}
            </p>
            <p className="m-0 mt-1 text-caption leading-[1.7]" style={{ color: `${INK}d0` }}>
              {pick(
                lang,
                "한국은 원유의 상당 부분을 중동에서 들여오기 때문에, 시설 피해가 길어지면 정유·화학 업계 원가부터 영향을 받습니다. 사상자 수는 출처마다 달라 확정하지 않았습니다.",
                "Korea imports much of its crude from the Middle East, so lasting damage hits refining and chemical costs first. Casualty figures differ by source and are not settled.",
              )}
            </p>

            {/* 3층 근거 */}
            <div className="mt-3 rounded-sm border border-dashed px-3 py-2" style={{ borderColor: `${INK}60` }}>
              <p className="m-0 text-micro font-bold tracking-[0.12em]" style={{ color: `${INK}a0` }}>
                {pick(lang, "근거", "EVIDENCE")}
              </p>
              <ul className="m-0 mt-1 list-none p-0 text-caption leading-[1.9]">
                <li><b style={{ color: GREEN }}>✓</b> {pick(lang, "통신사 A — 같은 시설·시각", "Wire service A — same facility and time")}</li>
                <li><b style={{ color: AMBER }}>△</b> {pick(lang, "현지 매체 B — 시각이 한 시간 늦음", "Local outlet B — an hour later")}</li>
                <li><b style={{ color: GREEN }}>✓</b> {pick(lang, "위성 열 감지 — 해당 좌표 새 열원", "Satellite heat — new source at the coordinates")}</li>
              </ul>
            </div>
          </div>

          {/* 자료 없음 + 준비 중 */}
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t pt-3" style={{ borderColor: `${INK}25` }}>
            <Stamp on={seen} color="#5a5247" delay={550}>
              {pick(lang, "자료 없음", "NO DATA")}
            </Stamp>
            <span className="text-caption" style={{ color: `${INK}c0` }}>
              {pick(lang, "② 대만 인근 훈련 — 한쪽 발표뿐이라 맞는 쪽을 고르지 않았습니다", "② Drills near Taiwan — one side only, so no side is picked")}
            </span>
          </div>
          <div className="mt-3 rounded-sm border border-dashed px-3 py-2" style={{ borderColor: `${INK}70` }}>
            <p className="m-0 text-micro font-bold tracking-[0.12em]" style={{ color: GREEN }}>
              {pick(lang, "준비 중", "IN PREPARATION")}
            </p>
            <p className="m-0 mt-1 text-caption leading-snug" style={{ color: `${INK}d0` }}>
              {pick(lang, "이 메일의 발송 · 다음 분기점까지 남은 날 · 시나리오 갈래", "Sending this email · days to the next turning point · scenario branches")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
