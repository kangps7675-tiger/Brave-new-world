import { afterEach, describe, expect, it, vi } from "vitest";
import {
  activeNonUrgentNoticeCount,
  claimNonUrgentNotice,
  isOtherNonUrgentNoticeActive,
  resetNonUrgentNoticesForTest,
  subscribeNonUrgentNotices,
} from "@/lib/nonUrgentNotices";

/**
 * 2026-12-26 — 「뉴스 창 내리기」 코치마크와 「상황이 바뀌면 알려드릴까요?」 옵트인 배너가
 * 한 화면에 같이 떴다. 코치마크·토스트가 차 있는 동안 옵트인 배너는 미룬다.
 */
describe("비-긴급 안내 한 자리 저장소", () => {
  afterEach(() => {
    resetNonUrgentNoticesForTest();
  });

  it("내 자리는 내가 차지해도 「다른 안내」로 치지 않는다", () => {
    const release = claimNonUrgentNotice("pushOptIn");
    expect(isOtherNonUrgentNoticeActive("pushOptIn")).toBe(false);
    expect(activeNonUrgentNoticeCount()).toBe(1);
    release();
    expect(activeNonUrgentNoticeCount()).toBe(0);
  });

  it("코치마크가 떠 있으면 옵트인 배너는 다른 안내가 있다고 본다", () => {
    const release = claimNonUrgentNotice("intelDragHint");
    expect(isOtherNonUrgentNoticeActive("pushOptIn")).toBe(true);
    expect(isOtherNonUrgentNoticeActive("intelDragHint")).toBe(false);
    release();
    expect(isOtherNonUrgentNoticeActive("pushOptIn")).toBe(false);
  });

  it("같은 이름을 두 번 잡으면 두 번 놓아야 빈 자리가 된다", () => {
    const a = claimNonUrgentNotice("layerCapToast");
    const b = claimNonUrgentNotice("layerCapToast");
    a();
    expect(activeNonUrgentNoticeCount()).toBe(1);
    b();
    expect(activeNonUrgentNoticeCount()).toBe(0);
  });

  it("해제 함수는 두 번 불러도 한 번만 센다", () => {
    const release = claimNonUrgentNotice("modeToast");
    release();
    release();
    expect(activeNonUrgentNoticeCount()).toBe(0);
  });

  it("자리가 바뀔 때마다 듣는 쪽에 알린다", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeNonUrgentNotices(listener);
    const release = claimNonUrgentNotice("intelDragHint");
    expect(listener).toHaveBeenCalledTimes(1);
    release();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    claimNonUrgentNotice("intelDragHint");
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
