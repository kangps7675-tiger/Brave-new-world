import { beforeEach, describe, expect, it } from "vitest";
import {
  AUTO_CAMERA_KEY,
  AUTO_CAMERA_MIN_IDLE_MS,
  readAutoCamera,
  shouldAutoCamera,
  writeAutoCamera,
  type AutoCameraInput,
} from "./autoCamera";

const base: AutoCameraInput = {
  enabled: true,
  sev: 3,
  idleMs: AUTO_CAMERA_MIN_IDLE_MS,
  lite: false,
  reduced: false,
  blocked: false,
  busy: false,
};

describe("자동 카메라", () => {
  it("경보급이고 사용자가 켰고 3초 가만히 있을 때만 움직인다", () => {
    expect(shouldAutoCamera(base)).toBe(true);
    expect(shouldAutoCamera({ ...base, enabled: false })).toBe(false);
    expect(shouldAutoCamera({ ...base, sev: 2 })).toBe(false);
    expect(shouldAutoCamera({ ...base, idleMs: 1_000 })).toBe(false);
  });
  it("약한 기기·모션 줄이기·창이 떠 있거나 이미 움직이는 중이면 안 움직인다", () => {
    for (const patch of [{ lite: true }, { reduced: true }, { blocked: true }, { busy: true }]) {
      expect(shouldAutoCamera({ ...base, ...patch })).toBe(false);
    }
  });
  describe("저장", () => {
    beforeEach(() => {
      const store = new Map<string, string>();
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: {
          localStorage: {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => void store.set(k, v),
          },
        },
      });
    });
    it("기본은 꺼짐이고 켜면 기억한다", () => {
      expect(readAutoCamera()).toBe(false);
      writeAutoCamera(true);
      expect(readAutoCamera()).toBe(true);
      expect(window.localStorage.getItem(AUTO_CAMERA_KEY)).toBe("on");
      writeAutoCamera(false);
      expect(readAutoCamera()).toBe(false);
    });
  });
});
