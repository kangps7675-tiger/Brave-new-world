/**
 * 연구기관 글 가운데 「나라의 조직·인물 동향」을 다룬 것만 남긴다.
 *
 * 제목만 본다. 인사(임명·교체·후임), 지휘부 개편, 권력 구도, 군·정보·외교 수뇌부를 말하는
 * 낱말이 있으면 남기고, 기술·경제·환경 같은 일반 분석은 버린다.
 */

const EN =
  /\b(appoint\w*|reshuffle\w*|shake-?up|purge[sd]?|succession|successor|replace[sd]?|dismiss\w*|sack(?:s|ed|ing)?|resign\w*|steps? down|ousted?|nominee|nominat\w+|new (?:army|navy|air force|defen[cs]e|foreign|interior|intelligence|security)? ?(?:chief|commander|minister|head|secretary|director)|chief of (?:the )?(?:general )?staff|general staff|high command|command structure|leadership|politburo|cabinet|power struggle|inner circle|civil-military|top brass|generals?|commanders?|security council|national security (?:adviser|advisor)|intelligence chiefs?|spy chiefs?|ministry of (?:defen[cs]e|foreign affairs|state security))\b/i;

const KO = /(인사|임명|교체|후임|개편|지도부|수뇌부|사령관|총참모장|총참모부|내각|숙청|권력 구도|세력 다툼|국가안보보좌관|정보기관장)/;

export function isLeadershipReport(title: string): boolean {
  return EN.test(title) || KO.test(title);
}
