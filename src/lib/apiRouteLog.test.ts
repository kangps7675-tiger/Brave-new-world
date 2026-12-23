import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logApiRoute, resetApiRouteLogForTests } from "./apiRouteLog";

/**
 * 반복 error를 접는 계약 — 죽은 외부 사이트 하나가 배포 로그를 덮지 않게 한다.
 * 새 오류가 왔을 때는 반드시 남는다.
 */
describe("API 라우트 로그", () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    resetApiRouteLogForTests();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-14T05:00:00Z"));
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetApiRouteLogForTests();
  });

  it("같은 error는 5분에 한 번만 남긴다", () => {
    logApiRoute("/api/x", "error", "fetch_failed", { message: "aborted" });
    logApiRoute("/api/x", "error", "fetch_failed", { message: "aborted" });
    logApiRoute("/api/x", "error", "fetch_failed", { message: "aborted" });
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it("창이 지나면 다시 남기고, 그동안 접은 횟수를 붙인다", () => {
    logApiRoute("/api/x", "error", "fetch_failed", { message: "aborted" });
    logApiRoute("/api/x", "error", "fetch_failed", { message: "aborted" });
    vi.setSystemTime(new Date("2026-12-14T05:06:00Z"));
    logApiRoute("/api/x", "error", "fetch_failed", { message: "aborted" });
    expect(errorSpy).toHaveBeenCalledTimes(2);
    const second = JSON.parse(String(errorSpy.mock.calls[1]![0])) as { suppressed?: number };
    expect(second.suppressed).toBe(1);
  });

  it("다른 라우트·다른 메시지는 따로 센다", () => {
    logApiRoute("/api/x", "error", "fetch_failed");
    logApiRoute("/api/y", "error", "fetch_failed");
    logApiRoute("/api/x", "error", "parse_failed");
    expect(errorSpy).toHaveBeenCalledTimes(3);
  });

  it("warn은 접지 않는다", () => {
    logApiRoute("/api/x", "warn", "feed_blocked");
    logApiRoute("/api/x", "warn", "feed_blocked");
    expect(warnSpy).toHaveBeenCalledTimes(2);
  });
});
