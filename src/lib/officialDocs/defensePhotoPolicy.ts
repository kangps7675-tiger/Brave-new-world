/**
 * 나라별 국방부·군 공식 사진을 우리 화면(전보·A4·자료 묶음)에 띄워도 되는지.
 *
 * 필성 님 결정(2026-12-27 「적용」): 상업 이용이 허용된 6곳만 사진을 띄우고, 나머지 나라 국방부·군 사진은 뺀다.
 * 근거는 각 기관 이용 약관을 직접 읽은 조사(2026-12-23)다.
 *
 * 띄우는 곳: 미국(.mil·defense.gov·war.gov·DVIDS, 정부 촬영분), 일본 방위성(PDL1.0), 대만 국방부(OGDL-Taiwan-1.0),
 * 한국 국방부·합참(공공누리 1유형), 노르웨이 정부(regjeringen.no, 광고 금지·크레딧), 러시아 국방부 mil.ru(CC BY 4.0, 크레딧 「Mil.ru」).
 *
 * 빼는 곳: 독일(상업 사전 승인), 네덜란드(CC NC), 호주(라이선스 필요), 나토(판매·광고 불가), 이스라엘 IDF(상업 금지),
 * 우크라이나 국방부·ArmyInform(라이선스 문구 모순), 영국 국방부(식별 인물 제외), 중국 국방부·81.cn(서면 허가),
 * 프랑스(사진 권리 보호), 스페인(이미지 보호 명시), 폴란드(CC BY-NC-ND), 체코(CC BY-NC-SA), 라트비아·에스토니아
 * (All rights reserved), 리투아니아·루마니아·스웨덴(조건 불명), 러시아 국방부 텔레그램·즈베즈다(mil.ru와 같은 조건인지 미확인),
 * 예멘 26 September(약관 없음), 북한(별도 정책 `dprkMedia.ts`).
 *
 * 국영 통신사(TASS·RIA·CGTN 등)가 실은 사진은 국방부 사진이 아니라 통신사 사진이라 이 규칙 밖이다.
 */

/** 사진을 띄워도 되는 국방·군 발행처(호스트 끝부분) */
const ALLOWED_DEFENSE_HOST_RE =
  /(?:^|\.)(?:[a-z0-9-]+\.mil|defense\.gov|war\.gov|dvidshub\.net|dvidshub\.com|mod\.go\.jp|mnd\.gov\.tw|gpwb\.gov\.tw|mnd\.go\.kr|jcs\.mil\.kr|regjeringen\.no|mil\.ru)$/i;

/** 사진을 빼는 국방·군 발행처(호스트 끝부분) */
const BLOCKED_DEFENSE_HOST_RE =
  /(?:^|\.)(?:bmvg\.de|bundeswehr\.de|defensie\.nl|defence\.gov\.au|nato\.int|idf\.il|mod\.gov\.il|mod\.gov\.ua|mil\.gov\.ua|armyinform\.com\.ua|mod\.gov\.cn|81\.cn|defense\.gouv\.fr|defensa\.gob\.es|army\.cz|mocr\.army\.cz|kam\.lt|mod\.gov\.lv|kaitseministeerium\.ee|mil\.ee|mapn\.ro|forsvarsmakten\.se|tvzvezda\.ru|26sepnews\.net|kcna\.kp|kcna\.co\.jp)$/i;

/** 여러 부처가 같은 도메인을 쓰는 곳은 국방부 경로만 뺀다 */
const BLOCKED_DEFENSE_PATHS: ReadonlyArray<{ host: RegExp; path: RegExp }> = [
  { host: /(?:^|\.)gov\.pl$/i, path: /^\/web\/(?:obrona-narodowa|mon|sgwp|dgrsz)/i },
  { host: /(?:^|\.)gov\.uk$/i, path: /ministry-of-defence|\/defence-|\/mod-/i },
  // 러시아 국방부 공식 텔레그램 — 약관이 없고 mil.ru와 같은 조건인지 확인하지 못했다
  { host: /^t\.me$/i, path: /^\/(?:s\/)?mod_russia(?:\/|$)/i },
];

function parse(raw: string | null | undefined): URL | null {
  if (!raw) return null;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

function blockedUrl(u: URL): boolean {
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (ALLOWED_DEFENSE_HOST_RE.test(host)) return false;
  if (BLOCKED_DEFENSE_HOST_RE.test(host)) return true;
  return BLOCKED_DEFENSE_PATHS.some((p) => p.host.test(host) && p.path.test(u.pathname));
}

/**
 * 이 문서(또는 사진 주소)의 사진을 빼야 하는가.
 * 문서 주소가 빼는 발행처이거나, 사진 파일 자체가 빼는 발행처 서버에 있으면 뺀다.
 */
export function isDefensePhotoBlocked(docUrl: string | null | undefined, mediaUrl?: string | null): boolean {
  const doc = parse(docUrl);
  if (doc && blockedUrl(doc)) return true;
  const media = parse(mediaUrl);
  if (media && blockedUrl(media)) return true;
  return false;
}

/** 허용 6곳(미·일·대만·한국·노르웨이·러시아 mil.ru)의 국방·군 주소인가 — 화면에 크레딧을 붙일 때 쓴다 */
export function isAllowedDefensePhotoSource(url: string | null | undefined): boolean {
  const u = parse(url);
  if (!u) return false;
  return ALLOWED_DEFENSE_HOST_RE.test(u.hostname.toLowerCase().replace(/^www\./, ""));
}
