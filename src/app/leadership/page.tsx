import type { Metadata } from "next";
import { LeadershipDirectory } from "@/components/leadership/LeadershipDirectory";

/**
 * `/leadership` — 주요국 조직도 및 인물동향 (안보·외교 수뇌부 조직도와 인사 동향).
 *
 * 2026-12-09 사용자 요청: 각국 관계기관 조직도 위에 주요 인사의 얼굴과 직책을 얹고,
 * 개각·선거 뒤 바뀐 사람을 바로 보이게 한다. 뉴스·공식문서에 나온 그 사람의 최근 언급도 함께 붙인다.
 */
export const metadata: Metadata = {
  title: "주요국 조직도 및 인물동향",
  description:
    "미국·한국·일본·중국·러시아부터 유럽 33개국까지 64개국·기구의 안보·외교·국방·정보 수뇌부를 조직도로 보고, 최근 교체와 발언 동향을 지구본에 들어오는 속보·공식문서에서 바로 확인합니다.",
};

export default function LeadershipPage() {
  return <LeadershipDirectory />;
}
