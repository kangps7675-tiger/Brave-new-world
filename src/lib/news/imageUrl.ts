/**
 * 기사 사진으로 쓸 수 있는 주소인가 — RSS·og:image·사건 카드가 모두 이 한 곳을 거친다.
 *
 * 화면에 사진을 놓는 자리는 여럿이다(RSS 파서, og 보강, 등불 카드, 연관 사진, 심층 보고서).
 * 검사를 자리마다 따로 쓰면 한 곳만 느슨해져도 그 자리에서 로고가 사진 행세를 한다.
 * 그래서 "무엇이 사진이 아닌가"를 여기 한 벌만 둔다.
 *
 * 막는 것:
 *  - http(s)가 아닌 주소(data:, blob:), 호스트를 읽을 수 없는 주소
 *  - `.svg`·`.ico` — 아이콘·로고가 대부분 이 꼴이다. 사진은 jpg/png/webp/avif로 온다
 *  - 워터마크가 박히는 스톡·에이전시 도메인(gettyimages·shutterstock·alamy…).
 *    유료 스톡은 미리보기마다 워터마크가 찍혀 나오므로 사진으로 쓰면 안 된다
 *  - 워터마크 경로·파라미터(`watermark`, `wm=`, `preview-wm`, `comp-image`)
 *  - 언론사 로고·파비콘·스프라이트·아바타·마스크헤드·배지 (경로 마디나 파일 이름 기준)
 *  - 기본 이미지·공유 카드(`default`, `og-default`, `noimage`)와 플레이스홀더 서비스
 *  - 1x1 추적 픽셀·스페이서·투명 gif, 분석 픽셀 호스트
 *  - 피드 추적 이미지(feedburner 등)와 광고망·추천 위젯 호스트, 작성자 얼굴·광고 배너·이모지 경로
 *  - 주소에 크기가 박힌 썸네일(`-150x150.jpg`, `?w=100`, `/100x100/`)과 광고 규격(728x90 등)·가로세로 비율이 극단적인 띠
 *
 * 막지 않는 것 — 오탐이 더 비싸다:
 *  - 언론사 CDN에 실린 정상 기사 사진. 파일 이름에 `gettyimages-1234`가 붙은 CNN 사진처럼
 *    **스톡사 사진을 제값 주고 받아 쓴** 경우가 흔하다. 그래서 스톡사 차단은 호스트만 본다
 *  - BBC의 `branded_news`처럼 `brand`가 들어간 경로. 낱말 경계로 자른 토큰만 본다
 *  - 확장자가 없는 CDN 사진(`/image/abc123?w=1200`)
 *
 * 이 파일은 순수 함수만 둔다(네트워크·React·저장소 없음).
 */

/** 워터마크가 박힌 미리보기만 내주는 스톡·사진 에이전시 도메인 */
const STOCK_AGENCY_HOSTS: readonly string[] = [
  "gettyimages.com",
  "istockphoto.com",
  "shutterstock.com",
  "alamy.com",
  "alamyimages.com",
  "depositphotos.com",
  "dreamstime.com",
  "123rf.com",
  "vecteezy.com",
  "stock.adobe.com",
  "ftcdn.net",
  "megapixl.com",
  "imago-images.com",
  "imago-images.de",
  "rexfeatures.com",
  "splashnews.com",
  "nurphoto.com",
  "zumapress.com",
  "zuma.press",
  "agefotostock.com",
  "bigstockphoto.com",
  "colourbox.com",
  "panthermedia.net",
  "photoshot.com",
];

/** 사진 대신 회색 상자를 내주는 플레이스홀더 서비스 */
const PLACEHOLDER_HOSTS: readonly string[] = [
  "placeholder.com",
  "placehold.co",
  "placehold.it",
  "dummyimage.com",
  "loremflickr.com",
  "lorempixel.com",
  "picsum.photos",
  "fakeimg.pl",
  "placekitten.com",
];

/** 피드 추적 이미지·광고망·추천 위젯·아바타 서비스 — 이 호스트의 그림은 기사 사진이 아니다 */
const NOISE_HOSTS: readonly string[] = [
  "feeds.feedburner.com",
  "feedproxy.google.com",
  "feedblitz.com",
  "pixel.wp.com",
  "stats.wp.com",
  "s.w.org",
  "gravatar.com",
  "addthis.com",
  "sharethis.com",
  "googlesyndication.com",
  "googleadservices.com",
  "adnxs.com",
  "taboola.com",
  "outbrain.com",
  "revcontent.com",
  "mgid.com",
  "criteo.com",
  "amazon-adsystem.com",
];

/** 로고·아이콘이 들어 있는 경로 마디. 경로를 `/`로 잘라 마디가 정확히 이 말일 때만 막는다 */
const CHROME_SEGMENTS: ReadonlySet<string> = new Set([
  "logo",
  "logos",
  "favicon",
  "favicons",
  "sprite",
  "sprites",
  "icon",
  "icons",
  "avatar",
  "avatars",
  "badge",
  "badges",
  "masthead",
  "placeholder",
  "placeholders",
  "brand",
  "brands",
  "branding",
  "spacer",
  "tracking",
  "author",
  "authors",
  "byline",
  "bylines",
  "headshot",
  "headshots",
  "profile",
  "profiles",
  "ads",
  "banner",
  "banners",
  "emoji",
  "smilies",
  "sponsor",
  "sponsors",
]);

/** 로고·기본 이미지가 들어 있는 파일 이름 토큰. 파일 이름을 낱말 경계로 잘라 볼 때만 막는다 */
const CHROME_FILE_TOKENS: ReadonlySet<string> = new Set([
  "logo",
  "logos",
  "favicon",
  "sprite",
  "icon",
  "avatar",
  "badge",
  "masthead",
  "placeholder",
  "default",
  "blank",
  "spacer",
  "watermark",
  "watermarked",
  "wm",
  "noimage",
  "missing",
  "headshot",
  "byline",
  "banner",
  "emoji",
  "smiley",
  "smilies",
  "sponsored",
  "advert",
  "advertisement",
]);

/** 워터마크가 들어간 경로·쿼리 */
const WATERMARK_PATTERNS: readonly RegExp[] = [
  /watermark/i,
  /(?:^|[?&])wm(?:=|%3D)/i,
  /preview[-_]?wm/i,
  /comp[-_]image/i,
];

/** 추적 픽셀·분석 픽셀 */
const TRACKING_PATTERNS: readonly RegExp[] = [
  /(?:^|[/_.-])(?:1x1|1x1px|1px)(?:[/_.-]|$)/i,
  /(?:^|[/_.-])tracking(?:[/_.-]|$)/i,
  /facebook\.com\/tr/i,
  /google-analytics\.com/i,
  /doubleclick\.net/i,
  /scorecardresearch\.com/i,
];

/** 파일 이름이 통째로 추적 픽셀인 경우 — `pixel.gif`, `spacer.png`, `1x1.gif` */
const TRACKING_FILE = /^(?:1x1|1x1px|1px|pixel|spacer|blank|transparent|clear|empty|dot)(?:[-_.]?\d+)?\.(?:gif|png)$/i;

/** 그림이 아닌 첨부 — 피드 enclosure에 음성·문서가 섞여 오는 경우가 있다 */
const NOT_IMAGE_EXT = /\.(?:mp3|mp4|m4a|aac|wav|ogg|pdf|zip|gz|html?|xml|json|css|js|txt)(?:$|[?#])/i;

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** 퍼센트 인코딩이 깨진 주소가 와도 던지지 않는다 */
function decodePath(pathname: string): string {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

function tokensOf(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** 카드에 쓰기엔 너무 작은 변 길이. 썸네일 주소(`-150x150`, `?w=100`)가 걸린다 */
const MIN_PHOTO_WIDTH = 240;
const MIN_PHOTO_HEIGHT = 140;
/** 가로세로 비율이 이보다 극단적이면 사진이 아니라 띠 배너다 */
const MAX_ASPECT = 4;

/** 광고 규격 — 이 크기로 잘린 그림은 광고 배너다 */
const AD_SIZES: ReadonlySet<string> = new Set([
  "300x250",
  "728x90",
  "970x250",
  "970x90",
  "320x50",
  "320x100",
  "160x600",
  "120x600",
  "300x600",
  "468x60",
  "336x280",
  "234x60",
]);

function positiveInt(value: string | null): number | undefined {
  if (!value || !/^\d{1,5}$/.test(value.trim())) return undefined;
  const n = Number(value);
  return n > 0 ? n : undefined;
}

/**
 * 주소에 박힌 그림 크기. 모르면 빈 객체.
 * 파일 이름 꼬리(`-150x150.jpg`) → 쿼리(`w=`·`h=`·`resize=1200,630`) → 경로 마디(`/100x100/`) 순으로 본다.
 * 경로에 크기가 여럿(`crop/3000x2000+0+0/resize/1440x960`)이면 마지막이 최종 출력 크기다.
 */
export function explicitImageSize(parsed: URL, path: string): { w?: number; h?: number } {
  const tail = path.match(/-(\d{2,4})x(\d{2,4})(?=\.[a-z0-9]{3,4}$)/i);
  if (tail) return { w: Number(tail[1]), h: Number(tail[2]) };

  const q = parsed.searchParams;
  let w = positiveInt(q.get("w") ?? q.get("width") ?? q.get("maxwidth") ?? q.get("imwidth"));
  let h = positiveInt(q.get("h") ?? q.get("height") ?? q.get("maxheight"));
  for (const key of ["resize", "fit", "size", "dimensions"]) {
    const value = q.get(key);
    const m = value?.match(/^(\d{2,4})\D{1,3}(\d{2,4})$/);
    if (m) {
      w = w ?? Number(m[1]);
      h = h ?? Number(m[2]);
    }
  }
  if (w !== undefined || h !== undefined) return { w, h };

  let last: RegExpMatchArray | null = null;
  for (const m of path.matchAll(/(?:^|\/)(\d{2,4})x(\d{2,4})(?=\/|$|\+)/gi)) last = m;
  if (last) return { w: Number(last[1]), h: Number(last[2]) };
  return {};
}

/** 주소에 박힌 크기로 거르는 검사. 크기를 모르면 통과시킨다 */
function sizeRejection(parsed: URL, path: string): string | null {
  const size = explicitImageSize(parsed, path);
  if (size.w !== undefined && size.h !== undefined && AD_SIZES.has(`${size.w}x${size.h}`)) return "ad-size";
  if ((size.w !== undefined && size.w < MIN_PHOTO_WIDTH) || (size.h !== undefined && size.h < MIN_PHOTO_HEIGHT)) {
    return "too-small";
  }
  if (size.w !== undefined && size.h !== undefined) {
    const ratio = size.w / size.h;
    if (ratio > MAX_ASPECT || ratio < 1 / MAX_ASPECT) return "banner-shape";
  }
  return null;
}

/**
 * 사진으로 쓸 수 없으면 그 까닭을, 쓸 수 있으면 null을 돌려준다.
 * 까닭은 로그·테스트에서 "왜 빠졌는지"를 가르는 데 쓴다.
 */
export function articleImageRejection(url: string): string | null {
  const raw = typeof url === "string" ? url.trim() : "";
  if (!raw) return "empty";
  const absolute = raw.startsWith("//") ? `https:${raw}` : raw;
  if (!/^https?:\/\//i.test(absolute)) return "scheme";

  let parsed: URL;
  try {
    parsed = new URL(absolute);
  } catch {
    return "unparsable";
  }

  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  if (!host || host === "localhost" || !host.includes(".")) return "host";

  if (STOCK_AGENCY_HOSTS.some((domain) => hostMatches(host, domain))) return "stock-agency";
  if (PLACEHOLDER_HOSTS.some((domain) => hostMatches(host, domain))) return "placeholder-host";
  if (NOISE_HOSTS.some((domain) => hostMatches(host, domain))) return "ad-or-tracker";

  const path = decodePath(parsed.pathname || "");
  const search = parsed.search || "";
  const target = `${host}${path}${search}`;

  if (/\.(?:svg|ico)$/i.test(path)) return "vector";
  if (NOT_IMAGE_EXT.test(path)) return "not-image";
  for (const re of TRACKING_PATTERNS) if (re.test(target)) return "tracking";
  for (const re of WATERMARK_PATTERNS) if (re.test(target)) return "watermark";
  if (/^\/wp-content\/themes\//i.test(path) || /^\/wp-includes\//i.test(path)) return "theme-asset";

  const segments = path.toLowerCase().split("/").filter(Boolean);
  for (const segment of segments) if (CHROME_SEGMENTS.has(segment)) return "site-chrome";

  const file = segments.length > 0 ? segments[segments.length - 1]! : "";
  if (!file) return sizeRejection(parsed, path);
  if (TRACKING_FILE.test(file)) return "tracking";
  for (const token of tokensOf(file)) if (CHROME_FILE_TOKENS.has(token)) return "site-chrome";

  return sizeRejection(parsed, path);
}

/** 기사 사진으로 쓸 만한 주소인가 */
export function isPlausibleArticleImageUrl(url: string): boolean {
  return articleImageRejection(url) === null;
}
