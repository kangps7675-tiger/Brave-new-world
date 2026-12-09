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
 */
const CN_CONTEXT = /(중국|중공|중화|베이징|북경|시진핑|공산당|국무원|외교부장|중앙군사|군사위원회|기율검사|\bchina\b|\bchinese\b|\bbeijing\b|\bprc\b|\bccp\b|中国|中國)/i;
const KR_POLITICS = /(국민의힘|국민의 힘|더불어민주당|민주당|국회의원|전 의원|전 국회|대통령실|청와대|여당|야당|국회|\bkorean? (lawmaker|politician)\b)/i;

const AMBIGUOUS: Readonly<Record<string, readonly string[]>> = {
  zhangshengmin: ["장성민"],
  wangyi: ["왕이"],
};

export function isAmbiguousAlias(leaderId: string, alias: string): boolean {
  return AMBIGUOUS[leaderId]?.includes(alias.normalize("NFKC").toLowerCase()) ?? false;
}

/** 이 이름 표기를 이 제목에서 이 인물의 이름으로 읽어도 되는가. haystack은 정규화된(소문자) 제목 */
export function aliasAllowed(leaderId: string, alias: string, haystack: string): boolean {
  if (!isAmbiguousAlias(leaderId, alias)) return true;
  return CN_CONTEXT.test(haystack) && !KR_POLITICS.test(haystack);
}
