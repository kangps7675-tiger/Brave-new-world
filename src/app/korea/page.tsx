import type { Metadata } from "next";
import { KoreaBrief } from "@/components/korea/KoreaBrief";
import { absoluteUrl } from "@/lib/siteUrl";

const TITLE = "한국 시사점 브리핑";
const DESCRIPTION =
  "전선·국제분쟁 뉴스와 외교 문서를 모아, 사건 하나하나가 한국의 외교·경제에 미치는 파장을 출처와 함께 봅니다.";
const OG_IMAGE = "/brand/og-1200x630.png?v=2";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: absoluteUrl("/korea") },
  openGraph: {
    type: "website",
    siteName: "CrossCheckGlobe",
    title: TITLE,
    description: DESCRIPTION,
    url: absoluteUrl("/korea"),
    locale: "ko_KR",
    alternateLocale: ["en_US"],
    images: [
      {
        url: OG_IMAGE,
        width: 1200,
        height: 630,
        alt: "CrossCheckGlobe — Geopolitical alerts, each with its sources and check status, on a globe",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
};

export default function KoreaBriefPage() {
  return <KoreaBrief />;
}
