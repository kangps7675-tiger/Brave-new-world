import { describe, expect, it, vi } from "vitest";
import { cloudsFitDevice, isWeakGpuRenderer } from "@/lib/cloudAutoPolicy";

const strong = { cores: 12, memoryGb: 8, renderer: "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0)" };

describe("구름 자동 켜기", () => {
  it("사양이 되는 기기에서는 켠다", () => {
    expect(cloudsFitDevice(strong)).toBe(true);
    expect(cloudsFitDevice({ cores: 8, memoryGb: null, renderer: "" })).toBe(true);
  });

  it("코어 4개 이하나 메모리 4GB 이하면 끈다", () => {
    expect(cloudsFitDevice({ ...strong, cores: 4 })).toBe(false);
    expect(cloudsFitDevice({ ...strong, memoryGb: 4 })).toBe(false);
  });

  it("내장 그래픽(Intel UHD 620)이면 코어가 많아도 끈다", () => {
    const uhd620 = "ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00003EA0) Direct3D11 vs_5_0 ps_5_0, D3D11-31.0.101.2141)";
    expect(isWeakGpuRenderer(uhd620)).toBe(true);
    expect(cloudsFitDevice({ ...strong, renderer: uhd620 })).toBe(false);
  });

  it("모바일·소프트웨어 렌더러는 끈다", () => {
    for (const r of ["Mali-G78", "Adreno (TM) 650", "Apple GPU PowerVR", "Google SwiftShader", "llvmpipe (LLVM 15)"]) {
      expect(isWeakGpuRenderer(r)).toBe(true);
    }
  });

  it("Iris Xe·UHD 7xx·애플·외장은 약하다고 치지 않는다", () => {
    for (const r of [
      "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)",
      "ANGLE (Intel, Intel(R) UHD Graphics 770 Direct3D11)",
      "ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)",
      "ANGLE (AMD, AMD Radeon RX 6600 Direct3D11)",
    ]) {
      expect(isWeakGpuRenderer(r)).toBe(false);
    }
  });

  it("그래픽 카드 이름을 못 읽으면 코어·메모리만으로 가른다", () => {
    expect(cloudsFitDevice({ cores: 8, memoryGb: 8, renderer: "" })).toBe(true);
  });
});

describe("deviceFitsExtras", () => {
  it("사양이 되면 true, 코어가 적으면 false이고 결과를 기억한다", async () => {
    const mod = await import("./cloudAutoPolicy");
    const stub = (cores: number) =>
      vi.stubGlobal("navigator", { hardwareConcurrency: cores, deviceMemory: 8 });
    mod.__resetDeviceFitCache();
    stub(12);
    expect(mod.deviceFitsExtras()).toBe(true);
    stub(2);
    expect(mod.deviceFitsExtras()).toBe(true);
    mod.__resetDeviceFitCache();
    expect(mod.deviceFitsExtras()).toBe(false);
    vi.unstubAllGlobals();
  });
});
