import { existsSync, readFileSync, statSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  LANDING_ARCHITECTURE_ANCHOR_ID,
  LANDING_FACT_STATEMENT_KO,
  LANDING_HERO_COPY,
  LANDING_VIEWS_COPY,
  LANDING_VIEW_CARD_ORDER,
  LANDING_VIEW_SHOT_SRC,
  LANDING_FACT_STATEMENT_LINES,
  LANDING_FLOW_CARDS,
  LANDING_GLOBE_POSTER_SRC,
  LANDING_GLOBE_VIDEO_SRC,
  LANDING_PIPELINE_INTERVAL_MS,
  LANDING_PIPELINE_STAGES,
  LANDING_SOUND_MUTED_STORAGE_KEY,
  LANDING_VIDEO_VOLUME,
  LANDING_VIEWS_ANCHOR_ID,
  LanguageGateOverlay,
  orderLandingPair,
  readLandingSoundMuted,
  writeLandingSoundMuted,
} from "@/components/LanguageGateOverlay";
import { LANDING_LOOP_AUDIO_SRC } from "@/lib/landingLoopAudio";
import {
  LANDING_HERO_IMAGE_FALLBACK_SRC,
  LANDING_HERO_IMAGE_HEIGHT,
  LANDING_HERO_IMAGE_WEBP_SRC,
  LANDING_HERO_IMAGE_WIDTH,
} from "@/lib/landingHeroImage";

const read = (rel: string) => readFileSync(rel, "utf8");

function renderGate(lang: "ko" | "en" = "ko"): string {
  return renderToStaticMarkup(
    createElement(LanguageGateOverlay, { lang, onSelect: () => undefined }),
  );
}

describe("LanguageGateOverlay — ISS 지구 풀스크린 히어로(미니 블룸버그 터미널)", () => {
  it("기존 대화상자 계약(role·aria-modal·aria-labelledby·overflow-y-auto)을 유지한다", () => {
    const html = renderGate();
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="lang-gate-title"');
    expect(html).toContain('id="lang-gate-title"');
    expect(html).toContain("overflow-y-auto");
    // 제목은 상단 바의 보이는 브랜드명 — e2e가 #lang-gate-title 가시성으로 게이트를 찾는다
    expect(html).toMatch(/<h1[^>]*id="lang-gate-title"[^>]*>CrossCheckGlobe<\/h1>/);
  });

  it("75vh(최소 580px) 첫 화면을 ISS(국제우주정거장) 시선의 지구 정지 컷이 채우고 아래에 SEC 00-A가 피크한다 — WebP + JPEG 폴백", () => {
    const html = renderGate();
    expect(html).toContain("data-landing-hero");
    expect(html).toContain("h-[75vh]");
    expect(html).toContain("min-h-[580px]");
    // 스크롤 커튼 — 히어로가 뒤에 sticky로 고정되고 본문이 위로 덮는다
    expect(html).toMatch(/<section[^>]*class="sticky top-0 z-0 h-\[75vh\] min-h-\[580px\][^"]*"[^>]*data-landing-hero/);
    expect(html).toContain("data-landing-curtain");
    // 2026-12-31 승인 시안 — 360° 지구본 영상 대신 ISS 실사 정지 컷 한 장(WebP 71KB, JPEG 폴백은 <img src>)
    expect(html).toContain("data-landing-iss-hero");
    expect(html).toMatch(/srcset="\/media\/landing-iss-earth\.webp"/i);
    expect(html).toContain('type="image/webp"');
    expect(html).toContain(`src="${LANDING_HERO_IMAGE_FALLBACK_SRC}"`);
    expect(html).toContain(`width="${LANDING_HERO_IMAGE_WIDTH}"`);
    expect(html).toContain(`height="${LANDING_HERO_IMAGE_HEIGHT}"`);
    expect(html).toMatch(/fetchpriority="high"/i);
    expect(html).toContain(`alt=""`);
    // 예전 360° 영상 히어로는 렌더되지 않는다 — 자동재생·디코더·9MB 전송이 첫 화면에서 사라졌다
    expect(html).not.toContain("data-landing-globe-video");
    expect(html).not.toContain("<video");
    expect(html).toContain("object-cover");
    // 상·하단 가장자리 스크림 + 왼쪽 아래 문구 자리 비네트 — 가운데 지구를 덮는 카드 없음
    expect(html).toContain("bg-gradient-to-b");
    expect(html).toContain("bg-gradient-to-t");
    expect(html).toContain("radial-gradient(ellipse_62%_58%_at_0%_100%");
  });

  it("중앙을 가리는 큰 카드·아이브로우·3대 핵심 칩·스파크라인 HUD를 첫 화면에 두지 않는다", () => {
    const html = renderGate();
    expect(html).not.toContain("뉴스보다 먼저 움직이는");
    expect(html).not.toContain("Physical &amp; Market Lead Signals");
    expect(html).not.toContain("5축 물리 교차검증");
    expect(html).not.toContain("예측시장 시차 레이더");
    expect(html).not.toContain("1차 원문 근거 검증");
    expect(html).not.toContain("LEAD SIGNAL PATTERN");
    expect(html).not.toContain("data-lead-signal-pattern");
    expect(html).not.toContain("CROSSCHECKGLOBE · GEOPOLITICAL LEAD TERMINAL");
    expect(html).not.toContain("backdrop-blur-xl");
    // 24fps 영상 위 backdrop-blur readback 제거(렌더링 최적화 4차) — 상단·하단 바·파이프라인 바 모두 불투명 단색
    expect(html).not.toContain("backdrop-blur");

    const src = read("src/components/LanguageGateOverlay.tsx");
    expect(src).not.toContain("LeadSignalSparkline");
    expect(src).not.toContain("HERO_CHIPS");
    expect(src).not.toContain("cv-lead-signal");
    // 지구본을 가리지 않는 빈 무대가 중앙을 맡는다
    expect(html).toContain('class="relative z-10 flex-1"');
  });

  it("얇은 상단 바에 로고·터미널 상태를 얹는다", () => {
    const html = renderGate();
    expect(html).toContain("CrossCheckGlobe");
    expect(html).toContain("GEOPOLITICAL INTELLIGENCE");
    expect(html).toContain("TERMINAL READY");
    expect(html).toContain("ACCESS / 01");
  });

  it("히어로에 A안 「인프라, 전황, 시장. 한 화면에.」와 터미널 열기·4모드 둘러보기 버튼이 선다 — 고른 언어 하나만", () => {
    const koHtml = renderGate("ko");
    expect(koHtml).toContain("인프라, 전황, 시장.");
    expect(koHtml).toContain("한 화면에.");
    expect(koHtml).toContain("지금 터미널 열기 (무료)");
    expect(koHtml).toContain("4모드 둘러보기");
    expect(koHtml).toContain("data-landing-hero-open");
    expect(koHtml).toContain("data-landing-hero-modes");
    // 히어로는 KO | EN 토글에서 고른 언어 하나만 — 두 언어를 위아래로 쌓지 않는다
    expect(koHtml).toContain('data-landing-hero-body');
    expect(koHtml).not.toContain("Infra. Conflict. Markets.");
    expect(koHtml).not.toContain("One screen.");
    // 4모드 — 1 시장 · 2 예측 · 3 전황 · 4 인프라 (2027-01-01 4모드 재편 · 전황 개명)
    expect(koHtml).toContain("1 시장 · 2 예측 · 3 전황 · 4 인프라");
    expect(koHtml).toContain("2 예측");
    expect(koHtml).toContain("3 전황");
    expect(koHtml).toContain("4 인프라");
    // 4모드 둘러보기의 도착점 — 커튼 맨 위 SEC 00-A, 숫자는 코드에서 확인한 값
    expect(koHtml).toContain('data-landing-section="three-views"');
    expect(koHtml).toContain(`id="${LANDING_VIEWS_ANCHOR_ID}"`);
    expect(koHtml).toContain("15분 봉 차트 월");
    expect(koHtml).toContain("S&amp;P 500 503종목");
    expect(koHtml).toContain("공식 LIVE 21곳");
    expect(LANDING_VIEWS_ANCHOR_ID).toBe("landing-views-title");
    // SEC 00-A — 1 시장(트레이딩 월) 캡처가 맨 위 풀폭, 그 아래 2 예측 · 3 전황 2열, 4 인프라 풀폭
    expect((koHtml.match(/data-landing-view-card=/g) ?? []).length).toBe(4);
    expect(koHtml.indexOf('data-landing-view-card="1"')).toBeGreaterThan(-1);
    expect(koHtml.indexOf('data-landing-view-card="1"')).toBeLessThan(koHtml.indexOf('data-landing-view-card="2"'));
    expect(koHtml.indexOf('data-landing-view-card="2"')).toBeLessThan(koHtml.indexOf('data-landing-view-card="3"'));
    expect(koHtml.indexOf('data-landing-view-card="3"')).toBeLessThan(koHtml.indexOf('data-landing-view-card="4"'));
    expect(LANDING_VIEW_CARD_ORDER).toEqual(["1", "2", "3", "4"]);
    // 카드마다 실서버 캡처 <img> + 대체 텍스트
    expect((koHtml.match(/data-landing-view-shot=/g) ?? []).length).toBe(4);
    expect(koHtml).toContain('src="/media/landing-view-markets.webp"');
    expect(koHtml).toContain('src="/media/landing-view-prediction.webp"');
    expect(koHtml).toContain('src="/media/landing-view-conflict.webp"');
    expect(koHtml).toContain('src="/media/landing-view-infra.webp"');
    // 2026-12-28 사용자 확정 카피 — 「속보는 넘치지만, 근거 있는 판단은 드물죠.」
    expect(LANDING_VIEWS_COPY.ko.lead).toBe("속보는 넘치지만, 근거 있는 판단은 드물죠.");
    expect(LANDING_VIEWS_COPY.en.lead).toBe("Breaking news is everywhere. Grounded judgment is rare.");
    expect(koHtml).toContain("data-landing-views-lead");
    expect(koHtml).toContain("속보는 넘치지만, 근거 있는 판단은 드물죠.");
    // 단일 언어 규칙 — KO 모드에는 영문 확정 카피가 없고, EN 모드에는 한글 확정 카피가 없다
    expect(koHtml).not.toContain("Breaking news is everywhere");
    expect(koHtml).not.toContain("먼저 온 속보는");

    const enHtml = renderGate("en");
    expect(enHtml).toContain("Infra. Conflict. Markets.");
    expect(enHtml).toContain("One screen.");
    expect(enHtml).toContain("Open the terminal (free)");
    expect(enHtml).toContain("See the 4 views");
    expect(enHtml).not.toContain("한 화면에.");
    expect(enHtml).toContain("Breaking news is everywhere. Grounded judgment is rare.");
    expect(enHtml).not.toContain("속보는 넘치지만");

    const src = read("src/components/LanguageGateOverlay.tsx");
    expect(src).toContain("onClick={openViews}");
    expect(src).toContain('root.querySelector<HTMLElement>(`#${LANDING_VIEWS_ANCHOR_ID}`)');
    // `/landing` 페이지의 landingCopy.ts를 쓰지 않는다 — A안 문구는 이 쪽에 따로 둔다
    expect(src).not.toContain('from "@/components/landing/landingCopy"');
    expect(src).toContain("LANDING_HERO_COPY");
    expect(src).toContain("LANDING_VIEWS_COPY");
  });

  it("A안 히어로·4모드 문구의 숫자는 코드의 실제 수와 같다 — LIVE 21곳 · S&P 500 503종목 · 선물 19·옵션 6·중국 9타일", async () => {
    const { OFFICIAL_LIVE_AUTO_CHANNELS } = await import("@/lib/traderLiveTv");
    const { SP500_CONSTITUENTS } = await import("@/lib/sp500");
    const { TRADER_WALL_MARKET_PANELS } = await import("@/lib/traderWall");
    const { GLOBE_MODES } = await import("@/lib/globeModes");

    expect(OFFICIAL_LIVE_AUTO_CHANNELS).toHaveLength(21);
    expect(SP500_CONSTITUENTS).toHaveLength(503);
    expect(TRADER_WALL_MARKET_PANELS.map((panel) => panel.rows.length)).toEqual([19, 6, 9]);
    expect([
      GLOBE_MODES.observe.labelKo,
      GLOBE_MODES.tactical.labelKo,
      GLOBE_MODES.trader.labelKo,
      GLOBE_MODES.prediction.labelKo,
    ]).toEqual(["인프라", "전황", "시장", "예측"]);
    expect([
      GLOBE_MODES.observe.labelEn,
      GLOBE_MODES.tactical.labelEn,
      GLOBE_MODES.trader.labelEn,
      GLOBE_MODES.prediction.labelEn,
    ]).toEqual(["Infra", "Conflict", "Markets", "Prediction"]);
    // 2027-01-01 필성 지시 — 4모드 재편: 1 시장 · 2 예측 · 3 전황 · 4 인프라
    expect([GLOBE_MODES.trader.hotkey, GLOBE_MODES.prediction.hotkey, GLOBE_MODES.tactical.hotkey, GLOBE_MODES.observe.hotkey]).toEqual([
      "1",
      "2",
      "3",
      "4",
    ]);

    expect(LANDING_HERO_COPY.ko.titleLead).toBe("인프라, 전황, 시장.");
    expect(LANDING_HERO_COPY.ko.titleAccent).toBe("한 화면에");
    expect(LANDING_HERO_COPY.en.titleLead).toBe("Infra. Conflict. Markets.");
    expect(LANDING_HERO_COPY.en.titleAccent).toBe("One screen");
    expect(LANDING_HERO_COPY.ko.ctaOpen).toBe("지금 터미널 열기 (무료)");
    expect(LANDING_HERO_COPY.en.ctaOpen).toBe("Open the terminal (free)");
    expect(LANDING_HERO_COPY.ko.ctaModes).toBe("4모드 둘러보기");
    expect(LANDING_HERO_COPY.en.ctaModes).toBe("See the 4 views");
    expect(LANDING_HERO_COPY.ko.body).toContain(`공식 LIVE ${OFFICIAL_LIVE_AUTO_CHANNELS.length}곳`);
    expect(LANDING_HERO_COPY.ko.body).toContain(`S&P 500 ${SP500_CONSTITUENTS.length}종목`);
    // 유사투자자문업 선 — 매수·매도·수익 보장 뉘앙스 금지
    expect(LANDING_HERO_COPY.ko.body).not.toMatch(/매수|매도|수익/);
    expect(LANDING_HERO_COPY.en.body).not.toMatch(/\b(buy|sell|profit|guarantee)\b/i);

    for (const lang of ["ko", "en"] as const) {
      const views = LANDING_VIEWS_COPY[lang];
      expect(views.items.map((item) => item.key)).toEqual(["1", "2", "3", "4"]);
      expect(views.items.map((item) => item.label)).toEqual(
        lang === "ko" ? ["시장", "예측", "전황", "인프라"] : ["Markets", "Prediction", "Conflict", "Infra"],
      );
      for (const item of views.items) {
        expect(item.summary.trim().length).toBeGreaterThan(0);
        expect(item.alt.trim().length).toBeGreaterThan(0);
      }
    }
    const markets = LANDING_VIEWS_COPY.ko.items.find((item) => item.key === "1")!;
    expect(markets.summary).toContain(`선물 ${TRADER_WALL_MARKET_PANELS[0]!.rows.length}`);
    expect(markets.summary).toContain(`변동성 ${TRADER_WALL_MARKET_PANELS[1]!.rows.length}`);
    expect(markets.summary).toContain(`중국주식 ${TRADER_WALL_MARKET_PANELS[2]!.rows.length}타일`);
    expect(markets.summary).toContain(`S&P 500 ${SP500_CONSTITUENTS.length}종목`);
    expect(markets.summary).toContain(`공식 LIVE 방송 ${OFFICIAL_LIVE_AUTO_CHANNELS.length}곳`);
    expect(LANDING_VIEWS_COPY.ko.body).toContain("매매를 권하지 않습니다");
    expect(LANDING_VIEWS_COPY.ko.body).toContain("읽기 전용");
  });

  it("하단 바에 1클릭 입장 버튼을 두고 ko/en을 그대로 부른다", () => {
    const html = renderGate();
    expect(html).toContain('data-language-cta="ko"');
    expect(html).toContain('data-language-cta="en"');
    expect(html).toContain('data-language-cta="ko-bottom"');
    expect(html).toContain('data-language-cta="en-bottom"');
    expect(html).toContain("한국어로 들어가기");
    expect(html).toContain("Enter in English");
    expect(html).not.toContain("↓ 아래에서 작동 구조 보기");
    expect(html).toContain("한국어로 터미널 열기");
    expect(html).toContain("Open Terminal in English");

    const src = read("src/components/LanguageGateOverlay.tsx");
    expect((src.match(/onClick=\{\(\) => onSelect\("ko"\)\}/g) ?? []).length).toBe(2);
    expect((src.match(/onClick=\{\(\) => onSelect\("en"\)\}/g) ?? []).length).toBe(2);
  });

  it("하단 라이브 파이프라인 상태 바가 네 단계를 순서대로 점등하고 클릭 시 작동 구조 섹션으로 이동한다", () => {
    expect(LANDING_PIPELINE_STAGES.map((stage) => stage.ko)).toEqual([
      "ADS-B 군용기",
      "AIS 해역",
      "1차 원문 교차검증",
      "예측시장·자산 연결",
    ]);
    expect(LANDING_PIPELINE_INTERVAL_MS).toBeGreaterThanOrEqual(2200);
    expect(LANDING_PIPELINE_INTERVAL_MS).toBeLessThanOrEqual(2500);
    expect(LANDING_ARCHITECTURE_ANCHOR_ID).toBe("landing-flow-title");

    const html = renderGate("ko");
    expect(html).toContain("data-landing-pipeline-bar");
    expect(html).toContain('data-pipeline-motion="live"');
    expect(html).toContain('data-pipeline-active="adsb"');
    expect((html.match(/data-pipeline-stage=/g) ?? []).length).toBe(4);
    // SSR 첫 렌더에서는 첫 단계(ADS-B 군용기)만 활성이어야 한다
    expect((html.match(/data-pipeline-active="true"/g) ?? []).length).toBe(1);
    expect((html.match(/aria-current="step"/g) ?? []).length).toBe(1);
    for (const stage of LANDING_PIPELINE_STAGES) {
      expect(html).toContain(`data-pipeline-stage="${stage.id}"`);
      expect(html).toContain(stage.ko);
    }
    expect(html).toContain("[작동 구조");
    expect(html).toContain("aria-label=\"작동 구조 보기 — 아키텍처 열기\"");

    // 영어 모드 — 단계 이름과 우측 라벨이 영문으로 바뀐다
    const htmlEn = renderGate("en");
    for (const stage of LANDING_PIPELINE_STAGES) {
      expect(htmlEn).toContain(stage.en.replace(/&/g, "&amp;"));
    }
    expect(htmlEn).toContain("[ARCHITECTURE");
    expect(htmlEn).toContain("aria-label=\"How it works — open the architecture\"");

    const src = read("src/components/LanguageGateOverlay.tsx");
    expect(src).toContain("onClick={onOpenArchitecture}");
    expect(src).toContain('root.querySelector<HTMLElement>(`#${LANDING_ARCHITECTURE_ANCHOR_ID}`)');
    expect(src).toContain('target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });');
    expect(src).toContain("window.setInterval(");
    expect(src).toContain("}, LANDING_PIPELINE_INTERVAL_MS);");
    expect(src).toContain("window.clearInterval(timer)");
    // 안내문이 지목하던 섹션 제목 id가 실제로 렌더에 있다
    expect(html).toContain('id="landing-flow-title"');
  });

  it("모션 줄이기 설정에서는 파이프라인 타이머를 켜지 않고 정적 강조만 남긴다", () => {
    const src = read("src/components/LanguageGateOverlay.tsx");
    const css = read("src/app/globals.css");
    expect(src).toContain('data-pipeline-motion={prefersReducedMotion ? "reduced" : "live"}');
    expect(src).toContain("if (prefersReducedMotion) {");
    expect(src).toContain("setActiveIndex(0);");
    expect(src).toContain('window.matchMedia("(prefers-reduced-motion: reduce)")');
    // 모션 줄이기에서는 펄스 클래스를 아예 붙이지 않고, CSS에서도 애니메이션을 끈다
    expect(src).toContain('bg-amber-300${prefersReducedMotion ? "" : " landing-pipeline-dot--live"}');
    expect(css).toMatch(/@keyframes landing-pipeline-dot-pulse/);
    expect(css).toMatch(/\.landing-pipeline-dot--live\s*\{[^}]*animation:\s*landing-pipeline-dot-pulse/);
    expect(css).toMatch(/\.landing-pipeline-dot--live\s*\{\s*animation:\s*none;/);
  });

  it("배경음은 자동재생이 기본(켜짐 표시)이고 토글을 누르면 명시적 음소거로 바뀐다", () => {
    const html = renderGate();
    expect(html).toContain("data-landing-video-sound-toggle");
    // 2026-12-21 지시: 누를 때 켜지는 게 아니라 페이지 로드 자동재생이 기본 — SSR부터 켜짐 의도를 드러낸다
    expect(html).toContain('data-video-sound-state="on"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-label="배경음 끄기"');
    expect(html).toContain("배경음");
    // 2026-12-31 PR #1397 후속 — 히어로가 정지 컷으로 바뀌어 토글 문구도 「영상 소리」 대신 「배경음」
    expect(html).not.toContain("영상 소리");
    // 영문 랜딩에서는 Background audio로 보인다
    const htmlEn = renderGate("en");
    expect(htmlEn).toContain("Background audio");
    expect(htmlEn).toContain('aria-label="Turn background audio off"');
    expect(htmlEn).not.toContain("영상 소리");
    const src = read("src/components/LanguageGateOverlay.tsx");
    expect(src).toContain("const [videoSoundOn, setVideoSoundOn] = useState(true);");
    // 2026-12-21: 모바일 웹 소리 100% 차단 — 모바일에서는 토글을 눌러도 「muted」로 접혀 있다
    expect(src).toContain('data-video-sound-state={videoSoundOn && !mobileAudioMuted ? "on" : "muted"}');
    expect(src).toContain("<SpeakerIcon muted={!videoSoundOn || mobileAudioMuted} />");
    expect(src).toContain('"모바일에서는 배경음이 재생되지 않습니다"');
    expect(src).toContain('"배경음 끄기"');
    expect(src).toContain('"배경음 켜기"');
    expect(src).toContain('{isEn ? "Background audio" : "배경음"}');
    expect(src).not.toContain("영상 소리");
    expect(src).toContain("data-video-sound-mobile-blocked");
    expect(src).toContain("disabled={mobileAudioMuted}");
    expect(LANDING_VIDEO_VOLUME).toBe(0.4);
  });

  it("페이지 로드 즉시 자동재생을 시도하고, 명시적 음소거는 저장해 다음 방문의 자동재생을 막는다", () => {
    const src = read("src/components/LanguageGateOverlay.tsx");
    // 마운트 이펙트에서 바로 enable() 시도 — 브라우저가 허용하는 재방문/MEI에서는 즉시 들린다
    expect(src).toContain("// 페이지 로드 즉시 자동재생 시도");
    expect(src).toContain("const audio = getLoopAudio();\n    void audio.enable().then((ok) => {");
    // 모바일 차단과 사용자의 명시적 음소거가 자동재생보다 우선한다
    expect(src).toContain("if (mobile || readLandingSoundMuted()) {");
    expect(src).toContain("writeLandingSoundMuted(!next);");
    expect(src).toContain('export const LANDING_SOUND_MUTED_STORAGE_KEY = "vg-landing-sound-muted";');
    expect(src).toContain("window.localStorage.getItem(LANDING_SOUND_MUTED_STORAGE_KEY) === \"1\"");
    // 토글 클릭은 같은 호출 스택에서 enable/disable — 사용자가 직접 끄면 disable()이 제스처 언락도 뗀다
    expect(src).toContain("// 클릭(사용자 제스처)과 같은 호출 스택에서 AudioContext를 만들고 깨운다 (Safari·Chrome 정책)");
    // SSR(window 없음)에서는 안전하게 기본값(음소거 아님)으로 돌아간다
    expect(LANDING_SOUND_MUTED_STORAGE_KEY).toBe("vg-landing-sound-muted");
    expect(readLandingSoundMuted()).toBe(false);
    expect(() => writeLandingSoundMuted(true)).not.toThrow();
    expect(() => writeLandingSoundMuted(false)).not.toThrow();
  });

  it("분위기는 모노스페이스·tabular-nums·1px 헤어라인·다크 베이스 + 앰버 한 점(5% 이하)으로만 낸다", () => {
    const src = read("src/components/LanguageGateOverlay.tsx");
    expect(src).toContain("font-mono");
    expect(src).toContain("tabular-nums");
    expect(src).toContain("border-white/10");
    expect(src).toContain("text-amber-300/90");
    expect(src).toContain("landing-terminal-panel");
    expect(src).toContain("landing-terminal-sheen");
    // 강조색 남발 금지 — 시안·에메랄드·보라 같은 두 번째 포인트 컬러를 쓰지 않는다
    expect(src).not.toMatch(/sky-|emerald-|purple-|violet-|fuchsia-|rose-|pink-|indigo-/);
    // 투명도 기반 텍스트 계층 (white/40 ~ white/90)
    expect(src).toContain("text-white/75");
    expect(src).toContain("text-white/55");
    expect(src).toContain("text-white/40");
    // 상단 1px 빛 반사와 패널 sheen은 globals.css에 정의한다
    const css = read("src/app/globals.css");
    expect(css).toContain(".landing-terminal-sheen");
    expect(css).toContain(".landing-terminal-panel::before");
    expect(css).toMatch(/height:\s*1px/);
  });

  it("아래 3단 스크롤 랜딩 섹션을 첫 화면 아래에 조용히 둔다", () => {
    const html = renderGate();
    expect(html).toContain('data-landing-section="lead-loop"');
    expect(html).toContain('data-landing-section="primary-record"');
    expect(html).toContain('data-landing-section="enter-cta"');

    // 섹션 1 — 물리 → 시장 시차 루프 (실제 소스만)
    expect(html).toContain("FIRMS");
    expect(html).toContain("GPS 재밍");
    expect(html).toContain("UKMTO · AIS");
    expect(html).toContain("BGP");
    expect(html).toContain("×N.N");
    expect(html).toContain("공개 적중 기록");

    // 섹션 2 — 신뢰 장치
    expect(html).toContain("PRIMARY RECORD");
    expect(html).toContain("미확인 원칙");
    expect(html).toContain("자료 없음 / 미확인");
    expect(html).toContain("1차 원문");
    expect(html).toContain("6단 각주 심층보고서");
  });

  it("히어로 배경은 정지 컷이라 모션 줄이기 설정·자동재생 정책과 무관하게 늘 같은 장면이다 — 영상 요소를 렌더하지 않는다", () => {
    const html = renderGate();
    expect(html).toContain("data-landing-iss-hero");
    expect(html).not.toContain("data-landing-globe-video");
    expect(html).not.toContain("data-landing-globe-poster");
    expect(html).not.toContain("<video");
    const src = read("src/components/LanguageGateOverlay.tsx");
    // 영상 자동재생 훅·화질 티어 상태가 히어로에서 빠졌다(되돌리기용 `landingVideoQuality.ts`는 그대로 있다)
    expect(src).not.toContain("useLandingVideoAutoplay");
    expect(src).not.toContain("videoTier");
    expect(src).not.toContain("landingVideoSrcForTier");
    // 배경음 토글은 영상과 무관하게 항상 보인다
    expect(src).toContain("data-landing-video-sound-toggle");
    expect(src).toContain("LandingLoopAudio");
  });

  it("히어로 배경 이미지는 장식이라 스크린리더에서 숨기고 텍스트 대체를 두지 않는다", () => {
    const html = renderGate();
    const img = html.slice(html.indexOf("data-landing-iss-hero") - 600, html.indexOf("data-landing-iss-hero") + 40);
    expect(img).toContain('aria-hidden="true"');
    expect(img).toContain('decoding="async"');
    expect(img).toContain("draggable=\"false\"");
    // CSS background가 아니라 실제 <img>라 LCP로 잡히고 fetchpriority=high로 먼저 받는다
    expect(html).toMatch(/<img[^>]*fetchpriority="high"[^>]*data-landing-iss-hero/i);
    // source의 srcSet은 그대로 전달된다 — 브라우저는 대소문자를 구분하지 않고 img의 WebP를 먼저 고른다
    expect(html).toMatch(/<source[^>]*srcSet="\/media\/landing-iss-earth\.webp"[^>]*type="image\/webp"/);
  });

  it("히어로 상단 바 정중앙에는 C안 엠블럼 심볼 하나만 단독으로 얹고, 이름은 좌상단에 둔다", () => {
    const html = renderGate();
    const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
    // 3단 그리드: 왼쪽 · 가운데(auto) 엠블럼 · 오른쪽 — 좌우 폭이 달라도 정확히 중앙이다
    expect(header).toContain("grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]");
    // 정중앙 블록은 누름을 막지 않는다
    expect(header).toMatch(/class="pointer-events-none[^"]*"[^>]*data-landing-emblem="topbar"/);
    const emblemStart = header.indexOf('data-landing-emblem="topbar"');
    expect(emblemStart).toBeGreaterThan(-1);
    // 정중앙 블록 = 엠블럼 표식 하나뿐 — 워드마크(H1)·FACT TERMINAL·괘선을 두지 않는다
    // (2026-12-24 새 원형 엠블럼부터 인라인 SVG 대신 정적 PNG <img>다)
    const emblemEnd = header.indexOf("</div>", emblemStart);
    const emblemBlock = header.slice(emblemStart, emblemEnd);
    expect(emblemBlock).toContain('data-vg-emblem-symbol="compact"');
    expect(emblemBlock).toContain("<img");
    expect(emblemBlock).toContain('src="/brand/emblem-mark.png"');
    expect(emblemBlock).not.toContain("<h1");
    expect(emblemBlock).not.toContain("FACT TERMINAL");
    expect(emblemBlock).not.toContain("CROSSCHECKGLOBE");
    expect(emblemBlock).not.toContain("uppercase");
    // 랜딩을 열자마자 시선을 잡는 크기 — 48px(md) / 56px(lg). 밝은 글로우·brightness 없이
    // 어두운 슬레이트 음영과 딥 앰버 링으로 다크 터미널에 묵직하게 가라앉힌다
    expect(emblemBlock).toContain(
      'class="relative h-12 w-12 shrink-0 drop-shadow-[0_1px_3px_rgba(2,6,23,0.9)] lg:h-14 lg:w-14"',
    );
    expect(emblemBlock).toContain("bg-slate-950/80");
    expect(emblemBlock).toContain("ring-1 ring-inset ring-amber-950/40 blur-md");
    expect(emblemBlock).not.toContain("brightness-110");
    expect(emblemBlock).not.toContain("bg-amber-400/25");
    expect(emblemBlock).not.toContain("blur-xl");
    expect(emblemBlock).not.toContain("245,158,11");
    // 좌상단: BETA 배지 + CrossCheckGlobe(H1 #lang-gate-title) + 표어
    expect(header).toMatch(/<h1[^>]*id="lang-gate-title"[^>]*>CrossCheckGlobe<\/h1>/);
    expect(header.indexOf("data-landing-beta-badge")).toBeLessThan(header.indexOf("<h1"));
    expect(header.indexOf("<h1")).toBeLessThan(header.indexOf("GEOPOLITICAL INTELLIGENCE"));
    // 좌(BETA·이름·표어) → 중앙(엠블럼 심볼) → 우(터미널 상태) 순서
    expect(emblemStart).toBeGreaterThan(header.indexOf("GEOPOLITICAL INTELLIGENCE"));
    expect(emblemStart).toBeLessThan(header.indexOf("TERMINAL READY"));
    expect(emblemStart).toBeLessThan(header.indexOf("ACCESS / 01"));
    // 상단 바를 과하게 키우지 않는다 — 세로 여백은 py-1, 영상 위 블러 없이 불투명 단색 바
    expect(header).toContain("px-4 py-1");
    expect(header).toContain("bg-[#02040a]/90");
    expect(header).not.toContain("backdrop-blur");
    // 좁은 폭(768px)에서 표어·ACCESS 표기는 lg부터 보여 정중앙과 겹치지 않는다
    expect(header).toMatch(/class="hidden truncate font-mono[^"]*lg:inline"/);
    expect(header).toMatch(/class="hidden tabular-nums[^"]*lg:inline"/);
  });

  it("390px 모바일(컴팩트 게이트)에도 C안 엠블럼 심볼을 잘리지 않는 크기로 얹는다", () => {
    const src = read("src/components/LanguageGateOverlay.tsx");
    const compactBranch = src.slice(
      src.indexOf("if (isCompactViewport) {"),
      src.indexOf('data-language-gate="hero"'),
    );
    expect(compactBranch).toContain('data-landing-emblem="compact"');
    expect(compactBranch).toContain("<VerdictGlobeEmblemSymbol");
    expect(compactBranch).toContain('variant="compact"');
    expect(compactBranch).toContain("h-14 w-14");
    // 모바일에서도 같은 다크 톤 — 밝은 글로우 없이 어두운 슬레이트 음영으로 가라앉힌다
    expect(compactBranch).toContain("drop-shadow-[0_1px_3px_rgba(2,6,23,0.9)]");
    expect(compactBranch).toContain("bg-slate-950/80");
    expect(compactBranch).toContain("ring-1 ring-inset ring-amber-950/40 blur-md");
    expect(compactBranch).not.toContain("bg-amber-400/25");
    expect(compactBranch).not.toContain("brightness-110");
    expect(src).not.toContain("bg-amber-400/25 blur-xl");
    expect(src).not.toContain("drop-shadow-[0_0_12px_rgba(245,158,11,0.32)]");
    expect(src).toContain(
      'import { VerdictGlobeEmblemSymbol } from "@/components/VerdictGlobeEmblem";',
    );
  });

  it("히어로 상단 바에 베타 버전임을 한눈에 보이게 명시한다", () => {
    const html = renderGate();
    const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
    expect(header).toContain("data-landing-beta-badge");
    expect(header).toContain(">BETA<");
    expect(header).toMatch(/<h1[^>]*id="lang-gate-title"[^>]*>CrossCheckGlobe<\/h1>/);
    // 블룸버그 터미널 톤 — 모노스페이스 · 앰버 틱 컬러 · 1px 보더
    expect(header).toContain("font-mono");
    expect(header).toContain("border-amber-300/60");
    expect(header).toContain("text-amber-200");
    // 하단 바·모바일 압축 게이트에도 베타 표기
    expect(html).toContain("CCG / 01 · GEOPOLITICAL LEAD TERMINAL · BETA");
    expect(html).not.toContain("VG / 01");
    const src = read("src/components/LanguageGateOverlay.tsx");
    expect((src.match(/data-landing-beta-badge/g) ?? []).length).toBe(2);
    expect(src).toContain("BETA NOTICE");
    expect(src).toContain("data-landing-beta-note");
    expect(src).toContain("지금은 Beta 버전입니다");
    expect(src).toContain("is in Beta");
  });

  it("SEC 02 터미널 핵심 모듈 네 가지와 그 밖의 창을 한영으로 적는다", () => {
    const html = renderGate();
    expect(html).toContain('data-landing-section="modules"');
    // 상황실 · 첩보전 · 조직도 · 6단 논문형 심층보고서
    expect(html).toContain("SITUATION ROOM");
    expect(html).toContain("상황실");
    expect(html).toContain("중국 · 러시아 · 이란 · 북한(CRINK)");
    expect(html).toContain("유럽 정치 격동");
    expect(html).toContain("잠재 화약고");
    expect(html).toContain("연관 자산 구도");
    expect(html).toContain("ESPIONAGE");
    expect(html).toContain("첩보전");
    expect(html).toContain("서방 · 중립지대 · 반서방");
    expect(html).toContain("PEOPLE");
    expect(html).toContain("조직도");
    expect(html).toContain("주요국과 국제기구");
    expect(html).toContain("DEEP REPORT");
    expect(html).toContain("6단 논문형 심층보고서");
    expect(html).toContain("근거 · 한계 · 출처 각주");
    // 그 밖의 창 — 실제 모듈명만
    expect(html).toContain("예측시장");
    expect(html).toContain("Polymarket · Kalshi");
    expect(html).toContain("전쟁사 패턴");
    expect(html).toContain("항로 위험도");
    expect(html).toContain("색인함");
    // 영어 문장도 함께
    expect(html).toContain("Four desks you open right on the globe");
    expect(html).toContain("Public activity from three blocs of intelligence services");
  });

  it("SEC 01 물리 → 시장 시차 구조를 FIRMS · GPS · UKMTO/AIS · BGP 와 예측시장까지 구체적으로 잇는다", () => {
    const html = renderGate();
    expect(html).toContain("NASA FIRMS");
    expect(html).toContain("GPS JAM");
    expect(html).toContain("UKMTO · AIS");
    expect(html).toContain("GRID · BGP");
    expect(html).toContain("평시 기준선");
    expect(html).toContain("역매칭");
    expect(html).toContain("공개 적중 기록");
    // 움직이는 순서 — 물리 신호 → 예측시장 호가(Polymarket · Kalshi) → 언론 속보
    expect(html).toContain('data-landing-section="lead-loop"');
    expect(html).toContain("물리 신호");
    expect(html).toContain("예측시장 호가");
    expect(html).toContain("Polymarket · Kalshi");
    expect(html).toContain("언론 속보");
    // 과장하지 않는다 — 투자 조언 아님을 명시
    expect(html).toContain("투자를 권하지 않습니다");
    expect(html).toContain("This is not");
    expect(html).toContain("investment advice");
    // 한영 제목 짝
    expect(html).toContain("Physical signals move before the headlines do");
  });

  it("768px 미만 모바일은 기존 언어 선택 창(LanguagePickButtons)을 그대로 둔다", () => {
    const src = read("src/components/LanguageGateOverlay.tsx");
    expect(src).toContain('import { LanguagePickButtons } from "@/components/LanguagePickButtons";');
    expect(src).toContain("const isCompactViewport = useMobileFeedViewport();");
    expect(src).toContain("if (isCompactViewport) {");
    expect(src).toContain('data-language-gate="compact"');
    expect(src).toContain("<LanguagePickButtons lang={lang} onChange={onSelect} size=\"hero\" />");
  });

  it("스크롤 커튼 — 히어로는 뒤에 고정되고 본문이 z-10으로 덮으며, 영상은 --landing-curtain으로 어두워져 사라진다", () => {
    const html = renderGate();
    // 커튼 본문이 히어로보다 높은 층(z-10)에 있고 불투명 배경으로 덮는다
    expect(html).toMatch(/<div[^>]*class="relative z-10 bg-\[#03070f\]"[^>]*data-landing-curtain/);
    expect(html).toContain("landing-terminal-hero-media");
    expect(html).toContain("landing-terminal-hero-shade");

    const src = read("src/components/LanguageGateOverlay.tsx");
    const css = read("src/app/globals.css");
    // 스크롤 연동은 CSS 변수 + requestAnimationFrame + passive 스크롤 리스너
    expect(src).toContain("window.requestAnimationFrame(update)");
    expect(src).toContain('container.addEventListener("scroll", schedule, { passive: true })');
    expect(src).toContain('stage.style.setProperty("--landing-curtain"');
    expect(src).toContain("container.removeEventListener(\"scroll\", schedule)");
    // 스크롤 핸들러에서 React 상태를 바꿔 리렌더하지 않는다 — useState는 랜딩 언어 모드 + 영상 소리 토글 + 모바일 음소거 판별 + 라이브 파이프라인(활성 단계·모션 줄이기) 다섯뿐 (영상 화질 티어는 히어로에서 빠졌다)
    expect((src.match(/useState(?:<[^>]*>)?\(/g) ?? []).length).toBe(5);
    expect(src).not.toContain("setScroll");
    expect(src).not.toContain("scrollProgress");
    // 페이드아웃은 opacity·transform(합성 레이어)만 쓴다
    expect(css).toMatch(/\.landing-terminal-hero-media\s*\{[^}]*opacity:\s*calc\(1 - var\(--landing-curtain/);
    expect(css).toMatch(/\.landing-terminal-hero-media\s*\{[^}]*transform:\s*scale\(calc\(1 - 0\.05 \* var\(--landing-curtain/);
    expect(css).toMatch(/\.landing-terminal-hero-shade\s*\{[^}]*opacity:\s*calc\(var\(--landing-curtain/);
    // 전체화면 영상 레이어에 will-change를 상시 걸지 않는다 — GPU 층을 상시 점유한다
    expect(css).not.toMatch(/\.landing-terminal-hero-media\s*\{[^}]*will-change\s*:/);
  });

  it("스크롤 텍스트 필 — '극단적인 팩트주의' 선언문이 어두운 회색(0.25)에서 흰색(1.0)으로 한 구절씩 켜진다", () => {
    const html = renderGate();
    expect(html).toContain("data-landing-statement");
    expect(html).toContain("data-landing-fill-section");
    expect(html).toContain("data-landing-fill-line");
    expect(LANDING_FACT_STATEMENT_KO).toBe(
      "극단적인 팩트주의 — 추측·선동은 빼고 1차 원문·물리 센서·시장 호가만 대조한다",
    );
    expect(html).toContain("극단적인 팩트주의 —");
    expect(html).toContain("추측·선동은 빼고");
    expect(html).toContain("1차 원문·물리 센서·시장 호가만 대조한다");
    expect(html).toContain('aria-label="극단적인 팩트주의 — 추측·선동은 빼고 1차 원문·물리 센서·시장 호가만 대조한다"');
    // 한/영 병기
    expect(html).toContain("Extreme fact discipline —");
    expect(html).toContain("no speculation, no incitement");
    expect(html).toContain("cross-check primary records, physical sensors and market quotes only");
    expect((html.match(/data-landing-fill-line/g) ?? []).length).toBe(LANDING_FACT_STATEMENT_LINES.length);

    const src = read("src/components/LanguageGateOverlay.tsx");
    const css = read("src/app/globals.css");
    expect(src).toContain('section.style.setProperty("--landing-fill"');
    expect(src).toContain("--landing-fill-i");
    // 0.25(어두운 회색)에서 1(선명한 흰색)까지 clamp
    expect(css).toMatch(/\.landing-terminal-fill-line\s*\{[^}]*opacity:\s*clamp\(\s*0\.25,/);
    expect(css).toMatch(/\.landing-terminal-fill-line\s*\{[^}]*var\(--landing-fill, 0\) \* var\(--landing-fill-steps/);
    expect(css).toMatch(/\.landing-terminal-fill-line\s*\{[^}]*will-change:\s*opacity/);
  });

  it("고정 카드 스택 — 01 물리 포착 → 02 평시 배수(×N.N) → 03 시장 시차 → 04 1차 원문이 포개지며 이전 카드가 scale 0.94로 물러난다", () => {
    const html = renderGate();
    expect(html).toContain("data-landing-stack");
    expect(html).toContain("data-landing-stack-card");
    expect((html.match(/data-landing-stack-card/g) ?? []).length).toBe(4);
    expect(LANDING_FLOW_CARDS.map((card) => card.n)).toEqual(["01", "02", "03", "04"]);
    expect(LANDING_FLOW_CARDS[0]!.ko).toBe("물리 포착");
    expect(LANDING_FLOW_CARDS[1]!.ko).toBe("평시 배수(×N.N)");
    expect(LANDING_FLOW_CARDS[2]!.ko).toBe("시장 시차");
    expect(LANDING_FLOW_CARDS[3]!.ko).toBe("1차 원문");
    for (const card of LANDING_FLOW_CARDS) {
      expect(html).toContain(card.ko);
      expect(html).toContain(card.en);
      expect(html).toContain(card.koBody);
    }
    // 카드마다 sticky로 고정되고 층이 쌓인다
    expect(html).toContain("landing-terminal-stack-card");
    expect(html).toContain("sticky");

    const src = read("src/components/LanguageGateOverlay.tsx");
    const css = read("src/app/globals.css");
    expect(src).toContain('current.style.setProperty("--stack-recede"');
    expect(src).toContain('data-landing-stack-card');
    // scale 1 → 0.94 (1 - 0.06) 물러남
    expect(css).toMatch(/\.landing-terminal-stack-card\s*\{[^}]*transform:\s*scale\(calc\(1 - 0\.06 \* var\(--stack-recede/);
    expect(css).toMatch(/\.landing-terminal-stack-card\s*\{[^}]*transform-origin:\s*center top/);
  });

  it("모션 줄이기 설정에서는 스크롤 연출을 멈추고 정적 상태로 둔다 — 영상 자동재생은 끊지 않는다", () => {
    const src = read("src/components/LanguageGateOverlay.tsx");
    const css = read("src/app/globals.css");
    expect(src).toContain('window.matchMedia("(prefers-reduced-motion: reduce)")');
    expect(src).toContain("writeStaticState");
    expect(src).toContain('stage.style.setProperty("--landing-fill", "1")');
    // CSS에서도 정적 상태를 보장한다
    expect(css).toContain(".landing-terminal-hero-media {\n    opacity: 1;\n    transform: none;");
    expect(css).toContain(".landing-terminal-fill-line {\n    opacity: 1;");
    expect(css).toContain(".landing-terminal-stack-card {\n    transform: none;\n    opacity: 1;");
  });

  it("SEC 00-A는 상단 여백 pt-10으로 줄여 75vh 히어로 아래에서 제목과 1 시장 캡처 상단이 피크한다", () => {
    const html = renderGate();
    const sectionTag = html.match(/<section[^>]*data-landing-section="three-views"[^>]*>/)?.[0] ?? "";
    expect(sectionTag).toContain("pt-10");
    expect(sectionTag).not.toContain("pt-20");
    // 카드 — 1 시장 풀폭(가장 큰 히어로 카드) + 2 예측 · 3 전황 2열 + 4 인프라 풀폭(모바일 1열), 카드 전체가 누르면 onSelect(mode)
    expect(html).toContain('data-landing-views-cards');
    expect(html).toMatch(/grid-cols-1 gap-4 md:grid-cols-2/);
    const src = read("src/components/LanguageGateOverlay.tsx");
    expect(src).toContain("onOpen={() => onSelect(mode)}");
    expect(src).toContain("<LandingViewCard");
    // 캡처 위에 글자를 얹지 않는다 — 카드 안은 위 <img>만, 아래 어두운 단색 캡션 바(border-t + bg-[#060911])
    expect((html.match(/data-landing-view-caption=/g) ?? []).length).toBe(4);
    expect(html).toContain("border-t border-white/10 bg-[#060911]");
    expect(html.indexOf('data-landing-view-shot="3"')).toBeLessThan(html.indexOf('data-landing-view-caption="3"'));
    expect(src).not.toContain("pointer-events-none absolute inset-x-0 bottom-0");
    // 예전 「먼저 온 속보는 자주 틀립니다.」 계열 문구는 이 랜딩에 없다 — 확정 카피로 교체
    expect(src).not.toContain("먼저 온 속보는");
  });

  it("랜딩 미디어 자산이 public/media에 있고 워커 25MiB 상한 안에 있다", () => {
    // 히어로 배경 — ISS 시선 지구 정지 컷(2026-12-31). WebP가 기본, JPEG는 폴백
    expect(existsSync(`public${LANDING_HERO_IMAGE_WEBP_SRC}`)).toBe(true);
    expect(existsSync(`public${LANDING_HERO_IMAGE_FALLBACK_SRC}`)).toBe(true);
    const webpSize = statSync(`public${LANDING_HERO_IMAGE_WEBP_SRC}`).size;
    const jpgSize = statSync(`public${LANDING_HERO_IMAGE_FALLBACK_SRC}`).size;
    expect(webpSize).toBeGreaterThan(20_000);
    // 예전 1080p 영상 한 장(9.2MB)보다 두 폴백을 합쳐도 200KB 아래 — 대역폭 부담을 최소화한다
    expect(webpSize).toBeLessThan(120_000);
    expect(jpgSize).toBeLessThan(160_000);
    expect(webpSize + jpgSize).toBeLessThan(250_000);
    // 되돌리기용 옛 영상 자산은 그대로 남아 있다
    expect(LANDING_GLOBE_VIDEO_SRC).toBe("/media/landing-globe-360.mp4");
    expect(LANDING_GLOBE_POSTER_SRC).toBe("/media/landing-globe-poster.jpg");
    expect(LANDING_LOOP_AUDIO_SRC).toBe("/media/landing-globe-360-loop.flac");
    const video = `public${LANDING_GLOBE_VIDEO_SRC}`;
    const poster = `public${LANDING_GLOBE_POSTER_SRC}`;
    const loopAudio = `public${LANDING_LOOP_AUDIO_SRC}`;
    expect(existsSync(video)).toBe(true);
    expect(existsSync(poster)).toBe(true);
    expect(existsSync(loopAudio)).toBe(true);
    expect(statSync(video).size).toBeLessThan(25 * 1024 * 1024);
    expect(statSync(loopAudio).size).toBeLessThan(25 * 1024 * 1024);
    expect(statSync(poster).size).toBeGreaterThan(10_000);
    // SEC 00-A 실서버 캡처 4장 — 1600×900 WebP(품질 86), 카드 한 장당 400KB 미만
    for (const key of LANDING_VIEW_CARD_ORDER) {
      expect(LANDING_VIEW_SHOT_SRC[key]).toBe(
        `/media/landing-view-${{ "1": "markets", "2": "prediction", "3": "conflict", "4": "infra" }[key]}.webp`,
      );
      const shot = `public${LANDING_VIEW_SHOT_SRC[key]}`;
      expect(existsSync(shot)).toBe(true);
      expect(statSync(shot).size).toBeGreaterThan(30_000);
      expect(statSync(shot).size).toBeLessThan(400_000);
    }
  });
});

describe("랜딩 [ KO | EN ] 세그먼트 스위치 — 스위치·한↔영 크기 반전", () => {
  it("orderLandingPair — ko 모드는 한국어가 primary, en 모드는 영어가 primary(크기 반전)", () => {
    expect(orderLandingPair(false, "한국어", "English")).toEqual({
      primary: "한국어",
      secondary: "English",
      primaryLang: "ko",
      secondaryLang: "en",
    });
    expect(orderLandingPair(true, "한국어", "English")).toEqual({
      primary: "English",
      secondary: "한국어",
      primaryLang: "en",
      secondaryLang: "ko",
    });
  });

  it("헤더 상단 바 우측 끝에 슬림 [ KO | EN ] 세그먼트 스위치를 둔다 — 둥근 토글 아님·중앙 엠블럼 대칭 유지", () => {
    const html = renderGate("ko");
    const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
    expect(header).toContain('data-landing-lang-switch');
    expect(header).toContain('role="group"');
    expect(header).toContain('aria-label="랜딩 언어"');
    expect(header).toContain('data-landing-lang-switch-btn="ko"');
    expect(header).toContain('data-landing-lang-switch-btn="en"');
    // 헤더 3단 그리드(중앙 C안 엠블럼 대칭) 유지 + 스위치는 상태 표기 오른쪽(우측 끝)
    expect(header).toContain("grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]");
    expect(header).toContain('data-landing-emblem="topbar"');
    expect(header.indexOf('data-landing-lang-switch')).toBeGreaterThan(header.indexOf("ACCESS / 01"));

    const btnKo = header.match(/<button[^>]*data-landing-lang-switch-btn="ko"[^>]*>/)?.[0] ?? "";
    const btnEn = header.match(/<button[^>]*data-landing-lang-switch-btn="en"[^>]*>/)?.[0] ?? "";
    expect(btnKo).toContain('aria-pressed="true"');
    expect(btnKo).toContain('aria-label="한국어 — 랜딩을 한국어로 전환"');
    expect(btnEn).toContain('aria-pressed="false"');
    expect(btnEn).toContain('aria-label="영어 — 랜딩을 영어로 전환"');
    expect(btnKo).toContain('data-landing-lang-switch-active="true"');
    expect(btnEn).toContain('data-landing-lang-switch-active="false"');

    // 슬림 플랫 다크 터미널 세그먼트 — 얇은 slate 박스, 둥근 iOS 알약 아님
    const start = header.indexOf('role="group"');
    const end = header.indexOf("</div>", header.indexOf('data-landing-lang-switch-btn="en"'));
    const switchBlock = header.slice(start, end);
    expect(switchBlock).toContain("border-slate-700/70");
    expect(switchBlock).toContain("font-mono");
    expect(switchBlock).toContain("bg-slate-700/45");
    expect(switchBlock).toContain("text-slate-100");
    expect(switchBlock).toContain("text-slate-400/50");
    expect(switchBlock).toContain("|");
    expect(switchBlock).not.toMatch(/rounded/);

    // en 모드에서는 EN이 눌림으로 표시되고 라벨도 영어
    const htmlEn = renderGate("en");
    const headerEn = htmlEn.slice(htmlEn.indexOf("<header"), htmlEn.indexOf("</header>"));
    expect(headerEn).toContain('aria-label="Landing page language"');
    const enBtnKo = headerEn.match(/<button[^>]*data-landing-lang-switch-btn="ko"[^>]*>/)?.[0] ?? "";
    const enBtnEn = headerEn.match(/<button[^>]*data-landing-lang-switch-btn="en"[^>]*>/)?.[0] ?? "";
    expect(enBtnKo).toContain('aria-pressed="false"');
    expect(enBtnEn).toContain('aria-pressed="true"');
  });

  it("한국어 모드(ko) — 한국어가 큰 primary, 영어가 작은 secondary", () => {
    const html = renderGate("ko");
    const primaries = html.match(/data-landing-lang-role="primary" data-landing-lang="ko"/g) ?? [];
    const secondaries = html.match(/data-landing-lang-role="secondary" data-landing-lang="en"/g) ?? [];
    expect(primaries.length).toBeGreaterThan(15);
    expect(secondaries.length).toBe(primaries.length);
    expect(html).not.toContain('data-landing-lang-role="primary" data-landing-lang="en"');
    expect(html).not.toContain('data-landing-lang-role="secondary" data-landing-lang="ko"');

    // 스크롤 선언문 — 한국어가 lg:text-5xl 큰 글씨, 영어가 text-meta 작은 글씨
    const koPrimary = html.match(
      /<span class="([^"]*)" data-landing-lang-role="primary" data-landing-lang="ko">극단적인 팩트주의 —<\/span>/,
    )?.[1];
    expect(koPrimary).toContain("lg:text-5xl");
    expect(koPrimary).not.toContain("font-en");
    const enSecondary = html.match(
      /<span class="([^"]*)" data-landing-lang-role="secondary" data-landing-lang="en">Extreme fact discipline —<\/span>/,
    )?.[1];
    expect(enSecondary).toContain("text-meta");
    expect(enSecondary).toContain("font-en");
    expect(enSecondary).not.toContain("text-5xl");

    // 섹션 제목 — 한국어 h2 큼, 영어 p 작음
    expect(html).toMatch(
      /<h2 id="landing-why-title" class="mt-4[^"]*text-2xl[^"]*" data-landing-lang-role="primary" data-landing-lang="ko">속보가 나오기 전에, 물리 신호가 먼저 움직입니다<\/h2>/,
    );
    expect(html).toMatch(
      /<p class="mt-1\.5[^"]*text-meta[^"]*font-en" data-landing-lang-role="secondary" data-landing-lang="en">Physical signals move before the headlines do<\/p>/,
    );
  });

  it("영어 모드(en) — 영어가 큰 primary, 한국어가 작은 secondary로 한↔영 반전", () => {
    const html = renderGate("en");
    const primaries = html.match(/data-landing-lang-role="primary" data-landing-lang="en"/g) ?? [];
    const secondaries = html.match(/data-landing-lang-role="secondary" data-landing-lang="ko"/g) ?? [];
    expect(primaries.length).toBeGreaterThan(15);
    expect(secondaries.length).toBe(primaries.length);
    expect(html).not.toContain('data-landing-lang-role="primary" data-landing-lang="ko"');
    expect(html).not.toContain('data-landing-lang-role="secondary" data-landing-lang="en"');

    // 스크롤 선언문 — 영어가 lg:text-5xl 큰 글씨(font-en), 한국어가 text-meta 작은 글씨
    const enPrimary = html.match(
      /<span class="([^"]*)" data-landing-lang-role="primary" data-landing-lang="en">Extreme fact discipline —<\/span>/,
    )?.[1];
    expect(enPrimary).toContain("lg:text-5xl");
    expect(enPrimary).toContain("font-en");
    const koSecondary = html.match(
      /<span class="([^"]*)" data-landing-lang-role="secondary" data-landing-lang="ko">극단적인 팩트주의 —<\/span>/,
    )?.[1];
    expect(koSecondary).toContain("text-meta");
    expect(koSecondary).not.toContain("font-en");
    expect(koSecondary).not.toContain("text-5xl");

    // 섹션 제목 — 영어 h2 큼, 한국어 p 작음
    expect(html).toMatch(
      /<h2 id="landing-why-title" class="mt-4[^"]*text-2xl[^"]*font-en" data-landing-lang-role="primary" data-landing-lang="en">Physical signals move before the headlines do<\/h2>/,
    );
    expect(html).toMatch(
      /<p class="mt-1\.5[^"]*text-meta[^"]*" data-landing-lang-role="secondary" data-landing-lang="ko">속보가 나오기 전에, 물리 신호가 먼저 움직입니다<\/p>/,
    );

    // 카드·모듈·신뢰·CTA 등 paired KO+EN 줄 모두 반전 — 한국어 큰 primary 0건
    expect(html).toContain("Four desks you open right on the globe");
    expect(html).toContain("Primary records");
  });

  it("스위치는 기존 랜딩 언어 저장 경로(publishLandingLanguage)로 즉시 기록한다", () => {
    const src = read("src/components/LanguageGateOverlay.tsx");
    expect(src).toContain('import { publishLandingLanguage } from "@/lib/landingLanguage";');
    expect(src).toContain("const handleLandingLangSwitch = useCallback((next: LabelLanguage) => {");
    expect(src).toContain("publishLandingLanguage(next);");
    expect(src).toContain('onClick={() => handleLandingLangSwitch("ko")}');
    expect(src).toContain('onClick={() => handleLandingLangSwitch("en")}');
    // 입장 버튼은 기존 그대로(onSelect) 유지된다
    expect((src.match(/onClick=\{\(\) => onSelect\("ko"\)\}/g) ?? []).length).toBe(2);
    expect((src.match(/onClick=\{\(\) => onSelect\("en"\)\}/g) ?? []).length).toBe(2);
  });
});
