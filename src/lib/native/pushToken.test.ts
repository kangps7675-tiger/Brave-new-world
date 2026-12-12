import { describe, expect, it } from "vitest";
import {
  isNativePushPlatform,
  isValidFcmToken,
  normalizePushLang,
  safeNotificationPath,
} from "./pushToken";

const SAMPLE_TOKEN =
  "dXk3bW9ja1Rva2VuOkFQQTkxYkhfc2FtcGxlX3Rva2VuX2Zvcl90ZXN0c19vbmx5X25vdF9yZWFsLTEyMzQ1Njc4OTBhYmNkZWZnaGlqa2xtbm9wcXJzdHV2d3h5eg";

describe("isValidFcmToken", () => {
  it("FCM 모양 토큰을 받는다", () => {
    expect(isValidFcmToken(SAMPLE_TOKEN)).toBe(true);
  });

  it("짧거나 다른 문자가 섞이면 거절한다", () => {
    expect(isValidFcmToken("abc")).toBe(false);
    expect(isValidFcmToken(`${SAMPLE_TOKEN} `)).toBe(false);
    expect(isValidFcmToken(`${SAMPLE_TOKEN}/../x`)).toBe(false);
    expect(isValidFcmToken("x".repeat(5000))).toBe(false);
    expect(isValidFcmToken(null)).toBe(false);
  });
});

describe("isNativePushPlatform", () => {
  it("android와 ios만 받는다", () => {
    expect(isNativePushPlatform("android")).toBe(true);
    expect(isNativePushPlatform("ios")).toBe(true);
    expect(isNativePushPlatform("web")).toBe(false);
  });
});

describe("normalizePushLang", () => {
  it("영어는 en, 나머지는 ko", () => {
    expect(normalizePushLang("en-US")).toBe("en");
    expect(normalizePushLang("ko")).toBe("ko");
    expect(normalizePushLang("ja")).toBe("ko");
    expect(normalizePushLang("")).toBeNull();
    expect(normalizePushLang(undefined)).toBeNull();
  });
});

describe("safeNotificationPath", () => {
  const site = "https://conflict-view.vercel.app";

  it("사이트 안 경로는 그대로 연다", () => {
    expect(safeNotificationPath("/strikes?x=1", site)).toBe("/strikes?x=1");
  });

  it("같은 사이트 전체 주소는 경로만 남긴다", () => {
    expect(safeNotificationPath("https://conflict-view.vercel.app/korea#top", site)).toBe("/korea#top");
  });

  it("다른 사이트와 프로토콜 상대 주소는 첫 화면으로 돌린다", () => {
    expect(safeNotificationPath("https://evil.example/x", site)).toBe("/");
    expect(safeNotificationPath("//evil.example/x", site)).toBe("/");
    expect(safeNotificationPath("/\\evil.example", site)).toBe("/");
    expect(safeNotificationPath("javascript:alert(1)", site)).toBe("/");
    expect(safeNotificationPath(42, site)).toBe("/");
  });
});
