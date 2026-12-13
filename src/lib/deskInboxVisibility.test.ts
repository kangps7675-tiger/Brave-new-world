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
  bootOverlayUp: false,
  landingCurtainActive: false,
  deskInboxOpen: true,
  deskOpenId: null,
};

const state = (patch: Partial<DeskInboxChromeState>): DeskInboxChromeState => ({ ...base, ...patch });

describe("bootChromeReady — 로딩이 끝나야 창을 세운다", () => {
  it("부팅 로딩 화면이 덮고 있으면 아직 아니다 (/leadership·/korea에서 돌아올 때)", () => {
    expect(bootChromeReady(state({ bootOverlayUp: true }))).toBe(false);
  });

  it("랜딩 막이 떠 있으면 아직 아니다", () => {
    expect(bootChromeReady(state({ landingCurtainActive: true }))).toBe(false);
  });

  it("폰도 같은 기준이다 — 로딩이 끝나면 준비", () => {
    expect(bootChromeReady(state({ isPhoneUi: true }))).toBe(true);
    expect(bootChromeReady(state({ isPhoneUi: true, bootOverlayUp: true }))).toBe(false);
  });

  it("로딩 화면이 걷히면 끝난다 — 지구본 첫 프레임·자료 로딩 상태는 근거로 쓰지 않는다", () => {
    // 엔진이 늦게 뜨는 환경(헤드리스 CI·저사양)에서 globeReady/isLoading은 영영 안 풀릴 수 있다.
    // 화면을 덮고 있는 것이 없으면 창을 세운다 — 그 밖의 조건을 여기서 보지 않는다.
    expect(bootChromeReady(base)).toBe(true);
  });
});

describe("showDeskInbox — 로딩 화면 위로 속보가 새어 나오지 않게", () => {
  it("로딩 중에는 수신함을 그리지 않는다", () => {
    expect(showDeskInbox(state({ bootOverlayUp: true }))).toBe(false);
    expect(showDeskInbox(state({ landingCurtainActive: true }))).toBe(false);
  });

  it("로딩이 끝나면 열어 둔 수신함을 그린다", () => {
    expect(showDeskInbox(base)).toBe(true);
  });

  it("사건 파일을 고른 상태에서도 로딩 중에는 그리지 않고, 끝나면 사건 파일을 그린다", () => {
    expect(showDeskInbox(state({ deskOpenId: "evt-1", bootOverlayUp: true }))).toBe(false);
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
    expect(showDeskInboxToggle(state({ deskInboxOpen: false, bootOverlayUp: true }))).toBe(false);
    expect(showDeskInboxToggle(state({ deskInboxOpen: false, landingCurtainActive: true }))).toBe(false);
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
    expect(stackInboxOverDock(state({ bootOverlayUp: true }))).toBe(false);
    expect(stackInboxOverDock(state({ landingCurtainActive: true }))).toBe(false);
  });
});
