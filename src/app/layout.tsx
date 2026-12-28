import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import localFont from "next/font/local";
import { COMPACT_QUERY } from "@/hooks/compactQuery";
import { DEVICE_BOOT_SCRIPT } from "@/hooks/deviceQueries";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { PushOptInBanner } from "@/components/PushOptInBanner";
import { ServiceWorkerBoot } from "@/components/ServiceWorkerBoot";
import { NativeAppBoot } from "@/components/NativeAppBoot";
import { UiFontBoot } from "@/components/UiFontBoot";
import { GameShellGuard } from "@/components/GameShellGuard";
import { ClientInspectGuard } from "@/components/ClientInspectGuard";
import { ExternalLinkGuard } from "@/components/ExternalLinkGuard";
import { UI_FONT_BOOT_SCRIPT } from "@/lib/fontPrefs";
import { MOBILE_AUDIO_BLOCK_BOOT_SCRIPT } from "@/lib/mobileAudioBlock";
import { MobileAudioGuard } from "@/components/MobileAudioGuard";
import { SITE_URL } from "@/lib/siteUrl";
import { HTML_LANG_HEADER, parseHtmlLangHeader } from "@/lib/htmlLang";
import {
  APPLE_ICON_180_PATH,
  ICON_512_PATH,
  OG_IMAGE_ALT_EN,
  OG_IMAGE_PATH,
  SEO_DESCRIPTION_EN,
  SEO_OG_DESCRIPTION_EN,
  SEO_TITLE_EN,
  SEO_TWITTER_DESCRIPTION_EN,
  SITE_NAME,
  openGraphLocale,
  rootJsonLd,
} from "@/lib/seo/siteMeta";
import { safeJsonLd } from "@/lib/svgSafe";
import "./globals.css";
import "@/styles/bottomNewsSurface.css";

/** Wanted Sans — 상황실 본문·헤드라인. 글자 범위로 쪼갠 woff2라 화면이 쓰는 글자만 받는다. */
const WANTED_SANS_CSS =
  "https://cdn.jsdelivr.net/gh/wanteddev/wanted-sans@v1.0.3/packages/wanted-sans/fonts/webfonts/variable/split/WantedSansVariable.min.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

/**
 * 영문 웹폰트 3역할
 * - Inter: UI·데이터 (메인)
 * - Merriweather: 양피지·긴 브리핑
 * - JetBrains Mono: 좌표·수치 터미널
 * 세 폰트는 빌드 때 Google Fonts 를 받지 않도록 woff2(OFL, @fontsource-variable)를 저장소에 둔다 —
 * Cloudflare 빌드에서 구글 응답이 깨지면 next/font 가 빌드를 죽였다.
 */
const inter = localFont({
  src: "./fonts/Inter-latin-wght.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
  preload: false,
});

const merriweather = localFont({
  src: [
    { path: "./fonts/Merriweather-latin-wght.woff2", style: "normal", weight: "300 900" },
    { path: "./fonts/Merriweather-latin-wght-italic.woff2", style: "italic", weight: "300 900" },
  ],
  variable: "--font-merriweather",
  display: "swap",
  preload: false,
});

const jetbrainsMono = localFont({
  src: "./fonts/JetBrainsMono-latin-wght.woff2",
  variable: "--font-jetbrains-mono",
  weight: "100 800",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // 글로벌 루트(/)는 영문 문서다 — 메타·OG·트위터 문구 전부 순수 영문.
  // (한국어 문서는 /ko·/korea 등이 각자 자기 메타데이터를 싣는다.)
  title: SEO_TITLE_EN,
  description: SEO_DESCRIPTION_EN,
  // canonical·hreflang은 페이지 쪽(app/page.tsx · app/en · app/ko)이 싣는다.
  // 레이아웃에 두면 canonical을 안 가진 하위 라우트가 루트의 canonical을 물려받는다.
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: SEO_TITLE_EN,
    description: SEO_OG_DESCRIPTION_EN,
    url: "/",
    ...openGraphLocale("en"),
    images: [
      {
        url: OG_IMAGE_PATH,
        width: 1200,
        height: 630,
        alt: OG_IMAGE_ALT_EN,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SEO_TITLE_EN,
    description: SEO_TWITTER_DESCRIPTION_EN,
    images: [OG_IMAGE_PATH],
  },
  icons: {
    icon: [{ url: ICON_512_PATH, sizes: "512x512", type: "image/png" }],
    apple: [{ url: APPLE_ICON_180_PATH, sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "CrossCheckGlobe",
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
  // 네이버 서치어드바이저 소유확인 (2026-12-24 crosscheckglobe.com 토큰)
  verification: {
    other: {
      "naver-site-verification": "67452f579aeb23d372de82ab285d6bac53d8fbc1",
    },
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#02040a" },
    { media: "(prefers-color-scheme: light)", color: "#02040a" },
  ],
  colorScheme: "dark",
};

/** 하이드레이션 전 matchMedia → html[data-compact] (useCompactUi와 동일 쿼리) */
const COMPACT_BOOT_SCRIPT = `(function(){try{var q=${JSON.stringify(COMPACT_QUERY)};if(window.matchMedia(q).matches){document.documentElement.setAttribute("data-compact","1");}else{document.documentElement.setAttribute("data-compact","0");}}catch(e){document.documentElement.setAttribute("data-compact","0");}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  /**
   * 문서 언어는 미들웨어가 경로 보고 실어 보낸 `x-cv-html-lang`을 따른다
   * (`src/lib/htmlLang.ts`). 글로벌 루트 `/`·초크포인트 문서는 "en",
   * `/ko`·`/korea` 등 한국어 전용 라우트는 SSR HTML 그대로 "ko"다.
   *
   * `headers()`를 읽으므로 루트 레이아웃을 쓰는 라우트는 동적 렌더가 된다 —
   * `force-static`인 `/chokepoints/*`는 Next가 빈 헤더를 주고 정적 HTML로 남는다(기본 en).
   */
  const lang = parseHtmlLangHeader(headers().get(HTML_LANG_HEADER));
  return (
    <html lang={lang} suppressHydrationWarning style={{ background: "#02040a" }}>
      <head>
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link rel="stylesheet" href={WANTED_SANS_CSS} />
        {/* 구조화 데이터 — WebSite + Organization + SoftwareApplication, 순수 영문·사실만 */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(rootJsonLd()) }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${inter.variable} ${merriweather.variable} ${jetbrainsMono.variable} antialiased`}
        style={{
          background: "#02040a",
          minHeight: "100dvh",
        }}
      >
        <Script id="cv-compact-boot" strategy="beforeInteractive">
          {COMPACT_BOOT_SCRIPT}
        </Script>
        <Script id="cv-device-boot" strategy="beforeInteractive">
          {DEVICE_BOOT_SCRIPT}
        </Script>
        <Script id="cv-ui-font-boot" strategy="beforeInteractive">
          {UI_FONT_BOOT_SCRIPT}
        </Script>
        {/* 모바일 웹 소리 100% 차단 — 하이드레이션 전에 html[data-mobile-audio-blocked]를 박는다 */}
        <Script id="cv-mobile-audio-boot" strategy="beforeInteractive">
          {MOBILE_AUDIO_BLOCK_BOOT_SCRIPT}
        </Script>
        <UiFontBoot />
        <MobileAudioGuard />
        <GameShellGuard />
        <ClientInspectGuard />
        <ExternalLinkGuard />
        {children}
        <ServiceWorkerBoot />
        <NativeAppBoot />
        <PushOptInBanner />
        <PwaInstallPrompt />
        <Analytics />
      </body>
    </html>
  );
}
