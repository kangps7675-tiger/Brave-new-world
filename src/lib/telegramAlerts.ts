import {
  channelByUsername,
  TELEGRAM_CATALOG_NOTE,
  TELEGRAM_CHANNEL_COUNT,
  TELEGRAM_PUBLIC_CHANNELS,
  type TelegramTheater,
} from "@/data/telegramChannels";

export type TelegramAlertRegion = "ukraine" | "middle-east" | "global";

export type TelegramMediaKind = "video" | "photo" | "none";

export type TelegramAlert = {
  id: string;
  channelUsername: string;
  channelTitle: string;
  region: TelegramAlertRegion;
  /**
   * 공개 API·UI에서는 약 절반 스니펫만 (전문 아님).
   * 나머지는 messageUrl CTA — @see telegramPublicAlert.ts
   */
  text: string;
  receivedAt: string;
  messageUrl?: string | null;
  /** 공개 임베드 HTML에서 감지한 미디어 (영상·사진). 호스팅/재배포 아님 — t.me 원문 embed용 */
  mediaKind?: TelegramMediaKind | null;
  /** 서버 지명 매칭 결과 (전문 없이 지도용) */
  placeLabel?: string | null;
  placeLat?: number | null;
  placeLng?: number | null;
  /**
   * 지명 정밀도 — "country"는 나라 중심 좌표라 지도 점으로 쓰지 않는다.
   * (2026-12-29 상-8) 공개 페이로드에 정밀도를 함께 내려 클라이언트가 국가 좌표를 거를 수 있게.
   * 구 페이로드에는 없을 수 있다.
   */
  placePrecision?: "city" | "country" | null;
  /** 공개 스니펫이 잘린 경우 */
  textTruncated?: boolean;
};

export type TelegramAlertsPayload = {
  fetchedAt: string;
  live: boolean;
  alerts: TelegramAlert[];
  stub?: boolean;
  waiting?: boolean;
  source?: "embed" | "telethon" | "stale-local";
};

export {
  TELEGRAM_PUBLIC_CHANNELS,
  TELEGRAM_CHANNEL_COUNT,
  TELEGRAM_CATALOG_NOTE,
  type TelegramTheater,
};
export const TELEGRAM_REGION_LABELS: Record<TelegramAlertRegion, string> = {
  ukraine: "우크라이나 전선",
  "middle-east": "중동 전선",
  global: "글로벌",
};

export function regionForChannel(username: string): TelegramAlertRegion {
  const ch = channelByUsername(username);
  if (!ch) return "global";
  if (ch.theater === "markets") return "global";
  return ch.theater === "ukraine" ? "ukraine" : "middle-east";
}
