import { describe, expect, it } from "vitest";
import {
  bootChromeReady,
  showDeskInbox,
  showDeskInboxToggle,
  stackInboxOverDock,
  type DeskInboxChromeState,
} from "@/lib/deskInboxVisibility";

/** 데스크톱, 로딩 끝, 수신함 열림 — 기본 상태 */
const base: DeskInboxChromeState = {
  isPhoneUi: false,
  globeReady: true,
  isLoading: false,
  introCurtainActive: false,
  landingCurtainActive: false,
  deskInboxOpen: true,
  deskOpenId: null,
};

const state = (patch: Partial<DeskInboxChromeState>): DeskInboxChromeState => ({ ...base, ...patch });

describe("bootChromeReady — 로딩이 끝나야 창을 세운다", () => {
  it("자료를 받는 중이면 아직 아니다", () => {
    expect(bootChromeReady(state({ isLoading: true }))).toBe(false);
  });

  it("지구본이 첫 프레임을 그리기 전이면 아직 아니다 (/leadership·/korea에서 돌아올 때)", () => {
    expect(bootChromeReady(state({ globeReady: false }))).toBe(false);
  });

  it("부팅 막·랜딩 막이 떠 있으면 아직 아니다", () => {
    expect(bootChromeReady(state({ introCurtainActive: true }))).toBe(false);
    expect(bootChromeReady(state({ landingCurtainActive: true }))).toBe(false);
  });

  it("폰은 지구본을 그리지 않으므로 로딩이 끝나면 준비된 것이다", () => {
    expect(bootChromeReady(state({ isPhoneUi: true, globeReady: false }))).toBe(true);
    expect(bootChromeReady(state({ isPhoneUi: true, isLoading: true }))).toBe(false);
  });

  it("데스크톱은 지구본이 뜨고 자료를 다 받아야 끝난다", () => {
    expect(bootChromeReady(base)).toBe(true);
  });
});

describe("showDeskInbox — 로딩 화면 위로 속보가 새어 나오지 않게", () => {
  it("로딩 중에는 수신함을 그리지 않는다", () => {
    expect(showDeskInbox(state({ isLoading: true }))).toBe(false);
    expect(showDeskInbox(state({ globeReady: false }))).toBe(false);
    expect(showDeskInbox(state({ introCurtainActive: true }))).toBe(false);
    expect(showDeskInbox(state({ landingCurtainActive: true }))).toBe(false);
  });

  it("로딩이 끝나면 열어 둔 수신함을 그린다", () => {
    expect(showDeskInbox(base)).toBe(true);
  });

  it("사건 파일을 고른 상태에서도 로딩 중에는 그리지 않고, 끝나면 사건 파일을 그린다", () => {
    expect(showDeskInbox(state({ deskOpenId: "evt-1", isLoading: true }))).toBe(false);
    expect(showDeskInbox(state({ deskOpenId: "evt-1", deskInboxOpen: false }))).toBe(true);
  });

  it("열지도 고르지도 않았으면 아무것도 그리지 않는다", () => {
    expect(showDeskInbox(state({ deskInboxOpen: false }))).toBe(false);
  });
});

describe("showDeskInboxToggle — 닫아 둔 수신함을 다시 여는 단추", () => {
  it("수신함이 열려 있으면 같은 일을 하는 단추를 두지 않는다", () => {
    expect(showDeskInboxToggle(base)).toBe(false);
  });

  it("닫아 두었으면 남는다", () => {
    expect(showDeskInboxToggle(state({ deskInboxOpen: false }))).toBe(true);
  });

  it("사건 파일이 열려 있으면 수신함으로 돌아갈 단추가 남는다", () => {
    expect(showDeskInboxToggle(state({ deskOpenId: "evt-1" }))).toBe(true);
  });

  it("로딩 중에는 단추도 그리지 않는다", () => {
    expect(showDeskInboxToggle(state({ deskInboxOpen: false, isLoading: true }))).toBe(false);
    expect(showDeskInboxToggle(state({ deskInboxOpen: false, globeReady: false }))).toBe(false);
  });
});

describe("stackInboxOverDock — 수신함만 열렸을 때 도크를 아래로 내린다", () => {
  it("데스크톱에서 수신함만 열려 있으면 위아래로 나눈다", () => {
    expect(stackInboxOverDock(base)).toBe(true);
  });

  it("사건 파일이 열렸을 때는 예전 배치(전체 창) 그대로다", () => {
    expect(stackInboxOverDock(state({ deskOpenId: "evt-1" }))).toBe(false);
  });

  it("수신함을 닫았으면 도크가 제자리로 돌아온다", () => {
    expect(stackInboxOverDock(state({ deskInboxOpen: false }))).toBe(false);
  });

  it("폰은 도크가 화면 아래 띠라 위아래로 나누지 않는다", () => {
    expect(stackInboxOverDock(state({ isPhoneUi: true }))).toBe(false);
  });

  it("로딩 중에는 나누지 않는다 — 수신함이 없는데 도크만 내려가 있으면 안 된다", () => {
    expect(stackInboxOverDock(state({ globeReady: false }))).toBe(false);
    expect(stackInboxOverDock(state({ isLoading: true }))).toBe(false);
  });
});
