"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { LanguagePickButtons } from "@/components/LanguagePickButtons";
import { VerdictGlobeEmblemSymbol } from "@/components/VerdictGlobeEmblem";
import { brandName } from "@/lib/brand";
import { publishLandingLanguage } from "@/lib/landingLanguage";
import { LandingLoopAudio } from "@/lib/landingLoopAudio";
import {
  detectLandingVideoTier,
  initialLandingVideoTier,
  landingVideoSrcForTier,
  previousLandingVideoTier,
  type LandingVideoTier,
} from "@/lib/landingVideoQuality";
import { holdLandingSound } from "@/lib/landingSoundGate";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { zc } from "@/lib/uiStack";
import { useDialog } from "@/hooks/useDialog";
import { useMobileFeedViewport } from "@/hooks/useMobileFeedViewport";

type LanguageGateOverlayProps = {
  lang: LabelLanguage;
  onSelect: (lang: LabelLanguage) => void;
};

/**
 * 랜딩 배경 — 15초 360° 지구본 루프 영상(항상 무음) + 첩보 스릴러·냉전 해군 작전실 톤 무결점 루프 음악(Web Audio, 28.5초).
 * 영상은 정확히 15.000초(720,000표본 @48kHz) 무한 루프이고, 음악은 28.5초(1,368,000표본 @48kHz)
 * 첩보 스릴러·냉전 해군 작전실 톤 BGM을 `LandingLoopAudio`가 AudioBufferSourceNode.loop로 표본 단위 무한 루프한다.
 * 영상 화질은 기기·회선에 따라 720p/1080p/1440p/2160p 4단 트랙에서 자동 선택한다
 * (`landingVideoQuality.ts`). 첫 렌더부터 감지한 트랙으로 시작한다 — 데스크톱 일반 진입 기본은
 * 1080p(고사양은 1440p·2160p), 모바일·데이터 절약·저속 회선은 720p. 재생 오류 시 한 단계씩 내려간다.
 */
export { LANDING_GLOBE_VIDEO_SRC } from "@/lib/landingVideoQuality";
export const LANDING_GLOBE_POSTER_SRC = "/media/landing-globe-poster.jpg";
/** 영상 소리를 켰을 때의 기본 음량 — 배경음으로만 들리는 수준 (Web Audio 루프 게인) */
export const LANDING_VIDEO_VOLUME = 0.4;

/** 사용자가 명시적으로 음소거한 선택 — 다음 방문의 자동재생을 막는다 */
export const LANDING_SOUND_MUTED_STORAGE_KEY = "vg-landing-sound-muted";

/** 명시적 음소거를 기억했는가 (저장소를 못 쓰면 자동재생을 막지 않는다) */
export function readLandingSoundMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(LANDING_SOUND_MUTED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/** 명시적 음소거 선택을 기억한다 — 끄기를 누르면 다음 방문에도 소리가 나지 않는다 */
export function writeLandingSoundMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (muted) window.localStorage.setItem(LANDING_SOUND_MUTED_STORAGE_KEY, "1");
    else window.localStorage.removeItem(LANDING_SOUND_MUTED_STORAGE_KEY);
  } catch {
    /* 저장소를 못 쓰는 환경에서는 이번 방문에만 적용된다 */
  }
}

/** 스크롤 텍스트 필 — 히어로가 덮인 직후에 한 구절씩 켜지는 선언문 */
export const LANDING_FACT_STATEMENT_KO =
  "극단적인 팩트주의 — 추측·선동은 빼고 1차 원문·물리 센서·시장 호가만 대조한다";
export const LANDING_FACT_STATEMENT_LINES = [
  {
    ko: "극단적인 팩트주의 —",
    en: "Extreme fact discipline —",
  },
  {
    ko: "추측·선동은 빼고",
    en: "no speculation, no incitement",
  },
  {
    ko: "1차 원문·물리 센서·시장 호가만 대조한다",
    en: "cross-check primary records, physical sensors and market quotes only",
  },
] as const;

/** 고정 카드 스택 — 신호가 화면에 오르기까지 네 단계 */
export const LANDING_FLOW_CARDS = [
  {
    n: "01",
    ko: "물리 포착",
    en: "Physical capture",
    tag: "SIGNAL",
    koBody:
      "위성 열점(NASA FIRMS) · GPS 재밍 · 해상 항로(UKMTO · AIS) · 전력·BGP 이상이 평시 기준선을 넘는지 먼저 봅니다.",
    enBody:
      "Hotspots, GPS jamming, maritime anomalies and grid/BGP faults checked against their own baseline.",
  },
  {
    n: "02",
    ko: "평시 배수(×N.N)",
    en: "Baseline multiple",
    tag: "×N.N",
    koBody:
      "같은 신호가 평소보다 몇 배인지 ×N.N으로 계산합니다. 수치는 신호별 실측 기준선으로 냅니다.",
    enBody: "How many times above its own measured baseline the signal is, computed per signal.",
  },
  {
    n: "03",
    ko: "시장 시차",
    en: "Market lead/lag",
    tag: "LAG",
    koBody:
      "예측시장 호가(Polymarket · Kalshi)와 언론 속보가 물리 신호보다 늦는 간격을 시각과 함께 남깁니다.",
    enBody:
      "How far prediction-market quotes and headlines lag the physical signal, kept with timestamps.",
  },
  {
    n: "04",
    ko: "1차 원문",
    en: "Primary record",
    tag: "SOURCE",
    koBody:
      "정부·국제기구 1차 원문과 대조하고 원문으로 바로 가는 링크를 붙입니다. 확인되지 않은 것은 미확인으로 둡니다.",
    enBody:
      "Checked against primary government and international-organization records with direct links. Unconfirmed stays unconfirmed.",
  },
] as const;

/**
 * 랜딩 하단 라이브 파이프라인 상태 바 — 실제 수집 파이프라인 네 단계.
 * 약 2.4초 간격으로 활성 단계가 옮겨 가며 살아 있는 계기판처럼 보인다.
 */
export const LANDING_PIPELINE_STAGES = [
  { id: "adsb", code: "01", ko: "ADS-B 군용기", en: "ADS-B military" },
  { id: "ais", code: "02", ko: "AIS 해역", en: "AIS waters" },
  { id: "primary", code: "03", ko: "1차 원문 교차검증", en: "Primary records" },
  { id: "market", code: "04", ko: "예측시장·자산 연결", en: "Markets & assets" },
] as const;

/** 단계 활성 전환 간격(ms) — 2.2~2.5초 범위 */
export const LANDING_PIPELINE_INTERVAL_MS = 2400;

/** 클릭 시 이동할 작동 구조 섹션(SEC 00-B SIGNAL CHAIN) 제목 id */
export const LANDING_ARCHITECTURE_ANCHOR_ID = "landing-flow-title";

/** 히어로 「3모드 둘러보기」가 내려갈 3모드 절(SEC 00-A THREE VIEWS) 제목 id */
export const LANDING_VIEWS_ANCHOR_ID = "landing-views-title";

/**
 * 2026-12-28 A안 히어로 문구 — `인프라, 분쟁, 시장. 한 화면에.` / `Infra. Conflict. Markets. One screen.`
 *
 * `/` 360° 랜딩 히어로가 쓰는 문구다. 초록색 `/landing` 페이지의 `landingCopy.ts`와는 따로 둔다
 * (그 페이지는 되돌렸다). 상단 KO | EN 토글에서 고른 언어 하나만 보여 준다.
 *
 * 숫자는 코드에서 확인한 값만 쓴다: 공식 LIVE 21곳(`OFFICIAL_LIVE_AUTO_CHANNELS` = 중앙은행 5 +
 * 정부기관 16), S&P 500 503종목(`SP500_CONSTITUENTS`), 선물 19·옵션·변동성 6·중국주식 9타일
 * (`TRADER_WALL_MARKET_PANELS`). `LanguageGateOverlay.test.ts`가 코드의 실제 수와 대조한다.
 * 매수·매도·수익 보장 뉘앙스는 쓰지 않고, 시장 화면은 읽기 전용이라고 적는다.
 */
export type LandingHeroCopy = {
  titleLead: string;
  titleAccent: string;
  titleTrail: string;
  body: string;
  ctaOpen: string;
  ctaModes: string;
};

export const LANDING_HERO_COPY: Record<LabelLanguage, LandingHeroCopy> = {
  ko: {
    titleLead: "인프라, 분쟁, 시장.",
    titleAccent: "한 화면에",
    titleTrail: ".",
    body: "키 하나로 1 시장, 2 인프라, 3 분쟁을 오갑니다. 해저케이블·항로·에너지 인프라, 전선·드론·함정·교차검증, 15분 봉 차트 월·S&P 500 503종목 히트맵·공식 LIVE 21곳·폴리마켓·칼시 예측시장이 한 터미널에 다 있습니다.",
    ctaOpen: "지금 터미널 열기 (무료)",
    ctaModes: "3모드 둘러보기",
  },
  en: {
    titleLead: "Infra. Conflict. Markets.",
    titleAccent: "One screen",
    titleTrail: ".",
    body: "One key moves between 1 Markets, 2 Infra and 3 Conflict. Undersea cables and sea lanes, energy infrastructure, front lines, drones, ships and cross-checks, a 15-minute candle chart wall, a 503-stock S&P 500 heatmap, 21 official live channels and Polymarket · Kalshi prediction markets all sit in one terminal.",
    ctaOpen: "Open the terminal (free)",
    ctaModes: "See the 3 views",
  },
};

export type LandingViewsItem = {
  key: "1" | "2" | "3";
  label: string;
  tag: string;
  /** 카드 한 줄 설명 — 실서버 캡처 위에 한 줄로 읽힌다 */
  summary: string;
  /** 실서버 캡처의 대체 텍스트 */
  alt: string;
};

export type LandingViewsCopy = {
  title: string;
  /** 2026-12-28 사용자 확정 카피 — 「속보는 넘치지만, 근거 있는 판단은 드물죠.」 */
  lead: string;
  body: string;
  items: readonly LandingViewsItem[];
};

/**
 * SEC 00-A 카드 캡처 — 실서버 1920×1080 정지 화면을 1600×900 WebP(품질 86)로 줄여 `public/media/`에 둔다.
 * 원본 PNG(각 0.4~0.5MB)보다 가볍다(인프라 78KB · 분쟁 98KB · 시장 216KB).
 */
export const LANDING_VIEW_SHOT_SRC: Record<LandingViewsItem["key"], string> = {
  "1": "/media/landing-view-markets.webp",
  "2": "/media/landing-view-infra.webp",
  "3": "/media/landing-view-conflict.webp",
};

/** SEC 00-A 카드 순서 — 매일 켜 두는 1 시장(트레이딩 월)을 맨 위 풀폭으로, 2 인프라·3 분쟁은 아래 2열 */
export const LANDING_VIEW_CARD_ORDER = ["1", "2", "3"] as const;

/**
 * 「3모드 둘러보기」가 내려가는 SEC 00-A — 1 시장 풀폭 → 2 인프라 · 3 분쟁 2열.
 * 상단 KO | EN 토글에서 고른 언어 하나만 보여 준다(히어로와 같은 단일 언어 규칙).
 */
export const LANDING_VIEWS_COPY: Record<LabelLanguage, LandingViewsCopy> = {
  ko: {
    title: "키 하나로 오가는 세 화면.",
    lead: "속보는 넘치지만, 근거 있는 판단은 드물죠.",
    body: "1 시장 · 2 인프라 · 3 분쟁. 같은 지구본 위에서 숫자 키 하나로 오갑니다. 시장 화면은 읽기 전용이고 매매를 권하지 않습니다.",
    items: [
      {
        key: "1",
        label: "시장",
        tag: "트레이딩 월",
        summary:
          "15분 봉 차트 월 · S&P 500 503종목 히트맵 · 선물 19 · 옵션·변동성 6 · 중국주식 9타일 · 공식 LIVE 방송 21곳 · 폴리마켓·칼시",
        alt: "1 시장 모드 실서버 화면 — 15분 봉 차트 월, S&P 500 503종목 히트맵, 공식 LIVE 방송, 폴리마켓·칼시",
      },
      {
        key: "2",
        label: "인프라",
        tag: "OSINT 지도",
        summary: "해저케이블 · 해상 항로 · 에너지 시설 · 항공·선박 실측 위치",
        alt: "2 인프라 모드 실서버 화면 — 해저케이블·해상 항로·위성 열점이 깔린 지구본과 인프라 범례",
      },
      {
        key: "3",
        label: "분쟁",
        tag: "실시간",
        summary: "전선 · 드론 · 교차 검증 · 폴리마켓·칼시 연결",
        alt: "3 분쟁 모드 실서버 화면 — 진영색 지구본과 UKMTO·속보 교차검증 패널",
      },
    ],
  },
  en: {
    title: "Three views, one key.",
    lead: "Breaking news is everywhere. Grounded judgment is rare.",
    body: "1 Markets · 2 Infra · 3 Conflict. One number key moves between them. Markets is read-only and recommends no trades.",
    items: [
      {
        key: "1",
        label: "Markets",
        tag: "Trading Wall",
        summary:
          "15-minute candle chart wall · S&P 500 503-stock heatmap · 19 futures · 6 options/volatility · 9 China tiles · 21 official live channels · Polymarket · Kalshi",
        alt: "Markets mode live screen — 15-minute candle chart wall, 503-stock S&P 500 heatmap, official live channels and Polymarket · Kalshi",
      },
      {
        key: "2",
        label: "Infra",
        tag: "OSINT map",
        summary: "Undersea cables · sea lanes · energy sites · flights & ships",
        alt: "Infra mode live screen — a globe laid with undersea cables, sea lanes and thermal hotspots, with the infrastructure legend",
      },
      {
        key: "3",
        label: "Conflict",
        tag: "Live",
        summary: "Front lines · drones · cross-checks · Polymarket · Kalshi links",
        alt: "Conflict mode live screen — a faction-colored globe with the UKMTO and cross-checked news panel",
      },
    ],
  },
};

/** 섹션 1 — 물리 신호가 먼저 움직이는 네 갈래 (제품 레이어에 있는 소스만) */
const PHYSICAL_SIGNALS = [
  {
    ko: "위성 열점",
    detail: "NASA FIRMS",
    en: "Satellite hotspots",
    koDesc: "위성 열점이 평시보다 급증한 구역을 잡습니다.",
    enDesc: "Thermal hotspots rising above their normal level.",
  },
  {
    ko: "GPS 재밍",
    detail: "GPS JAM",
    en: "GPS jamming",
    koDesc: "항공기가 지나는 구역의 GPS 신호 품질 저하를 봅니다.",
    enDesc: "Degraded GPS signal quality along flight corridors.",
  },
  {
    ko: "해상 항로",
    detail: "UKMTO · AIS",
    en: "Maritime routes",
    koDesc: "UKMTO 항행 경보와 AIS 선박 흐름 이상을 함께 봅니다.",
    enDesc: "UKMTO warnings alongside AIS vessel-flow anomalies.",
  },
  {
    ko: "전력 · BGP 이상",
    detail: "GRID · BGP",
    en: "Power & BGP anomalies",
    koDesc: "전력망과 BGP 라우팅 이상으로 통신·전력 장애를 봅니다.",
    enDesc: "Grid and BGP routing anomalies behind outages.",
  },
] as const;

/** 섹션 1 — 물리 → 시장 시차 루프의 네 단계 */
const LEAD_LOOP_STEPS = [
  {
    n: "01",
    ko: "물리 신호 포착",
    en: "Physical signal detected",
    koDesc:
      "위성 열점 · GPS 재밍 · 해상 항로 · 전력/BGP 이상이 평시 기준선을 넘는지 봅니다.",
    enDesc:
      "Hotspots, GPS jamming, maritime anomalies and grid/BGP faults compared with their baseline.",
  },
  {
    n: "02",
    ko: "평시 대비 배수(×N.N) 계산",
    en: "Baseline multiple (×N.N)",
    koDesc:
      "같은 신호가 평소보다 몇 배인지 ×N.N으로 계산합니다. 수치는 신호별 실측 기준선으로 냅니다.",
    enDesc: "How many times above its own measured baseline the signal is.",
  },
  {
    n: "03",
    ko: "후속 속보 역매칭 · 교차 알람",
    en: "Follow-up headlines matched back",
    koDesc:
      "뒤따르는 속보가 들어오면 먼저 잡아 둔 신호와 역매칭해 교차 알람을 세웁니다.",
    enDesc:
      "When headlines follow, they are matched back to the earlier signal and cross-alerted.",
  },
  {
    n: "04",
    ko: "공개 적중 기록",
    en: "Public hit record",
    koDesc:
      "선행신호가 속보보다 얼마나 먼저였는지 실측 기록으로 남깁니다.",
    enDesc: "How far ahead the signal fired is logged publicly.",
  },
] as const;

/** 섹션 1 — 움직이는 순서: 물리 신호 → 예측시장 호가 → 언론 속보 */
const MOVEMENT_ORDER = [
  {
    n: "A",
    ko: "물리 신호",
    en: "Physical signal",
    detail: "FIRMS · GPS JAM · UKMTO · AIS · GRID · BGP",
  },
  {
    n: "B",
    ko: "예측시장 호가",
    en: "Prediction-market quotes",
    detail: "Polymarket · Kalshi",
  },
  {
    n: "C",
    ko: "언론 속보",
    en: "News headlines",
    detail: "Wires · agencies",
  },
] as const;

/** 섹션 2 — 터미널 핵심 모듈 네 가지 (제품에 실제로 있는 창 이름만) */
const TERMINAL_MODULES = [
  {
    code: "SITUATION ROOM",
    ko: "상황실",
    en: "Situation Room",
    koBody:
      "중국 · 러시아 · 이란 · 북한(CRINK) 동향과 유럽 정치 격동, 아직 터지지 않았지만 불씨가 쌓이는 잠재 화약고, 사건과 이어지는 연관 자산 구도를 한 창에서 봅니다.",
    enBody:
      "CRINK activity, European political shifts, latent flashpoints and the assets linked to each event.",
    items: ["CRINK", "유럽 정치 격동", "잠재 화약고", "연관 자산 구도"],
  },
  {
    code: "ESPIONAGE",
    ko: "첩보전",
    en: "Espionage",
    koBody:
      "서방 · 중립지대 · 반서방 3대 진영 정보기관의 공개 동향을 나란히 놓고 봅니다.",
    enBody:
      "Public activity from three blocs of intelligence services — Western, non-aligned and adversary.",
    items: ["서방", "중립지대", "반서방"],
  },
  {
    code: "PEOPLE",
    ko: "조직도",
    en: "Leadership charts",
    koBody:
      "주요국과 국제기구의 조직도와 인물 동향, 인사 교체와 전임자 기록을 봅니다.",
    enBody:
      "Org charts and people watch for major states and international organizations, including leadership turnover.",
    items: ["주요국", "국제기구", "인사 교체"],
  },
  {
    code: "DEEP REPORT",
    ko: "6단 논문형 심층보고서",
    en: "Six-stage cited deep reports",
    koBody:
      "요약이 아니라 논문처럼 씁니다. 근거 · 한계 · 출처 각주를 6단으로 달고, 본문에 없는 주장은 싣지 않습니다.",
    enBody:
      "Not a summary: six stages with evidence, limits and source footnotes. No claim goes in without a source.",
    items: ["근거", "한계", "각주"],
  },
] as const;

/** 섹션 2 — 그 밖에 터미널에 있는 창들 */
const OTHER_MODULES = [
  { ko: "예측시장", en: "Markets", detail: "Polymarket · Kalshi 호가 · 괴리 · 급변 알림" },
  { ko: "전쟁사 패턴", en: "War history", detail: "과거 이미지 · 전조 · 반례" },
  { ko: "항로 위험도", en: "Route risk", detail: "두 항구 사이 항로 위험 점검" },
  { ko: "선행 적중 기록", en: "Track record", detail: "선행신호가 속보보다 얼마나 먼저였나" },
  { ko: "색인함", en: "My index", detail: "형광펜 · 메모 · 저장한 문서" },
] as const;

/** 섹션 3 — 신뢰 장치 셋 */
const TRUST_ITEMS = [
  {
    n: "01",
    head: "미확인 원칙",
    en: "Unconfirmed stays unconfirmed",
    body: "확인되지 않은 것은 '자료 없음 / 미확인'으로 남깁니다. 빈칸을 추측으로 채우지 않습니다.",
    enBody:
      "Anything unconfirmed is shown as no data / unconfirmed. Gaps are never filled with guesses.",
  },
  {
    n: "02",
    head: "1차 원문 대조",
    en: "Primary record",
    body: "정부·국제기구 1차 원문과 대조하고, 원문으로 바로 가는 링크를 붙입니다.",
    enBody:
      "Checked against primary government and international-organization records, with direct links.",
  },
  {
    n: "03",
    head: "6단 각주 심층보고서",
    en: "Six-stage cited deep reports",
    body: "논문처럼 근거·한계·출처를 각주로 답니다. 본문에 없는 주장은 싣지 않습니다.",
    enBody:
      "Evidence, limits and sources footnoted like a paper. No unsupported claims.",
  },
] as const;

/** 섹션 3 — Beta 안내 */
const BETA_POINTS = [
  {
    ko: "기능 · 데이터 소스 · 화면은 예고 없이 바뀔 수 있습니다.",
    en: "Features, data sources and screens may change without notice.",
  },
  {
    ko: "확인되지 않은 값은 '자료 없음 / 미확인'으로 표시하고, 없는 수치를 만들어 넣지 않습니다.",
    en: "Unconfirmed values are marked no data / unconfirmed and never invented.",
  },
  {
    ko: "Beta 기간에는 무료로 열어 두었습니다.",
    en: "Free to use during Beta.",
  },
] as const;

/** SEC 01 — 물리 → 시장 시차 루프 도입 문단 (한/영 짝) */
const LANDING_WHY_INTRO = {
  ko: "위성 열점(NASA FIRMS), GPS 재밍, 해상 항로(UKMTO · AIS), 전력 · BGP 이상은 언론 속보나 예측시장 호가보다 먼저 포착될 때가 있습니다. CrossCheckGlobe는 그 물리 신호를 평시 대비 배수(×N.N)로 계산하고, 뒤따르는 속보와 역매칭해 교차 알람을 세운 뒤 공개 적중 기록으로 남깁니다.",
  en: "Satellite hotspots (NASA FIRMS), GPS jamming, maritime anomalies (UKMTO · AIS) and grid/BGP faults can show up before headlines or prediction-market quotes do. CrossCheckGlobe scores each signal against its own baseline (×N.N), matches follow-up headlines back to it, and keeps a public track record of how far ahead it fired.",
} as const;

/** SEC 01-C — 움직이는 순서 안내 문단 (한/영 짝) */
const LANDING_ORDER_NOTE = {
  ko: "같은 사안이라도 신호마다 움직이는 순서는 다릅니다. 물리 신호가 앞서는 경우가 있고, 예측시장 호가나 언론 속보가 먼저일 때도 있습니다. 그래서 어느 쪽이 먼저였는지 시각과 함께 남겨 두고, 판단은 보는 사람이 합니다. CrossCheckGlobe는 투자를 권하지 않습니다.",
  en: "Order is not fixed: sometimes the physical signal leads, sometimes the quote or the headline does. Each signal keeps its timestamp so the reader can judge. This is not investment advice.",
} as const;

/** SEC 02 — 터미널 모듈 도입 문단 (한/영 짝) */
const LANDING_MODULES_INTRO = {
  ko: "속보 하나를 보는 데서 끝나지 않습니다. 상황실 · 첩보전 · 조직도 · 심층보고서가 같은 지구본 위에서 열리고, 사건과 사람과 자산을 서로 이어서 봅니다.",
  en: "Not just one alert at a time. The Situation Room, Espionage desk, leadership charts and deep reports open over the same globe, so events, people and assets connect.",
} as const;

/** SEC 03 — 미확인 원칙 도입 문단 (한/영 짝) */
const LANDING_TRUST_INTRO = {
  ko: "확인되지 않은 것은 ‘자료 없음 / 미확인’으로 남깁니다. 정부 · 국제기구 1차 원문과 6단 각주 심층보고서로 대조하고, 근거가 없는 주장은 화면에 싣지 않습니다.",
  en: "Anything unconfirmed stays marked “no data / unconfirmed”. We check against primary government and international-organization records and six-stage cited deep reports, and nothing without a source goes on screen.",
} as const;

/** SEC 03 BETA 안내 제목 (한/영 짝) */
const LANDING_BETA_NOTE_TITLE = {
  ko: "지금은 Beta 버전입니다",
  en: "CrossCheckGlobe is in Beta",
} as const;

/** SEC 04 — 입장 CTA 제목·본문 (한/영 짝) */
const LANDING_CTA_TITLE = {
  ko: "지금 열린 선행신호부터 보기",
  en: "Start from the lead signals that are live right now",
} as const;
const LANDING_CTA_BODY = {
  ko: "지금은 Beta 버전으로 무료 공개 중입니다. 언어를 고르면 이 랜딩이 닫히고 배경 영상도 내려갑니다. 본 지도 성능에는 영향을 주지 않습니다.",
  en: "CrossCheckGlobe is in Beta and free to use. Picking a language closes this landing and unloads the background video; it does not affect the map.",
} as const;

/** 한/영 짝 글줄 — 지금 언어 모드에서 큰 글씨(주 언어)와 작은 글씨(보조 언어) */
export type LandingTextPair = {
  primary: string;
  secondary: string;
  primaryLang: LabelLanguage;
  secondaryLang: LabelLanguage;
};

/**
 * 2026-12-22 지시 — 랜딩 한↔영 크기 반전.
 * 한국어 모드(ko)는 한국어가 크고(primary) 영어가 작으며(secondary),
 * 영어 모드(en)는 반대로 영어가 크고 한국어가 작다.
 */
export function orderLandingPair(isEn: boolean, ko: string, en: string): LandingTextPair {
  return isEn
    ? { primary: en, secondary: ko, primaryLang: "en", secondaryLang: "ko" }
    : { primary: ko, secondary: en, primaryLang: "ko", secondaryLang: "en" };
}

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/**
 * 랜딩 배경 영상의 무음 자동재생을 확실히 보장한다.
 *
 * 왜 필요한가 (2026-12-20 실서버 규명):
 *  - React는 클라이언트에서 `muted`를 DOM 프로퍼티로만 넣고 HTML 속성은 남기지 않는다.
 *    마크업에 `muted` 속성이 없는 채로 로드가 시작되면 Safari · iOS · 인앱 브라우저는
 *    자동재생을 막고 포스터에서 멈춘다.
 *  - `autoplay` 속성에 한 번 맡기고 끝내면, 첫 재생 시도가 막힌 경우(자동재생 정책 ·
 *    느린 첫 버퍼링 · 백그라운드 탭) 아무도 다시 재생을 시도하지 않아 영상이 멈춘 채 남는다.
 * 그래서 muted 속성을 직접 박고, 즉시 · 미디어 이벤트마다 · 탭이 다시 보일 때 ·
 * 첫 사용자 입력 때마다 play()를 다시 시도한다.
 *
 * `<video>`는 **항상 무음**이다. 소리는 `<video>`의 AAC 오디오를 쓰지 않고 Web Audio
 * `LandingLoopAudio`의 표본 단위 루프가 맡는다 — `<video loop>`의 AAC 디코더 재시작 갭과
 * 15초 경계 끊김을 없애기 위해서다. 여기서는 영상만 무한 루프한다.
 */
function useLandingVideoAutoplay(videoRef: RefObject<HTMLVideoElement | null>) {
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    // muted를 HTML 속성으로도 보장한다(프로퍼티만으로는 WebKit이 자동재생을 막는다)
    const pinMuted = () => {
      video.defaultMuted = true;
      video.muted = true;
      video.setAttribute("muted", "");
    };
    pinMuted();
    video.setAttribute("playsinline", "");
    video.playsInline = true;

    let disposed = false;

    const tryPlay = () => {
      if (disposed) return;
      // 다시 재생할 때마다 무음으로 고정한다 — 영상 요소는 소리를 내지 않는다
      pinMuted();
      // 초기에는 preload="metadata"로 대역폭·메인스레드 점유를 낮춰 두고,
      // 실제 재생을 시작하는 이 시점에 전체 버퍼링(preload="auto")으로 승격한다
      if (video.preload !== "auto") {
        video.preload = "auto";
        video.setAttribute("preload", "auto");
      }
      if (!video.paused && !video.ended) return;
      let attempt: Promise<void> | undefined;
      try {
        attempt = video.play() as Promise<void> | undefined;
      } catch {
        return;
      }
      if (attempt && typeof attempt.then === "function") {
        void attempt.catch(() => {
          // 막히면 다음 신호(미디어 이벤트 · 가시성 · 첫 입력 · 타이머)에서 다시 시도한다
        });
      }
    };

    const onMediaEvent = () => tryPlay();
    const onPause = () => {
      if (disposed) return;
      // 다른 코드가 멈춘 경우에도 무음 자동재생으로 되돌린다
      window.setTimeout(tryPlay, 0);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") tryPlay();
    };
    const onGesture = () => tryPlay();

    const mediaEvents = [
      "loadstart",
      "loadedmetadata",
      "loadeddata",
      "canplay",
      "canplaythrough",
      "stalled",
      "waiting",
    ] as const;
    for (const ev of mediaEvents) video.addEventListener(ev, onMediaEvent);
    video.addEventListener("pause", onPause);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onGesture);

    // 자동재생이 한 박자 늦거나 막혔을 때를 대비한 첫 입력 폴백
    const gestureEvents = ["pointerdown", "touchstart", "keydown", "wheel", "scroll"] as const;
    for (const ev of gestureEvents) {
      window.addEventListener(ev, onGesture, { capture: true, passive: true });
    }

    // 즉시 + 짧게 여러 번 재시도 (첫 버퍼링 · 정책 평가 타이밍 차이 흡수)
    tryPlay();
    const timers = [0, 150, 600, 1500, 3000].map((ms) => window.setTimeout(tryPlay, ms));

    return () => {
      disposed = true;
      for (const id of timers) window.clearTimeout(id);
      for (const ev of mediaEvents) video.removeEventListener(ev, onMediaEvent);
      video.removeEventListener("pause", onPause);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onGesture);
      for (const ev of gestureEvents) {
        window.removeEventListener(ev, onGesture, { capture: true });
      }
    };
  }, [videoRef]);
}

/**
 * 스크롤 연동 연출 — CSS 변수와 rAF만 쓴다. 스크롤마다 React 상태를 바꾸지 않으므로
 * 리렌더가 없고, 바뀌는 속성은 opacity · transform(합성 레이어)뿐이다.
 *
 *  ① `--landing-curtain` 0→1 : 히어로가 화면을 덮는 첫 구간에서 지구본 영상이
 *     어두워지며 사라진다. 다시 위로 스크롤하면 그대로 복귀한다.
 *  ② `--landing-fill` 0→1 : 선언문 섹션이 화면에 고정된 동안 문장이 한 구절씩 켜진다.
 *  ③ `--stack-recede` 0→1 : 다음 카드가 다가올수록 이전 카드가 살짝 뒤로 물러난다.
 *
 * `prefers-reduced-motion: reduce`이면 스크롤 연출을 멈추고 정적 상태(영상 그대로,
 * 문장 전부 켜짐, 카드 확대 없음)로 둔다. 영상 자동재생 자체는 끊지 않는다.
 */
function useLandingScrollStage(
  containerRef: RefObject<HTMLDivElement | null>,
  stageRef: RefObject<HTMLDivElement | null>,
  enabled: boolean,
) {
  useEffect(() => {
    if (!enabled) return;
    const container = containerRef.current;
    const stage = stageRef.current;
    if (!container || !stage) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fillSections = Array.from(
      stage.querySelectorAll<HTMLElement>("[data-landing-fill-section]"),
    );
    const stackItems = Array.from(
      stage.querySelectorAll<HTMLElement>("[data-landing-stack-card]"),
    );

    let raf = 0;

    const writeStaticState = () => {
      stage.style.setProperty("--landing-curtain", "0");
      stage.style.setProperty("--landing-fill", "1");
      for (const item of stackItems) item.style.setProperty("--stack-recede", "0");
    };

    const update = () => {
      raf = 0;
      if (motionQuery.matches) {
        writeStaticState();
        return;
      }

      const rect = container.getBoundingClientRect();
      const vh = container.clientHeight || window.innerHeight || 1;

      // ① 스크롤 커튼 — 히어로가 덮일 때까지 지구본 영상이 어두워지고 사라진다
      const curtain = clamp01(container.scrollTop / (vh * 0.85));
      stage.style.setProperty("--landing-curtain", curtain.toFixed(4));

      // ② 스크롤 텍스트 필 — 섹션이 화면에 고정된 구간의 진행도
      for (const section of fillSections) {
        const top = section.getBoundingClientRect().top - rect.top;
        const travel = section.offsetHeight - vh;
        const progress = travel > 0 ? clamp01(-top / travel) : 0;
        section.style.setProperty("--landing-fill", progress.toFixed(4));
      }

      // ③ 고정 카드 스택 — 다음 카드가 이전 카드 위로 겹쳐 올 때까지의 거리
      for (let i = 0; i < stackItems.length - 1; i += 1) {
        const current = stackItems[i]!;
        const next = stackItems[i + 1]!;
        const gap = next.getBoundingClientRect().top - current.getBoundingClientRect().top;
        const recede = clamp01(1 - (gap - 14) / (vh * 0.55));
        current.style.setProperty("--stack-recede", recede.toFixed(3));
      }
      const last = stackItems[stackItems.length - 1];
      if (last) last.style.setProperty("--stack-recede", "0");
    };

    const schedule = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(update);
    };

    container.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    motionQuery.addEventListener("change", schedule);
    update();

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      container.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      motionQuery.removeEventListener("change", schedule);
    };
  }, [containerRef, stageRef, enabled]);
}

/**
 * 한국어 줄바꿈 보정 — `word-break: keep-all`은 낱말 사이에서만 줄을 바꾸지만,
 * 가운뎃점(·)은 앞뒤 글자와 다른 규칙으로 끊겨 줄 첫머리에 「·폴리마켓」처럼 떨어질 수 있다.
 * 단어결합자(U+2060 WORD JOINER)로 앞뒤 글자를 묶으면 「21곳·폴리마켓」이 한 낱말로 남는다.
 * 화면에는 보이지 않는다.
 */
export function keepDottedPhrases(text: string): string {
  return text.replace(/·/g, "\u2060·\u2060");
}

/**
 * 등불·메인 UI 직전 — 언어를 한 번도 확정하지 않은 방문자를 막는다.
 * caution을 스킵한 재방문·개발 기본 ko에도 적용.
 *
 * 2026-12-20 — PC·태블릿(768px 이상) 첫 화면은 피그마 시안의 풀스크린 360° 지구본 히어로다.
 * 중앙 카드·스파크라인 같은 것은 얹지 않고 지구본이 화면을 온전히 채운다. 그 위에 얇은
 * 터미널 상·하단 바만 얹는다: 상단은 좌 BETA·`CrossCheckGlobe` 이름·표어, 정중앙 C안 위성
 * 궤도 엠블럼 심볼 단독(2026-12-21, `VerdictGlobeEmblemSymbol` 48~56px — 글자 없이 로고만,
 * 밝은 글로우 없이 어두운 슬레이트 음영 위에 묵직하게 가라앉힌 다크 톤), 우 ● TERMINAL READY. 하단은
 * 영상 소리 토글, 한/영 입장 버튼, 스크롤 힌트.
 * 상단 바는 3단 그리드(`minmax(0,1fr) auto minmax(0,1fr)`)라 좌우 폭이 달라도 엠블럼이
 * 정확히 화면 한가운데에 선다. 중앙 블록은 `pointer-events-none`이고, 768~1023px에서는
 * 표어와 `ACCESS / 01`을 감춰 중앙과 겹치지 않게 한다. 768px 미만 컴팩트 게이트에는
 * 56px 심볼만 얹는다.
 * 히어로는 `sticky`로 뒤에 고정되고, 아래 커튼 본문(z-10)이 스크롤에 맞춰 위로 덮어 온다.
 * 커튼이 덮이면 스크롤 텍스트 필(선언문)과 고정 카드 스택(01→04)이 이어지고,
 * 그 아래에 기존 4개 섹션(SEC 01 ~ SEC 04)이 그대로 있다.
 * 분위기는 모노스페이스·tabular-nums·1px 헤어라인 보더·패널 상단 1px 빛 반사,
 * 그리고 다크 베이스에 앰버 한 점(면적 5% 이하)으로만 낸다.
 * 768px 미만 모바일은 기존 한/영 선택 창을 그대로 둔다.
 * 랜딩이 떠 있는 동안 본 지구본의 속보·전술 사운드는 `holdLandingSound()`로 잠근다.
 * 배경 영상은 항상 무음으로 자동재생·무한 루프하고, Web Audio `LandingLoopAudio`가
 * 28.5초 첩보 스릴러·냉전 해군 작전실 톤 무결점 루프 BGM을 표본 단위로 재생한다. 페이지 로드 즉시 자동재생을 시도하고(2026-12-21 지시),
 * 자동재생 정책으로 막힌 브라우저에서는 랜딩 화면 어디든 첫 사용자 제스처(스크롤 wheel·touchmove 포함)가
 * 들어오는 즉시 잠금이 풀려 울린다. `영상 소리` 단추는 명시적 음소거 토글이다.
 * 배경 영상은 모션 줄이기 설정과 무관하게 항상 무음 자동재생한다(2026-12-20 지시 —
 * 움직이지 않는 첫 화면을 멈춘 것으로 보고, 열리자마자 자동으로 움직여야 한다).
 */
export function LanguageGateOverlay({ lang, onSelect }: LanguageGateOverlayProps) {
  /** 언어 선택 게이트 — 고르지 않고 빠져나갈 수 없다 (P1-7) */
  const dialogRef = useDialog<HTMLDivElement>({ open: true, closeOnEscape: false });
  const isCompactViewport = useMobileFeedViewport();
  /**
   * 랜딩 언어 모드 — 상단 [ KO | EN ] 스위치가 즉시 바꾼다(2026-12-22 지시).
   * 부모가 넘긴 lang을 첫 값으로 두고, 스위치를 누르면 publishLandingLanguage로
   * 기존 언어 저장소(sessionStorage + labelLanguage prefs)에 기록해
   * 지구본으로 들어갈 때도 고른 언어가 그대로 이어진다.
   */
  const [mode, setMode] = useState<LabelLanguage>(lang);
  useEffect(() => {
    setMode(lang);
  }, [lang]);
  const handleLandingLangSwitch = useCallback((next: LabelLanguage) => {
    setMode(next);
    publishLandingLanguage(next);
  }, []);
  const isEn = mode === "en";
  // 2026-12-28 A안 히어로 — 이 파일의 LANDING_HERO_COPY / LANDING_VIEWS_COPY만 쓴다.
  const heroActive = LANDING_HERO_COPY[isEn ? "en" : "ko"];
  const viewsKo = LANDING_VIEWS_COPY.ko;
  const viewsEn = LANDING_VIEWS_COPY.en;
  // 2026-12-28 SEC 00-A — 1 시장을 맨 위 풀폭으로, 2 인프라·3 분쟁은 아래 2열(2026-12-30 번호 변경). 고른 언어 하나만 보여 준다.
  const viewCards = LANDING_VIEW_CARD_ORDER.map((key) => ({
    key,
    ko: viewsKo.items.find((item) => item.key === key)!,
    en: viewsEn.items.find((item) => item.key === key)!,
  }));
  const heroViewCard = viewCards[0]!;
  const sideViewCards = viewCards.slice(1);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const loopAudioRef = useRef<LandingLoopAudio | null>(null);
  /** 자동재생이 기본(2026-12-21 지시) — 사용자가 명시적으로 음소거를 누르면 false로 바뀐다 */
  const [videoSoundOn, setVideoSoundOn] = useState(true);
  /** 모바일에서는 영상 소리 단추를 눌러도 켜지지 않는다(2026-12-21) */
  const [mobileAudioMuted, setMobileAudioMuted] = useState(false);
  /** 영상 화질 트랙 — 첫 렌더부터 기기·회선에 맞는 트랙으로 시작한다. 데스크톱 기본 1080p, 모바일·절약 데이터·저속 회선은 720p */
  const [videoTier, setVideoTier] = useState<LandingVideoTier>(initialLandingVideoTier);

  // 랜딩이 떠 있는 동안 본 지구본 소리(배경음 · 속보 모스 · 전술 비프 · 경보)를 막는다
  useEffect(() => holdLandingSound(), []);

  // 기기·회선 자동 감지 — 고사양·고해상도일수록 높은 화질(1080p/1440p/2160p) 트랙을 고른다.
  // (SSR처럼 감지 전 기본값으로 그려진 경우를 대비해 마운트 직후 한 번 더 맞춘다)
  useEffect(() => {
    setVideoTier(detectLandingVideoTier());
  }, []);

  // 재생 중 오류(트랙 로드 실패·디코딩 실패)가 나면 한 단계 아래 트랙으로 안전 폴백한다
  const handleVideoError = useCallback(() => {
    setVideoTier((current) => previousLandingVideoTier(current) ?? current);
  }, []);

  // 영상 요소가 문서에 붙는 순간 muted 속성까지 박아 둔다 (React는 프로퍼티만 넣는다)
  const handleVideoRef = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (!el) return;
    el.defaultMuted = true;
    el.muted = true;
    el.setAttribute("muted", "");
    el.setAttribute("playsinline", "");
    el.setAttribute("webkit-playsinline", "");
    el.playsInline = true;
  }, []);

  useLandingVideoAutoplay(videoRef);
  useLandingScrollStage(dialogRef, stageRef, !isCompactViewport);

  const getLoopAudio = useCallback(() => {
    if (!loopAudioRef.current) {
      loopAudioRef.current = new LandingLoopAudio({ gain: LANDING_VIDEO_VOLUME });
    }
    return loopAudioRef.current;
  }, []);

  // 랜딩이 닫히면(언마운트) 소스 정지 · 노드 해제 · AudioContext close까지 정리한다
  useEffect(() => {
    return () => {
      loopAudioRef.current?.dispose();
      loopAudioRef.current = null;
    };
  }, []);

  // 페이지 로드 즉시 자동재생 시도(2026-12-21 지시) — 브라우저가 허용하는 재방문/MEI 환경에서는 바로 들린다.
  // 자동재생 정책으로 AudioContext가 suspended로 남으면 LandingLoopAudio가 랜딩 화면 어디든 첫 사용자
  // 제스처(wheel·touchmove 스크롤 포함)에서 같은 호출 스택 안에 잠금을 푼다.
  // 모바일 무음 정책과 사용자가 명시적으로 누른 음소거는 자동재생보다 우선한다.
  useEffect(() => {
    const mobile = isMobileAudioBlocked();
    setMobileAudioMuted(mobile);
    if (mobile || readLandingSoundMuted()) {
      setVideoSoundOn(false);
      return;
    }
    const audio = getLoopAudio();
    void audio.enable().then((ok) => {
      if (!ok && !audio.enabled) setVideoSoundOn(false);
    });
  }, [getLoopAudio]);

  // 작동 구조 보기 — 하단 상태 바를 누르면 커튼 아래 SEC 00-B SIGNAL CHAIN 섹션으로 이동한다
  const openArchitecture = useCallback(() => {
    const root = dialogRef.current ?? document;
    const target = root.querySelector<HTMLElement>(`#${LANDING_ARCHITECTURE_ANCHOR_ID}`);
    if (!target) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }, [dialogRef]);

  // 히어로 「3모드 둘러보기」 — 커튼 맨 위 3모드 절로 내려간다
  const openViews = useCallback(() => {
    const root = dialogRef.current ?? document;
    const target = root.querySelector<HTMLElement>(`#${LANDING_VIEWS_ANCHOR_ID}`);
    if (!target) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }, [dialogRef]);

  const toggleVideoSound = useCallback(() => {
    // 모바일에서는 랜딩 배경 음악을 켤 수 없다(2026-12-21)
    if (isMobileAudioBlocked()) {
      setVideoSoundOn(false);
      return;
    }
    const next = !videoSoundOn;
    setVideoSoundOn(next);
    // 사용자가 직접 누른 음소거는 다음 방문에도 유지한다 — 자동재생으로 되살아나지 않는다
    writeLandingSoundMuted(!next);
    const audio = getLoopAudio();
    if (next) {
      // 클릭(사용자 제스처)과 같은 호출 스택에서 AudioContext를 만들고 깨운다 (Safari·Chrome 정책)
      void audio.enable().then((ok) => {
        // 재생이 막히거나 트랙을 받지 못하면 무음 표시로 되돌린다
        if (!ok && !audio.enabled) setVideoSoundOn(false);
      });
    } else {
      audio.disable();
    }
  }, [getLoopAudio, videoSoundOn]);

  if (isCompactViewport) {
    // 768px 미만 모바일 — 기존 흐름에 C안 엠블럼 심볼만 얹는다
    return (
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`fixed inset-0 ${zc("gate")} flex items-center justify-center overflow-y-auto bg-[#02040a] p-4 outline-none`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lang-gate-title"
        data-language-gate="compact"
      >
        <div className="landing-terminal-panel my-auto w-full max-w-md rounded-2xl border border-amber-400/25 bg-[#0a1428]/95 p-6 shadow-2xl sm:p-8">
          {/* 모바일 게이트 머리에도 C안 엠블럼 심볼을 얹는다 — 390px 패널 안에서 잘리지 않는 56px, 밝은 글로우 대신 어두운 슬레이트 음영 */}
          <div className="flex flex-col items-center" data-landing-emblem="compact">
            <div className="relative flex items-center justify-center">
              <span
                className="pointer-events-none absolute h-20 w-20 rounded-full bg-slate-950/80 ring-1 ring-inset ring-amber-950/40 blur-md"
                aria-hidden="true"
              />
              <VerdictGlobeEmblemSymbol
                variant="compact"
                className="relative h-14 w-14 shrink-0 drop-shadow-[0_1px_3px_rgba(2,6,23,0.9)]"
              />
            </div>
            <p className="mt-2.5 flex items-center justify-center gap-2 text-meta font-medium tracking-[0.28em] text-amber-200/65">
              <span>{brandName(lang)}</span>
              <span
                className="border border-amber-300/60 bg-amber-300/10 px-1.5 py-px font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-200"
                data-landing-beta-badge
              >
                BETA
              </span>
            </p>
          </div>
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
      className={`fixed inset-0 ${zc("gate")} overflow-y-auto overflow-x-hidden bg-[#02040a] outline-none ${
        isEn ? "" : "break-keep break-words"
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lang-gate-title"
      data-language-gate="hero"
    >
      <div ref={stageRef} className="landing-terminal-stage relative" data-landing-stage>
        {/* ── 히어로 (sticky 75vh, 최소 580px) — 지구본이 첫 화면을 채우고, 아래에 SEC 00-A가 살짝 피크한다. 커튼이 위로 덮는다 ── */}
        <section
          className="sticky top-0 z-0 h-[75vh] min-h-[580px] flex flex-col overflow-hidden bg-[#02040a]"
          aria-label="CrossCheckGlobe 360° landing hero"
          data-landing-hero
        >
          {/* 상단 1px 헤어라인 빛 반사 — 터미널 프레임의 조명 */}
          <span
            className="landing-terminal-sheen pointer-events-none absolute inset-x-0 top-0 z-20 h-px"
            aria-hidden="true"
          />
          <div className="landing-terminal-hero-media pointer-events-none absolute inset-0">
            {/* 배경 영상 — 항상 무음. 재생 보강은 useLandingVideoAutoplay, 소리는 Web Audio 루프가 맡는다 */}
            <video
              ref={handleVideoRef}
              className="absolute inset-0 h-full w-full object-cover"
              src={landingVideoSrcForTier(videoTier)}
              poster={LANDING_GLOBE_POSTER_SRC}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              disablePictureInPicture
              aria-hidden="true"
              data-landing-globe-video
              data-landing-video-tier={videoTier}
              onError={handleVideoError}
            />
            {/* 상·하단 바 글자가 읽히게 가장자리만 살짝 어둡게 — 가운데 지구본은 그대로 */}
            <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#02040a]/80 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-[#02040a]/95 via-[#02040a]/55 to-transparent" />
          </div>
          {/* 스크롤 진행에 맞춰 지구본을 어둡게 덮는 막 (opacity만 바뀐다) */}
          <div className="landing-terminal-hero-shade pointer-events-none absolute inset-0" aria-hidden="true" />

          {/* 상단 터미널 바 — 좌: BETA·이름·표어 / 정중앙: C안 위성 궤도 엠블럼 심볼 단독 / 우: 터미널 상태 */}
          <header
            className="relative z-10 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-b border-white/10 bg-[#02040a]/90 px-4 py-1 sm:px-7"
            data-landing-topbar
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="inline-flex shrink-0 items-center border border-amber-300/60 bg-amber-300/10 px-1.5 py-[2px] font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-200"
                title="베타 버전 · Beta"
                data-landing-beta-badge
              >
                BETA
              </span>
              <h1
                id="lang-gate-title"
                className="truncate text-[15px] font-semibold tracking-tight text-white"
              >
                {brandName(mode)}
              </h1>
              <span className="hidden h-3 w-px bg-white/15 lg:inline-block" aria-hidden="true" />
              <span className="hidden truncate font-mono text-micro uppercase tracking-[0.2em] text-white/50 lg:inline">
                GEOPOLITICAL INTELLIGENCE
              </span>
            </div>

            {/* 상단 바 정중앙 — 글자 없이 C안 엠블럼 심볼 하나만. 밝은 글로우 대신 어두운 슬레이트 음영으로 다크 터미널에 가라앉힌다. pointer-events-none이라 누름을 막지 않는다 */}
            <div
              className="pointer-events-none relative flex select-none items-center justify-center"
              data-landing-emblem="topbar"
            >
              <span
                className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-950/80 ring-1 ring-inset ring-amber-950/40 blur-md"
                aria-hidden="true"
              />
              <VerdictGlobeEmblemSymbol
                variant="compact"
                className="relative h-12 w-12 shrink-0 drop-shadow-[0_1px_3px_rgba(2,6,23,0.9)] lg:h-14 lg:w-14"
              />
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2 sm:gap-3">
              <p className="flex shrink-0 items-center gap-2 whitespace-nowrap font-mono text-micro uppercase tracking-[0.16em] text-white/70">
                <span className="inline-flex items-center gap-1.5 text-amber-200/90">
                  <span className="inline-flex h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden="true" />
                  TERMINAL READY
                </span>
                <span className="hidden text-white/25 lg:inline" aria-hidden="true">|</span>
                <span className="hidden tabular-nums text-amber-300/90 lg:inline">ACCESS / 01</span>
              </p>
              {/* 상단 바 우측 끝 — 슬림 플랫 [ KO | EN ] 세그먼트 스위치 (둥근 iOS 토글 아님).
                  헤더 3단 그리드의 우측 칸에 들어가 중앙 C안 엠블럼 대칭은 그대로다. */}
              <div
                role="group"
                aria-label={isEn ? "Landing page language" : "랜딩 언어"}
                data-landing-lang-switch
                className="inline-flex shrink-0 items-stretch border border-slate-700/70 bg-black/40 font-mono text-micro font-semibold uppercase leading-none tracking-[0.12em]"
              >
                <button
                  type="button"
                  onClick={() => handleLandingLangSwitch("ko")}
                  aria-pressed={mode === "ko"}
                  aria-label={isEn ? "Korean — switch landing to Korean" : "한국어 — 랜딩을 한국어로 전환"}
                  data-landing-lang-switch-btn="ko"
                  data-landing-lang-switch-active={mode === "ko" ? "true" : "false"}
                  className={`px-2 py-1 transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                    mode === "ko" ? "bg-slate-700/45 text-slate-100" : "text-slate-400/50 hover:text-slate-200"
                  }`}
                >
                  KO
                </button>
                <span aria-hidden="true" className="flex items-center text-slate-600/70">
                  |
                </span>
                <button
                  type="button"
                  onClick={() => handleLandingLangSwitch("en")}
                  aria-pressed={mode === "en"}
                  aria-label={isEn ? "English — switch landing to English" : "영어 — 랜딩을 영어로 전환"}
                  data-landing-lang-switch-btn="en"
                  data-landing-lang-switch-active={mode === "en" ? "true" : "false"}
                  className={`px-2 py-1 transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                    mode === "en" ? "bg-slate-700/45 text-slate-100" : "text-slate-400/50 hover:text-slate-200"
                  }`}
                >
                  EN
                </button>
              </div>
            </div>
          </header>

          {/* A안 히어로 — 지구본 위 왼쪽 아래에 「인프라, 분쟁, 시장. 한 화면에.」와 두 버튼 */}
          <div className="relative z-10 flex-1">
            <div className="flex h-full items-end px-4 pb-4 sm:px-7 sm:pb-5">
              <div className="max-w-2xl" data-landing-hero-copy>
                <p className="flex flex-wrap items-center gap-1.5 font-mono text-micro uppercase tracking-[0.14em] text-amber-200/90">
                  {viewsKo.items.map((item, index) => (
                    <span
                      key={item.key}
                      className="inline-flex items-center gap-1 border border-amber-300/50 bg-[#02040a]/80 px-1.5 py-0.5"
                    >
                      <span className="tabular-nums text-amber-300">{item.key}</span>
                      {isEn ? viewsEn.items[index]!.label : item.label}
                    </span>
                  ))}
                </p>
                {/* 상단 KO | EN 토글에서 고른 언어 하나만 깔끔하게 — 위 아래 이중 언어로 쌓지 않는다 */}
                <h2
                  className={`mt-3 text-balance text-[2rem] font-semibold leading-[1.04] tracking-[-0.03em] text-white sm:text-[2.6rem] lg:text-6xl${isEn ? " font-en" : ""}`}
                  lang={mode}
                  data-landing-hero-title
                >
                  <span className="block">{heroActive.titleLead}</span>
                  <span className="block text-amber-300">
                    {heroActive.titleAccent}
                    {heroActive.titleTrail}
                  </span>
                </h2>
                <p
                  className={`mt-3 max-w-xl text-body leading-relaxed text-white/80${isEn ? " font-en" : ""}`}
                  lang={mode}
                  data-landing-hero-body
                >
                  {isEn ? heroActive.body : keepDottedPhrases(heroActive.body)}
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSelect(mode)}
                    data-landing-hero-open
                    className="inline-flex items-center gap-2 border border-amber-300 bg-amber-300 px-4 py-2.5 text-body font-semibold text-[#0b0a05] transition hover:bg-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-100 motion-reduce:transition-none"
                  >
                    {heroActive.ctaOpen}
                    <span aria-hidden="true" className="font-mono">→</span>
                  </button>
                  <button
                    type="button"
                    onClick={openViews}
                    data-landing-hero-modes
                    className="inline-flex items-center gap-2 border border-white/25 bg-[#02040a]/80 px-4 py-2.5 text-body font-medium text-white/90 transition hover:border-amber-300/60 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 motion-reduce:transition-none"
                  >
                    {heroActive.ctaModes}
                    <span aria-hidden="true" className="font-mono">↓</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 라이브 파이프라인 상태 바 + 하단 터미널 바 — 입장 버튼 · 영상 소리 토글 */}
          <div className="relative z-10">
            <LandingPipelineStatusBar lang={mode} onOpenArchitecture={openArchitecture} />
            <div className="flex flex-col gap-2.5 border-t border-white/10 bg-[#02040a]/90 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-7">
              <span className="hidden font-mono text-micro uppercase tracking-[0.16em] text-white/40 lg:inline">
                CCG / 01 · GEOPOLITICAL LEAD TERMINAL · BETA
              </span>
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-end">
                <button
                  type="button"
                  onClick={() => onSelect("ko")}
                  className="inline-flex items-center gap-2 border border-amber-300/70 bg-amber-300/10 px-4 py-2 text-meta font-semibold text-amber-50 transition hover:border-amber-200 hover:bg-amber-300/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 motion-reduce:transition-none"
                  data-language-cta="ko"
                >
                  <span className="font-mono text-micro font-bold tracking-[0.14em] text-amber-300">KO</span>
                  한국어로 들어가기
                  <span aria-hidden="true" className="font-mono">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelect("en")}
                  className="inline-flex items-center gap-2 border border-white/20 bg-white/5 px-4 py-2 font-en text-meta font-semibold text-white/90 transition hover:border-white/40 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
                  data-language-cta="en"
                >
                  <span className="font-mono text-micro font-bold tracking-[0.14em] text-white/50">EN</span>
                  Enter in English
                  <span aria-hidden="true" className="font-mono">→</span>
                </button>
                {/* 영상 소리 토글 — 자동재생이 기본, 누르면 명시적으로 음소거한다 */}
                <button
                  type="button"
                  onClick={toggleVideoSound}
                  aria-pressed={videoSoundOn && !mobileAudioMuted}
                  aria-label={mobileAudioMuted ? "모바일에서는 영상 소리가 재생되지 않습니다" : videoSoundOn ? "영상 소리 끄기" : "영상 소리 켜기"}
                  disabled={mobileAudioMuted}
                  data-video-sound-mobile-blocked={mobileAudioMuted ? "1" : undefined}
                  className="inline-flex items-center gap-1.5 border border-white/15 bg-black/45 px-2.5 py-2 text-meta text-white/70 transition hover:border-amber-300/60 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 motion-reduce:transition-none"
                  data-landing-video-sound-toggle
                  data-video-sound-state={videoSoundOn && !mobileAudioMuted ? "on" : "muted"}
                >
                  <SpeakerIcon muted={!videoSoundOn || mobileAudioMuted} />
                  영상 소리
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ── 커튼 본문 — z-10으로 히어로를 위로 덮어 올라온다 ───────── */}
        <div className="relative z-10 bg-[#03070f]" data-landing-curtain>
          {/* ── SEC 00-A · 3모드 — 1 시장(트레이딩 월) 풀폭 → 2 인프라 · 3 분쟁 2열 (히어로 「3모드 둘러보기」의 도착점) ── */}
          <section
            className="border-b border-white/10 bg-[#03070f] px-5 pb-14 pt-10 sm:px-8"
            aria-labelledby={LANDING_VIEWS_ANCHOR_ID}
            data-landing-section="three-views"
          >
            <div className="mx-auto max-w-5xl">
              {/* 상단 KO | EN 토글에서 고른 언어 하나만 — 히어로와 같은 단일 언어 규칙 */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2 font-mono text-micro uppercase tracking-[0.16em] text-white/40">
                <span className="text-white/60">SEC 00-A // THREE VIEWS</span>
                <span className="text-amber-200/80">
                  {isEn ? "1 Markets · 2 Infra · 3 Conflict" : "1 시장 · 2 인프라 · 3 분쟁"}
                </span>
              </div>
              <h2
                id={LANDING_VIEWS_ANCHOR_ID}
                className={`mt-3 text-balance text-2xl font-semibold leading-tight tracking-[-0.02em] text-white sm:text-3xl${isEn ? " font-en" : ""}`}
                lang={mode}
              >
                {isEn ? viewsEn.title : viewsKo.title}
              </h2>
              {/* 2026-12-28 사용자 확정 카피 — 「속보는 넘치지만, 근거 있는 판단은 드물죠.」 */}
              <p
                className={`mt-2 text-lg font-medium leading-snug tracking-[-0.01em] text-white/90 sm:text-xl${isEn ? " font-en" : ""}`}
                lang={mode}
                data-landing-views-lead
              >
                {isEn ? viewsEn.lead : viewsKo.lead}
              </p>
              <p
                className={`mt-1.5 max-w-4xl text-body leading-relaxed text-white/60${isEn ? " font-en" : ""}`}
                lang={mode}
              >
                {isEn ? viewsEn.body : viewsKo.body}
              </p>
              <div className="mt-5" data-landing-views-cards>
                <LandingViewCard
                  viewKey={heroViewCard.key}
                  label={isEn ? heroViewCard.en.label : heroViewCard.ko.label}
                  tag={isEn ? heroViewCard.en.tag : heroViewCard.ko.tag}
                  summary={isEn ? heroViewCard.en.summary : heroViewCard.ko.summary}
                  alt={isEn ? heroViewCard.en.alt : heroViewCard.ko.alt}
                  src={LANDING_VIEW_SHOT_SRC[heroViewCard.key]}
                  isEn={isEn}
                  wide
                  onOpen={() => onSelect(mode)}
                />
                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  {sideViewCards.map((card) => (
                    <LandingViewCard
                      key={card.key}
                      viewKey={card.key}
                      label={isEn ? card.en.label : card.ko.label}
                      tag={isEn ? card.en.tag : card.ko.tag}
                      summary={isEn ? card.en.summary : card.ko.summary}
                      alt={isEn ? card.en.alt : card.ko.alt}
                      src={LANDING_VIEW_SHOT_SRC[card.key]}
                      isEn={isEn}
                      onOpen={() => onSelect(mode)}
                    />
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* ── 스크롤 텍스트 필 — 선언문이 한 구절씩 켜진다 ────────── */}
          <section
            className="relative h-[200vh]"
            aria-labelledby="landing-fact-title"
            data-landing-statement
            data-landing-fill-section
          >
            <div className="sticky top-0 flex h-[100dvh] items-center px-5 sm:px-8">
              <div className="mx-auto w-full max-w-5xl">
                <p className="flex items-center gap-2 font-mono text-micro uppercase tracking-[0.18em] text-amber-300/80">
                  <span className="h-1 w-1 bg-amber-300" aria-hidden="true" />
                  SEC 00 // FACT DISCIPLINE
                </p>
                <h2
                  id="landing-fact-title"
                  aria-label={
                    isEn
                      ? LANDING_FACT_STATEMENT_LINES.map((line) => line.en).join(" ")
                      : LANDING_FACT_STATEMENT_KO
                  }
                  className="mt-6"
                  style={{ "--landing-fill-steps": LANDING_FACT_STATEMENT_LINES.length } as CSSProperties}
                >
                  {LANDING_FACT_STATEMENT_LINES.map((line, index) => (
                    <span
                      key={line.en}
                      className="landing-terminal-fill-line block py-2 sm:py-3"
                      style={{ "--landing-fill-i": index } as CSSProperties}
                      data-landing-fill-line
                    >
                      <BilingualLines
                        pair={orderLandingPair(isEn, line.ko, line.en)}
                        primaryTag="span"
                        secondaryTag="span"
                        primaryClassName="block text-balance text-2xl font-semibold leading-[1.16] tracking-[-0.03em] text-white sm:text-4xl lg:text-5xl"
                        secondaryClassName="mt-1 block text-meta text-white/60 sm:text-base"
                      />
                    </span>
                  ))}
                </h2>
                <p className="mt-8 font-mono text-micro uppercase tracking-[0.16em] text-white/40">
                  SCROLL TO ILLUMINATE · FACT ONLY
                </p>
              </div>
            </div>
          </section>

          {/* ── 고정 카드 스택 — 01 → 04, 다음 카드가 오면 이전 카드가 물러난다 ── */}
          <section
            className="relative px-5 pb-24 pt-10 sm:px-8"
            aria-labelledby="landing-flow-title"
            data-landing-stack
          >
            <div className="mx-auto max-w-5xl">
              <SectionHead
                code="SEC 00-B // SIGNAL CHAIN"
                tag="네 단계"
                title="신호가 화면에 오르기까지"
                titleEn="From physical capture to primary record — four movements"
                titleId="landing-flow-title"
                isEn={isEn}
              />
              <ol className="mt-10 space-y-[14vh] pb-[10vh]">
                {LANDING_FLOW_CARDS.map((card, index) => (
                  <li
                    key={card.n}
                    className="sticky"
                    style={{ top: `calc(12vh + ${index * 14}px)`, zIndex: index + 1 }}
                    data-landing-stack-card
                  >
                    <article className="landing-terminal-panel landing-terminal-stack-card relative border border-white/10 bg-[#050b15] p-6 sm:p-8">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono text-micro uppercase tracking-[0.18em]">
                        <span className="tabular-nums text-amber-300/90">[{card.n}]</span>
                        <span className="text-white/40">{card.tag}</span>
                      </div>
                      <BilingualLines
                        pair={orderLandingPair(isEn, card.ko, card.en)}
                        primaryTag="h3"
                        primaryClassName="mt-3 text-2xl font-semibold tracking-[-0.02em] text-white sm:text-3xl"
                        secondaryClassName="mt-1 text-meta text-white/55"
                      />
                      <BilingualLines
                        pair={orderLandingPair(isEn, card.koBody, card.enBody)}
                        primaryClassName="mt-4 max-w-2xl text-body leading-relaxed text-white/75"
                        secondaryClassName="mt-2 max-w-2xl text-meta leading-relaxed text-white/45"
                      />
                    </article>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* ── SEC 01 · 왜 다른가 — 물리 → 시장 시차 루프 ─────────────── */}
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
                titleEn="Physical signals move before the headlines do"
                titleId="landing-why-title"
                isEn={isEn}
              />
              <BilingualLines
                pair={orderLandingPair(isEn, LANDING_WHY_INTRO.ko, LANDING_WHY_INTRO.en)}
                primaryClassName="mt-4 max-w-3xl text-[15px] leading-relaxed text-white/75"
                secondaryClassName="mt-2 max-w-3xl text-meta leading-relaxed text-white/55"
              />

              <SubHead code="01-A // PHYSICAL SIGNALS" ko="포착하는 물리 신호 네 갈래" en="Four physical signal families — sources already in the terminal" isEn={isEn} />
              <ul className="mt-4 grid gap-px border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
                {PHYSICAL_SIGNALS.map((signal) => (
                  <li key={signal.detail} className="landing-terminal-panel bg-[#040a14] p-4">
                    <p className="flex items-center gap-2 font-mono text-micro uppercase tracking-[0.16em] text-amber-300/80">
                      <span className="h-1 w-1 bg-amber-300" aria-hidden="true" />
                      {signal.detail}
                    </p>
                    <BilingualLines
                      pair={orderLandingPair(isEn, signal.ko, signal.en)}
                      primaryClassName="mt-2 text-body font-semibold text-white"
                      secondaryClassName="mt-0.5 text-meta text-white/55"
                    />
                    <BilingualLines
                      pair={orderLandingPair(isEn, signal.koDesc, signal.enDesc)}
                      primaryClassName="mt-2 text-body leading-relaxed text-white/75"
                      secondaryClassName="mt-1 text-meta leading-relaxed text-white/45"
                    />
                  </li>
                ))}
              </ul>

              <SubHead code="01-B // SIGNAL → ALERT" ko="선행신호가 알림이 되기까지" en="From raw signal to cross-checked alert" isEn={isEn} />
              <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {LEAD_LOOP_STEPS.map((step, index) => (
                  <li key={step.n} className="landing-terminal-panel relative border border-white/10 bg-[#050d1a] p-4">
                    <p className="font-mono text-micro tabular-nums tracking-[0.16em] text-amber-300/85">
                      [{step.n}]
                    </p>
                    <BilingualLines
                      pair={orderLandingPair(isEn, step.ko, step.en)}
                      primaryClassName="mt-2 text-body font-medium text-white/90"
                      secondaryClassName="mt-0.5 text-meta text-white/55"
                    />
                    <BilingualLines
                      pair={orderLandingPair(isEn, step.koDesc, step.enDesc)}
                      primaryClassName="mt-2 text-body leading-relaxed text-white/75"
                      secondaryClassName="mt-1 text-meta leading-relaxed text-white/45"
                    />
                    {index < LEAD_LOOP_STEPS.length - 1 ? (
                      <span
                        className="absolute -right-1.5 top-1/2 hidden -translate-y-1/2 font-mono text-white/35 lg:block"
                        aria-hidden="true"
                      >
                        ▸
                      </span>
                    ) : null}
                  </li>
                ))}
              </ol>

              <SubHead code="01-C // ORDER OF MOVEMENT" ko="무엇이 먼저 움직이나" en="What tends to move first" isEn={isEn} />
              <ol className="mt-4 grid gap-px border border-white/10 bg-white/10 sm:grid-cols-3">
                {MOVEMENT_ORDER.map((stage) => (
                  <li key={stage.n} className="landing-terminal-panel bg-[#040a14] p-4">
                    <p className="font-mono text-micro tabular-nums tracking-[0.16em] text-amber-300/85">
                      [{stage.n}]
                    </p>
                    <BilingualLines
                      pair={orderLandingPair(isEn, stage.ko, stage.en)}
                      primaryClassName="mt-2 text-body font-semibold text-white"
                      secondaryClassName="mt-0.5 text-meta text-white/55"
                    />
                    <p className="mt-2 font-mono text-micro tracking-wide text-white/40">
                      {stage.detail}
                    </p>
                  </li>
                ))}
              </ol>
              <BilingualLines
                pair={orderLandingPair(isEn, LANDING_ORDER_NOTE.ko, LANDING_ORDER_NOTE.en)}
                primaryClassName="mt-3 max-w-3xl text-body leading-relaxed text-white/70"
                secondaryClassName="mt-1 max-w-3xl text-meta leading-relaxed text-white/45"
              />
              <p className="mt-3 font-mono text-micro tracking-wide text-white/40">
                ×N.N = 평시 대비 배수 계산식 표기. 실제 수치는 각 신호의 실측 기준선으로 계산합니다.
              </p>
            </div>
          </section>

          {/* ── SEC 02 · 터미널 핵심 모듈 ─────────────────────────────── */}
          <section
            className="border-t border-white/10 bg-[#03070f] px-5 py-14 sm:px-8"
            aria-labelledby="landing-modules-title"
            data-landing-section="modules"
          >
            <div className="mx-auto max-w-5xl">
              <SectionHead
                code="SEC 02 // TERMINAL MODULES"
                tag="지구본 위의 창들"
                title="지구본 위에서 바로 여는 네 개의 창"
                titleEn="Four desks you open right on the globe"
                titleId="landing-modules-title"
                isEn={isEn}
              />
              <BilingualLines
                pair={orderLandingPair(isEn, LANDING_MODULES_INTRO.ko, LANDING_MODULES_INTRO.en)}
                primaryClassName="mt-4 max-w-3xl text-[15px] leading-relaxed text-white/75"
                secondaryClassName="mt-2 max-w-3xl text-meta leading-relaxed text-white/55"
              />

              <ul className="mt-7 grid gap-px border border-white/10 bg-white/10 md:grid-cols-2">
                {TERMINAL_MODULES.map((mod) => (
                  <li key={mod.code} className="landing-terminal-panel bg-[#040a14] p-5">
                    <p className="flex items-center justify-between gap-2 font-mono text-micro uppercase tracking-[0.16em] text-white/60">
                      <span>{mod.code}</span>
                      <span className="text-white/30" aria-hidden="true">MOD</span>
                    </p>
                    <BilingualLines
                      pair={orderLandingPair(isEn, mod.ko, mod.en)}
                      primaryTag="h3"
                      primaryClassName="mt-2 text-base font-semibold text-white"
                      secondaryClassName="mt-0.5 text-meta text-white/55"
                    />
                    <BilingualLines
                      pair={orderLandingPair(isEn, mod.koBody, mod.enBody)}
                      primaryClassName="mt-3 text-body leading-relaxed text-white/75"
                      secondaryClassName="mt-1 text-meta leading-relaxed text-white/45"
                    />
                    <ul className="mt-3 flex flex-wrap gap-1.5">
                      {mod.items.map((item) => (
                        <li
                          key={item}
                          className="border border-white/10 bg-[#050d1a] px-2 py-0.5 text-caption text-white/70"
                        >
                          {item}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>

              <SubHead code="02-A // ALSO IN THE TERMINAL" ko="그 밖에 같은 화면에서 여는 것들" en="Also inside the terminal" isEn={isEn} />
              <ul className="mt-4 grid gap-px border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-5">
                {OTHER_MODULES.map((mod) => (
                  <li key={mod.ko} className="landing-terminal-panel bg-[#040a14] p-4">
                    <BilingualLines
                      pair={orderLandingPair(isEn, mod.ko, mod.en)}
                      primaryClassName="text-body font-medium text-white/90"
                      secondaryClassName="mt-0.5 text-meta text-white/55"
                    />
                    <p className="mt-2 text-caption leading-relaxed text-white/55">{mod.detail}</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* ── SEC 03 · 신뢰 원칙 (PRIMARY RECORD) + Beta 안내 ───────── */}
          <section
            className="border-t border-white/10 bg-[#03070f] px-5 py-14 sm:px-8"
            aria-labelledby="landing-trust-title"
            data-landing-section="primary-record"
          >
            <div className="mx-auto max-w-5xl">
              <SectionHead
                code="SEC 03 // PRIMARY RECORD"
                tag="미확인 원칙"
                title="확인되지 않은 것은 확인됐다고 쓰지 않습니다"
                titleEn="Unconfirmed stays unconfirmed"
                titleId="landing-trust-title"
                isEn={isEn}
              />
              <BilingualLines
                pair={orderLandingPair(isEn, LANDING_TRUST_INTRO.ko, LANDING_TRUST_INTRO.en)}
                primaryClassName="mt-4 max-w-3xl text-[15px] leading-relaxed text-white/75"
                secondaryClassName="mt-2 max-w-3xl text-meta leading-relaxed text-white/55"
              />

              <ul className="mt-7 grid gap-px border border-white/10 bg-white/10 md:grid-cols-3">
                {TRUST_ITEMS.map((item) => (
                  <li key={item.head} className="landing-terminal-panel bg-[#040a14] p-5">
                    <p className="font-mono text-micro uppercase tracking-[0.16em] text-white/55">
                      <span className="tabular-nums text-amber-300/85">[{item.n}]</span>{" "}
                      {isEn ? item.head : item.en}
                    </p>
                    <BilingualLines
                      pair={orderLandingPair(isEn, item.head, item.en)}
                      primaryTag="h3"
                      primaryClassName="mt-2 text-base font-semibold text-white"
                      secondaryClassName="mt-0.5 text-meta text-white/55"
                    />
                    <BilingualLines
                      pair={orderLandingPair(isEn, item.body, item.enBody)}
                      primaryClassName="mt-2 text-body leading-relaxed text-white/75"
                      secondaryClassName="mt-1 text-meta leading-relaxed text-white/45"
                    />
                  </li>
                ))}
              </ul>

              <div
                className="landing-terminal-panel relative mt-7 border border-amber-300/30 bg-[#0a0f18] p-5 sm:p-6"
                data-landing-beta-note
              >
                <span className="pointer-events-none absolute -left-px -top-px h-3 w-3 border-l border-t border-amber-300/80" aria-hidden="true" />
                <span className="pointer-events-none absolute -bottom-px -right-px h-3 w-3 border-b border-r border-amber-300/80" aria-hidden="true" />
                <p className="flex flex-wrap items-center gap-2 font-mono text-micro uppercase tracking-[0.18em] text-amber-200/90">
                  <span className="border border-amber-300/60 bg-amber-300/10 px-1.5 py-px font-semibold tracking-[0.18em] text-amber-200">
                    BETA
                  </span>
                  <span>BETA NOTICE · {isEn ? "CrossCheckGlobe is in Beta" : "지금은 베타 버전입니다"}</span>
                </p>
                <BilingualLines
                  pair={orderLandingPair(isEn, LANDING_BETA_NOTE_TITLE.ko, LANDING_BETA_NOTE_TITLE.en)}
                  primaryTag="h3"
                  primaryClassName="mt-3 text-base font-semibold text-white sm:text-lg"
                  secondaryClassName="mt-0.5 text-meta text-white/55"
                />
                <ul className="mt-3 grid gap-2 sm:grid-cols-3">
                  {BETA_POINTS.map((point) => (
                    <li key={point.ko} className="border border-white/10 bg-[#040a14] p-3">
                      <BilingualLines
                        pair={orderLandingPair(isEn, point.ko, point.en)}
                        primaryClassName="text-body leading-relaxed text-white/85"
                        secondaryClassName="mt-1 text-meta leading-relaxed text-white/45"
                      />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* ── SEC 04 · 입장 CTA ─────────────────────────────────────── */}
          <section
            className="border-t border-white/10 bg-[#02040a] px-5 py-14 sm:px-8"
            aria-labelledby="landing-enter-title"
            data-landing-section="enter-cta"
          >
            <div className="mx-auto max-w-3xl">
              <div className="landing-terminal-panel relative border border-white/15 bg-[#040a14]/80 p-6 text-center sm:p-9">
                <span className="pointer-events-none absolute -left-px -top-px h-3 w-3 border-l border-t border-amber-300/70" aria-hidden="true" />
                <span className="pointer-events-none absolute -right-px -top-px h-3 w-3 border-r border-t border-amber-300/70" aria-hidden="true" />
                <span className="pointer-events-none absolute -bottom-px -left-px h-3 w-3 border-b border-l border-white/30" aria-hidden="true" />
                <span className="pointer-events-none absolute -bottom-px -right-px h-3 w-3 border-b border-r border-white/30" aria-hidden="true" />

                <p className="font-mono text-micro uppercase tracking-[0.18em] text-amber-300/85">
                  SEC 04 // ENTER TERMINAL · BETA
                </p>
                <BilingualLines
                  pair={orderLandingPair(isEn, LANDING_CTA_TITLE.ko, LANDING_CTA_TITLE.en)}
                  primaryTag="h2"
                  primaryId="landing-enter-title"
                  primaryClassName="mt-3 text-balance text-2xl font-semibold leading-tight tracking-[-0.02em] text-white sm:text-3xl"
                  secondaryClassName="mt-1 text-meta text-white/55"
                />
                <BilingualLines
                  pair={orderLandingPair(isEn, LANDING_CTA_BODY.ko, LANDING_CTA_BODY.en)}
                  primaryClassName="mt-3 text-body leading-relaxed text-white/70"
                  secondaryClassName="mt-1 text-meta leading-relaxed text-white/45"
                />
                <div className="mt-7 grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => onSelect("ko")}
                    className="inline-flex items-center justify-center gap-2 border border-amber-300 bg-amber-300 px-5 py-3.5 text-base font-semibold text-[#0b0a05] transition hover:bg-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-100 motion-reduce:transition-none"
                    data-language-cta="ko-bottom"
                  >
                    한국어로 터미널 열기 <span aria-hidden="true" className="font-mono">→</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelect("en")}
                    className="inline-flex items-center justify-center gap-2 border border-white/20 bg-[#0a1627]/85 px-5 py-3.5 font-en text-base font-semibold text-white transition hover:border-amber-300/60 hover:bg-[#10243d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 motion-reduce:transition-none"
                    data-language-cta="en-bottom"
                  >
                    Open Terminal in English <span aria-hidden="true" className="font-mono">→</span>
                  </button>
                </div>
                <p className="mt-8 font-mono text-micro uppercase tracking-[0.18em] text-white/40">
                  CCG / 01 · GEOPOLITICAL LEAD TERMINAL · LANGUAGE MODE KO / EN · BETA
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/**
 * 랜딩 하단 라이브 파이프라인 상태 바.
 *
 * 정적인 「↓ 아래에서 작동 구조 보기」 안내문을 대신해, ADS-B 군용기 → AIS 해역 →
 * 1차 원문 교차검증 → 예측시장·자산 연결 네 단계가 2.4초 간격으로 차례로 점등된다.
 * 우측 `[작동 구조 ↗]` / `[ARCHITECTURE ↗]` 라벨을 포함한 바 전체가 하나의 버튼이고,
 * 누르면 커튼 아래 작동 구조 섹션(`#landing-flow-title`)으로 이동한다.
 * `prefers-reduced-motion: reduce`에서는 타이머를 켜지 않고 첫 단계만 정적으로 강조하며
 * 펄스 도트 애니메이션도 CSS에서 끈다.
 */
function LandingPipelineStatusBar({
  lang,
  onOpenArchitecture,
}: {
  lang: LabelLanguage;
  onOpenArchitecture: () => void;
}) {
  const isEn = lang === "en";
  const prefersReducedMotion = usePrefersReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion) {
      setActiveIndex(0);
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % LANDING_PIPELINE_STAGES.length);
    }, LANDING_PIPELINE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion]);

  return (
    <div className="relative z-10 flex justify-center px-3 pb-2.5 pt-1 sm:px-6">
      <button
        type="button"
        onClick={onOpenArchitecture}
        data-landing-pipeline-bar
        data-pipeline-motion={prefersReducedMotion ? "reduced" : "live"}
        data-pipeline-active={LANDING_PIPELINE_STAGES[activeIndex]?.id}
        aria-label={isEn ? "How it works — open the architecture" : "작동 구조 보기 — 아키텍처 열기"}
        className="group inline-flex max-w-full cursor-pointer flex-wrap items-center justify-center gap-x-2 gap-y-1.5 border border-white/10 bg-[#02040a]/90 px-3 py-1.5 font-mono text-micro uppercase tracking-[0.12em] text-white/80 transition hover:border-amber-300/50 hover:bg-[#06101f]/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 motion-reduce:transition-none sm:gap-x-2.5 sm:px-4"
      >
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-amber-300/90" aria-hidden="true">
          <span
            className={`landing-pipeline-dot inline-block h-1.5 w-1.5 rounded-full bg-amber-300 ${prefersReducedMotion ? "" : "landing-pipeline-dot--live"}`}
          />
          LIVE
        </span>
        <span className="hidden h-3 w-px bg-white/15 sm:inline-block" aria-hidden="true" />
        <span className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1">
          {LANDING_PIPELINE_STAGES.map((stage, index) => {
            const isActive = index === activeIndex;
            return (
              <span key={stage.id} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                {index > 0 ? (
                  <span
                    className={index - 1 === activeIndex || isActive ? "text-amber-300/70" : "text-white/25"}
                    aria-hidden="true"
                  >
                    →
                  </span>
                ) : null}
                <span
                  data-pipeline-stage={stage.id}
                  data-pipeline-active={isActive ? "true" : "false"}
                  aria-current={isActive ? "step" : undefined}
                  className={`inline-flex items-center gap-1.5 border px-1.5 py-0.5 transition-colors motion-reduce:transition-none ${
                    isActive
                      ? "border-amber-300/55 bg-amber-300/10 text-amber-100"
                      : "border-transparent text-white/45"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`landing-pipeline-dot inline-block h-1.5 w-1.5 rounded-full ${
                      isActive
                        ? `bg-amber-300${prefersReducedMotion ? "" : " landing-pipeline-dot--live"}`
                        : "bg-white/20"
                    }`}
                  />
                  <span className="hidden tabular-nums text-white/35 lg:inline">{stage.code}</span>
                  {isEn ? stage.en : stage.ko}
                </span>
              </span>
            );
          })}
        </span>
        <span className="hidden h-3 w-px bg-white/15 sm:inline-block" aria-hidden="true" />
        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-amber-200/90 group-hover:text-amber-100">
          [{isEn ? "ARCHITECTURE" : "작동 구조"} <span aria-hidden="true">↗</span>]
        </span>
      </button>
    </div>
  );
}

/** `prefers-reduced-motion: reduce` 여부 — SSR에서는 false(움직임 허용)로 시작해 마운트 후 동기화한다 */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return reduced;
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

/**
 * 한/영 짝 글줄 한 벌 — 지금 언어 모드의 주 언어가 위·큰 글씨(primary),
 * 반대 언어가 아래·작은 글씨(secondary)로 선다. 영어 글줄에만 font-en을 붙인다.
 * data-landing-lang-role·data-landing-lang으로 어느 언어가 어느 자리인지 표시한다.
 */
function BilingualLines({
  pair,
  primaryClassName,
  secondaryClassName,
  primaryTag = "p",
  secondaryTag = "p",
  primaryId,
}: {
  pair: LandingTextPair;
  primaryClassName: string;
  secondaryClassName: string;
  primaryTag?: "h2" | "h3" | "p" | "span";
  secondaryTag?: "p" | "span";
  primaryId?: string;
}) {
  const Primary = primaryTag;
  const Secondary = secondaryTag;
  return (
    <>
      <Primary
        id={primaryId}
        className={`${primaryClassName}${pair.primaryLang === "en" ? " font-en" : ""}`}
        data-landing-lang-role="primary"
        data-landing-lang={pair.primaryLang}
      >
        {pair.primary}
      </Primary>
      <Secondary
        className={`${secondaryClassName}${pair.secondaryLang === "en" ? " font-en" : ""}`}
        data-landing-lang-role="secondary"
        data-landing-lang={pair.secondaryLang}
      >
        {pair.secondary}
      </Secondary>
    </>
  );
}

/**
 * SEC 00-A 모드 카드 — 위는 실서버 캡처만, 아래는 어두운 단색 캡션 바(번호·이름·태그·1줄 설명).
 * 글자를 캡처 위에 얹지 않아 캡처 숫자와 겹치지 않는다. 누르면 그 언어로 터미널을 연다.
 * 1 시장은 `wide`(풀폭 히어로 카드)로 가장 먼저, 2 인프라·3 분쟁은 아래 2열로 선다.
 */
function LandingViewCard({
  viewKey,
  label,
  tag,
  summary,
  alt,
  src,
  isEn,
  wide = false,
  onOpen,
}: {
  viewKey: "1" | "2" | "3";
  label: string;
  tag: string;
  summary: string;
  alt: string;
  src: string;
  isEn: boolean;
  wide?: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      data-landing-view-card={viewKey}
      className="landing-terminal-panel group block w-full overflow-hidden border border-white/10 bg-[#060911] text-left transition-colors hover:border-amber-300/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 motion-reduce:transition-none"
    >
      {/* 위 — 캡처만. 글자를 얹지 않으므로 캡처 안 숫자와 0px도 겹치지 않는다 */}
      <span className="block">
        {/* 정적 캡처 WebP라 next/image 최적화 파이프라인을 거치지 않는다(repo의 <img> 관례). */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          width={1600}
          height={900}
          loading={wide ? "eager" : "lazy"}
          decoding="async"
          data-landing-view-shot={viewKey}
          className="block aspect-video w-full object-cover object-top"
        />
      </span>
      {/* 아래 — 어두운 단색 캡션 바 */}
      <span
        className="block border-t border-white/10 bg-[#060911] px-4 py-2 sm:px-5"
        data-landing-view-caption={viewKey}
      >
        <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <span className="inline-flex shrink-0 items-baseline gap-2">
            <span className="font-mono text-lg font-semibold tabular-nums text-amber-300">{viewKey}</span>
            <span
              className={`${wide ? "text-2xl" : "text-lg"} font-semibold tracking-[-0.02em] text-white${isEn ? " font-en" : ""}`}
            >
              {label}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-micro uppercase tracking-[0.14em] text-amber-200/90 group-hover:text-amber-100">
              {tag}
              <span aria-hidden="true">→</span>
            </span>
          </span>
          <span className={`text-body leading-snug text-white/70${isEn ? " font-en" : ""}`}>
            {summary}
          </span>
        </span>
      </span>
    </button>
  );
}

function SectionHead({
  code,
  tag,
  title,
  titleEn,
  titleId,
  isEn,
}: {
  code: string;
  tag: string;
  title: string;
  titleEn: string;
  titleId: string;
  isEn: boolean;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2 font-mono text-micro uppercase tracking-[0.16em] text-white/40">
        <span className="text-white/60">{code}</span>
        <span className="text-amber-200/80">{tag}</span>
      </div>
      <BilingualLines
        pair={orderLandingPair(isEn, title, titleEn)}
        primaryTag="h2"
        primaryId={titleId}
        primaryClassName="mt-4 max-w-3xl text-balance text-2xl font-semibold leading-tight tracking-[-0.02em] text-white sm:text-3xl"
        secondaryClassName="mt-1.5 max-w-3xl text-meta text-white/55"
      />
    </div>
  );
}

function SubHead({ code, ko, en, isEn }: { code: string; ko: string; en: string; isEn: boolean }) {
  const pair = orderLandingPair(isEn, ko, en);
  return (
    <div className="mt-9 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-white/10 pb-2">
      <p className="font-mono text-micro uppercase tracking-[0.16em] text-white/55">{code}</p>
      <p className="text-body font-medium text-white/90">
        <span
          data-landing-lang-role="primary"
          data-landing-lang={pair.primaryLang}
          className={pair.primaryLang === "en" ? "font-en" : undefined}
        >
          {pair.primary}
        </span>
        <span
          data-landing-lang-role="secondary"
          data-landing-lang={pair.secondaryLang}
          className={`ml-2 text-meta font-normal text-white/45${pair.secondaryLang === "en" ? " font-en" : ""}`}
        >
          {pair.secondary}
        </span>
      </p>
    </div>
  );
}
