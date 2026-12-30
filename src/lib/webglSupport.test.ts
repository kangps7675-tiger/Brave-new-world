import { afterEach, describe, expect, it, vi } from "vitest";
import {
  __resetWebglSupportCache,
  detectWebglSupport,
  FAILED_PROBE_TTL_MS,
  resolveWebglSupport,
  WEBGL_PROBE_RETRY_DELAYS_MS,
  type WebglSupport,
} from "@/lib/webglSupport";

function sequence(results: WebglSupport[]) {
  let i = 0;
  return vi.fn(() => results[Math.min(i++, results.length - 1)]);
}

const noWait = vi.fn<(ms: number) => Promise<void>>(async () => {});

afterEach(() => {
  __resetWebglSupportCache();
  noWait.mockClear();
  vi.unstubAllGlobals();
});

describe("resolveWebglSupport — 한 번 실패했다고 불가로 판정하지 않는다", () => {
  it("첫 시도에서 WebGL2가 열리면 기다리지 않고 끝낸다", async () => {
    const probe = sequence(["webgl2"]);
    await expect(resolveWebglSupport({ probe, wait: noWait })).resolves.toBe("webgl2");
    expect(probe).toHaveBeenCalledTimes(1);
    expect(noWait).not.toHaveBeenCalled();
  });

  it("GPU가 잠깐 멈춰 첫 시도가 실패해도 다시 시도해서 WebGL2로 판정한다", async () => {
    const probe = sequence(["none", "none", "webgl2"]);
    await expect(resolveWebglSupport({ probe, wait: noWait })).resolves.toBe("webgl2");
    expect(probe).toHaveBeenCalledTimes(3);
    expect(noWait.mock.calls.map((c) => c[0])).toEqual(WEBGL_PROBE_RETRY_DELAYS_MS.slice(0, 2));
  });

  it("끝까지 WebGL2가 없으면 그때만 불가로 판정한다", async () => {
    const probe = sequence(["none"]);
    await expect(resolveWebglSupport({ probe, wait: noWait })).resolves.toBe("none");
    expect(probe).toHaveBeenCalledTimes(1 + WEBGL_PROBE_RETRY_DELAYS_MS.length);
  });

  it("WebGL1만 되는 브라우저는 그대로 webgl1로 판정한다(안내 문구가 다르다)", async () => {
    const probe = sequence(["none", "webgl1", "none", "none"]);
    await expect(resolveWebglSupport({ probe, wait: noWait })).resolves.toBe("webgl1");
  });

  it("컴포넌트가 내려가면 남은 시도를 하지 않는다", async () => {
    const probe = sequence(["none"]);
    await resolveWebglSupport({ probe, wait: noWait, isCancelled: () => true });
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it("이미 WebGL2를 확인했으면 컨텍스트를 다시 만들지 않는다", async () => {
    await resolveWebglSupport({ probe: sequence(["webgl2"]), wait: noWait });
    const again = sequence(["none"]);
    await expect(resolveWebglSupport({ probe: again, wait: noWait })).resolves.toBe("webgl2");
    expect(again).not.toHaveBeenCalled();
  });

  it("fresh면 캐시된 WebGL2를 믿지 않고 지금 새로 만들어 본다(쓰던 지도가 그래픽을 잃은 뒤)", async () => {
    await resolveWebglSupport({ probe: sequence(["webgl2"]), wait: noWait });
    const again = sequence(["none"]);
    await expect(
      resolveWebglSupport({ probe: again, wait: noWait, delaysMs: [100], fresh: true }),
    ).resolves.toBe("none");
    expect(again).toHaveBeenCalledTimes(2);
  });

  it("기본 재시도 간격 합은 5초를 넘지 않는다", () => {
    const total = WEBGL_PROBE_RETRY_DELAYS_MS.reduce((a, b) => a + b, 0);
    expect(WEBGL_PROBE_RETRY_DELAYS_MS.length).toBeGreaterThanOrEqual(2);
    expect(total).toBeLessThanOrEqual(5_000);
  });
});

describe("detectWebglSupport — 실패는 잠깐만 기억한다", () => {
  it("실패 결과는 유효 시간이 지나면 다시 재 본다", async () => {
    let clock = 1_000;
    vi.stubGlobal("performance", { now: () => clock });
    // 부트 판정이 모두 실패해 캐시에 none이 남은 상태
    await resolveWebglSupport({ probe: sequence(["none"]), wait: noWait, delaysMs: [] });
    // document가 없는 테스트 환경에서 실제 probe는 none을 낸다 — 다시 재 봤는지는 시각으로 확인
    expect(detectWebglSupport()).toBe("none");
    clock += FAILED_PROBE_TTL_MS + 1;
    vi.stubGlobal("document", {
      createElement: () => ({
        getContext: (kind: string) =>
          kind === "webgl2" ? { getExtension: () => null, getParameter: () => "" } : null,
      }),
    });
    expect(detectWebglSupport()).toBe("webgl2");
  });

  it("유효 시간 안에는 실패 결과를 그대로 쓴다(매번 컨텍스트를 만들지 않는다)", async () => {
    const clock = 1_000;
    vi.stubGlobal("performance", { now: () => clock });
    await resolveWebglSupport({ probe: sequence(["none"]), wait: noWait, delaysMs: [] });
    const createElement = vi.fn();
    vi.stubGlobal("document", { createElement });
    expect(detectWebglSupport()).toBe("none");
    expect(createElement).not.toHaveBeenCalled();
  });
});
