import { existsSync, readFileSync, statSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  LANDING_GLOBE_POSTER_SRC,
  LANDING_GLOBE_VIDEO_SRC,
  LANDING_VIDEO_VOLUME,
  LanguageGateOverlay,
} from "@/components/LanguageGateOverlay";

const read = (rel: string) => readFileSync(rel, "utf8");

function renderGate(lang: "ko" | "en" = "ko"): string {
  return renderToStaticMarkup(
    createElement(LanguageGateOverlay, { lang, onSelect: () => undefined }),
  );
}

describe("LanguageGateOverlay — 360° 지구본 풀스크린 히어로(미니 블룸버그 터미널)", () => {
  it("기존 대화상자 계약(role·aria-modal·aria-labelledby·overflow-y-auto)을 유지한다", () => {
    const html = renderGate();
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="lang-gate-title"');
    expect(html).toContain('id="lang-gate-title"');
    expect(html).toContain("overflow-y-auto");
    // 제목은 상단 바의 보이는 브랜드명 — e2e가 #lang-gate-title 가시성으로 게이트를 찾는다
    expect(html).toMatch(/<h1[^>]*id="lang-gate-title"[^>]*>VerdictGlobe<\/h1>/);
  });

  it("100vh 첫 화면을 360° 지구본 영상이 온전히 채운다 — 무음·반복·인라인 자동재생 + 포스터", () => {
    const html = renderGate();
    expect(html).toContain("data-landing-hero");
    expect(html).toContain("min-h-screen");
    expect(html).toContain(`src="${LANDING_GLOBE_VIDEO_SRC}"`);
    expect(html).toContain(`poster="${LANDING_GLOBE_POSTER_SRC}"`);
    expect(html).toMatch(/<video[^>]*\bautoplay=""/i);
    expect(html).toMatch(/<video[^>]*\bmuted=""/i);
    expect(html).toMatch(/<video[^>]*\bloop=""/i);
    expect(html).toMatch(/<video[^>]*\bplaysinline=""/i);
    expect(html).toContain("object-cover");
    // 상·하단 가장자리만 살짝 어둡게 — 가운데 지구본을 덮는 비네트 카드 없음
    expect(html).toContain("bg-gradient-to-b");
    expect(html).toContain("bg-gradient-to-t");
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
    expect(html).not.toContain("VERDICTGLOBE · GEOPOLITICAL LEAD TERMINAL");
    expect(html).not.toContain("backdrop-blur-xl");

    const src = read("src/components/LanguageGateOverlay.tsx");
    expect(src).not.toContain("LeadSignalSparkline");
    expect(src).not.toContain("HERO_CHIPS");
    expect(src).not.toContain("cv-lead-signal");
    // 지구본을 가리지 않는 빈 무대가 중앙을 맡는다
    expect(html).toContain('class="relative z-10 flex-1"');
  });

  it("얇은 상단 바에 로고·터미널 상태를 얹는다", () => {
    const html = renderGate();
    expect(html).toContain("VerdictGlobe");
    expect(html).toContain("GEOPOLITICAL INTELLIGENCE");
    expect(html).toContain("TERMINAL READY");
    expect(html).toContain("ACCESS / 01");
  });

  it("하단 바에 1클릭 입장 버튼과 스크롤 힌트를 두고 ko/en을 그대로 부른다", () => {
    const html = renderGate();
    expect(html).toContain('data-language-cta="ko"');
    expect(html).toContain('data-language-cta="en"');
    expect(html).toContain('data-language-cta="ko-bottom"');
    expect(html).toContain('data-language-cta="en-bottom"');
    expect(html).toContain("한국어로 들어가기");
    expect(html).toContain("Enter in English");
    expect(html).toContain("↓ 아래에서 작동 구조 보기");
    expect(html).toContain("한국어로 터미널 열기");
    expect(html).toContain("Open Terminal in English");

    const src = read("src/components/LanguageGateOverlay.tsx");
    expect((src.match(/onClick=\{\(\) => onSelect\("ko"\)\}/g) ?? []).length).toBe(2);
    expect((src.match(/onClick=\{\(\) => onSelect\("en"\)\}/g) ?? []).length).toBe(2);
  });

  it("영상 소리 토글은 처음엔 무음 표시이고 누르면 켜짐 표시로 바뀐다", () => {
    const html = renderGate();
    expect(html).toContain("data-landing-video-sound-toggle");
    expect(html).toContain('data-video-sound-state="muted"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('aria-label="영상 소리 켜기"');
    expect(html).toContain("영상 소리");
    const src = read("src/components/LanguageGateOverlay.tsx");
    expect(src).toContain('data-video-sound-state={videoSoundOn ? "on" : "muted"}');
    expect(src).toContain("<SpeakerIcon muted={!videoSoundOn} />");
    expect(src).toContain('aria-label={videoSoundOn ? "영상 소리 끄기" : "영상 소리 켜기"}');
    expect(LANDING_VIDEO_VOLUME).toBe(0.4);
  });

  it("분위기는 모노스페이스·tabular-nums·1px 보더·앰버/에메랄드/시안 틱 컬러로만 낸다", () => {
    const src = read("src/components/LanguageGateOverlay.tsx");
    expect(src).toContain("font-mono");
    expect(src).toContain("tabular-nums");
    expect(src).toContain("border-white/10");
    expect(src).toContain("bg-emerald-400");
    expect(src).toContain("text-amber-300/90");
    expect(src).toContain("text-sky-300");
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

  it("모션 줄이기 설정과 무관하게 영상이 항상 무음 자동재생된다 — 정지 포스터로 멈추지 않는다", () => {
    const html = renderGate();
    expect(html).toContain("data-landing-globe-video");
    expect(html).not.toContain("data-landing-globe-poster");
    expect(html).toMatch(/<video[^>]*\bpreload="auto"/i);
    const src = read("src/components/LanguageGateOverlay.tsx");
    // 모션 줄이기 분기로 영상을 정지 포스터로 바꿔치기하지 않는다(2026-12-20 지시)
    expect(src).not.toContain("useReducedMotion");
    expect(src).not.toContain("reducedMotion ? (");
    expect(src).not.toContain("!reducedMotion ? (");
    // 영상 소리 토글도 항상 보인다
    expect(src).toContain("data-landing-video-sound-toggle");
  });

  it("무음 자동재생을 속성과 명시적 play() 재시도로 보강한다", () => {
    const src = read("src/components/LanguageGateOverlay.tsx");
    // React는 muted를 프로퍼티로만 넣는다 → HTML 속성까지 박는다 (Safari·iOS·인앱 브라우저)
    expect(src).toContain('el.setAttribute("muted", "")');
    expect(src).toContain("el.defaultMuted = true;");
    expect(src).toContain("el.playsInline = true;");
    expect(src).toContain("video.setAttribute(\"muted\", \"\");");
    expect(src).toContain("video.defaultMuted = true;");
    // autoplay 속성에만 맡기지 않고 즉시·미디어 이벤트·가시성 복귀·첫 입력마다 다시 시도
    expect(src).toContain("video.play()");
    expect(src).toContain('"loadedmetadata"');
    expect(src).toContain('"canplay"');
    expect(src).toContain('"visibilitychange"');
    expect(src).toContain('"pointerdown"');
    expect(src).toContain('"touchstart"');
    expect(src).toContain('video.addEventListener("pause", onPause)');
    // 소리를 켜지 않은 동안은 항상 muted=true로 시도한다
    expect(src).toContain("if (!soundOnRef.current) {");
  });

  it("히어로 상단 바에 베타 버전임을 한눈에 보이게 명시한다", () => {
    const html = renderGate();
    const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
    expect(header).toContain("data-landing-beta-badge");
    expect(header).toContain(">BETA<");
    expect(header).toMatch(/<h1[^>]*id="lang-gate-title"[^>]*>VerdictGlobe<\/h1>/);
    // 블룸버그 터미널 톤 — 모노스페이스 · 앰버 틱 컬러 · 1px 보더
    expect(header).toContain("font-mono");
    expect(header).toContain("border-amber-300/60");
    expect(header).toContain("text-amber-200");
    // 하단 바·모바일 압축 게이트에도 베타 표기
    expect(html).toContain("VG / 01 · GEOPOLITICAL LEAD TERMINAL · BETA");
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

  it("랜딩 미디어 자산이 public/media에 있고 워커 25MiB 상한 안에 있다", () => {
    expect(LANDING_GLOBE_VIDEO_SRC).toBe("/media/landing-globe-360.mp4");
    expect(LANDING_GLOBE_POSTER_SRC).toBe("/media/landing-globe-poster.jpg");
    const video = `public${LANDING_GLOBE_VIDEO_SRC}`;
    const poster = `public${LANDING_GLOBE_POSTER_SRC}`;
    expect(existsSync(video)).toBe(true);
    expect(existsSync(poster)).toBe(true);
    expect(statSync(video).size).toBeLessThan(25 * 1024 * 1024);
    expect(statSync(poster).size).toBeGreaterThan(10_000);
  });
});
