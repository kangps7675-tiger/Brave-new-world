/**
 * 사건 파일(ParchmentDossier)의 「← 목록」이 어디로 돌아가는가 — 순수 판단.
 *
 * 배경(2026-12-23 제보): 하단 「속보 피드」 창(IntelNewsSheet)의 목록에서 「사건 파일」을 열고
 * 「← 목록」을 누르면, 사건 파일만 닫히고 하단 속보창은 닫힌 채였다. 하단 속보창은 사건 파일을
 * 열 때 `setIntelSheetOpen(false)`로 접히고, 사건 파일을 닫는 `deskBackToInboxStable`은
 * 오른쪽 「시그널 데스크」(수신함)만 다시 세우거나 폰에서는 사건 탭으로 보냈다 —
 * 「하단 속보창에서 열었으면 그 속보 리스트로 돌아간다」는 기억이 없었다.
 *
 * 지금은 하단 속보창에서 사건 파일을 열 때 그 순간의 화면 상태(수신함 열림 여부·전장 필터·
 * 폰 하단 탭)를 남겨 두고, 「← 목록」이 그 값으로 되돌린다. 다른 진입점(지구본 핀·배너·수신함
 * 카드)에서 연 사건 파일은 예전 그대로 — 데스크톱은 수신함, 폰은 사건 탭으로 간다.
 */

import type { IntelTheaterFilter } from "@/lib/news/theaterMap";
import type { MobileAppTab } from "@/lib/mobileApp/tabs";

/** 하단 속보창에서 사건 파일을 열기 직전의 화면 상태 */
export type BottomFeedDossierOrigin = {
  /** 이 출처로 연 사건 id — 다른 사건으로 바뀌지 않았는지 맞춘다 */
  itemId: string;
  /** 사건 파일을 열기 전 시그널 데스크(수신함)가 열려 있었는가 */
  deskInboxOpenBefore: boolean;
  /** 사건 파일을 열기 전 헤더 ×로 수신함을 닫아 둔 상태였는가 */
  deskInboxDismissedBefore: boolean;
  /** 사건 파일을 열기 전 하단 속보창의 전장 필터 */
  theaterFilterBefore: IntelTheaterFilter;
  /** 사건 파일을 열기 전 폰 하단 탭 */
  mobileTabBefore: MobileAppTab;
};

export type DossierBackState = {
  isPhoneUi: boolean;
  origin: BottomFeedDossierOrigin | null;
};

export type DossierBackAction = {
  /** 사건 파일을 연 하단 속보창을 다시 펴는가 */
  reopenBottomFeed: boolean;
  /** 사건 파일을 닫은 뒤 시그널 데스크(수신함)를 여는가 */
  deskInboxOpen: boolean;
  /** 수신함 ×로 닫은 기억을 바꾸는가 — null이면 지금 값을 그대로 둔다 */
  deskInboxDismissed: boolean | null;
  /** 하단 속보창의 전장 필터를 되돌리는가 — null이면 그대로 둔다 */
  theaterFilter: IntelTheaterFilter | null;
  /** 폰 하단 탭을 바꾸는가 — null이면 그대로 둔다 */
  mobileAppTab: MobileAppTab | null;
};

/**
 * 사건 파일을 닫을 때의 화면 상태 전환.
 *  - 하단 속보창에서 연 사건 파일(origin)이면: 하단 속보창을 다시 펴고, 열기 전의 수신함 상태·
 *    전장 필터·폰 탭을 그대로 되돌린다(같은 탭·스크롤이 남아 있는 목록으로 돌아간다).
 *  - 다른 진입점에서 연 사건 파일이면: 데스크톱은 수신함을 열고, 폰은 하단 「사건」 탭으로 간다.
 */
export function resolveDossierBack(state: DossierBackState): DossierBackAction {
  const { origin } = state;
  if (origin) {
    return {
      reopenBottomFeed: true,
      deskInboxOpen: origin.deskInboxOpenBefore,
      deskInboxDismissed: origin.deskInboxDismissedBefore,
      theaterFilter: origin.theaterFilterBefore,
      mobileAppTab: state.isPhoneUi ? origin.mobileTabBefore : null,
    };
  }
  return {
    reopenBottomFeed: false,
    deskInboxOpen: !state.isPhoneUi,
    deskInboxDismissed: null,
    theaterFilter: null,
    mobileAppTab: state.isPhoneUi ? "events" : null,
  };
}
