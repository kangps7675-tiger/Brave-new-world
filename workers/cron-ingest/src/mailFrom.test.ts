import { afterEach, describe, expect, it, vi } from "vitest";
import { resetMailFromWarningForTest, resolveMailFrom, warnIfTestSender } from "./mailFrom";

describe("resolveMailFrom", () => {
  afterEach(() => {
    resetMailFromWarningForTest();
    vi.restoreAllMocks();
  });

  it("비어 있으면 보내지 않는다", () => {
    expect(resolveMailFrom(undefined).from).toBeNull();
    expect(resolveMailFrom("  ").from).toBeNull();
  });

  it("이름이 붙은 주소는 그대로 쓴다", () => {
    const r = resolveMailFrom("CrossCheckGlobe <brief@crosscheckglobe.com>");
    expect(r.from).toBe("CrossCheckGlobe <brief@crosscheckglobe.com>");
    expect(r.address).toBe("brief@crosscheckglobe.com");
    expect(r.testSender).toBe(false);
  });

  it("주소만 있으면 CrossCheckGlobe 이름을 붙인다", () => {
    expect(resolveMailFrom("brief@crosscheckglobe.com").from).toBe("CrossCheckGlobe <brief@crosscheckglobe.com>");
  });

  it("Resend 시험용 주소를 알아본다", () => {
    expect(resolveMailFrom("conflict-view <onboarding@resend.dev>").testSender).toBe(true);
    expect(resolveMailFrom("onboarding@resend.dev").testSender).toBe(true);
    expect(resolveMailFrom("x@notresend.dev").testSender).toBe(false);
  });

  it("시험용 주소 경고는 한 번만 남긴다", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const r = resolveMailFrom("onboarding@resend.dev");
    warnIfTestSender(r);
    warnIfTestSender(r);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("새 도메인 주소에는 경고하지 않는다", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    warnIfTestSender(resolveMailFrom("CrossCheckGlobe <brief@crosscheckglobe.com>"));
    expect(warn).not.toHaveBeenCalled();
  });
});
