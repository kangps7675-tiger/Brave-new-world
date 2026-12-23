/**
 * 속보 수신함을 언제 세우고, 도크와 어떻게 나눠 앉히는가 — 순수 판단.
 *
 * 두 가지를 한 곳에서 정한다.
 *  1) 부팅 로딩 화면이 걷히기 전에는 세우지 않는다.
 *     예전에는 수신함이 게이트보다 위(z 900)여서 로딩 화면(z 700)을 덮었다 — `/leadership`·
 *     `/korea`에서 「지구본으로 나가기」로 돌아오면 지구본이 아직 검은 화면인데 속보 목록이
 *     먼저 떠 있었다. 지금 수신함은 panel(600)로 로딩 화면 아래지만, 부팅이 끝나기 전에
 *     속보 목록이 먼저 서지 않도록 여전히 로딩이 걷힌 뒤에만 세운다.
 *     판단 근거는 "로딩 화면이 아직 덮고 있는가" 하나다. 지구본 첫 프레임(globeReady)이나
 *     자료 로딩(isLoading)을 근거로 삼으면, 엔진이 늦게 뜨는 환경(저사양·헤드리스 CI)에서
 *     둘이 영영 안 풀려 수신함이 아예 안 나온다 — 실제로 그렇게 됐다(2026-12-14).
 *  2) 데스크톱에서 수신함만 열려 있으면(사건 파일 아님) 도크 기둥과 같은 자리에 겹쳐
 *     세워 도크를 덮는다. 도크는 움직이지 않는다. 사건 파일·폰은 예전 그대로다.
 */

export type DeskInboxChromeState = {
  /** 폰 — 지구본을 mount하지 않는다 */
  isPhoneUi: boolean;
  /** 부팅 로딩 화면(스플래시·랜딩 막·검은 바탕)이 아직 화면을 덮고 있는가 */
  bootOverlayUp: boolean;
  /** 랜딩 막이 걷히기 전인가 */
  landingCurtainActive: boolean;
  /** 수신함을 ×로 닫았는가 */
  deskInboxOpen: boolean;
  /** 고른 사건 — 있으면 수신함이 아니라 사건 파일이 열린다 */
  deskOpenId: string | null;
};

/** 부팅이 끝나 화면 위에 창을 세워도 되는가 */
export function bootChromeReady(state: DeskInboxChromeState): boolean {
  return !state.bootOverlayUp && !state.landingCurtainActive;
}

/** 수신함·사건 파일 창을 그리는가 */
export function showDeskInbox(state: DeskInboxChromeState): boolean {
  if (!bootChromeReady(state)) return false;
  return state.deskOpenId != null || state.deskInboxOpen;
}

/** 닫아 둔 수신함을 다시 여는 단추를 그리는가 — 수신함이 열려 있으면 같은 일을 하는 단추를 두지 않는다 */
export function showDeskInboxToggle(state: DeskInboxChromeState): boolean {
  if (!bootChromeReady(state)) return false;
  return !(state.deskInboxOpen && state.deskOpenId == null);
}

/**
 * 수신함을 도크 위에 겹쳐 세우는 배치인가.
 * 사건 파일이 열렸을 때(도크를 덮는 전체 창)와 폰에서는 예전 배치 그대로 둔다.
 */
export function stackInboxOverDock(state: DeskInboxChromeState): boolean {
  if (state.isPhoneUi) return false;
  if (state.deskOpenId != null || !state.deskInboxOpen) return false;
  return showDeskInbox(state);
}
