import type { MetadataRoute } from "next";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND_NAME.ko,
    short_name: BRAND_NAME.ko,
    description: BRAND_TAGLINE.ko,
    start_url: "/?source=pwa",
    id: "/",
    display: "standalone",
    background_color: "#02040a",
    theme_color: "#02040a",
    lang: "ko",
    // 설치 앱이 옛 아이콘/이름에 묶이지 않게 최신 브랜드 자산만 노출
    // (?v=2: 2026-12-24 새 원형 엠블럼 아이콘으로 교체 — URL이 바뀌어야 설치 앱이 새로 받는다)
    icons: [
      {
        src: "/brand/icon-512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/apple-icon-180.png?v=2",
        sizes: "180x180",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
