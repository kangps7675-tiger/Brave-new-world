/**
 * 랜딩 히어로 배경 — ISS(국제우주정거장)에서 내려다본 지구 정지 컷 (2026-12-31 승인 시안).
 *
 * ── 왜 영상에서 정지 컷으로 바꿨나 ──────────────────────────────────
 * 예전 히어로는 360° 지구본 영상이었다(1080p 9.2MB · 1440p 14.8MB · 2160p 21.9MB, 기기별 자동 선택).
 * 지구본 모형 위에 궤도선·표적 원·두꺼운 파란 후광이 얹힌 "SF 네온" 톤이라, 강필성 님이 승인한
 * **ISS 실사 시안**(칠흑 우주, 지평선을 따라 얇고 선명한 푸른 대기 띠, 깊은 네이비 바다, 따뜻한 호박빛
 * 야간 도시 불빛)과 결이 달랐다. 같은 시안을 정지 컷 한 장으로 쓰면:
 *  - 첫 화면이 영상 디코더·플레이어 정책(자동재생 차단·코덱·저전력 모드)과 무관하게 항상 같은 톤으로 뜬다.
 *  - 전송량이 1080p 영상 9.2MB → WebP 71KB(1/130)로 줄어 대역폭·메모리·디코더 부담이 사실상 사라진다.
 *  - 스크롤 커튼(`--landing-curtain`)·상하단 스크림·히어로 구조는 예전 그대로 재사용한다.
 *
 * ── 파일 ─────────────────────────────────────────────────────────
 * 원본: `downloads/iss-earth-concept.png` 1344×756 PNG(1,323,973B = 1,293KB).
 *   → `public/media/landing-iss-earth.webp` 1344×756, 품질 78, 72,644B(71KB) — 기본
 *   → `public/media/landing-iss-earth.jpg`  1344×756, 품질 80 progressive, 115,602B(113KB) — WebP를 못 읽는
 *     브라우저 폴백(`<picture>`의 `<img src>`). 어느 쪽이든 같은 장면이라 로딩 중·실패 시 화면이 비지 않는다.
 * 히어로 배경음(BGM, 28.5초 Web Audio 루프)과 「영상 소리」 토글은 영상과 무관하게 그대로 동작한다.
 */

export const LANDING_HERO_IMAGE_WEBP_SRC = "/media/landing-iss-earth.webp";
export const LANDING_HERO_IMAGE_FALLBACK_SRC = "/media/landing-iss-earth.jpg";
export const LANDING_HERO_IMAGE_WIDTH = 1344;
export const LANDING_HERO_IMAGE_HEIGHT = 756;
/** 장식 배경이라 대체 텍스트는 비운다(스크린리더는 히어로 제목·본문을 읽는다) */
export const LANDING_HERO_IMAGE_ALT = "";
