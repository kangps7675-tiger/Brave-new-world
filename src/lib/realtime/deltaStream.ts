/**
 * 향후 Delta WebSocket(증분 위치 스트림) 연동 자리 — **기본 OFF, 비용 $0**.
 *
 * ── 왜 지금은 쓰지 않나 ────────────────────────────────────────────
 * Cloudflare 계정이 비용 경고 상태라 Durable Objects · 유료 WebSocket 서버 배포는
 * 금지다. 1초 실시간 감은 전부 클라이언트 Dead-Reckoning 보간(`deadReckoning.ts`,
 * `useDeadReckonedPositions`)으로 비용 $0에 해결한다.
 *
 * 이 파일은 나중에 증분 스트림이 생겼을 때 끼울 **계약(타입)과 기본 OFF 스위치**만 둔다.
 *  · 환경 변수 `NEXT_PUBLIC_PALANTIR_DELTA_WS`가 정확히 `on`이고 URL이 함께 있을 때만 enabled.
 *  · 기본값은 언제나 OFF — 이 모듈이 스스로 WebSocket을 열지 않는다(호출부 0곳).
 *  · 켜지더라도 서버 배포·과금은 별도 결정 사항이며, 이 모듈은 순수 인터페이스다.
 *
 * 설계 메모: `docs/palantir-realtime-delta-ws.md`
 */

export type DeltaTrackKind = "vessel" | "aircraft";

/** 서버가 보낼 증분 한 건 — 실제 수신 필드만 담는다(가짜 데이터 없음) */
export type DeltaPositionFrame = {
  kind: DeltaTrackKind;
  /** 선박 mmsi 또는 항공기 hex */
  id: string;
  lat?: number;
  lng?: number;
  speedKnots?: number | null;
  courseDeg?: number | null;
  /** 서버가 관측한 기준 시각(epoch ms) */
  fixTimeMs: number;
};

/** 배치 한 프레임 — `seq`는 재연결 시 중복·누락 판별용 */
export type DeltaBatchFrame = {
  type: "delta";
  seq: number;
  sentAtMs: number;
  frames: DeltaPositionFrame[];
};

export type DeltaStreamStatus = "disabled" | "idle" | "connecting" | "open" | "closed" | "error";

export type DeltaStreamConfig = {
  enabled: boolean;
  url: string | null;
};

/** 이 스위치가 정확히 "on"일 때만 켜진다 — 기본은 없다(꺼짐) */
export const DELTA_STREAM_FLAG_ENV = "NEXT_PUBLIC_PALANTIR_DELTA_WS";
export const DELTA_STREAM_URL_ENV = "NEXT_PUBLIC_PALANTIR_DELTA_WS_URL";

/** 기본 OFF임을 코드로 고정 — 테스트·문서가 같이 본다 */
export const DELTA_STREAM_DEFAULT_ENABLED = false;

type EnvLike = Record<string, string | undefined>;

/** 환경 변수 → 설정. 하나라도 빠지거나 값이 "on"이 아니면 꺼짐 */
export function readDeltaStreamConfig(env: EnvLike = readProcessEnv()): DeltaStreamConfig {
  const flag = env[DELTA_STREAM_FLAG_ENV];
  const rawUrl = env[DELTA_STREAM_URL_ENV];
  const url = typeof rawUrl === "string" && /^wss?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : null;
  const enabled = flag === "on" && url !== null;
  return { enabled, url: enabled ? url : null };
}

function readProcessEnv(): EnvLike {
  try {
    // Next.js 클라이언트 번들에서는 process.env의 NEXT_PUBLIC_ 값만 치환된다
    return typeof process !== "undefined" && process.env ? (process.env as EnvLike) : {};
  } catch {
    return {};
  }
}

export function isDeltaStreamEnabled(env?: EnvLike): boolean {
  return readDeltaStreamConfig(env).enabled;
}

/** 증분 스트림 구독자 핸들 — 실제 소켓 구현은 이 계약 뒤에 둔다 */
export type DeltaStreamSubscription = {
  status(): DeltaStreamStatus;
  subscribe(onBatch: (batch: DeltaBatchFrame) => void): () => void;
  close(): void;
};

/**
 * 스트림 어댑터 자리 — 지금은 항상 null(꺼짐)이다.
 * 켜야 할 때만 별도 PR에서 WebSocket 구현을 붙이고, 이 함수를 `useDeadReckonedPositions`의
 * 선택적 보정 입력으로 연결한다(현재 보간의 대체가 아니라 덮어쓰기 보정).
 */
export function createDeltaStreamSubscription(env: EnvLike = readProcessEnv()): DeltaStreamSubscription | null {
  void env;
  // 비용 가드: 기본 OFF. 이 함수는 어떤 네트워크 연결도 만들지 않는다.
  return null;
}

/** 프레임 한 건이 보간에 쓸 수 있는 유효한 값인가 */
export function isValidDeltaFrame(frame: DeltaPositionFrame | null | undefined): boolean {
  if (!frame) return false;
  if (frame.kind !== "vessel" && frame.kind !== "aircraft") return false;
  if (typeof frame.id !== "string" || frame.id.length === 0) return false;
  if (!Number.isFinite(frame.fixTimeMs)) return false;
  const hasPoint = typeof frame.lat === "number" && typeof frame.lng === "number";
  if (hasPoint) {
    if (!Number.isFinite(frame.lat) || !Number.isFinite(frame.lng)) return false;
    if (Math.abs(frame.lat as number) > 90 || Math.abs(frame.lng as number) > 180) return false;
  }
  return hasPoint;
}
