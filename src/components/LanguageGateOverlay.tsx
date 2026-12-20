"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LanguagePickButtons } from "@/components/LanguagePickButtons";
import { brandName } from "@/lib/brand";
import { holdLandingSound } from "@/lib/landingSoundGate";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { zc } from "@/lib/uiStack";
import { useDialog } from "@/hooks/useDialog";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useMobileFeedViewport } from "@/hooks/useMobileFeedViewport";

type LanguageGateOverlayProps = {
  lang: LabelLanguage;
  onSelect: (lang: LabelLanguage) => void;
};

/** 랜딩 배경 — 15초 360° 지구본 루프. 오디오는 루프 이음새를 크로스페이드해 맞췄다. */
export const LANDING_GLOBE_VIDEO_SRC = "/media/landing-globe-360.mp4";
export const LANDING_GLOBE_POSTER_SRC = "/media/landing-globe-poster.jpg";
/** 영상 소리를 켰을 때의 기본 음량 — 배경음으로만 들리는 수준 */
export const LANDING_VIDEO_VOLUME = 0.4;

/** 섹션 1 — 물리 신호가 먼저 움직이는 네 갈래 (제품 레이어에 있는 소스만) */
const PHYSICAL_SIGNALS = [
  { ko: "위성 열점", detail: "FIRMS", en: "Satellite hotspots" },
  { ko: "GPS 재밍", detail: "GPS JAM", en: "GPS jamming" },
  { ko: "해상 항로", detail: "UKMTO · AIS", en: "Maritime routes" },
  { ko: "전력 · BGP 이상", detail: "GRID · BGP", en: "Power & BGP anomalies" },
] as const;

/** 섹션 1 — 물리 → 시장 시차 루프의 네 단계 */
const LEAD_LOOP_STEPS = [
  { n: "01", ko: "물리 신호 포착", en: "Physical signal detected" },
  { n: "02", ko: "평시 대비 배수(×N.N) 계산", en: "Baseline multiple (×N.N) computed" },
  { n: "03", ko: "후속 속보 교차 알람", en: "Cross-checked alert when headlines follow" },
  { n: "04", ko: "공개 적중 기록", en: "Public hit record" },
] as const;

/** 섹션 2 — 신뢰 장치 셋 */
const TRUST_ITEMS = [
  {
    n: "01",
    head: "미확인 원칙",
    en: "Unconfirmed stays unconfirmed",
    body: "확인되지 않은 것은 '자료 없음 / 미확인'으로 남깁니다. 빈칸을 추측으로 채우지 않습니다.",
  },
  {
    n: "02",
    head: "1차 원문 대조",
    en: "Primary record",
    body: "정부·국제기구 1차 원문과 대조하고, 원문으로 바로 가는 링크를 붙입니다.",
  },
  {
    n: "03",
    head: "6단 각주 심층보고서",
    en: "Six-stage cited deep reports",
    body: "논문처럼 근거·한계·출처를 각주로 답니다. 본문에 없는 주장은 싣지 않습니다.",
  },
] as const;

/**
 * 등불·메인 UI 직전 — 언어를 한 번도 확정하지 않은 방문자를 막는다.
 * caution을 스킵한 재방문·개발 기본 ko에도 적용.
 *
 * 2026-12-20 — PC·태블릿(768px 이상) 첫 화면은 피그마 시안의 풀스크린 360° 지구본 히어로다.
 * 중앙 카드·스파크라인 같은 것은 얹지 않고 지구본이 화면을 온전히 채운다. 그 위에 얇은
 * 터미널 상·하단 바(로고, ● TERMINAL READY, 영상 소리 토글, 한/영 입장 버튼, 스크롤 힌트)만
 * 얹는다. 분위기는 모노스페이스·tabular-nums·1px 보더·앰버/에메랄드 틱 컬러로만 낸다.
 * 아래 3개 섹션은 스크롤할 때에만 보인다.
 * 768px 미만 모바일은 기존 한/영 선택 창을 그대로 둔다.
 * 랜딩이 떠 있는 동안 본 지구본의 속보·전술 사운드는 `holdLandingSound()`로 잠근다.
 * 배경 영상의 자체 오디오는 처음엔 무음(자동재생 정책)이고, `영상 소리` 단추로만 켠다.
 */
export function LanguageGateOverlay({ lang, onSelect }: LanguageGateOverlayProps) {
  /** 언어 선택 게이트 — 고르지 않고 빠져나갈 수 없다 (P1-7) */
  const dialogRef = useDialog<HTMLDivElement>({ open: true, closeOnEscape: false });
  const isCompactViewport = useMobileFeedViewport();
  const reducedMotion = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoSoundOn, setVideoSoundOn] = useState(false);

  // 랜딩이 떠 있는 동안 본 지구본 소리(배경음·속보 모스·전술 비프·경보)를 막는다
  useEffect(() => holdLandingSound(), []);

  const toggleVideoSound = useCallback(() => {
    setVideoSoundOn((on) => !on);
  }, []);

  // 단추 상태를 실제 영상 요소에 반영한다 — 껐다 켜도 기본 음량은 0.4로 돌아온다
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = LANDING_VIDEO_VOLUME;
    video.muted = !videoSoundOn;
    if (videoSoundOn) {
      void video.play().catch(() => {
        // 브라우저가 재생을 막으면 무음 상태로 되돌린다
        video.muted = true;
        setVideoSoundOn(false);
      });
    }
  }, [videoSoundOn]);

  if (isCompactViewport) {
    // 768px 미만 모바일 — 기존 흐름 그대로
    return (
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`fixed inset-0 ${zc("gate")} flex items-center justify-center overflow-y-auto bg-[#02040a]/96 p-4 outline-none`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lang-gate-title"
        data-language-gate="compact"
      >
        <div className="my-auto w-full max-w-md rounded-2xl border border-amber-400/25 bg-[#0a1428]/95 p-6 shadow-2xl sm:p-8">
          <p className="text-center text-meta font-medium tracking-[0.28em] text-amber-200/65">
            {brandName(lang)}
          </p>
          <h1
            id="lang-gate-title"
            className="mt-3 text-center text-xl font-semibold text-slate-50 sm:text-2xl"
          >
            Language
          </h1>
          <p className="mt-1.5 text-center text-sm text-slate-400">
            언어를 고르면 전 세계 지도로 들어갑니다
          </p>
          <p className="mt-0.5 text-center text-caption text-slate-500">
            Choose a language to enter the global map
          </p>
          <div className="mt-6">
            <LanguagePickButtons lang={lang} onChange={onSelect} size="hero" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className={`fixed inset-0 ${zc("gate")} overflow-y-auto overflow-x-hidden bg-[#02040a] outline-none`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lang-gate-title"
      data-language-gate="hero"
    >
      {/* ── 히어로 (100vh) — 지구본이 화면을 온전히 채운다 ─────────── */}
      <section
        className="relative flex min-h-screen flex-col overflow-hidden"
        aria-label="VerdictGlobe 360° landing hero"
        data-landing-hero
      >
        <div className="pointer-events-none absolute inset-0">
          {reducedMotion ? (
            // 모션 줄이기 — 영상 대신 정지 포스터
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={LANDING_GLOBE_POSTER_SRC}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              data-landing-globe-poster
            />
          ) : (
            <video
              ref={videoRef}
              className="absolute inset-0 h-full w-full object-cover"
              src={LANDING_GLOBE_VIDEO_SRC}
              poster={LANDING_GLOBE_POSTER_SRC}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden="true"
              data-landing-globe-video
            />
          )}
          {/* 상·하단 바 글자가 읽히게 가장자리만 살짝 어둡게 — 가운데 지구본은 그대로 */}
          <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#02040a]/80 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#02040a]/85 via-[#02040a]/35 to-transparent" />
        </div>

        {/* 상단 터미널 바 — 로고 · 터미널 상태 */}
        <header className="relative z-10 flex items-center justify-between gap-3 border-b border-white/10 bg-[#02040a]/40 px-4 py-2.5 backdrop-blur-sm sm:px-7">
          <div className="flex min-w-0 items-center gap-2.5">
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 shrink-0 text-sky-300"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M3 12h18M12 3c2.8 2.6 4.2 5.6 4.2 9s-1.4 6.4-4.2 9c-2.8-2.6-4.2-5.6-4.2-9S9.2 5.6 12 3Z" />
            </svg>
            <h1
              id="lang-gate-title"
              className="truncate text-[15px] font-semibold tracking-tight text-white"
            >
              {brandName(lang)}
            </h1>
            <span className="hidden h-3 w-px bg-white/15 sm:inline-block" aria-hidden="true" />
            <span className="hidden truncate font-mono text-micro uppercase tracking-[0.2em] text-slate-400 sm:inline">
              GEOPOLITICAL INTELLIGENCE
            </span>
          </div>
          <p className="flex shrink-0 items-center gap-2 whitespace-nowrap font-mono text-micro uppercase tracking-[0.16em] text-slate-300">
            <span className="inline-flex items-center gap-1.5 text-emerald-300">
              <span className="inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              TERMINAL READY
            </span>
            <span className="text-slate-600" aria-hidden="true">|</span>
            <span className="tabular-nums text-amber-300/90">ACCESS / 01</span>
          </p>
        </header>

        {/* 지구본을 가리지 않는 빈 무대 — 중앙에는 아무것도 얹지 않는다 */}
        <div className="relative z-10 flex-1" aria-hidden="true" />

        {/* 스크롤 유도 + 하단 터미널 바 — 입장 버튼 · 영상 소리 토글 */}
        <div className="relative z-10">
          <p className="pb-3 text-center font-mono text-meta tracking-wide text-slate-200/85">
            ↓ 아래에서 작동 구조 보기
          </p>
          <div className="flex flex-col gap-2.5 border-t border-white/10 bg-[#02040a]/55 px-4 py-3 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <span className="hidden font-mono text-micro uppercase tracking-[0.16em] text-slate-500 lg:inline">
              VG / 01 · GEOPOLITICAL LEAD TERMINAL
            </span>
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-end">
              <button
                type="button"
                onClick={() => onSelect("ko")}
                className="inline-flex items-center gap-2 border border-sky-300/70 bg-sky-300/15 px-4 py-2 text-meta font-semibold text-sky-50 transition hover:border-sky-200 hover:bg-sky-300/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-200 motion-reduce:transition-none"
                data-language-cta="ko"
              >
                <span className="font-mono text-micro font-bold tracking-[0.14em] text-sky-300">KO</span>
                한국어로 들어가기
                <span aria-hidden="true" className="font-mono">→</span>
              </button>
              <button
                type="button"
                onClick={() => onSelect("en")}
                className="inline-flex items-center gap-2 border border-white/20 bg-white/5 px-4 py-2 font-en text-meta font-semibold text-slate-100 transition hover:border-white/40 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
                data-language-cta="en"
              >
                <span className="font-mono text-micro font-bold tracking-[0.14em] text-slate-400">EN</span>
                Enter in English
                <span aria-hidden="true" className="font-mono">→</span>
              </button>
              {/* 영상 소리 토글 — 처음엔 무음 재생, 한 번 누르면 영상 오디오만 켜진다 */}
              {!reducedMotion ? (
                <button
                  type="button"
                  onClick={toggleVideoSound}
                  aria-pressed={videoSoundOn}
                  aria-label={videoSoundOn ? "영상 소리 끄기" : "영상 소리 켜기"}
                  className="inline-flex items-center gap-1.5 border border-white/15 bg-black/45 px-2.5 py-2 text-meta text-slate-300 transition hover:border-emerald-300/60 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 motion-reduce:transition-none"
                  data-landing-video-sound-toggle
                  data-video-sound-state={videoSoundOn ? "on" : "muted"}
                >
                  <SpeakerIcon muted={!videoSoundOn} />
                  영상 소리
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* ── 스크롤 랜딩 1 · 왜 다른가 ─────────────────────────────── */}
      <section
        className="border-t border-white/10 bg-[#03070f] px-5 py-14 sm:px-8"
        aria-labelledby="landing-why-title"
        data-landing-section="lead-loop"
      >
        <div className="mx-auto max-w-5xl">
          <SectionHead
            code="SEC 01 // WHY DIFFERENT"
            tag="물리 → 시장 시차 루프"
            title="속보가 나오기 전에, 물리 신호가 먼저 움직입니다"
            titleId="landing-why-title"
          />
          <p className="mt-4 max-w-3xl text-[15px] leading-relaxed text-slate-300">
            위성 열점(FIRMS), GPS 재밍, 해상 항로(UKMTO · AIS), 전력 · BGP 이상은 뉴스 속보와
            예측시장 호가보다 먼저 포착될 때가 있습니다. VerdictGlobe는 그 물리 신호를 평시
            대비 배수(×N.N)로 계산하고, 뒤따르는 속보와 교차해 알람을 세운 뒤 공개 적중 기록으로
            남깁니다.
          </p>

          <ul className="mt-7 grid gap-px border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
            {PHYSICAL_SIGNALS.map((signal) => (
              <li key={signal.detail} className="bg-[#040a14] p-4">
                <p className="flex items-center gap-2 font-mono text-micro uppercase tracking-[0.16em] text-sky-300/85">
                  <span className="h-1 w-1 bg-sky-300" aria-hidden="true" />
                  {signal.detail}
                </p>
                <p className="mt-2 text-body font-semibold text-white">{signal.ko}</p>
                <p className="mt-0.5 font-en text-meta text-slate-400">{signal.en}</p>
              </li>
            ))}
          </ul>

          <ol className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {LEAD_LOOP_STEPS.map((step, index) => (
              <li key={step.n} className="relative border border-white/10 bg-[#050d1a] p-4">
                <p className="font-mono text-micro tabular-nums tracking-[0.16em] text-amber-300/85">
                  [{step.n}]
                </p>
                <p className="mt-2 text-body font-medium text-slate-100">{step.ko}</p>
                <p className="mt-0.5 font-en text-meta text-slate-400">{step.en}</p>
                {index < LEAD_LOOP_STEPS.length - 1 ? (
                  <span
                    className="absolute -right-1.5 top-1/2 hidden -translate-y-1/2 font-mono text-slate-500 lg:block"
                    aria-hidden="true"
                  >
                    ▸
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
          <p className="mt-3 font-mono text-micro tracking-wide text-slate-500">
            ×N.N = 평시 대비 배수 계산식 표기. 실제 수치는 각 신호의 실측 기준선으로 계산합니다.
          </p>
        </div>
      </section>

      {/* ── 스크롤 랜딩 2 · 신뢰 장치 ─────────────────────────────── */}
      <section
        className="border-t border-white/10 bg-[#03070f] px-5 py-14 sm:px-8"
        aria-labelledby="landing-trust-title"
        data-landing-section="primary-record"
      >
        <div className="mx-auto max-w-5xl">
          <SectionHead
            code="SEC 02 // PRIMARY RECORD"
            tag="미확인 원칙"
            title="확인되지 않은 것은 확인됐다고 쓰지 않습니다"
            titleId="landing-trust-title"
          />
          <p className="mt-4 max-w-3xl text-[15px] leading-relaxed text-slate-300">
            확인되지 않은 것은 &lsquo;자료 없음 / 미확인&rsquo;으로 남깁니다. 정부 · 국제기구 1차
            원문과 6단 각주 심층보고서로 대조하고, 근거가 없는 주장은 화면에 싣지 않습니다.
          </p>

          <ul className="mt-7 grid gap-px border border-white/10 bg-white/10 md:grid-cols-3">
            {TRUST_ITEMS.map((item) => (
              <li key={item.head} className="bg-[#040a14] p-5">
                <p className="font-mono text-micro uppercase tracking-[0.16em] text-slate-400">
                  <span className="tabular-nums text-emerald-300/85">[{item.n}]</span> {item.en}
                </p>
                <h3 className="mt-2 text-base font-semibold text-white">{item.head}</h3>
                <p className="mt-2 text-meta leading-relaxed text-slate-300">{item.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── 스크롤 랜딩 3 · 입장 CTA ──────────────────────────────── */}
      <section
        className="border-t border-white/10 bg-[#02040a] px-5 py-14 sm:px-8"
        aria-labelledby="landing-enter-title"
        data-landing-section="enter-cta"
      >
        <div className="mx-auto max-w-3xl">
          <div className="relative border border-white/15 bg-[#040a14]/80 p-6 text-center sm:p-9">
            <span className="pointer-events-none absolute -left-px -top-px h-3 w-3 border-l border-t border-sky-300/80" aria-hidden="true" />
            <span className="pointer-events-none absolute -right-px -top-px h-3 w-3 border-r border-t border-sky-300/80" aria-hidden="true" />
            <span className="pointer-events-none absolute -bottom-px -left-px h-3 w-3 border-b border-l border-amber-300/70" aria-hidden="true" />
            <span className="pointer-events-none absolute -bottom-px -right-px h-3 w-3 border-b border-r border-amber-300/70" aria-hidden="true" />

            <p className="font-mono text-micro uppercase tracking-[0.18em] text-sky-300/85">
              SEC 03 // ENTER TERMINAL
            </p>
            <h2
              id="landing-enter-title"
              className="mt-3 text-balance text-2xl font-semibold leading-tight tracking-[-0.02em] text-white sm:text-3xl"
            >
              지금 열린 선행신호부터 보기
            </h2>
            <p className="mt-3 text-meta leading-relaxed text-slate-400">
              언어를 고르면 이 랜딩이 닫히고 배경 영상도 내려갑니다. 본 지도 성능에는 영향을 주지
              않습니다.
            </p>
            <div className="mt-7 grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onSelect("ko")}
                className="inline-flex items-center justify-center gap-2 border border-sky-300 bg-sky-300 px-5 py-3.5 text-base font-semibold text-[#04101f] transition hover:bg-sky-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-100 motion-reduce:transition-none"
                data-language-cta="ko-bottom"
              >
                한국어로 터미널 열기 <span aria-hidden="true" className="font-mono">→</span>
              </button>
              <button
                type="button"
                onClick={() => onSelect("en")}
                className="inline-flex items-center justify-center gap-2 border border-white/20 bg-[#0a1627]/85 px-5 py-3.5 font-en text-base font-semibold text-white transition hover:border-sky-300/60 hover:bg-[#10243d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 motion-reduce:transition-none"
                data-language-cta="en-bottom"
              >
                Open Terminal in English <span aria-hidden="true" className="font-mono">→</span>
              </button>
            </div>
            <p className="mt-8 font-mono text-micro uppercase tracking-[0.18em] text-slate-500">
              VG / 01 · GEOPOLITICAL LEAD TERMINAL · LANGUAGE MODE KO / EN
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

/** 영상 소리 토글 그림 — 이모지 대신 선 아이콘 (저장소 규칙: 컴포넌트에 이모지 금지) */
function SpeakerIcon({ muted, className = "h-4 w-4" }: { muted: boolean; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      {muted ? (
        <path d="M16 9.5l5 5M21 9.5l-5 5" />
      ) : (
        <>
          <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
          <path d="M18 6.5a7.8 7.8 0 0 1 0 11" />
        </>
      )}
    </svg>
  );
}

function SectionHead({
  code,
  tag,
  title,
  titleId,
}: {
  code: string;
  tag: string;
  title: string;
  titleId: string;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2 font-mono text-micro uppercase tracking-[0.16em] text-slate-500">
        <span className="text-sky-300/85">{code}</span>
        <span className="text-amber-200/80">{tag}</span>
      </div>
      <h2
        id={titleId}
        className="mt-4 max-w-3xl text-balance text-2xl font-semibold leading-tight tracking-[-0.02em] text-white sm:text-3xl"
      >
        {title}
      </h2>
    </div>
  );
}
