import type { Metadata } from "next";
import { KoreaBrief } from "@/components/korea/KoreaBrief";

export const metadata: Metadata = {
  title: "한국 시사점 브리핑",
  description: "각 전선·국제분쟁 뉴스와 외교 문서를 모아, 한국에 미치는 지정학적 시사점을 출처와 함께 봅니다.",
};

export default function KoreaBriefPage() {
  return <KoreaBrief />;
}
