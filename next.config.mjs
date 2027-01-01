import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

/**
 * Content-Security-Policy.
 *
 * 기본은 **Report-Only** — MapLibre(worker/blob)·Google Fonts·t.me/YouTube 임베드·
 * R2 CDN을 쓰기 때문에 곧바로 강제하면 화면이 깨질 수 있다. 위반 로그를 한동안
 * 관찰한 뒤 `CSP_ENFORCE=true` 로 전환한다.
 *
 * script-src:
 *  - 'unsafe-inline': Next.js 하이드레이션 + UI_FONT_BOOT_SCRIPT(FOUC 방지).
 *    nonce 미들웨어를 붙이면 제거 가능 — 후속 과제.
 *  - 'unsafe-eval': **development only** (webpack/HMR). 프로덕션·enforce 경로에는
 *    넣지 않는다. 앱 코드에 eval/new Function 의존이 없다.
 */
const isDev = process.env.NODE_ENV === "development";
const enforceCsp = process.env.CSP_ENFORCE === "true";

const CSP_DIRECTIVES = [
  "default-src 'self'",
  isDev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com"
    : "script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com",
  // Tailwind/MapLibre 런타임 스타일 주입 + Google Fonts
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
  "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net",
  // 지도 타일·아이콘·위성 이미지는 출처가 매우 다양하다
  "img-src 'self' data: blob: https:",
  // 오디오(Freesound 프리뷰·R2)
  "media-src 'self' blob: https:",
  // 외부 OSINT API·R2 CDN·타일 서버
  "connect-src 'self' https: wss:",
  // MapLibre 는 blob: worker 를 만든다
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  // t.me / YouTube 임베드
  "frame-src 'self' https://t.me https://www.youtube.com https://www.youtube-nocookie.com",
  // 클릭재킹 차단 — 같은 사이트의 <iframe>에서만 열린다(다른 사이트가 감싸는 것은 막는다).
  // 'none'으로 두면 공식 문서 원본 PDF를 띄우는 우리 쪽 <iframe>까지 브라우저가 거부한다.
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(enforceCsp && !isDev ? ["upgrade-insecure-requests"] : []),
].join("; ");

const CSP_HEADER_NAME =
  enforceCsp
    ? "Content-Security-Policy"
    : "Content-Security-Policy-Report-Only";

/**
 * 전역 보안 헤더.
 * HSTS 는 HTTPS 응답에서만 의미가 있고, 로컬 http://localhost 개발을 막지 않도록
 * 프로덕션 빌드에서만 붙인다.
 *
 * X-Frame-Options 는 SAMEORIGIN — DENY 로 두면 같은 사이트 안의 <iframe>도 브라우저가
 * 거부해서, 공식 문서 원본 PDF 리더(DocPdfFrame)가 아무것도 못 띄운다. 다른 사이트가
 * 우리 화면을 감싸는 것은 SAMEORIGIN 도 똑같이 막는다.
 */
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "geolocation=(), microphone=(), camera=(), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // 다른 출처의 no-cors 로드 차단. 공개 지도 타일과 공유 카드·메일 이미지는 아래 headers()에서 cross-origin으로 연다.
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  // 검색 색인은 유지하고 AI 학습·이미지 수집만 거부한다.
  { key: "X-Robots-Tag", value: "noai, noimageai" },
  { key: CSP_HEADER_NAME, value: CSP_DIRECTIVES },
  ...(process.env.NODE_ENV === "production"
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
      ]
    : []),
];

/**
 * next build 내장 ESLint/tsc.
 *
 * - 배포(Vercel/CI/CF): 켠다 — `next build`만 도는 경로에서 타입·린트 구멍이 생기지 않게.
 * - 로컬: 기본 완화 — OneDrive·저메모리에서 내장 tsc OOM / 레거시 unused-vars 회피.
 *   강제하려면 `NEXT_RELAX_BUILD_GATES=0`, 로컬에서도 끄려면 `=1`.
 * - CI quality 잡은 별도로 `npm run lint` + `npx tsc --noEmit` 을 이미 돌린다.
 */
const relaxNextBuildGates = (() => {
  if (process.env.NEXT_RELAX_BUILD_GATES === "1") return true;
  if (process.env.NEXT_RELAX_BUILD_GATES === "0") return false;
  const isRemoteBuild = Boolean(
    process.env.CI || process.env.VERCEL || process.env.CF_PAGES,
  );
  return !isRemoteBuild;
})();

/** OneDrive·동기화 폴더에서만 webpack filesystem 캐시가 깨지므로 memory로 우회 */
function shouldUseMemoryWebpackCache(dev) {
  if (process.env.NEXT_WEBPACK_MEMORY_CACHE === "1") return true;
  if (process.env.NEXT_WEBPACK_MEMORY_CACHE === "0") return false;
  if (dev) return true;
  try {
    return /onedrive/i.test(process.cwd());
  } catch {
    return false;
  }
}

/** 워커 URL 에 들어가는 maplibre-gl 버전 — 메인 번들과 워커를 항상 같은 버전으로 맞춘다 */
const MAPLIBRE_VERSION = JSON.parse(
  readFileSync(new URL("./node_modules/maplibre-gl/package.json", import.meta.url), "utf8"),
).version;

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { NEXT_PUBLIC_MAPLIBRE_VERSION: MAPLIBRE_VERSION },
  // 서버 판별을 응답 헤더(`X-Powered-By`)로 밖에 알리지 않는다.
  poweredByHeader: false,
  // 프로덕션 빌드에서 .map 소스맵을 만들지 않는다 — 원본 소스가 그대로 노출되지 않게 한다.
  productionBrowserSourceMaps: false,
  transpilePackages: [
    "@deck.gl/core",
    "@deck.gl/mapbox",
    "@deck.gl/geo-layers",
    "@deck.gl/mesh-layers",
    "@deck.gl/layers",
    "@loaders.gl/core",
    "@loaders.gl/3d-tiles",
    "@loaders.gl/tiles",
    "@luma.gl/core",
    "@luma.gl/engine",
    "@math.gl/core",
  ],
  async redirects() {
    // 옛 랜딩(`/landing`)은 내렸다(2026-12-26). 옛 링크·북마크는 새 첫 화면으로 보낸다.
    return [{ source: "/landing", destination: "/", permanent: false }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // API 응답은 캐시·색인 대상이 아니다.
      // CORS: /api/* 에는 Access-Control-Allow-Origin 을 일부러 내려보내지 않는다(다른 출처
      // 브라우저는 응답을 읽지 못한다). 쓰기 요청의 cross-site 차단은 미들웨어
      // apiOriginGuard 가 맡는다. CORP same-origin 으로 다른 사이트의 no-cors 로드도 막는다.
      {
        source: "/api/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noai, noimageai" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
        ],
      },
      // 아래 공개 이미지 경로는 CORP 를 cross-origin 으로 다시 연다(뒤 규칙이 앞 규칙을 덮는다).
      // OG 공유 카드와 메일 본문 이미지는 다른 출처의 페이지·메일 클라이언트가 직접 불러온다.
      {
        source: "/api/og/:path*",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }],
      },
      {
        source: "/api/official-docs/image/:path*",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }],
      },
      {
        source: "/api/ukraine-event-maps/:path*",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }],
      },
      // 서비스워커 스크립트는 브라우저가 기본적으로 HTTP 캐시에 태워버릴 수 있다.
      // 그러면 sw.js를 아무리 고쳐도(또는 배포해도) 기존 탭은 예전에 캐시된
      // 바이트를 계속 활성 SW로 쓰게 되고 — 실측: 예전에 깔린 SW가 이 프로젝트의
      // 실시간 지도 fetch(vector .pbf 타일, 신규 워커 스크립트 등)를 전부 영원히
      // pending 상태로 붙잡아 지도가 통째로 검게 죽는 원인이었다. no-cache로
      // 브라우저가 매번 네트워크에 재확인하게 해서 새 버전이 확실히 활성화되게 한다.
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      // PMTiles needs HTTP Range for random tile access
      // (공개 지도 타일이라 여기만 CORS * — 인증·쓰기 API 와 무관. CORP 도 cross-origin 으로 연다.)
      {
        source: "/tiles/osm/:path*",
        headers: [
          { key: "Accept-Ranges", value: "bytes" },
          { key: "Cache-Control", value: "public, max-age=86400, immutable" },
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
          {
            key: "Access-Control-Expose-Headers",
            value: "Accept-Ranges, Content-Range, Content-Length, Content-Type",
          },
        ],
      },
      // MapLibre v6 worker (+ shared) — 버전 폴더라 내용이 불변. MIME 고정.
      // nosniff 환경에서 .mjs가 잘못된 타입으로 나가면 모듈 워커가 조용히 실패한다.
      {
        source: "/maplibre-gl/:version/:file*.mjs",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
    ];
  },
  eslint: { ignoreDuringBuilds: relaxNextBuildGates },
  typescript: { ignoreBuildErrors: relaxNextBuildGates },
  experimental: {
    // ⚠️ "maplibre-gl"을 여기 넣지 말 것.
    // MapLibre는 CSP-safe worker를 `new Worker(new URL('./maplibre-gl-csp-worker', import.meta.url))`
    // 패턴(자기참조 정적 URL)으로 번들링한다. optimizePackageImports의 SWC 모듈 재작성이
    // 이 정적 참조 경계를 건드려 dev/prod 모두에서 워커 스크립트가 조용히 깨지는 것을
    // 실사용 환경에서 확인했다 — style.json·TileJSON·sprite는 정상 로드되고
    // map.loaded()/isStyleLoaded()도 false로 멈추지 않지만, 실제 vector .pbf 타일
    // fetch가 **단 한 건도** 나가지 않는다: `dispatcher.actor.sendAsync(...)`가
    // 영원히 pending 상태로 걸려(콘솔 에러 없음, 'error' 이벤트 없음) 타일이
    // "loading" 상태에서 멈추고 베이스맵 캔버스가 완전히 빈 채로(alpha=0) 남는다.
    // (Carto 빈 TileJSON 문제와는 별개의 원인.)
    serverComponentsExternalPackages: [
      "wrangler",
      "miniflare",
      "blake3-wasm",
      "esbuild",
      "workerd",
    ],
  },
  webpack: (config, { isServer, dev }) => {
    if (isServer) {
      const prev = config.externals;
      const extras = ["wrangler", "miniflare", "blake3-wasm", "workerd"];
      if (Array.isArray(prev)) {
        config.externals = [...prev, ...extras];
      } else if (typeof prev === "function") {
        config.externals = [
          prev,
          ({ request }, callback) => {
            if (request && extras.includes(request)) return callback(null, `commonjs ${request}`);
            callback();
          },
        ];
      } else {
        config.externals = extras;
      }
    }

    config.resolve = config.resolve ?? {};
    // satellite.js 7 의 입구가 WASM 묶음(node:module·node:worker_threads)까지 내보내
    // 브라우저 빌드가 깨진다. 이 앱은 JS SGP4만 쓰므로 WASM 쪽은 빈 모듈로 둔다.
    config.resolve.alias = {
      ...config.resolve.alias,
      [fileURLToPath(new URL("./node_modules/satellite.js/dist/wasm/index.js", import.meta.url))]: false,
    };
    config.resolve.fallback = {
      ...(config.resolve.fallback ?? {}),
      fs: false,
      net: false,
      tls: false,
    };

    if (dev) {
      config.output = {
        ...config.output,
        // MapLibre 최초 컴파일이 길어질 수 있어 청크 타임아웃 여유
        chunkLoadTimeout: 600000,
      };

      // 상위 폴더(System Volume Information 등) 감시로 인한 Watchpack EINVAL 방지
      // ignored는 단일 RegExp 또는 문자열 glob 배열만 허용 — RegExp가 섞인 배열은 스키마 오류
      config.watchOptions = {
        aggregateTimeout: config.watchOptions?.aggregateTimeout ?? 5,
        ignored: [
          "**/node_modules/**",
          "**/.git/**",
          "**/.next/**",
          "**/System Volume Information/**",
        ],
      };
    }

    // dev 기본 · OneDrive cwd 프로덕션 로컬 빌드만 memory.
    // CI/Vercel 등 일반 경로는 webpack filesystem 캐시(증분 빌드)를 유지한다.
    if (shouldUseMemoryWebpackCache(dev)) {
      config.cache = { type: "memory" };
    }

    return config;
  },
};

export default nextConfig;

// Cloudflare OpenNext 로컬 바인딩 (패키지 설치 시에만). 미설치여도 next dev는 동작.
import("@opennextjs/cloudflare")
  .then((m) => m.initOpenNextCloudflareForDev())
  .catch(() => {});
