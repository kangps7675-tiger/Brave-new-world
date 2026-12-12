import type { RegionChannelConfig } from "./types";

export const UKRAINE_CHANNEL: RegionChannelConfig = {
  id: "ukraine",
  title: "우크라이나 전선",
  intro:
    "전쟁이 시작된 뒤 보도된 사건을 위치별로 찍은 지도입니다. 하루에 한 번 새로 만들고, 같은 자료로 매일 보내는 심층 보고서의 지도와 같은 그림입니다.",
  density: {
    grade: "A",
    label: "사건 단위 자료",
    note: "기사를 기계로 분류해 사건을 날짜와 위치별로 쌓은 자료(VIINA)를 씁니다. 사건이 얼마나 보도됐는지는 알 수 있지만, 교전의 강도나 피해 규모는 알 수 없습니다.",
  },
  comingSoon: ["속보마다 사건 지도 증거를 붙여 확인 상태 보이기", "전선 통제 지역(DeepState) 변화", "러시아·우크라이나 양측 주장 비교"],
};
