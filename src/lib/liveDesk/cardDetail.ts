/**
 * 우측 속보 카드의 접힘/펼침 표시.
 *
 * 카드 기본(접힘) 상태는 제목·판정 배지·시각·매체명만 읽히게 두고, 축 상세·좌표·판정 변경·참고 티커 칩·
 * 예측시장 링크 같은 부가 메타는 「요약 보기 ▾」를 눌렀을 때만 보여 준다(2026-12-30 가독성 정리).
 * 접힘에서도 요소는 DOM에 남아 있다(`hidden`은 화면에서만 감춘다) — `data-*` 속성·번역 묶음·검증을 그대로 둔다.
 */
export const FLASH_CARD_DETAIL_HIDDEN_CLASS = "hidden";
export const FLASH_CARD_DETAIL_OPEN_CLASS = "block";

export function flashCardDetailClass(expanded: boolean): string {
  return expanded ? FLASH_CARD_DETAIL_OPEN_CLASS : FLASH_CARD_DETAIL_HIDDEN_CLASS;
}
