/**
 * 공식 공개(Public Domain) 영상 메타 — **미 국방부 DVIDS 공식 영상만** 허용한다.
 *
 * - 스크래핑 없음. 서버가 긁어오거나 추측한 주소는 하나도 넣지 않는다.
 * - `officialVideo` 스키마로 들어온 값은 `parseOfficialVideo`가 전부 다시 검사한다:
 *   라이선스 `public-domain` · DVIDS 원문 주소(`dvidshub.net/video/{id}/…`) ·
 *   DVIDS 공식 CDN MP4(`d34w7g4gy10iej.cloudfront.net/video/…mp4`) · VIRIN · 날짜.
 * - 허용 목록에 없는 호스트·http·자격증명 포함 주소·경로 이탈(`..`)은 모두 버린다.
 * - 공개 문안이 위치를 밝히지 않았으면(`locationReleased: false`) 좌표를 함께 싣지 않고
 *   화면에는 「위치 미공개」를 단다. 좌표를 지어 넣지 않는다.
 */

export type OfficialVideoLicense = "public-domain";

export type OfficialVideo = {
  /** 허용된 공급처 — 지금은 DVIDS 하나 */
  provider: "dvids";
  /** DVIDS 영상 번호 (dvidshub.net/video/{id}/…) */
  dvidsId: string;
  /** VIRIN — DVIDS 시각정보 기록 번호 (예: 270101-D-D0477-1002) */
  virin: string;
  title: string;
  titleKo?: string;
  /** 공식 페이지 https://www.dvidshub.net/video/{id}/{slug} */
  sourceUrl: string;
  /** DVIDS 공식 CDN MP4 */
  videoUrl: string;
  posterUrl?: string;
  /** 촬영·공개일 YYYY-MM-DD */
  date: string;
  /** 배포 기관 (예: U.S. Central Command) */
  credit: string;
  license: OfficialVideoLicense;
  /** 길이(초). 확인된 것만 */
  durationSec?: number;
  /** 공개 문안이 정확한 위치를 밝혔는가 */
  locationReleased: boolean;
  /** 공개 문안의 위치 표기 (예: "(UNDISCLOSED LOCATION)") */
  locationLabel?: string;
  /** 위치가 공개된 영상에만 — 원문에 적힌 좌표 */
  lat?: number | null;
  lng?: number | null;
  /** 원문 요약 (DVIDS 설명 그대로) */
  description?: string;
};

/** DVIDS 원문 페이지 호스트 */
export const OFFICIAL_VIDEO_PAGE_HOSTS = ["www.dvidshub.net", "dvidshub.net"] as const;
/** DVIDS 공식 다운로드 CDN — MP4 는 이 호스트에서만 받는다 */
export const OFFICIAL_VIDEO_MEDIA_HOSTS = ["d34w7g4gy10iej.cloudfront.net"] as const;
/** DVIDS 공식 썸네일 CDN — 포스터 이미지만 이 호스트에서 받는다 */
export const OFFICIAL_VIDEO_THUMB_HOSTS = ["d1ldvf68ux039x.cloudfront.net"] as const;

const MAX_URL_LEN = 512;
const PAGE_PATH_RE = /^\/video\/(\d{1,9})(?:\/[A-Za-z0-9][A-Za-z0-9._-]{0,120})?\/?$/;
const MEDIA_PATH_RE = /^\/video\/\d{4}\/[A-Za-z0-9_]+\/[A-Za-z0-9_]+\.mp4$/;
const THUMB_PATH_RE =
  /^\/thumbs\/frames\/video\/\d{4}\/\d{1,9}\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp)$/;
const VIRIN_RE = /^\d{6}-[A-Z0-9]-[A-Z0-9]{1,8}-\d{3,4}$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 화면 공통 라벨 */
export const OFFICIAL_VIDEO_BADGE = { ko: "공식 영상", en: "Official video" } as const;
export const OFFICIAL_VIDEO_PUBLIC_DOMAIN_LABEL = "PUBLIC DOMAIN · 공식 공개" as const;
export const OFFICIAL_VIDEO_LOCATION_WITHHELD = { ko: "위치 미공개", en: "Location undisclosed" } as const;
export const OFFICIAL_VIDEO_RELATED_NOTE = {
  ko: "미 국방부 DVIDS 공식 공개 영상 · 이 사건의 현장 영상을 확인한 것은 아닙니다",
  en: "Official U.S. DoD DVIDS public-domain video · not verified as footage of this event",
} as const;

function hasUnsafeChars(raw: string): boolean {
  if (raw.length === 0 || raw.length > MAX_URL_LEN) return true;
  // 공백·제어문자·역슬래시·백틱 금지
  // eslint-disable-next-line no-control-regex
  return /[\s\u0000-\u001f\u007f\\`"<>]/.test(raw);
}

function parseHttpsUrl(raw: unknown): URL | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (hasUnsafeChars(trimmed)) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "") return null;
  if (url.port !== "") return null;
  // 쿼리·해시가 붙은 주소는 받지 않는다 — DVIDS 원문·CDN 주소에는 없다
  if (url.search !== "" || url.hash !== "") return null;
  return url;
}

/** DVIDS 원문 페이지 주소인가. 맞으면 정규화 주소, 아니면 null */
export function sanitizeOfficialVideoPageUrl(raw: unknown): string | null {
  const url = parseHttpsUrl(raw);
  if (!url) return null;
  if (!(OFFICIAL_VIDEO_PAGE_HOSTS as readonly string[]).includes(url.hostname)) return null;
  if (!PAGE_PATH_RE.test(url.pathname)) return null;
  return `https://${url.hostname}${url.pathname.replace(/\/$/, "")}`;
}

/** DVIDS 공식 CDN 의 MP4 주소인가. 맞으면 정규화 주소, 아니면 null */
export function sanitizeOfficialVideoMediaUrl(raw: unknown): string | null {
  const url = parseHttpsUrl(raw);
  if (!url) return null;
  if (!(OFFICIAL_VIDEO_MEDIA_HOSTS as readonly string[]).includes(url.hostname)) return null;
  if (url.pathname.includes("..") || url.pathname.includes("%2e")) return null;
  if (!MEDIA_PATH_RE.test(url.pathname)) return null;
  return `https://${url.hostname}${url.pathname}`;
}

/** DVIDS 공식 썸네일 주소인가. 맞으면 정규화 주소, 아니면 null */
export function sanitizeOfficialVideoPosterUrl(raw: unknown): string | null {
  const url = parseHttpsUrl(raw);
  if (!url) return null;
  if (!(OFFICIAL_VIDEO_THUMB_HOSTS as readonly string[]).includes(url.hostname)) return null;
  if (url.pathname.includes("..") || url.pathname.includes("%2e")) return null;
  if (!THUMB_PATH_RE.test(url.pathname)) return null;
  return `https://${url.hostname}${url.pathname}`;
}

/** DVIDS 원문 주소에서 영상 번호를 읽는다. 없으면 null */
export function dvidsIdFromPageUrl(raw: unknown): string | null {
  const url = parseHttpsUrl(raw);
  if (!url) return null;
  if (!(OFFICIAL_VIDEO_PAGE_HOSTS as readonly string[]).includes(url.hostname)) return null;
  const m = url.pathname.match(PAGE_PATH_RE);
  return m ? m[1]! : null;
}

export function isValidVirin(raw: unknown): raw is string {
  return typeof raw === "string" && VIRIN_RE.test(raw);
}

export function isValidIsoDate(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const m = raw.match(DATE_RE);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  return back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d;
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const s = value.replace(/\s+/g, " ").trim();
  if (!s || s.length > max) return null;
  return s;
}

/**
 * 들어온 값을 공식 영상 메타로 검사한다. 하나라도 어긋나면 null —
 * 화면은 영상 칸을 아예 그리지 않는다(빈 상자·가짜 클립 없음).
 */
export function parseOfficialVideo(raw: unknown): OfficialVideo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.provider !== "dvids") return null;
  if (r.license !== "public-domain") return null;

  const dvidsId = typeof r.dvidsId === "string" && /^\d{1,9}$/.test(r.dvidsId) ? r.dvidsId : null;
  if (!dvidsId) return null;

  const sourceUrl = sanitizeOfficialVideoPageUrl(r.sourceUrl);
  const videoUrl = sanitizeOfficialVideoMediaUrl(r.videoUrl);
  if (!sourceUrl || !videoUrl) return null;
  // 원문 주소의 영상 번호와 메타의 번호가 같아야 한다
  if (dvidsIdFromPageUrl(sourceUrl) !== dvidsId) return null;

  if (!isValidVirin(r.virin)) return null;
  if (!isValidIsoDate(r.date)) return null;

  const title = cleanText(r.title, 240);
  const credit = cleanText(r.credit, 120);
  if (!title || !credit) return null;

  const titleKo = r.titleKo == null ? undefined : cleanText(r.titleKo, 240) ?? undefined;
  const description = r.description == null ? undefined : cleanText(r.description, 600) ?? undefined;
  const locationLabel = r.locationLabel == null ? undefined : cleanText(r.locationLabel, 120) ?? undefined;

  const posterUrl = r.posterUrl == null ? undefined : sanitizeOfficialVideoPosterUrl(r.posterUrl);
  if (r.posterUrl != null && !posterUrl) return null;

  let durationSec: number | undefined;
  if (r.durationSec != null) {
    if (typeof r.durationSec !== "number" || !Number.isFinite(r.durationSec) || r.durationSec <= 0 || r.durationSec > 24 * 3600) {
      return null;
    }
    durationSec = Math.round(r.durationSec);
  }

  const locationReleased = r.locationReleased === true;
  let lat: number | null | undefined;
  let lng: number | null | undefined;
  if (!locationReleased) {
    // 위치 미공개 영상에는 좌표를 싣지 않는다 — 확인되지 않은 핀을 그리지 않는다
    if (r.lat != null || r.lng != null) return null;
  } else if (r.lat != null || r.lng != null) {
    if (
      typeof r.lat !== "number" ||
      typeof r.lng !== "number" ||
      !Number.isFinite(r.lat) ||
      !Number.isFinite(r.lng) ||
      Math.abs(r.lat) > 90 ||
      Math.abs(r.lng) > 180
    ) {
      return null;
    }
    lat = r.lat;
    lng = r.lng;
  }

  return {
    provider: "dvids",
    dvidsId,
    virin: r.virin,
    title,
    ...(titleKo ? { titleKo } : {}),
    sourceUrl,
    videoUrl,
    ...(posterUrl ? { posterUrl } : {}),
    date: r.date,
    credit,
    license: "public-domain",
    ...(durationSec ? { durationSec } : {}),
    locationReleased,
    ...(locationLabel ? { locationLabel } : {}),
    ...(lat != null ? { lat, lng } : {}),
    ...(description ? { description } : {}),
  };
}

/** 배열에서 검사를 통과한 공식 영상만 남긴다 */
export function parseOfficialVideoList(raw: unknown): OfficialVideo[] {
  if (!Array.isArray(raw)) return [];
  const out: OfficialVideo[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const ok = parseOfficialVideo(item);
    if (!ok || seen.has(ok.dvidsId)) continue;
    seen.add(ok.dvidsId);
    out.push(ok);
  }
  return out;
}

/** `YYYY-MM-DD` → `YYYY.MM.DD` (화면 표기) */
export function officialVideoDateLabel(date: string): string {
  return isValidIsoDate(date) ? date.replace(/-/g, ".") : "";
}

/** `00:28` 꼴 길이 표기. 없으면 빈 문자열 */
export function officialVideoDurationLabel(durationSec: number | undefined): string {
  if (typeof durationSec !== "number" || !Number.isFinite(durationSec) || durationSec <= 0) return "";
  const s = Math.round(durationSec);
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec < 10 ? `0${sec}` : sec}`;
}
