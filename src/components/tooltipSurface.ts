/**
 * 마우스를 올리면 뜨는 설명 창(툴팁·호버 카드) 공용 스타일.
 *
 * 2026-12-25 필성 지시 「반투명해서 아무것도 안 보이는 요소 싹 수정」:
 *  - 바탕은 하단 뉴스창과 같은 먹색 한 장(#03070f)이고 투명도를 붙이지 않는다.
 *    지도·지구본 위에 떠서 뒤가 비치면 글자를 못 읽는다.
 *  - 글자 위계는 흰색 100 / 80 / 55 세 단계. 하단 뉴스창의 40은 먹색 위 대비가 3.7:1이라
 *    설명 창 글자에는 쓰지 않는다(55가 6.2:1). 강조는 앰버만 쓴다.
 *  - Tailwind 3은 /88·/92·/96처럼 눈금(5 단위) 밖의 투명도를 만들지 않는다.
 *    그런 클래스를 쓰면 바탕이 통째로 빠져 창이 투명해진다(opaqueSurfaces.test.ts가 잡는다).
 */
export const TIP_SURFACE =
  "rounded-[3px] border border-white/15 bg-[#03070f] shadow-[0_10px_28px_rgba(0,0,0,0.6)]";

/** 제목 */
export const TIP_TITLE = "text-white";
/** 본문 */
export const TIP_BODY = "text-white/80";
/** 보조 줄(출처·시각·안내) */
export const TIP_META = "text-white/55";
