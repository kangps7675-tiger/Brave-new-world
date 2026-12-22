import { describe, expect, it } from "vitest";
import { AIS_FETCH_MAX_SAFE, clampAisFetchMax } from "./aisFetchLimits";
import { initRuntimeConfig } from "./runtimeConfig.client";
import { liveAisFetchMax } from "./liveRenderGuard";
import type { RuntimeConfig } from "./runtimeConfig.types";

const LIVE_CONFIG: RuntimeConfig = {
  dataProfile: "lite",
  apiStubMode: false,
  neptunEnabled: false,
  tzevaAdomEnabled: false,
  telegramOsintEnabled: false,
  syncPollMs: 5 * 60 * 1000,
  dataCdnBase: null,
  cesiumIonToken: null,
  cesiumGoogle3dEnabled: true,
};

describe("clampAisFetchMax", () => {
  it("max=3000은 안전 상한 2500으로 클램프한다", () => {
    expect(AIS_FETCH_MAX_SAFE).toBe(2500);
    expect(clampAisFetchMax(3000)).toBe(2500);
    expect(clampAisFetchMax(2999)).toBe(2500);
  });

  it("안전 상한 이하는 그대로 둔다", () => {
    expect(clampAisFetchMax(2500)).toBe(2500);
    expect(clampAisFetchMax(250)).toBe(250);
    expect(clampAisFetchMax(1)).toBe(1);
  });

  it("잘못된 값은 하한 1·상한으로 수렴한다", () => {
    expect(clampAisFetchMax(0)).toBe(1);
    expect(clampAisFetchMax(-10)).toBe(1);
    expect(clampAisFetchMax(Number.NaN)).toBe(AIS_FETCH_MAX_SAFE);
  });
});

describe("liveAisFetchMax", () => {
  it("live 모드는 3000이 아니라 안전 상한을 보낸다", () => {
    initRuntimeConfig(LIVE_CONFIG);
    expect(liveAisFetchMax()).toBe(AIS_FETCH_MAX_SAFE);
    expect(liveAisFetchMax()).not.toBe(3000);
  });

  it("stub 모드는 기존 280 그대로", () => {
    initRuntimeConfig({ ...LIVE_CONFIG, apiStubMode: true });
    expect(liveAisFetchMax()).toBe(280);
  });
});
