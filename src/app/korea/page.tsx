import type { Metadata } from "next";
import { KoreaBrief } from "@/components/korea/KoreaBrief";

export const metadata: Metadata = {
  title: "한국 시사점 브리핑",
  description: "전선·국제분쟁 뉴스와 외교 문서를 모아, 사건 하나하나가 한국의 외교·경제에 미치는 파장을 출처와 함께 봅니다.",
};

export default function KoreaBriefPage() {
  return <KoreaBrief />;
}
