"use client";

import { useEffect, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { ExitLinks } from "@/components/nav/ExitLinks";
import { Icon, type IconName } from "@/components/landing/LandingIcons";
import { LandingClaimTable } from "@/components/landing/LandingCasePreview";
import { LandingLanguageNav } from "@/components/landing/LandingLanguageNav";
import { LandingModesPreview } from "@/components/landing/LandingModesPreview";
import { LandingLiveCaseCard } from "@/components/landing/LandingLiveCaseCard";
import { LandingSignup } from "@/components/landing/LandingSignup";
import { landingCopy, VERDICT_CHIP, type LandingChokepoint } from "@/components/landing/landingCopy";
import { LandingOpenLink } from "@/components/landing/LandingOpenLink";
import type { LandingFlyTarget } from "@/lib/landingFly";
import { useLandingLanguage } from "@/lib/landingLanguage";
import { BRAND_NAME } from "@/lib/brand";
import { SURVEY_URL } from "@/lib/survey";

/**
 * 랜딩 — 2026-12-15 Base44 시안(`shaggy-geopol-market-pulse.base44.app`)의 관제판 짜임 위에
 * 2026-12-28 A안(`인프라, 분쟁, 시장. 한 화면에.`) 히어로를 얹었다.
 *
 * 검정 바탕 위 격자, 모노 라벨, 형광 초록 한 점. 히어로 오른쪽은 사건 파일 예시 카드 대신
 * 「터미널 · 3모드」 카드(`LandingModesPreview`)가 서고, 바로 아래 `#modes` 절에서
 * `1 인프라` · `2 분쟁` · `3 시장`을 한 장씩 풀어 보여 준다.
 * 숫자는 코드에서 확인한 값만 쓴다(공식 LIVE 21곳, S&P 500 503종목, 선물 19·옵션 6·중국 9타일,
 * 길목 8곳, 근거 축 5개, 판정 4칸, 07:00 브리핑과 07:30 심층) — `landingCopy.test.ts`가 검사한다.
 *
 * 지구본으로 들어가는 버튼, 언어 전환, 설문조사 링크, 한국 시사점 출구, 메일 신청 폼은
 * 전과 같은 부품을 그대로 쓴다. 그래서 첫 화면 막(LandingCurtain)이 버튼만 갈아 끼우면 된다.
 *
 * 화면 차례: 첫 화면 → 3모드 → 빈틈 → 판정 기준 → 제공 범위 → 사건 파일 → 기사 확인 → 길목 → 브리핑 → 묻는 말.
 */

export type EnterPlace = "nav" | "hero" | "footer";

/**
 * 길목 점·칩을 눌렀을 때.
 * 소개 막 위에서는 막을 걷으며 그 좌표로 날아가고(`onFlyPoint`),
 * 독립 랜딩(`/landing`)에서는 그 길목의 장면 주소로 건너뛴다.
 */
export type FlyPointHandler = (target: LandingFlyTarget, event: React.MouseEvent<HTMLElement>) => void;

const WRAP = "mx-auto max-w-[1240px] px-5 sm:px-8";

/** 모노 라벨의 자간 — 한글은 자간을 덜 벌려야 읽힌다 */
function labelTrack(lang: "ko" | "en", wide = false) {
  if (lang === "ko") return "tracking-[0.08em]";
  return wide ? "tracking-[0.22em]" : "tracking-[0.16em]";
}

const ENTER_CLASS: Record<EnterPlace, string> = {
  nav: "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border border-cv-neon/50 bg-cv-neon/10 px-3 py-2 font-mono text-meta uppercase tracking-[0.12em] text-cv-neon no-underline transition-colors hover:bg-cv-neon/20 motion-reduce:transition-none",
  hero: "group inline-flex items-center justify-center gap-2 bg-cv-neon px-5 py-3 font-mono text-meta font-semibold uppercase tracking-[0.12em] text-cv-void no-underline transition-all hover:bg-cv-neon/90 hover:shadow-[0_0_32px_-8px_rgb(var(--cv-neon)/0.65)] motion-reduce:transition-none",
  footer:
    "group inline-flex items-center justify-center gap-2 bg-cv-neon px-5 py-3 font-mono text-meta font-semibold uppercase tracking-[0.12em] text-cv-void no-underline transition-all hover:bg-cv-neon/90 hover:shadow-[0_0_32px_-8px_rgb(var(--cv-neon)/0.65)] motion-reduce:transition-none",
};

function defaultEnter(place: EnterPlace, label?: string) {
  return <LandingOpenLink className={ENTER_CLASS[place]} label={label} />;
}

/** 길목 점·칩 하나 — 막 위면 그 자리로 날아가고, 랜딩이면 장면 링크로 건너뛴다 */
function ChokePointAction({
  point,
  aria,
  className,
  style,
  onFly,
  children,
}: {
  point: LandingChokepoint;
  aria: string;
  className: string;
  style?: CSSProperties;
  onFly?: FlyPointHandler;
  children?: ReactNode;
}) {
  if (onFly) {
    return (
      <button
        type="button"
        title={aria}
        aria-label={aria}
        style={style}
        className={`${className} cursor-pointer appearance-none border-0 bg-transparent p-0 font-[inherit] text-[inherit]`}
        onClick={(event) =>
          onFly({ lat: point.lat, lng: point.lng, altitude: point.altitude, label: point.name }, event)
        }
      >
        {children}
      </button>
    );
  }
  return (
    <Link href={point.href} title={aria} aria-label={aria} style={style} className={className}>
      {children}
    </Link>
  );
}

/** 절 제목 앞의 짧은 초록 줄과 모노 라벨 */
function Eyebrow({ children, lang }: { children: ReactNode; lang: "ko" | "en" }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="h-px w-6 bg-cv-neon/60" aria-hidden="true" />
      <span className={`font-mono text-micro uppercase ${labelTrack(lang, true)} text-cv-neon/80`}>{children}</span>
    </div>
  );
}

/** 절마다 같은 리듬 — 라벨, 제목, 한 문단 */
function SectionHead({
  eyebrow,
  title,
  body,
  lang,
}: {
  eyebrow: string;
  title: string;
  body?: string;
  lang: "ko" | "en";
}) {
  return (
    <div className="max-w-2xl">
      <Eyebrow lang={lang}>{eyebrow}</Eyebrow>
      <h2 className="mt-4 text-balance text-2xl font-semibold leading-[1.15] tracking-[-0.02em] text-cv-text sm:text-[2.15rem]">
        {title}
      </h2>
      {body ? (
        <p className="mt-3.5 text-[15px] leading-relaxed text-cv-text/55">{body}</p>
      ) : null}
    </div>
  );
}

/** 화면 배경 격자 — 56px 칸. 위쪽으로 갈수록 옅어진다 */
const GRID_STYLE: CSSProperties = {
  backgroundImage:
    "linear-gradient(90deg, rgba(42,45,50,0.55) 1px, transparent 1px), linear-gradient(rgba(42,45,50,0.55) 1px, transparent 1px)",
  backgroundSize: "56px 56px",
};

const MASK_TOP: CSSProperties = {
  maskImage: "radial-gradient(ellipse 90% 70% at 50% 0%, black, transparent 75%)",
  WebkitMaskImage: "radial-gradient(ellipse 90% 70% at 50% 0%, black, transparent 75%)",
};

/** 길목 여덟 — 위치는 장식이다. 이름만 맞춰 둔다. `side`는 이름표가 점의 왼쪽·오른쪽 중 어디로 붙는지 */
const GLOBE_MARKERS: Array<{
  x: number;
  y: number;
  slug: string;
  label: string;
  tone: "warn" | "radar" | "signal";
  side: "left" | "right";
}> = [
  { x: 120, y: 74, slug: "danish-straits", label: "DANISH", tone: "radar", side: "right" },
  { x: 84, y: 86, slug: "turkish-straits", label: "TURKISH", tone: "signal", side: "left" },
  { x: 92, y: 106, slug: "suez-canal", label: "SUEZ", tone: "warn", side: "left" },
  { x: 122, y: 96, slug: "strait-of-hormuz", label: "HORMUZ", tone: "warn", side: "right" },
  { x: 106, y: 128, slug: "bab-el-mandeb", label: "BAB-EL", tone: "warn", side: "right" },
  { x: 186, y: 78, slug: "taiwan-strait", label: "TAIWAN", tone: "radar", side: "right" },
  { x: 196, y: 124, slug: "strait-of-malacca", label: "MALACCA", tone: "radar", side: "right" },
  { x: 174, y: 152, slug: "panama-canal", label: "PANAMA", tone: "radar", side: "right" },
];

const MARKER_COLOR = {
  warn: "rgb(var(--cv-warn))",
  radar: "rgb(var(--cv-neon))",
  signal: "rgb(var(--cv-text))",
} as const;

/** 「길목」 절의 지구본 — 시안의 SVG(정사영·경위선)를 그대로 옮기고 표시만 여덟 개로 늘렸다 */
function TheaterGlobe({
  foot,
  points,
  ariaFor,
  onFly,
}: {
  foot: [string, string];
  points: LandingChokepoint[];
  /** 길목 단추의 읽어 주기 이름 */
  ariaFor: (name: string) => string;
  onFly?: FlyPointHandler;
}) {
  const bySlug = new Map(points.map((point) => [point.slug, point]));
  return (
    <div className="relative border border-cv-hairline bg-[#0A0C0E] p-4 sm:p-6">
      <div className="relative mx-auto w-full max-w-[420px]">
        <svg viewBox="0 0 280 280" className="h-auto w-full" aria-hidden="true">
          <defs>
            <radialGradient id="landing-globe-body" cx="38%" cy="32%" r="75%">
              <stop offset="0%" stopColor="#101418" />
              <stop offset="70%" stopColor="#0A0C0E" />
              <stop offset="100%" stopColor="#060708" />
            </radialGradient>
            <clipPath id="landing-globe-clip">
              <circle cx="140" cy="140" r="104" />
            </clipPath>
          </defs>
          <circle cx="140" cy="140" r="104" fill="url(#landing-globe-body)" />
          <circle cx="140" cy="140" r="104" fill="none" stroke="#2A2D32" strokeWidth="0.75" />
          <g clipPath="url(#landing-globe-clip)" stroke="#2A2D32" strokeWidth="0.5" fill="none">
            {[24.96, 46.8, 67.6, 85.28, 104, 85.28, 67.6, 46.8, 24.96].map((rx, i) => (
              <ellipse key={`m${i}`} cx="140" cy="140" rx={rx} ry="104" />
            ))}
            {[
              [84, 87.64, 14.02],
              [106, 98.29, 15.73],
              [128, 103.31, 16.53],
              [152, 103.31, 16.53],
              [174, 98.29, 15.73],
              [196, 87.64, 14.02],
            ].map(([cy, rx, ry], i) => (
              <ellipse key={`p${i}`} cx="140" cy={cy} rx={rx} ry={ry} opacity="0.9" />
            ))}
          </g>
          <g clipPath="url(#landing-globe-clip)">
            <path d="M118 96 Q150 60 186 78" fill="none" stroke="rgb(var(--cv-neon))" strokeWidth="0.9" opacity="0.5" strokeDasharray="3 3" />
            <path d="M118 96 Q132 128 150 150" fill="none" stroke="rgb(var(--cv-warn))" strokeWidth="0.9" opacity="0.45" strokeDasharray="3 3" />
            <path d="M186 78 Q205 96 196 122" fill="none" stroke="rgb(var(--cv-neon))" strokeWidth="0.9" opacity="0.35" strokeDasharray="3 3" />
          </g>
          {GLOBE_MARKERS.map((m) => (
            <g key={m.slug}>
              <circle cx={m.x} cy={m.y} r="6" fill={MARKER_COLOR[m.tone]} opacity="0.09" />
              <circle cx={m.x} cy={m.y} r="2" fill={MARKER_COLOR[m.tone]} />
              <text
                x={m.side === "left" ? m.x - 7 : m.x + 7}
                y={m.y + 2.5}
                textAnchor={m.side === "left" ? "end" : "start"}
                fill="#F2F4F7"
                fillOpacity="0.42"
                fontSize="5.5"
                fontFamily="var(--font-jetbrains-mono), monospace"
                letterSpacing="0.9"
              >
                {m.label}
              </text>
            </g>
          ))}
          <circle cx="140" cy="140" r="120" fill="none" stroke="rgb(var(--cv-neon))" strokeOpacity="0.12" strokeWidth="0.6" strokeDasharray="1 5" />
        </svg>
        {/* 점 위에 앉는 진짜 단추 — SVG는 그림이고, 누르는 것은 이 동그라미다 (키보드·읽어 주기 포함) */}
        <div className="absolute inset-0">
          {GLOBE_MARKERS.map((m) => {
            const point = bySlug.get(m.slug);
            if (!point) return null;
            return (
              <ChokePointAction
                key={m.slug}
                point={point}
                aria={ariaFor(point.name)}
                onFly={onFly}
                style={{ left: `${(m.x / 280) * 100}%`, top: `${(m.y / 280) * 100}%` }}
                className="absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-transparent text-transparent transition-colors hover:border-cv-neon/70 hover:bg-cv-neon/10 focus-visible:border-cv-neon focus-visible:outline-none motion-reduce:transition-none"
              >
                <span className="sr-only">{point.label}</span>
              </ChokePointAction>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-cv-hairline/60 pt-3 font-mono text-micro uppercase tracking-[0.14em] text-cv-text/55">
        <span>{foot[0]}</span>
        <span className="text-cv-neon/70">{foot[1]}</span>
      </div>
    </div>
  );
}

export function LandingContent({
  renderEnter = defaultEnter,
  renderCaseOpen,
  onFlyPoint,
}: {
  /** 두 번째 인자는 그 자리 버튼에 쓸 이름 — hero는 「지금 터미널 열기 (무료)」, nav·footer는 「지구본 열기」 */
  renderEnter?: (place: EnterPlace, label?: string) => ReactNode;
  /**
   * 「오늘 확인된 사건」의 첫 버튼. 첫 화면 막(커튼)에서는 같은 자리에서 막을 걷어야 하므로
   * 부모가 버튼을 갈아 끼운다. 없으면 지구본 링크.
   * 세 번째 인자는 그 사건의 좌표다 — 막 위에서 누르면 이 자리로 날아가야 한다.
   */
  renderCaseOpen?: (className: string, children: ReactNode, target: LandingFlyTarget | null) => ReactNode;
  /**
   * 길목 점·칩을 눌렀을 때. 막이 이 함수를 건네면 그 좌표로 날아가며 막을 걷고,
   * 없으면(독립 랜딩 `/landing`) 길목 장면 링크로 건너뛴다.
   */
  onFlyPoint?: FlyPointHandler;
}) {
  const lang = useLandingLanguage();
  const copy = landingCopy(lang);
  const mono = "font-mono";

  useEffect(() => {
    document.title = copy.pageTitle;
  }, [copy.pageTitle]);

  return (
    <div
      className="min-h-[100dvh] w-full bg-cv-void font-en text-cv-text antialiased"
      style={{ wordBreak: lang === "en" ? "normal" : "keep-all" }}
    >
      {/* NAV */}
      <header className="sticky top-0 z-40 border-b border-cv-hairline/80 bg-cv-void/85">
        <div className={`${WRAP} flex h-14 items-center gap-4`}>
          <a href="#top" className="group flex shrink-0 items-center gap-2.5 text-cv-text no-underline">
            <span className="relative flex h-6 w-6 items-center justify-center border border-cv-neon/40">
              <span className="h-1.5 w-1.5 rounded-full bg-cv-neon shadow-[0_0_10px_2px_rgb(var(--cv-neon)/0.55)]" />
              <span className="absolute inset-0 border border-cv-neon/10" aria-hidden="true" />
            </span>
            <span className={`hidden sm:inline ${mono} text-meta font-semibold tracking-[0.08em] text-cv-text`}>
              {BRAND_NAME[lang]}
            </span>
            <span className="sr-only sm:hidden">{BRAND_NAME[lang]}</span>
          </a>

          <nav aria-label={copy.navAria} className="ml-3 hidden items-center gap-0.5 lg:flex">
            {copy.nav.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className={`whitespace-nowrap rounded-sm px-2.5 py-1.5 ${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55 no-underline transition-colors hover:text-cv-text motion-reduce:transition-none`}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-2.5">
            <span
              className={`hidden shrink-0 items-center gap-1.5 whitespace-nowrap ${mono} text-micro uppercase ${labelTrack(lang)} text-cv-neon/70 xl:flex`}
            >
              <Icon name="radio" className="h-3 w-3" width={2} />
              {copy.navPublicBeta}
            </span>
            {/* 구글 폼은 새 탭에서 연다 */}
            <a
              href={SURVEY_URL}
              target="_blank"
              rel="noopener noreferrer"
              title={copy.navSurveyHint}
              className={`hidden shrink-0 whitespace-nowrap sm:inline ${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55 no-underline transition-colors hover:text-cv-text motion-reduce:transition-none`}
            >
              {copy.navSurvey}
              <span className="sr-only"> ({copy.navSurveyHint})</span>
            </a>
            {/* 375px 폭에서는 이 출구까지 넣으면 머리줄이 401px로 늘어나 가로로 밀린다. 640px부터 보인다 */}
            <span className="hidden sm:contents">
              <ExitLinks
                screen="landing"
                lang={lang}
                linkClassName={`whitespace-nowrap ${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55 no-underline transition-colors hover:text-cv-text motion-reduce:transition-none`}
              />
            </span>
            <LandingLanguageNav />
            {renderEnter("nav")}
          </div>
        </div>
      </header>

      <main>
        {/* HERO */}
        <section id="top" className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0 opacity-[0.35]" style={{ ...GRID_STYLE, ...MASK_TOP }} aria-hidden="true" />
          <div className="pointer-events-none absolute -left-40 top-0 h-[420px] w-[420px] rounded-full bg-cv-neon/[0.06] blur-[120px]" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-32 top-40 h-[380px] w-[380px] rounded-full bg-cv-warn/[0.05] blur-[120px]" aria-hidden="true" />

          <div
            className={`relative ${WRAP} grid items-center gap-12 pb-16 pt-14 sm:pb-24 sm:pt-20 lg:grid-cols-[1.02fr_0.98fr] lg:gap-14`}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span
                  className={`inline-flex items-center gap-2 border border-cv-hairline bg-white/[0.02] px-2.5 py-1 ${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55`}
                >
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cv-neon opacity-60 motion-reduce:animate-none" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-cv-neon" />
                  </span>
                  {copy.hero.badgeBeta}
                </span>
                <span className={`${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55`}>
                  {copy.hero.badgeLang}
                </span>
              </div>

              <h1 className="mt-6 text-balance text-[2.1rem] font-semibold leading-[1.05] tracking-[-0.03em] text-cv-text sm:text-5xl lg:text-[3.25rem]">
                <span className="block">{copy.hero.titleLead}</span>
                <span className="block whitespace-nowrap text-cv-neon">
                  {copy.hero.titleAccent}
                  {copy.hero.titleTrail}
                </span>
              </h1>
              <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-cv-text/60 sm:text-base">
                {copy.hero.body}
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                {renderEnter("hero", copy.hero.ctaOpen)}
                <a
                  href="#modes"
                  className={`group inline-flex items-center justify-center gap-2 border border-cv-hairline px-5 py-3 ${mono} text-meta uppercase tracking-[0.12em] text-cv-text/65 no-underline transition-colors hover:border-cv-text/25 hover:text-cv-text motion-reduce:transition-none`}
                >
                  {copy.hero.ctaModes}
                  <Icon name="arrowDown" className="h-3.5 w-3.5 transition-transform group-hover:translate-y-0.5 motion-reduce:transition-none" width={2} />
                </a>
              </div>

              <div
                className={`mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 ${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55`}
              >
                {copy.hero.meta.map((item, i) => (
                  <span key={item} className="flex items-center gap-5">
                    {i > 0 ? <span className="hidden h-3 w-px bg-cv-hairline sm:block" aria-hidden="true" /> : null}
                    {item}
                  </span>
                ))}
              </div>

              {/* 오늘 실제로 판정이 끝난 사건 한 줄 — 지구본 로딩을 기다리지 않고 읽는다 */}
              <LandingLiveCaseCard renderOpen={renderCaseOpen} />
            </div>

            <div className="min-w-0">
              <LandingModesPreview />
            </div>
          </div>
        </section>

        {/* MODES — 1 인프라 · 2 분쟁 · 3 시장 */}
        <section id="modes" className="scroll-mt-14 border-t border-cv-hairline/70 bg-[#08090B]">
          <div className={`${WRAP} py-14 sm:py-20`}>
            <SectionHead
              eyebrow={copy.modes.eyebrow}
              title={copy.modes.title}
              body={copy.modes.body}
              lang={lang}
            />
            <div className="mt-10 grid gap-4 lg:grid-cols-3">
              {copy.modes.items.map((mode) => (
                <article
                  key={mode.key}
                  id={mode.id}
                  className="scroll-mt-20 border border-cv-hairline bg-[#0B0D0F] p-5 sm:p-6"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`${mono} text-2xl font-semibold leading-none tabular-nums text-cv-neon`}>
                      {mode.key}
                    </span>
                    <span className={`${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55`}>
                      {mode.tag}
                    </span>
                  </div>
                  <h3 className="mt-4 text-xl font-semibold tracking-tight text-cv-text">{mode.label}</h3>
                  <p className="mt-2 text-caption leading-relaxed text-cv-text/55">{mode.body}</p>
                  <ul className="mt-4 flex flex-wrap gap-1.5 border-t border-cv-hairline/50 pt-4">
                    {mode.chips.map((chip) => (
                      <li key={chip} className="border border-cv-hairline px-2 py-0.5 text-micro text-cv-text/55">
                        {chip}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* GAP — 속보 하나에 판이 셋 */}
        <section id="gap" className="scroll-mt-14 border-t border-cv-hairline/70 bg-[#08090B]">
          <div className={`${WRAP} py-14 sm:py-20`}>
            <SectionHead eyebrow={copy.gap.eyebrow} title={copy.gap.title} body={copy.gap.body} lang={lang} />
            <div className="mt-10 grid gap-px border border-cv-hairline/70 bg-cv-hairline/70 sm:grid-cols-3">
              {copy.gap.cards.map((card) => (
                <div key={card.tag} className="bg-cv-void p-5 sm:p-6">
                  <span className={`${mono} text-micro uppercase ${labelTrack(lang)} text-cv-neon/80`}>{card.tag}</span>
                  <p className="mt-3 text-caption leading-relaxed text-cv-text/55">{card.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* VERIFICATION — 판정 기준 */}
        <section id="verification" className="scroll-mt-14 border-t border-cv-hairline/70">
          <div className={`${WRAP} py-14 sm:py-20`}>
            <SectionHead
              eyebrow={copy.grading.eyebrow}
              title={copy.grading.title}
              body={copy.grading.body}
              lang={lang}
            />

            <div className="mt-10 grid gap-4 lg:grid-cols-3">
              {/* 축 01 */}
              <div className="border border-cv-hairline bg-[#0B0D0F] p-5 sm:p-6">
                <span className={`${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55`}>
                  {copy.grading.axis1.kicker}
                </span>
                <h3 className="mt-3 text-lg font-medium tracking-tight text-cv-text">{copy.grading.axis1.title}</h3>
                <ul className="mt-4 space-y-3">
                  {copy.grading.axis1.steps.map((step) => (
                    <li key={step.n}>
                      <div className="flex items-baseline gap-2">
                        <span className={`${mono} text-micro text-cv-text/25`}>{step.n}</span>
                        <span className="text-meta text-cv-text/65">{step.label}</span>
                      </div>
                      <div className="mt-1.5 h-[2px] w-full bg-cv-hairline/50">
                        <div className={`h-full ${step.width} bg-cv-neon/60`} />
                      </div>
                    </li>
                  ))}
                </ul>
                <p className={`mt-4 border-t border-cv-hairline/50 pt-3 ${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55`}>
                  {copy.grading.axis1.foot}
                </p>
              </div>

              {/* 축 02 */}
              <div className="border border-cv-hairline bg-[#0B0D0F] p-5 sm:p-6">
                <span className={`${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55`}>
                  {copy.grading.axis2.kicker}
                </span>
                <h3 className="mt-3 text-lg font-medium tracking-tight text-cv-text">{copy.grading.axis2.title}</h3>
                <ul className="mt-4 divide-y divide-cv-hairline/40">
                  {copy.grading.axis2.rows.map((row) => (
                    <li key={row.id} className="flex items-start gap-2.5 py-2">
                      <Icon name={AXIS_ICON[row.id] ?? "activity"} className="mt-0.5 h-3.5 w-3.5 text-cv-text/35" />
                      <div className="min-w-0">
                        <div className={`${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55`}>{row.label}</div>
                        <div className="text-meta leading-snug text-cv-text/55">{row.note}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 판정 네 칸 */}
              <div className="border border-cv-hairline bg-[#0B0D0F] p-5 sm:p-6">
                <span className={`${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55`}>
                  {copy.grading.labels.kicker}
                </span>
                <h3 className="mt-3 text-lg font-medium tracking-tight text-cv-text">{copy.grading.labels.title}</h3>
                <div className="mt-4 space-y-2.5">
                  {copy.grading.labels.badges.map((badge) => (
                    <div key={badge.tag} className="border border-cv-hairline/60 p-2.5">
                      <span
                        className={`border px-1.5 py-0.5 ${mono} text-micro uppercase tracking-[0.12em] ${VERDICT_CHIP[badge.tone]}`}
                      >
                        {badge.tag}
                      </span>
                      <p className="mt-1.5 text-meta leading-snug text-cv-text/55">{badge.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 하지 않는 것 */}
            <div className="mt-px border border-cv-hairline/70 bg-[#0B0D0F] p-5 sm:p-6">
              <p className={`${mono} text-micro uppercase ${labelTrack(lang, true)} text-cv-neon/80`}>
                {copy.grading.refuse.kicker}
              </p>
              <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {copy.grading.refuse.items.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="mt-[7px] h-1 w-1 shrink-0 bg-cv-neon/60" aria-hidden="true" />
                    <span className="text-meta leading-relaxed text-cv-text/55">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* DELIVERS — 제공 범위: 이 사이트가 지금 하는 일을 네 묶음으로 전부 적는다 */}
        <section id="delivers" className="scroll-mt-14 border-t border-cv-hairline/70 bg-[#08090B]">
          <div className={`${WRAP} py-14 sm:py-20`}>
            <SectionHead
              eyebrow={copy.delivers.eyebrow}
              title={copy.delivers.title}
              body={copy.delivers.body}
              lang={lang}
            />
            <div className="mt-10 grid items-start gap-4 lg:grid-cols-2">
              {copy.delivers.modules.map((mod) => (
                <div key={mod.no} className="border border-cv-hairline bg-[#0B0D0F]">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-cv-hairline/70 px-4 py-3">
                    <span className={`${mono} text-micro text-cv-text/25`}>{mod.no}</span>
                    <h3 className="text-lg font-medium tracking-tight text-cv-text">{mod.title}</h3>
                    <span
                      className={`ml-auto border border-cv-hairline px-1.5 py-0.5 ${mono} text-micro uppercase tracking-[0.12em] text-cv-neon/70`}
                    >
                      {mod.tag}
                    </span>
                  </div>
                  <ul className="divide-y divide-cv-hairline/40">
                    {mod.items.map((item) => (
                      <li key={item.name} className="flex items-start gap-2.5 px-4 py-2.5">
                        <span className="mt-[7px] h-1 w-1 shrink-0 bg-cv-neon/60" aria-hidden="true" />
                        <div className="min-w-0">
                          <div className="text-caption font-medium text-cv-text/85">{item.name}</div>
                          <div className="mt-1 text-meta leading-relaxed text-cv-text/55">{item.note}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <p className={`border-t border-cv-hairline/60 px-4 py-2.5 ${mono} text-micro leading-relaxed tracking-[0.06em] text-cv-text/55`}>
                    {mod.foot}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CASE — 사건 파일 */}
        <section id="case" className="scroll-mt-14 border-t border-cv-hairline/70 bg-[#08090B]">
          <div className={`${WRAP} py-14 sm:py-20`}>
            <SectionHead
              eyebrow={copy.caseSection.eyebrow}
              title={copy.caseSection.title}
              body={copy.caseSection.body}
              lang={lang}
            />
            <div className="mt-10 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
              <LandingClaimTable />
              <div className="grid gap-px border border-cv-hairline/70 bg-cv-hairline/70 sm:grid-cols-2 lg:grid-cols-1">
                {copy.caseSection.points.map((point, i) => (
                  <div key={point.title} className="flex items-start gap-3 bg-cv-void p-4">
                    <Icon name={CASE_POINT_ICONS[i]} className="mt-0.5 h-3.5 w-3.5 text-cv-neon/70" />
                    <div>
                      <h3 className="text-caption font-medium text-cv-text">{point.title}</h3>
                      <p className="mt-1 text-meta leading-relaxed text-cv-text/55">{point.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* INVESTIGATE — 기사 확인 */}
        <section id="investigate" className="scroll-mt-14 border-t border-cv-hairline/70">
          <div className={`${WRAP} py-14 sm:py-20`}>
            <div className="grid items-center gap-12 lg:grid-cols-[0.95fr_1.05fr]">
              <div>
                <SectionHead
                  eyebrow={copy.investigate.eyebrow}
                  title={copy.investigate.title}
                  body={copy.investigate.body}
                  lang={lang}
                />
                <ul className="mt-7 space-y-3 border-t border-cv-hairline/60 pt-6">
                  {copy.investigate.points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <span className="mt-[7px] h-1 w-1 shrink-0 bg-cv-neon/60" aria-hidden="true" />
                      <span className="text-caption leading-relaxed text-cv-text/55">{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="relative border border-cv-hairline bg-[#0B0D0F]">
                <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                  <span className="absolute -left-px -top-px h-2 w-2 border-l border-t border-cv-neon/45" />
                  <span className="absolute -right-px -top-px h-2 w-2 border-r border-t border-cv-neon/45" />
                  <span className="absolute -bottom-px -left-px h-2 w-2 border-b border-l border-cv-neon/45" />
                  <span className="absolute -bottom-px -right-px h-2 w-2 border-b border-r border-cv-neon/45" />
                </div>
                <div className="flex items-center justify-between border-b border-cv-hairline/70 px-4 py-2.5">
                  <span className={`${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55`}>
                    {copy.investigate.panel.title}
                  </span>
                  <span className={`${mono} text-micro tracking-[0.14em] text-cv-text/55`}>
                    {copy.investigate.panel.path}
                  </span>
                </div>
                <div className="p-4">
                  <div className="border border-cv-hairline bg-cv-void p-3">
                    <p className={`${mono} text-micro uppercase tracking-[0.16em] text-cv-text/55`}>
                      {copy.investigate.panel.pastedLabel}
                    </p>
                    <p className="mt-1.5 text-meta leading-relaxed text-cv-text/60">
                      {copy.investigate.panel.pasted}
                    </p>
                  </div>
                  <div className="mt-3 divide-y divide-cv-hairline/40 border border-cv-hairline/60">
                    {copy.investigate.panel.rows.map((row) => (
                      <div key={row.label} className="flex items-center gap-2.5 px-3 py-2">
                        <Icon
                          name={row.state === "ok" ? "check" : row.state === "warn" ? "warn" : "minus"}
                          className={`h-3 w-3 ${
                            row.state === "ok" ? "text-cv-neon" : row.state === "warn" ? "text-cv-warn" : "text-cv-text/55"
                          }`}
                          width={2.4}
                        />
                        <span className={`${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55`}>
                          {row.label}
                        </span>
                        <span className="ml-auto truncate text-right font-mono text-meta text-cv-text/55">
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 border border-cv-warn/40 bg-cv-warn/[0.05] px-3 py-2.5">
                    <p className={`${mono} text-micro uppercase tracking-[0.14em] text-cv-warn`}>
                      {copy.investigate.panel.resultLabel}
                    </p>
                    <p className="mt-1 text-meta leading-relaxed text-cv-text/60">
                      {copy.investigate.panel.result}
                    </p>
                  </div>
                  <p className={`mt-3 ${mono} text-micro uppercase leading-relaxed tracking-[0.12em] text-cv-text/55`}>
                    {copy.investigate.panel.note}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* MARITIME — 길목 */}
        <section id="maritime" className="scroll-mt-14 relative overflow-hidden border-t border-cv-hairline/70">
          <div className="pointer-events-none absolute inset-0 opacity-20" style={GRID_STYLE} aria-hidden="true" />
          <div className={`relative ${WRAP} py-14 sm:py-20`}>
            <div className="grid items-center gap-12 lg:grid-cols-[0.95fr_1.05fr]">
              <div className="order-2 lg:order-1">
                <TheaterGlobe
                  foot={copy.maritime.globeFoot as [string, string]}
                  points={copy.maritime.chips}
                  ariaFor={copy.maritime.chipAria}
                  onFly={onFlyPoint}
                />
                <div className="mt-4 grid grid-cols-3 gap-px border border-cv-hairline/70 bg-cv-hairline/70">
                  {copy.maritime.stats.map((stat) => (
                    <div key={stat.label} className="bg-cv-void px-3 py-3 text-center">
                      <div className={`${mono} text-base text-cv-text`}>{stat.n}</div>
                      <div className={`mt-0.5 ${mono} text-micro uppercase tracking-[0.1em] text-cv-text/55`}>
                        {stat.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="order-1 lg:order-2">
                <SectionHead
                  eyebrow={copy.maritime.eyebrow}
                  title={copy.maritime.title}
                  body={copy.maritime.body}
                  lang={lang}
                />
                <div className="mt-6 flex flex-wrap gap-1.5">
                  {copy.maritime.chips.map((chip) => (
                    <ChokePointAction
                      key={chip.slug}
                      point={chip}
                      aria={copy.maritime.chipAria(chip.name)}
                      onFly={onFlyPoint}
                      className={`border border-cv-hairline px-2 py-1 ${mono} text-micro uppercase tracking-[0.1em] text-cv-text/55 no-underline transition-colors hover:border-cv-neon/60 hover:text-cv-text motion-reduce:transition-none`}
                    >
                      {chip.label}
                    </ChokePointAction>
                  ))}
                </div>
                <div className="mt-5 border border-cv-hairline/70">
                  <div className="flex items-center gap-2 border-b border-cv-hairline/60 px-3.5 py-2.5">
                    <Icon name="anchor" className="h-3.5 w-3.5 text-cv-text/35" />
                    <span className={`${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55`}>
                      {copy.maritime.insideTitle}
                    </span>
                  </div>
                  <ul className="divide-y divide-cv-hairline/40">
                    {copy.maritime.inside.map((line) => (
                      <li key={line} className="px-3.5 py-2.5 text-meta leading-relaxed text-cv-text/55">
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="mt-4 text-meta leading-relaxed text-cv-text/55">{copy.maritime.note}</p>
              </div>
            </div>
          </div>
        </section>

        {/* BRIEFING — 브리핑 */}
        <section id="briefing" className="scroll-mt-14 relative overflow-hidden border-t border-cv-hairline/70">
          <div className="pointer-events-none absolute inset-0 opacity-20" style={GRID_STYLE} aria-hidden="true" />
          <div className="pointer-events-none absolute left-1/2 top-0 h-[300px] w-[600px] -translate-x-1/2 rounded-full bg-cv-neon/[0.06] blur-[120px]" aria-hidden="true" />
          <span id="email-signup" aria-hidden className="block h-0 scroll-mt-24" />
          <div className={`relative ${WRAP} py-16 sm:py-24`}>
            <SectionHead
              eyebrow={copy.briefing.eyebrow}
              title={copy.briefing.title}
              body={copy.briefing.body}
              lang={lang}
            />
            <div className="mt-10 grid items-start gap-4 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="border border-cv-hairline bg-[#0B0D0F]">
                <div className="flex items-center gap-2 border-b border-cv-hairline/70 px-4 py-2.5">
                  <Icon name="mail" className="h-3.5 w-3.5 text-cv-text/35" />
                  <span className={`${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55`}>
                    {copy.briefing.schedule.title}
                  </span>
                </div>
                <div className="border-b border-cv-hairline/50 px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className={`${mono} text-meta text-cv-neon`}>{copy.briefing.schedule.dailyTime}</span>
                    <span className="flex-1 text-meta text-cv-text/70">{copy.briefing.schedule.dailyTitle}</span>
                  </div>
                  <p className="mt-1 text-meta leading-relaxed text-cv-text/55">
                    {copy.briefing.schedule.dailyBody}
                  </p>
                </div>
                <div className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className={`${mono} text-meta text-cv-text/55`}>{copy.briefing.schedule.deepTime}</span>
                    <span className="flex-1 text-meta text-cv-text/70">{copy.briefing.schedule.deepTitle}</span>
                  </div>
                  <div className="mt-2.5 divide-y divide-cv-hairline/40">
                    {copy.briefing.schedule.days.map((day) => (
                      <div key={day.day} className="flex items-center gap-3 py-1.5">
                        <span className={`w-7 shrink-0 ${mono} text-micro uppercase tracking-[0.1em] text-cv-text/55`}>
                          {day.day}
                        </span>
                        <span className="text-meta text-cv-text/55">{day.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex items-start gap-2.5 border-t border-cv-hairline/60 px-4 py-3">
                  <Icon name="smartphone" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cv-text/30" />
                  <p className="text-meta leading-relaxed text-cv-text/55">{copy.briefing.schedule.pwa}</p>
                </div>
                <div className="grid grid-cols-3 gap-px border-t border-cv-hairline/70 bg-cv-hairline/70">
                  {copy.briefing.schedule.facts.map((fact) => (
                    <div key={fact} className="bg-cv-void px-3 py-2.5 text-center">
                      <span className={`${mono} text-micro leading-relaxed text-cv-text/55`}>{fact}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <LandingSignup />
                <p
                  className={`mt-4 border-t border-cv-hairline/50 pt-3 ${mono} text-micro uppercase leading-relaxed tracking-[0.12em] text-cv-text/55`}
                >
                  {copy.briefing.betaNote}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ — 묻는 말 */}
        <section id="faq" className="scroll-mt-14 border-t border-cv-hairline/70 bg-[#08090B]">
          <div className={`${WRAP} py-14 sm:py-20`}>
            <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
              <div className="max-w-2xl">
                <Eyebrow lang={lang}>{copy.faq.eyebrow}</Eyebrow>
                <h2 className="mt-4 text-balance text-2xl font-semibold leading-[1.15] tracking-[-0.02em] text-cv-text sm:text-[2.15rem]">
                  {copy.faq.title}
                </h2>
              </div>
              <div className="divide-y divide-cv-hairline/60 border-y border-cv-hairline/60">
                {copy.faq.items.map((item) => (
                  <details key={item.q} className="group py-4">
                    <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-caption font-medium text-cv-text/85 transition-colors hover:text-cv-text motion-reduce:transition-none">
                      {item.q}
                      <span
                        aria-hidden="true"
                        className={`mt-1 shrink-0 ${mono} text-caption leading-none text-cv-text/30 transition-transform group-open:rotate-45 motion-reduce:transition-none`}
                      >
                        +
                      </span>
                    </summary>
                    <p className="mt-2.5 max-w-xl text-caption leading-relaxed text-cv-text/55">{item.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-cv-hairline/70 bg-[#060708]">
        <div className={`${WRAP} py-10`}>
          <div className="grid gap-8 sm:grid-cols-[1.2fr_1fr]">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-5 w-5 items-center justify-center border border-cv-neon/40">
                  <span className="h-1 w-1 rounded-full bg-cv-neon" />
                </span>
                <span className={`${mono} text-meta font-semibold tracking-[0.08em] text-cv-text`}>
                  {BRAND_NAME[lang]}
                </span>
              </div>
              <p className="mt-3 max-w-sm text-meta leading-relaxed text-cv-text/55">{copy.footer.tagline}</p>
              <div className="mt-4">{renderEnter("footer")}</div>
              <nav aria-label={copy.navAria} className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
                {copy.nav.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className={`${mono} text-micro uppercase tracking-[0.14em] text-cv-text/55 no-underline transition-colors hover:text-cv-text motion-reduce:transition-none`}
                  >
                    {item.label}
                  </a>
                ))}
                <a
                  href="/corrections"
                  className={`${mono} text-micro uppercase tracking-[0.14em] text-cv-text/55 no-underline transition-colors hover:text-cv-text motion-reduce:transition-none`}
                >
                  {copy.footer.corrections}
                </a>
                <a
                  href={lang === "en" ? "/sources?lang=en" : "/sources"}
                  className={`${mono} text-micro uppercase tracking-[0.14em] text-cv-text/55 no-underline transition-colors hover:text-cv-text motion-reduce:transition-none`}
                >
                  {copy.footer.sources}
                </a>
              </nav>
            </div>

            <div className="border border-cv-hairline/70 bg-cv-void p-4">
              <div className="flex items-center justify-between border-b border-cv-hairline/50 pb-2">
                <span className={`${mono} text-micro uppercase ${labelTrack(lang)} text-cv-text/55`}>
                  {copy.footer.summaryTitle}
                </span>
                <span className={`flex items-center gap-1.5 ${mono} text-micro uppercase tracking-[0.14em] text-cv-neon/70`}>
                  <span className="h-1 w-1 rounded-full bg-cv-neon" />
                  {copy.footer.summaryStatus}
                </span>
              </div>
              <div className="mt-2.5 space-y-1">
                {copy.footer.summary.map((line) => (
                  <p key={line} className="font-mono text-micro leading-relaxed text-cv-text/55">
                    <span className="text-cv-neon/50">&gt;</span> {line}
                  </p>
                ))}
              </div>
              <a
                href="#top"
                className={`mt-3 inline-flex ${mono} text-micro uppercase tracking-[0.14em] text-cv-text/55 no-underline transition-colors hover:text-cv-neon motion-reduce:transition-none`}
              >
                ↑ {copy.footer.backToTop}
              </a>
            </div>
          </div>

          <p className="mt-8 max-w-[720px] border-t border-cv-hairline/50 pt-5 text-meta leading-relaxed text-cv-text/55">
            {copy.footer.disclaimer}
          </p>
          <div
            className={`mt-4 flex flex-col gap-2 ${mono} text-micro uppercase tracking-[0.14em] text-cv-text/55 sm:flex-row sm:items-center sm:justify-between`}
          >
            <span>{copy.footer.legal}</span>
            <span>{copy.footer.independent}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

/** 근거 축 다섯의 아이콘 — 판정 축 이름과 짝을 맞춘다 */
const AXIS_ICON: Record<string, IconName> = {
  report: "radio",
  heat: "satellite",
  sea: "ship",
  network: "wifi",
  quake: "activity",
};

/** 사건 파일이 안에 무엇을 담는지 — 표, 시간순, 원문, 공유 */
const CASE_POINT_ICONS: IconName[] = ["table", "timer", "book", "link"];
