/**
 * 보도 매체 이름을 독자가 읽는 이름으로 적는다.
 *
 * 피드 목록(`feedCatalog.ts`)의 `name`은 관리용 줄임말이다("NYT", "JPost", "Reuters · Iran").
 * 구글 뉴스로 들어온 기사는 실제 매체 이름(publisher)이 따로 오지만, 매체 피드에서 바로 받은 기사는
 * 이 줄임말이 그대로 메일 본문과 주석에 찍혔다. 한국어 판은 국내 언론이 쓰는 표기를, 영어 판은 매체의 정식 이름을 쓴다.
 * 모르는 이름은 피드 주제 꼬리(" · Iran")만 떼고 그대로 둔다.
 */

type Name = { ko: string; en: string };

const OUTLETS: Record<string, Name> = {
  nyt: { ko: "뉴욕타임스", en: "The New York Times" },
  "new york times": { ko: "뉴욕타임스", en: "The New York Times" },
  "the new york times": { ko: "뉴욕타임스", en: "The New York Times" },
  wsj: { ko: "월스트리트저널", en: "The Wall Street Journal" },
  "wall street journal": { ko: "월스트리트저널", en: "The Wall Street Journal" },
  "the wall street journal": { ko: "월스트리트저널", en: "The Wall Street Journal" },
  jpost: { ko: "예루살렘포스트", en: "The Jerusalem Post" },
  "jerusalem post": { ko: "예루살렘포스트", en: "The Jerusalem Post" },
  "the jerusalem post": { ko: "예루살렘포스트", en: "The Jerusalem Post" },
  reuters: { ko: "로이터", en: "Reuters" },
  "reuters business": { ko: "로이터", en: "Reuters" },
  tass: { ko: "타스 통신", en: "TASS" },
  ap: { ko: "AP 통신", en: "The Associated Press" },
  "associated press": { ko: "AP 통신", en: "The Associated Press" },
  "the associated press": { ko: "AP 통신", en: "The Associated Press" },
  afp: { ko: "AFP 통신", en: "AFP" },
  "al jazeera": { ko: "알자지라", en: "Al Jazeera" },
  "al jazeera english": { ko: "알자지라", en: "Al Jazeera" },
  bbc: { ko: "BBC", en: "BBC" },
  "bbc news": { ko: "BBC", en: "BBC News" },
  ft: { ko: "파이낸셜타임스", en: "Financial Times" },
  "financial times": { ko: "파이낸셜타임스", en: "Financial Times" },
  "the washington post": { ko: "워싱턴포스트", en: "The Washington Post" },
  "washington post": { ko: "워싱턴포스트", en: "The Washington Post" },
  "times of israel": { ko: "타임스오브이스라엘", en: "The Times of Israel" },
  "the times of israel": { ko: "타임스오브이스라엘", en: "The Times of Israel" },
  "moscow times": { ko: "모스크바타임스", en: "The Moscow Times" },
  "the moscow times": { ko: "모스크바타임스", en: "The Moscow Times" },
  "kyiv independent": { ko: "키이우 인디펜던트", en: "The Kyiv Independent" },
  "the kyiv independent": { ko: "키이우 인디펜던트", en: "The Kyiv Independent" },
  "kyiv post": { ko: "키이우 포스트", en: "Kyiv Post" },
  yonhap: { ko: "연합뉴스", en: "Yonhap News Agency" },
  "연합뉴스 북한": { ko: "연합뉴스", en: "Yonhap News Agency" },
  kcna: { ko: "조선중앙통신", en: "KCNA (North Korean state news agency)" },
  isw: { ko: "전쟁연구소(ISW)", en: "Institute for the Study of War" },
  iiss: { ko: "국제전략문제연구소(IISS)", en: "IISS" },
  rt: { ko: "RT(러시아 국영 방송)", en: "RT (Russian state broadcaster)" },
  presstv: { ko: "프레스TV(이란 국영 방송)", en: "Press TV (Iranian state broadcaster)" },
  "press tv": { ko: "프레스TV(이란 국영 방송)", en: "Press TV (Iranian state broadcaster)" },
  nv: { ko: "NV(우크라이나)", en: "NV (Ukraine)" },
};

/** "Reuters · Iran", "Yonhap · NK Missile"처럼 피드 주제를 붙인 이름에서 매체 이름만 남긴다 */
function stripFeedTopic(raw: string): string {
  const head = raw.split(/\s+·\s+/)[0]?.trim() ?? "";
  return head || raw.trim();
}

export function outletName(raw: string | null | undefined, lang: "ko" | "en"): string {
  const value = (raw ?? "").trim();
  if (!value) return "";
  const exact = OUTLETS[value.toLowerCase()];
  if (exact) return lang === "ko" ? exact.ko : exact.en;
  const head = stripFeedTopic(value);
  // 구글 뉴스 묶음 피드 이름은 매체가 아니다 — 매체를 모르면 그대로 둔다(지어내지 않는다)
  if (/^google(\s+news)?$/i.test(head)) return value;
  const hit = OUTLETS[head.toLowerCase()];
  if (hit) return lang === "ko" ? hit.ko : hit.en;
  return head;
}
