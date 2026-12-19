import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ trackEvent: vi.fn() }));

vi.mock("@/lib/trackClient", () => ({ trackEvent: mocks.trackEvent }));

import {
  trackProCheckoutClick,
  trackProEarlyBirdModalOpen,
  trackProFreePreviewClick,
  trackProGateClick,
  trackProWaitlistSubmit,
} from "@/lib/proFunnelClient";
import { PRO_FUNNEL_EVENTS } from "@/lib/proFunnelStats";

beforeEach(() => {
  mocks.trackEvent.mockReset();
});

describe("Pro 버튼 퍼널 클라이언트 계측", () => {
  it("잠금 버튼 클릭은 pro_gate_click + feature 를 보낸다", () => {
    trackProGateClick("macro-desk-x", "ko");
    expect(mocks.trackEvent).toHaveBeenCalledWith(
      "pro_gate_click",
      { feature: "macro-desk-x" },
      { lang: "ko" },
    );
  });

  it("무료 열기 클릭은 pro_free_preview_click + feature 를 보낸다", () => {
    trackProFreePreviewClick("liquidity-cot", "en");
    expect(mocks.trackEvent).toHaveBeenCalledWith(
      "pro_free_preview_click",
      { feature: "liquidity-cot" },
      { lang: "en" },
    );
  });

  it("모달 오픈 · Polar 체크아웃 · 이메일 예약 이벤트", () => {
    trackProEarlyBirdModalOpen("checkout", "ko");
    trackProCheckoutClick("ko");
    trackProWaitlistSubmit("ko");
    expect(mocks.trackEvent).toHaveBeenNthCalledWith(
      1,
      "pro_earlybird_modal_open",
      { mode: "checkout" },
      { lang: "ko" },
    );
    expect(mocks.trackEvent).toHaveBeenNthCalledWith(
      2,
      "pro_checkout_click",
      { mode: "checkout" },
      { lang: "ko" },
    );
    expect(mocks.trackEvent).toHaveBeenNthCalledWith(
      3,
      "pro_waitlist_submit",
      { mode: "waitlist" },
      { lang: "ko" },
    );
  });

  it("보내는 이벤트 이름은 서버 화이트리스트 5종 안에 있다", () => {
    trackProGateClick("a");
    trackProFreePreviewClick("a");
    trackProEarlyBirdModalOpen("waitlist");
    trackProCheckoutClick();
    trackProWaitlistSubmit();
    const sent = mocks.trackEvent.mock.calls.map((c) => c[0] as string);
    expect(new Set(sent)).toEqual(new Set(PRO_FUNNEL_EVENTS));
  });
});
