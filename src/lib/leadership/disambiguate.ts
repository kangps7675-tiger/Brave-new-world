/**
 * 한국 정치인과 중국 정부 인사를 이름으로 구별한다.
 *
 * 중국 인사의 한글 표기는 한국 사람 이름·보통 낱말과 겹친다.
 *  - 장성민(張升民, 중앙군사위 부주석)은 한국 정치인 장성민과 같은 글자다.
 *  - 왕이(王毅, 외교부장)는 「왕이 말했다」의 왕+이와 같은 글자다.
 * 영어 표기(Zhang Shengmin, Wang Yi)는 겹치지 않으므로 그대로 둔다.
 *
 * 규칙: 겹치는 한글 표기는 제목에 중국 문맥이 있고 한국 정치 문맥이 없을 때만 그 인물의 이름으로 읽는다.
 * 놓치는 쪽이 낫고 엉뚱한 사람에게 붙는 쪽은 안 된다(정밀도 우선).
 *
 * 같은 이름의 연예인·운동선수와도 구별한다. 두 가지를 쓴다.
 *  1. 제목에 연예·스포츠 낱말이 있으면 어느 인물의 이름으로도 읽지 않는다.
 *  2. 한국 인사의 짧은 한글 이름(2~4글자)은 제목에 직책·기관·정부 낱말이 함께 있을 때만 읽는다.
 *     한국 이름은 흔해서 「조현」만 적힌 제목이 배우·가수 조현인지 외교부 장관 조현인지 알 수 없다.
 *     국가원수(0줄)는 이름이 널리 알려져 이 조건을 두지 않는다.
 *     외국 인사의 한글 표기(루비오·푸틴·네타냐후)는 그 자체로 그 사람을 가리키므로 직책을 요구하지 않는다.
 *     여기에 조건을 걸면 「루비오, 브뤼셀에서 회동」 같은 정상 속보까지 사라진다.
 */
import { LEADERS } from "@/data/leadership";
import type { Leader } from "./types";

const CN_CONTEXT = /(중국|중공|중화|베이징|북경|시진핑|공산당|국무원|외교부장|중앙군사|군사위원회|기율검사|\bchina\b|\bchinese\b|\bbeijing\b|\bprc\b|\bccp\b|中国|中國)/i;
const KR_POLITICS = /(국민의힘|국민의 힘|더불어민주당|민주당|국회의원|전 의원|전 국회|대통령실|청와대|여당|야당|국회|\bkorean? (lawmaker|politician)\b)/i;

/** 같은 이름의 연예인·운동선수 기사에 흔한 낱말. 걸리면 그 제목은 인물 동향이 아니다 */
const NAMESAKE_NOISE =
  /(연예|배우|가수|아이돌|걸그룹|보이그룹|예능|드라마|영화배우|콘서트|앨범|뮤지컬|개그맨|개그우먼|트로트|웹툰|유튜버|인플루언서|방송인|축구선수|야구선수|농구선수|배구선수|프로야구|프로축구|\b(actor|actress|singer|rapper|k-?pop|celebrity|footballer|nba|nfl|mlb|oscars?|grammys?|album|concert|box office|reality tv|influencer|streamer)\b)/i;

/** 직책·기관·정부 낱말. 한글 이름이 정치·외교 인물을 가리킨다는 단서가 된다 */
const OFFICIAL_CONTEXT =
  /(대통령|부통령|총리|부총리|장관|차관|국무|위원장|의장|대변인|실장|수석|처장|청장|원장|사령관|총장|대사|특사|주석|서기|외교|국방|통일|안보|정부|내각|국정원|국가정보|외무|방위|\b(president|prime minister|minister|secretary|chairman|ambassador|spokes(man|woman|person)|premier|governor|envoy)\b)/i;

const BY_ID: ReadonlyMap<string, Leader> = new Map(LEADERS.map((leader) => [leader.id, leader]));

const AMBIGUOUS: Readonly<Record<string, readonly string[]>> = {
  zhangshengmin: ["장성민"],
  wangyi: ["왕이"],
};

export function isAmbiguousAlias(leaderId: string, alias: string): boolean {
  return AMBIGUOUS[leaderId]?.includes(alias.normalize("NFKC").toLowerCase()) ?? false;
}

/** 이 이름 표기를 이 제목에서 이 인물의 이름으로 읽어도 되는가. haystack은 정규화된(소문자) 제목 */
export function aliasAllowed(leaderId: string, alias: string, haystack: string): boolean {
  if (isAmbiguousAlias(leaderId, alias)) return CN_CONTEXT.test(haystack) && !KR_POLITICS.test(haystack);
  if (NAMESAKE_NOISE.test(haystack)) return false;
  const leader = BY_ID.get(leaderId);
  if (!leader || leader.tier === 0) return true;
  // 한국 이름만 흔한 한국 이름(연예인·일반인)과 겹친다. 외국 인사의 한글 표기는 그 자체로 식별된다
  if (leader.country !== "kr") return true;
  if (!isShortHangulName(alias)) return true;
  return hasOfficialContext(haystack, leader);
}

/** 한글로만 적힌 2~4글자 이름 */
function isShortHangulName(alias: string): boolean {
  const compact = alias.normalize("NFKC").replace(/\s+/g, "");
  return /^[가-힣]{2,4}$/.test(compact);
}

/** 제목에 직책·기관·정부 낱말(또는 이 인물의 직책 표기)이 있는가. haystack은 정규화된(소문자) 제목 */
export function hasOfficialContext(haystack: string, leader: Leader): boolean {
  if (OFFICIAL_CONTEXT.test(haystack)) return true;
  const own = [leader.titleKo, leader.titleEn, ...(leader.postKeywords ?? [])];
  return own.some((term) => {
    const needle = term.normalize("NFKC").toLowerCase().trim();
    return needle.length >= 2 && haystack.includes(needle);
  });
}
