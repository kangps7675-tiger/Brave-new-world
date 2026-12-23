import { describe, expect, it, vi } from "vitest";
import {
  installExternalLinkGuard,
  installWindowOpenGuard,
  isUnsafeAnchorHref,
  openExternalUrl,
} from "@/lib/externalLinkGuard";
import { safeHttpUrl, safeNavigationHref } from "@/lib/safeHttpUrl";

describe("safeHttpUrl / safeNavigationHref", () => {
  it("http(s) 절대 주소만 통과한다", () => {
    expect(safeHttpUrl("https://example.com/a?b=1")).toBe("https://example.com/a?b=1");
    expect(safeHttpUrl("http://example.com")).toBe("http://example.com");
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("JavaScript:alert(1)")).toBeNull();
    expect(safeHttpUrl(" java\nscript:alert(1)")).toBeNull();
    expect(safeHttpUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(safeHttpUrl("vbscript:msgbox(1)")).toBeNull();
    expect(safeHttpUrl("/api/news-stream")).toBeNull();
    expect(safeHttpUrl("")).toBeNull();
  });

  it("내부 이동 href 는 상대 경로를 허용하고 프로토콜 상대·스크립트 스킴은 막는다", () => {
    expect(safeNavigationHref("/case/abc")).toBe("/case/abc");
    expect(safeNavigationHref("#sec-2")).toBe("#sec-2");
    expect(safeNavigationHref("?tab=news")).toBe("?tab=news");
    expect(safeNavigationHref("https://example.com/")).toBe("https://example.com/");
    expect(safeNavigationHref("//evil.example/x")).toBeNull();
    expect(safeNavigationHref("javascript:alert(1)")).toBeNull();
    expect(safeNavigationHref("data:text/html,x")).toBeNull();
    expect(safeNavigationHref("/x\ny")).toBeNull();
  });
});

describe("isUnsafeAnchorHref", () => {
  it("스크립트·비허용 스킴과 난독화 위회를 잡아낸다", () => {
    expect(isUnsafeAnchorHref("javascript:alert(1)")).toBe(true);
    expect(isUnsafeAnchorHref("java\tscript:alert(1)")).toBe(true);
    expect(isUnsafeAnchorHref(" \n javascript:alert(1)")).toBe(true);
    expect(isUnsafeAnchorHref("DATA:text/html,<script>alert(1)</script>")).toBe(true);
    expect(isUnsafeAnchorHref("vbscript:msgbox(1)")).toBe(true);
    expect(isUnsafeAnchorHref("//evil.example/x")).toBe(true);
  });

  it("http(s)·mailto·상대 경로는 통과한다", () => {
    expect(isUnsafeAnchorHref("https://example.com/news")).toBe(false);
    expect(isUnsafeAnchorHref("http://example.com")).toBe(false);
    expect(isUnsafeAnchorHref("mailto:a@example.com")).toBe(false);
    expect(isUnsafeAnchorHref("/case/abc")).toBe(false);
    expect(isUnsafeAnchorHref("#top")).toBe(false);
    expect(isUnsafeAnchorHref("?x=1")).toBe(false);
    expect(isUnsafeAnchorHref(null)).toBe(false);
  });
});

describe("installExternalLinkGuard", () => {
  it("위험 href 앵커 클릭을 캡처 단계에서 막고 안전한 링크는 통과시킨다", () => {
    const listeners = new Map<string, (event: unknown) => void>();
    const doc = {
      addEventListener: (type: string, fn: (event: unknown) => void) => listeners.set(type, fn),
      removeEventListener: (type: string) => listeners.delete(type),
    } as unknown as Document;
    const off = installExternalLinkGuard(doc);
    const handler = listeners.get("click")!;

    const makeEvent = (href: string) => {
      const event = {
        defaultPrevented: false,
        stopped: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        stopPropagation() {
          this.stopped = true;
        },
        target: {
          closest: () => ({ getAttribute: () => href }),
        },
      };
      return event;
    };

    const bad = makeEvent("javascript:alert(1)");
    handler(bad);
    expect(bad.defaultPrevented).toBe(true);
    expect(bad.stopped).toBe(true);

    const good = makeEvent("https://example.com/");
    handler(good);
    expect(good.defaultPrevented).toBe(false);

    off();
    expect(listeners.size).toBe(0);
  });
});

describe("installWindowOpenGuard / openExternalUrl", () => {
  it("window.open 은 http(s) 만 통과시키고 javascript:·data: 는 열지 않는다", () => {
    const original = vi.fn(() => null);
    const win = {
      location: { href: "https://crosscheckglobe.com/globe" },
      open: original,
    } as unknown as Window;
    const off = installWindowOpenGuard(win);

    win.open("https://example.com/a", "_blank");
    expect(original).toHaveBeenCalledTimes(1);
    win.open("/case/abc", "_blank");
    expect(original).toHaveBeenCalledTimes(2);
    win.open("javascript:alert(1)", "_blank");
    win.open("data:text/html,<script>alert(1)</script>", "_blank");
    expect(original).toHaveBeenCalledTimes(2);

    off();
    expect(win.open).toBe(original);
  });

  it("openExternalUrl 은 안전하지 않은 주소에 아무 것도 하지 않는다", () => {
    const open = vi.fn();
    vi.stubGlobal("window", { open });
    expect(openExternalUrl("https://example.com/")).toBe(true);
    expect(open).toHaveBeenCalledWith("https://example.com/", "_blank", "noopener,noreferrer");
    expect(openExternalUrl("javascript:alert(1)")).toBe(false);
    expect(open).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});
