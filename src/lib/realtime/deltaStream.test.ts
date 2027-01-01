import { describe, expect, it } from "vitest";
import {
  DELTA_STREAM_DEFAULT_ENABLED,
  DELTA_STREAM_FLAG_ENV,
  DELTA_STREAM_URL_ENV,
  createDeltaStreamSubscription,
  isDeltaStreamEnabled,
  isValidDeltaFrame,
  readDeltaStreamConfig,
  type DeltaPositionFrame,
} from "@/lib/realtime/deltaStream";

describe("Delta WS 인터페이스 — 기본 OFF (비용 $0 가드)", () => {
  it("기본값은 꺼짐이다 — 환경 변수가 없으면 enabled=false, url=null", () => {
    expect(DELTA_STREAM_DEFAULT_ENABLED).toBe(false);
    expect(readDeltaStreamConfig({})).toEqual({ enabled: false, url: null });
    expect(isDeltaStreamEnabled({})).toBe(false);
  });

  it("플래그가 on이어도 URL이 없으면 꺼짐, URL이 있어도 플래그가 없으면 꺼짐", () => {
    expect(readDeltaStreamConfig({ [DELTA_STREAM_FLAG_ENV]: "on" })).toEqual({ enabled: false, url: null });
    expect(readDeltaStreamConfig({ [DELTA_STREAM_URL_ENV]: "wss://example.invalid/delta" })).toEqual({
      enabled: false,
      url: null,
    });
    expect(
      readDeltaStreamConfig({
        [DELTA_STREAM_FLAG_ENV]: "true",
        [DELTA_STREAM_URL_ENV]: "wss://example.invalid/delta",
      }),
    ).toEqual({ enabled: false, url: null });
  });

  it("플래그가 정확히 on이고 wss URL이 함께일 때만 켜짐을 인정한다", () => {
    expect(
      readDeltaStreamConfig({ [DELTA_STREAM_FLAG_ENV]: "on", [DELTA_STREAM_URL_ENV]: "wss://example.invalid/delta" }),
    ).toEqual({ enabled: true, url: "wss://example.invalid/delta" });
    expect(
      readDeltaStreamConfig({ [DELTA_STREAM_FLAG_ENV]: "on", [DELTA_STREAM_URL_ENV]: "https://example.invalid" }),
    ).toEqual({ enabled: false, url: null });
  });

  it("어댑터는 지금 항상 null — 어떤 소켓도 열지 않는다", () => {
    expect(createDeltaStreamSubscription({})).toBeNull();
    expect(
      createDeltaStreamSubscription({ [DELTA_STREAM_FLAG_ENV]: "on", [DELTA_STREAM_URL_ENV]: "wss://example.invalid" }),
    ).toBeNull();
  });

  it("프레임 유효성은 실제 좌표·종류·시각만 본다", () => {
    const base: DeltaPositionFrame = {
      kind: "vessel",
      id: "mmsi-1",
      lat: 26.5,
      lng: 56.2,
      fixTimeMs: 1_800_000_000_000,
    };
    expect(isValidDeltaFrame(base)).toBe(true);
    expect(isValidDeltaFrame({ ...base, kind: "aircraft", id: "abc123" })).toBe(true);
    expect(isValidDeltaFrame({ ...base, lat: 91 })).toBe(false);
    expect(isValidDeltaFrame({ ...base, id: "" })).toBe(false);
    expect(isValidDeltaFrame({ ...base, fixTimeMs: Number.NaN })).toBe(false);
    expect(isValidDeltaFrame({ ...base, lat: undefined, lng: undefined })).toBe(false);
    expect(isValidDeltaFrame(null)).toBe(false);
  });
});
