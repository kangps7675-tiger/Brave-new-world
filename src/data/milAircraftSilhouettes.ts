/**
 * 군용기 탑다운(俯視) 실루엣 — 항모 갑판 아이콘과 같은 방식의 창작 geometry.
 *
 * 레퍼런스 계열(스타일만 참고, 저작물 복제 아님):
 * - 전투기/폭격기/수송기 등 orthographic top-view 실루엣 세트
 * - 헬기: 메인로터 디스크 + 테일붐
 * - AWACS: 동체 위 원형 레이더 돔
 * - 급유기: 긴 동체 + 날개 급유 포드
 * - UAV: 긴 날개 + V테일
 *
 * viewBox 공통: 코(nose) = +Y 위쪽, 좌우 = 날개. 마커에서 track으로 회전.
 */

import { AIS_WARSHIP_FILL } from "@/lib/aisVesselClass";
import type { MilAircraftRole } from "@/lib/milAircraftKind";

export const MIL_AIRCRAFT_VIEWBOX = { width: 40, height: 40 } as const;

export const MIL_AIRCRAFT_REFERENCE = {
  description:
    "Military aircraft top-down orthographic silhouettes by role (fighter, bomber, heli, tanker, …)",
  noseDirection: "north" as const,
  sourceNote:
    "conflict-view original paths inspired by public aerial/orthographic silhouette conventions (2026)",
};

export type MilAircraftIconSize = {
  width: number;
  height: number;
};

export const MIL_AIRCRAFT_MARKER_ICON_SIZE: MilAircraftIconSize = {
  width: 28,
  height: 28,
};

/**
 * 군용기 실루엣 — 역할 무관 단일 빨강(항모·군함과 같은 AIS_WARSHIP_FILL).
 * 역할 구분은 채우기 색이 아니라 실루엣이 맡는다. 렌더 방식(윤곽·그림자)은 민항과 동일한 FR24 플랫.
 */
export const MIL_ROLE_COLORS: Record<MilAircraftRole, string> = {
  fighter: AIS_WARSHIP_FILL,
  bomber: AIS_WARSHIP_FILL,
  helicopter: AIS_WARSHIP_FILL,
  tanker: AIS_WARSHIP_FILL,
  transport: AIS_WARSHIP_FILL,
  awacs: AIS_WARSHIP_FILL,
  recon: AIS_WARSHIP_FILL,
  patrol: AIS_WARSHIP_FILL,
  gunship: AIS_WARSHIP_FILL,
  trainer: AIS_WARSHIP_FILL,
  uav: AIS_WARSHIP_FILL,
  other: AIS_WARSHIP_FILL,
};

/** 민간 기체 색 — Flightradar24 호박빛 노랑. 군용(항모와 같은 빨강)과는 채우기 색으로만 갈린다. */
export const CIVIL_FILL = "#ffc400";

/**
 * 항공기 실루엣 외곽선 — Flightradar24식 플랫 스타일. 밝은 베이스맵에서도 윤곽이 남는 가는 검정.
 * 군용·민항이 같은 윤곽을 쓴다(둘의 차이는 채우기 색 하나뿐).
 */
export const AIRCRAFT_STROKE = "#161616";

/** @deprecated 동일 상수 — 민항 아이콘이 쓰던 이름. 새 코드는 AIRCRAFT_STROKE. */
export const CIVIL_STROKE = AIRCRAFT_STROKE;

/** 지경학 시절 초록 팔레트 — 민간 아이콘은 CIVIL_FILL로 통일해 더는 쓰지 않지만 호환용으로 남긴다. */
export const CIVIL_ROLE_COLORS: Record<MilAircraftRole, string> = {
  fighter: "#4ade80",
  bomber: "#34d399",
  helicopter: "#4ade80",
  tanker: "#22c55e",
  transport: "#34d399",
  awacs: "#4ade80",
  recon: "#22c55e",
  patrol: "#34d399",
  gunship: "#4ade80",
  trainer: "#86efac",
  uav: "#22c55e",
  other: "#34d399",
};

type SilhouetteDef = {
  /** 동체·날개 외곽 */
  body: string;
  /** 보조 디테일 (엔진, 스텁윙 등) — 반투명 검정으로 채운다 */
  accents?: string[];
  /**
   * 구조선(로터 디스크·로터돔 등) — 채우지 않고 가는 검정 선으로만.
   * 예전엔 액센트처럼 채워서 디스크가 동체를 덮었는데, FR24 플랫으로 바꾸면
   * 그 부분만 검은 덩어리로 남아서 선으로 바꿨다.
   */
  rings?: string[];
};

/**
 * 민간 기체 실루엣 — Flightradar24식. 가는 동체 + 뒤로 젖힌 날개 + 수평꼬리, 코가 위(북).
 * 역할 12종을 다 나누지 않고 모양 3종만 쓴다: 여객기(기본) / 경항공기(직선익) / 헬기.
 * 로 키: transport·그 외 → airliner, trainer → light, helicopter → helicopter.
 */
export const CIVIL_SILHOUETTES: Record<"airliner" | "light" | "helicopter", SilhouetteDef> = {
  airliner: {
    body:
      "M20,1.4 C21.6,1.4 22,3.2 22,5.5 L22,14.2 L38,25.2 L38,27.4 L22,23.4 L22,31.6 " +
      "L29.2,35.6 L29.2,37.6 L21.4,36.4 L20.8,38.6 L20,38.9 L19.2,38.6 L18.6,36.4 " +
      "L10.8,37.6 L10.8,35.6 L18,31.6 L18,23.4 L2,27.4 L2,25.2 L18,14.2 L18,5.5 " +
      "C18,3.2 18.4,1.4 20,1.4 Z",
    accents: [
      "M11.4,16.6 C11.4,15.2 14.2,15.2 14.2,16.6 L14.2,20.2 C14.2,21.4 11.4,21.4 11.4,20.2 Z",
      "M28.6,16.6 C28.6,15.2 25.8,15.2 25.8,16.6 L25.8,20.2 C25.8,21.4 28.6,21.4 28.6,20.2 Z",
    ],
  },
  light: {
    body:
      "M20,2 C21.5,2 22,3.4 22,5 L22,14.5 L37.5,15 L37.5,19 L22,19.6 L22,31 " +
      "L28.5,32 L28.5,35 L22,35.2 L21,37.6 L20,38 L19,37.6 L18,35.2 L11.5,35 " +
      "L11.5,32 L18,31 L18,19.6 L2.5,19 L2.5,15 L18,14.5 L18,5 C18,3.4 18.5,2 20,2 Z",
  },
  helicopter: {
    body:
      "M20,6 C23,6 24.2,9 24.2,13 L24.2,20 L21.2,22 L21.2,34.6 L22.8,36.2 L22.8,38 " +
      "L17.2,38 L17.2,36.2 L18.8,34.6 L18.8,22 L15.8,20 L15.8,13 C15.8,9 17,6 20,6 Z",
    accents: [
      "M4,12.4 L36,24.6 L35.2,26.4 L3.2,14.2 Z",
      "M36,12.4 L4,24.6 L4.8,26.4 L36.8,14.2 Z",
    ],
  },
};

/**
 * 각 path는 viewBox 0 0 40 40, 코가 y≈2~4 (위쪽).
 */
export const MIL_SILHOUETTES: Record<MilAircraftRole, SilhouetteDef> = {
  /** F-16/F-35 계열 — 짧은 삼각 날개, 뾰족한 코, 단발 노즐 */
  fighter: {
    body:
      "M20,2.2 L22.2,10.5 L31.5,16.2 L31.2,18.8 L22.4,16.5 L23.2,28.5 " +
      "L26.5,33.2 L20,36.8 L13.5,33.2 L16.8,28.5 L17.6,16.5 L8.8,18.8 " +
      "L8.5,16.2 L17.8,10.5 Z",
    accents: [
      "M18.6,12.2 L21.4,12.2 L21.1,15.8 L18.9,15.8 Z",
      "M19.2,34.2 L20.8,34.2 L20.8,36.2 L19.2,36.2 Z",
    ],
  },

  /** B-52/Tu-95 계열 — 극장폭 후퇴익, 긴 동체, 4엔진 나셀 (마커에서도 크게 보이도록 날개를 viewBox 끝까지) */
  bomber: {
    body:
      "M20,1.2 L23.2,8.2 L39.2,17.8 L38.6,21.5 L24.2,17.2 L25,30.8 " +
      "L29.2,35.8 L20,39 L10.8,35.8 L15,30.8 L15.8,17.2 L1.4,21.5 " +
      "L0.8,17.8 L16.8,8.2 Z",
    accents: [
      "M9.2,16.2 L12.2,14.6 L13.2,18.6 L10.2,20.2 Z",
      "M14.2,14.8 L17,13.6 L17.8,17.4 L15,18.6 Z",
      "M23,13.6 L25.8,14.8 L25,18.6 L22.2,17.4 Z",
      "M27.8,14.6 L30.8,16.2 L29.8,20.2 L26.8,18.6 Z",
      "M18.4,5.8 L21.6,5.8 L21.2,10.5 L18.8,10.5 Z",
      "M18.8,36.5 L21.2,36.5 L21.2,38.6 L18.8,38.6 Z",
    ],
  },

  /** 공격헬기 — 좁은 동체 + 메인로터 링 + 테일붐/테일로터 */
  helicopter: {
    body:
      "M18.5,14.5 L21.5,14.5 L22.2,24.5 L24.8,33.5 L20,36.2 L15.2,33.5 " +
      "L17.8,24.5 Z",
    accents: [
      // stub wings / pylons
      "M11.5,20.5 L18.2,19.2 L18.5,21.2 L11.8,22.5 Z",
      "M21.8,19.2 L28.5,20.5 L28.2,22.5 L21.5,21.2 Z",
    ],
    rings: [
      // main rotor disc
      "M20,8 m-9.5,0 a9.5,9.5 0 1,0 19,0 a9.5,9.5 0 1,0 -19,0",
      // rotor hub
      "M20,8 m-1.6,0 a1.6,1.6 0 1,0 3.2,0 a1.6,1.6 0 1,0 -3.2,0",
      // tail rotor
      "M20,35.2 m-2.4,0 a2.4,2.4 0 1,0 4.8,0 a2.4,2.4 0 1,0 -4.8,0",
    ],
  },

  /** KC-135 계열 — 수송기형 + 날개 급유포드 + 꼬리 붐 힌트 */
  tanker: {
    body:
      "M20,2.5 L22,9.5 L34.5,17.8 L34,20.2 L23,17.2 L23.6,30.5 " +
      "L27.5,34.8 L20,37.5 L12.5,34.8 L16.4,30.5 L17,17.2 L6,20.2 " +
      "L5.5,17.8 L18,9.5 Z",
    accents: [
      "M10.5,16.2 L13.2,15 L13.8,18.2 L11.1,19.4 Z",
      "M26.2,15 L28.9,16.2 L28.9,19.4 L26.2,18.2 Z",
      "M19.2,35.5 L20.8,35.5 L20.8,38.5 L19.2,38.5 Z",
      "M18.5,7 L21.5,7 L21.2,11 L18.8,11 Z",
    ],
  },

  /** C-17/C-130 계열 — 두꺼운 동체, 곧은 고익, T테일 폭 */
  transport: {
    body:
      "M20,3 L22.5,8.5 L33.8,16.5 L33.2,19.5 L23.2,16.8 L24,29.5 " +
      "L29.5,33.2 L20,36.8 L10.5,33.2 L16,29.5 L16.8,16.8 L6.8,19.5 " +
      "L6.2,16.5 L17.5,8.5 Z",
    accents: [
      "M12,15.2 L14.5,14.2 L15,17.5 L12.5,18.5 Z",
      "M17,14 L19,13.4 L19.3,16.6 L17.3,17.2 Z",
      "M21,13.4 L23,14 L22.7,17.2 L20.7,16.6 Z",
      "M25.5,14.2 L28,15.2 L27.5,18.5 L25,17.5 Z",
      "M14.5,32.5 L25.5,32.5 L25.5,34.2 L14.5,34.2 Z",
    ],
  },

  /** E-3 계열 — 여객기형 동체 + 원형 로토돔 */
  awacs: {
    body:
      "M20,3.2 L22.2,9.2 L33.5,17.2 L33,19.8 L23,16.8 L23.5,30.2 " +
      "L27,34.5 L20,37.2 L13,34.5 L16.5,30.2 L17,16.8 L7,19.8 " +
      "L6.5,17.2 L17.8,9.2 Z",
    accents: [
      "M18.6,6.8 L21.4,6.8 L21.1,10.5 L18.9,10.5 Z",
    ],
    // rotodome — 선으로만 (채우면 동체를 덮는 검은 원이 된다)
    rings: [
      "M20,18.5 m-6.2,0 a6.2,6.2 0 1,0 12.4,0 a6.2,6.2 0 1,0 -12.4,0",
      "M20,18.5 m-2.2,0 a2.2,2.2 0 1,0 4.4,0 a2.2,2.2 0 1,0 -4.4,0",
    ],
  },

  /** U-2/RC-135 계열 — 매우 긴 날개, 가느다란 동체 */
  recon: {
    body:
      "M20,2.5 L21.6,10 L37.5,18.2 L37,20 L22.2,16.5 L22.6,31.5 " +
      "L25.5,35 L20,37.5 L14.5,35 L17.4,31.5 L17.8,16.5 L3,20 " +
      "L2.5,18.2 L18.4,10 Z",
    accents: [
      "M18.8,7.2 L21.2,7.2 L20.9,12 L19.1,12 Z",
      "M19.4,33.5 L20.6,33.5 L20.6,36.2 L19.4,36.2 Z",
    ],
  },

  /** P-8 계열 — 여객기형 + 긴 MAD 붐 */
  patrol: {
    body:
      "M20,3 L22,9 L33,17 L32.5,19.5 L23,16.8 L23.4,29.5 " +
      "L26.5,33.5 L20,36.5 L13.5,33.5 L16.6,29.5 L17,16.8 L7.5,19.5 " +
      "L7,17 L18,9 Z",
    accents: [
      "M19.2,35.5 L20.8,35.5 L20.8,39 L19.2,39 Z",
      "M18.6,6.5 L21.4,6.5 L21.1,10.8 L18.9,10.8 Z",
      "M11.5,15.8 L13.8,14.8 L14.2,17.8 L11.9,18.8 Z",
      "M26.2,14.8 L28.5,15.8 L28.1,18.8 L25.8,17.8 Z",
    ],
  },

  /** AC-130 — 수송기 + 좌현 측방 무장 돌출 */
  gunship: {
    body:
      "M20,3.2 L22.4,8.8 L33.5,16.8 L33,19.6 L23.2,16.8 L24,29.2 " +
      "L29,33 L20,36.6 L11,33 L16,29.2 L16.8,16.8 L7,19.6 " +
      "L6.5,16.8 L17.6,8.8 Z",
    accents: [
      "M8.5,21.5 L16.5,20.2 L16.8,23.2 L8.8,24.5 Z",
      "M12,15.2 L14.5,14.3 L15,17.5 L12.5,18.4 Z",
      "M25.5,14.3 L28,15.2 L27.5,18.4 L25,17.5 Z",
      "M14.8,32.2 L25.2,32.2 L25.2,33.8 L14.8,33.8 Z",
    ],
  },

  /** T-38/훈련기 — 작은 직선익 제트 */
  trainer: {
    body:
      "M20,3.5 L21.8,11 L28.5,16.5 L28.2,18.5 L22,16.2 L22.4,28.5 " +
      "L24.8,32.5 L20,35.5 L15.2,32.5 L17.6,28.5 L18,16.2 L11.8,18.5 " +
      "L11.5,16.5 L18.2,11 Z",
    accents: [
      "M18.8,8.5 L21.2,8.5 L20.9,12.5 L19.1,12.5 Z",
      "M19.3,33 L20.7,33 L20.7,35 L19.3,35 Z",
    ],
  },

  /** MQ-9 — 긴 직선익, 벌브 노즈, V테일 */
  uav: {
    body:
      "M20,4.5 L22,11 L36,18 L35.5,20 L22.5,16.5 L23.5,29 " +
      "L27.5,33.5 L20,31 L12.5,33.5 L16.5,29 L17.5,16.5 L4.5,20 " +
      "L4,18 L18,11 Z",
    accents: [
      "M18.5,5.5 L21.5,5.5 L22,9.5 L18,9.5 Z",
      "M16.5,30.5 L20,28.5 L23.5,30.5 L20,33.2 Z",
    ],
  },

  /** 일반 제트 — 중간 크기 후퇴익 */
  other: {
    body:
      "M20,2.8 L22,10 L31,16.8 L30.6,19.2 L22.4,16.5 L23,29.5 " +
      "L26,33.5 L20,36.5 L14,33.5 L17,29.5 L17.6,16.5 L9.4,19.2 " +
      "L9,16.8 L18,10 Z",
    accents: [
      "M18.8,7.5 L21.2,7.5 L20.9,11.5 L19.1,11.5 Z",
    ],
  },
};
