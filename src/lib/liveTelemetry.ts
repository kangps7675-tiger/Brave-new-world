/**
 * 실시간 수신 표시 — 어느 채널에서 방금 응답이 도착했는지 모으는 작은 저장소.
 *
 * 왜 필요한가: 지구본은 ADS-B·AIS·FIRMS·소식·예측시장을 계속 받아 오지만, 받는 동안
 * 화면에는 아무 일도 일어나지 않는다. 점 하나가 깜빡이지 않으면 사용자는 멈춘 화면과
 * 돌아가는 화면을 구분하지 못한다. 그래서 **응답이 실제로 온 시각**만 채널별로 적어 두고,
 * 점이 그 순간 1.2초 동안 한 번 번지게 한다.
 *
 * 지키는 것
 *  - 숫자를 만들지 않는다. 여기에는 "언제 왔는가"만 있고, 개수는 화면이 들고 있는 실제 목록에서 센다.
 *  - 실패한 요청은 적지 않는다. 못 받으면 시각이 낡아 `12초 전`처럼 그대로 보인다.
 *  - 상태는 한 덩어리로 갈아 끼운다(useSyncExternalStore가 참조로 비교하기 때문).
 */

export type LiveChannelId = "adsb" | "ais" | "firms" | "news" | "poly";

/** 화면에 세우는 순서 — 많이 도는 채널부터 */
export const LIVE_CHANNEL_ORDER: readonly LiveChannelId[] = ["adsb", "ais", "firms", "news", "poly"];

/** 점이 번지는 시간. 새 응답이 와도 이보다 길게 깜빡이지 않는다 */
export const LIVE_PULSE_MS = 1_200;

export type LiveChannelMeta = {
  /** 화면에 그대로 쓰는 채널 이름 (출처 이름이라 번역하지 않는다) */
  code: string;
  /** 화면 낭독기·툴팁에 붙는 뜻 */
  ko: string;
  en: string;
};

export const LIVE_CHANNEL_META: Record<LiveChannelId, LiveChannelMeta> = {
  adsb: { code: "ADS-B", ko: "항공기", en: "aircraft" },
  ais: { code: "AIS", ko: "선박", en: "vessels" },
  firms: { code: "FIRMS", ko: "열점", en: "hotspots" },
  news: { code: "NEWS", ko: "속보", en: "news" },
  poly: { code: "POLY", ko: "예측시장", en: "prediction market" },
};

export type LiveTelemetryState = {
  /** 채널별 마지막 응답 시각(ms). 한 번도 못 받았으면 null */
  readonly lastPacketAt: Readonly<Record<LiveChannelId, number | null>>;
};

const EMPTY_STATE: LiveTelemetryState = {
  lastPacketAt: { adsb: null, ais: null, firms: null, news: null, poly: null },
};

let state: LiveTelemetryState = EMPTY_STATE;
const listeners = new Set<() => void>();

/**
 * 응답 한 건을 기록한다. 부르는 곳은 응답 JSON을 성공적으로 읽은 직후다.
 * 시각이 숫자가 아니면(테스트·구형 환경) 무시하고 이전 값을 그대로 둔다.
 */
export function recordLivePacket(channel: LiveChannelId, at: number = Date.now()): void {
  if (!Number.isFinite(at)) return;
  if (state.lastPacketAt[channel] === at) return;
  state = {
    lastPacketAt: { ...state.lastPacketAt, [channel]: at },
  };
  for (const listener of listeners) listener();
}

export function getLiveTelemetryState(): LiveTelemetryState {
  return state;
}

export function subscribeLiveTelemetry(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 — 모듈 상태를 비운다 */
export function resetLiveTelemetry(): void {
  state = EMPTY_STATE;
  for (const listener of listeners) listener();
}

/** 지금 깜빡여야 하는가 — 마지막 응답이 pulseMs 안에 들어왔을 때만 */
export function isLivePulseActive(
  lastPacketAt: number | null,
  now: number,
  pulseMs: number = LIVE_PULSE_MS,
): boolean {
  if (lastPacketAt === null || !Number.isFinite(lastPacketAt) || !Number.isFinite(now)) return false;
  const age = now - lastPacketAt;
  return age >= 0 && age < pulseMs;
}

/**
 * 마지막 수신 뒤 흐른 시간 — `방금`·`4초 전`·`2분 전`.
 * 한 번도 못 받았으면 null(화면은 채널 자체를 세우지 않는다).
 */
export function formatLiveAge(
  lastPacketAt: number | null,
  now: number,
  lang: "ko" | "en",
): string | null {
  if (lastPacketAt === null || !Number.isFinite(lastPacketAt) || !Number.isFinite(now)) return null;
  const ageMs = Math.max(0, now - lastPacketAt);
  const sec = Math.floor(ageMs / 1_000);
  if (sec < 2) return lang === "en" ? "just now" : "방금";
  if (sec < 60) return lang === "en" ? `${sec}s ago` : `${sec}초 전`;
  const min = Math.floor(sec / 60);
  if (min < 60) return lang === "en" ? `${min}m ago` : `${min}분 전`;
  const hour = Math.floor(min / 60);
  return lang === "en" ? `${hour}h ago` : `${hour}시간 전`;
}

/** 지금 살아 있는 채널 — 한 번이라도 응답을 받은 채널만 */
export function activeChannels(
  snapshot: LiveTelemetryState,
  channels: readonly LiveChannelId[] = LIVE_CHANNEL_ORDER,
): LiveChannelId[] {
  return channels.filter((channel) => snapshot.lastPacketAt[channel] !== null);
}

/**
 * 지구본에 세울 수량 표기. 0은 `—`로 둔다 — 계열이 꺼져 있어 0인지 데이터가 없는 0인지
 * 화면만 보고는 가릴 수 없기 때문에, 숫자보다 "없음"이 정직하다.
 * 반올림·축약은 하지 않는다. 받은 개수를 그대로 적는다.
 */
export function formatLiveCount(count: number | null | undefined): string {
  if (count === null || count === undefined) return "—";
  if (!Number.isFinite(count) || count <= 0) return "—";
  return String(Math.round(count));
}
