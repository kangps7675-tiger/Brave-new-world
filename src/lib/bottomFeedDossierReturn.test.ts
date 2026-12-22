import { describe, expect, it } from "vitest";
import {
  resolveDossierBack,
  type BottomFeedDossierOrigin,
} from "@/lib/bottomFeedDossierReturn";

const origin: BottomFeedDossierOrigin = {
  itemId: "news-1",
  deskInboxOpenBefore: false,
  deskInboxDismissedBefore: true,
  theaterFilterBefore: "middle-east",
  mobileTabBefore: "map",
};

describe("resolveDossierBack — 사건 파일 「← 목록」이 돌아가는 자리", () => {
  it("하단 속보창에서 연 사건 파일이면 하단 속보창을 다시 펴고 열기 전 상태로 되돌린다", () => {
    const action = resolveDossierBack({ isPhoneUi: false, origin });
    expect(action).toEqual({
      reopenBottomFeed: true,
      deskInboxOpen: false,
      deskInboxDismissed: true,
      theaterFilter: "middle-east",
      mobileAppTab: null,
    });
  });

  it("하단 속보창에서 연 사건 파일이면 데스크톱도 수신함을 새로 열지 않는다 — 열려 있던 상태만 그대로", () => {
    const action = resolveDossierBack({
      isPhoneUi: false,
      origin: { ...origin, deskInboxOpenBefore: true, deskInboxDismissedBefore: false },
    });
    expect(action.reopenBottomFeed).toBe(true);
    expect(action.deskInboxOpen).toBe(true);
    expect(action.deskInboxDismissed).toBe(false);
  });

  it("폰에서 하단 속보창에서 연 사건 파일이면 그때의 하단 탭을 그대로 둔다", () => {
    const action = resolveDossierBack({ isPhoneUi: true, origin });
    expect(action.reopenBottomFeed).toBe(true);
    expect(action.mobileAppTab).toBe("map");
    expect(action.deskInboxOpen).toBe(false);
  });

  it("다른 진입점(지구본 핀·배너·수신함 카드)에서 연 사건 파일이면 데스크톱은 수신함을 연다", () => {
    const action = resolveDossierBack({ isPhoneUi: false, origin: null });
    expect(action).toEqual({
      reopenBottomFeed: false,
      deskInboxOpen: true,
      deskInboxDismissed: null,
      theaterFilter: null,
      mobileAppTab: null,
    });
  });

  it("다른 진입점에서 연 사건 파일이면 폰은 하단 「사건」 탭으로 간다", () => {
    const action = resolveDossierBack({ isPhoneUi: true, origin: null });
    expect(action).toEqual({
      reopenBottomFeed: false,
      deskInboxOpen: false,
      deskInboxDismissed: null,
      theaterFilter: null,
      mobileAppTab: "events",
    });
  });
});
