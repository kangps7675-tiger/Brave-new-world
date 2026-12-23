/**
 * 북한 매체(조선중앙통신 등) 표시 원칙 — 필성 님 결정(2026-12-23, 조선중앙통신 법 검토: 「이거 하자 ㄱㄱ」).
 *
 * 국내에서 접속이 막힌 북한 사이트의 글은 정보통신망법 44조의7(불법정보 유통 금지) 차단 위험이 있어
 * 본문·사진 전체를 우리 서버에 저장하거나 다시 게시하지 않는다. 화면에는
 *  1) 제목 번역, 2) 「북한 측 주장」으로 거리를 둔 한 줄, 3) 「국내 접속 차단」 표시, 4) 원문 링크만 싣는다.
 * 요지는 AI 없이 만든다(AI 크레딧은 쓰지 않기로 함) — 선전 문구를 옮기지 않도록 고정 문장으로 둔다.
 */

/** 국내에서 접속이 차단된 북한 관영·연계 매체 호스트 */
export const KR_BLOCKED_DPRK_HOSTS: readonly string[] = [
  "kcna.kp",
  "rodong.rep.kp",
  "naenara.com.kp",
  "vok.rep.kp",
  "pyongyangtimes.com.kp",
  "kcna.co.jp",
  "uriminzokkiri.com",
  "dprktoday.com",
  "korean-central-news-agency.com",
];

function hostOf(url: string | null | undefined): string {
  try {
    return new URL(String(url ?? "")).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** 이 주소가 국내 접속 차단 북한 매체인가 */
export function isKrBlockedDprkUrl(url: string | null | undefined): boolean {
  const host = hostOf(url);
  if (!host) return false;
  return KR_BLOCKED_DPRK_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

/** 본문 대신 싣는 한 줄 — 북한 측 주장임을 밝히고 내용은 옮기지 않는다 */
export const DPRK_GIST_KO = "북한 관영 매체의 보도로, 북한 측 주장이다. 내용은 독립적으로 확인되지 않았다.";
export const DPRK_GIST_EN = "Reported by North Korean state media; this is Pyongyang's claim and has not been independently verified.";

/** 화면 표시 문구 */
export const KR_BLOCKED_LABEL_KO = "국내 접속 차단";
export const KR_BLOCKED_LABEL_EN = "Blocked in South Korea";

type MediaLike = {
  link?: string;
  url?: string;
  summary?: string | null;
  bodyKo?: string | null;
  imageUrl?: string | null;
  imageCaption?: string | null;
};

/**
 * 북한 매체 글이면 본문·사진을 덜어 내고 차단 표시를 붙인다. 아니면 그대로 돌려준다.
 * 제목과 번역 제목, 원문 링크는 둔다.
 */
export function applyDprkMediaPolicy<T extends MediaLike>(item: T): T & { krBlocked?: boolean } {
  const url = item.link ?? item.url;
  if (!isKrBlockedDprkUrl(url)) return item;
  const { imageUrl: _image, imageCaption: _caption, ...rest } = item;
  void _image;
  void _caption;
  return {
    ...(rest as T),
    summary: DPRK_GIST_EN,
    ...("bodyKo" in item || "summary" in item ? { bodyKo: DPRK_GIST_KO } : {}),
    krBlocked: true,
  };
}
