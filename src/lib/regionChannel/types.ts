/**
 * 지역 채널의 공통 틀.
 *
 * 우크라이나가 첫 채널이고, 다른 전선은 자료를 받아 오는 길이 정해진 다음에 같은 틀로 연다.
 * 채널마다 자료의 촘촘함이 다르므로, 틀은 그 차이를 숨기지 않고 등급으로 보여 준다.
 */

/** A: 사건 하나하나가 날짜와 위치로 쌓인다. B: 공식 발표 위주. C: 보도만 있다. */
export type DataDensityGrade = "A" | "B" | "C";

export type RegionChannelDensity = {
  grade: DataDensityGrade;
  /** 등급 옆에 붙는 한 줄 */
  label: string;
  /** 이 등급이 무엇을 뜻하는지, 무엇은 못 하는지 */
  note: string;
};

export type RegionChannelConfig = {
  id: string;
  /** 화면 제목 */
  title: string;
  /** 제목 아래 한두 문장 */
  intro: string;
  density: RegionChannelDensity;
  /** 지금 없고 곧 붙일 것. 있는 것처럼 쓰지 않으려고 따로 적는다 */
  comingSoon: string[];
};
