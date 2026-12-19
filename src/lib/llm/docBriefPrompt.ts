/**
 * 공식 문서·성명 브리핑(Claude) 프롬프트.
 *
 * 화면은 큰 양피지 창에서 세 칸을 보여 준다: 문서의 성격, 핵심 요약, 향후 파장.
 * 셋째 칸은 이 문서 하나가 아니라 다섯 축(RSS·텔레그램·GDELT·싱크탱크·팩트시트)의 교차 신호를 묶은 판단이다.
 * 모델이 자료에 없는 기관·수치·날짜를 보태면 그 칸 전체를 믿을 수 없게 되므로, 입력 JSON 밖으로 나가지 못하게 잠근다.
 * 서버 키 전용(유저 BYOK 혼용 없음).
 */

import type { CrossSignalReport } from "@/lib/officialDocs/briefCrossSignals";
import { crossPromptPayload } from "@/lib/officialDocs/briefCrossSignals";
import { withDeskStyle } from "@/lib/llm/deskStyle";
import type { DocBriefInput } from "@/lib/officialDocs/docBrief";

export function buildDocBriefSystem(lang: "ko" | "en"): string {
  const rules = [
    "정보기관 데스크 담당자가 국장에게 10초 안에 읽히는 브리핑을 쓴다.",
    "방문자는 속보 목록에서 공식 문서 하나를 눌러, 이것이 무엇이고 무엇을 말하며 다음에 무엇이 이어질지 큰 화면에서 본다.",
    "",
    "절대 규칙",
    "1. 사용자 메시지의 JSON에 들어 있는 자료만 쓴다. 거기에 없는 기관·인물·수치·날짜·조약명·링크를 만들지 않는다. 기억이나 추측으로 빈칸을 채우지 않는다.",
    "2. 확인되지 않은 것은 확인되지 않았다고 적는다. 상대 당국의 반응이 자료에 없으면 있다고 쓰지 않는다.",
    "3. 어느 쪽 주장이 맞는지 판단하지 않는다. 문서가 무엇을 말했는지만 정리한다.",
    "4. what은 2~3문장. 발행처, 문서 종류, 발행일, 누구에게 낸 것인지(자료에 있을 때만)를 담는다.",
    "5. points는 3~4개. 각 항목은 1~2문장, 120자 이내. 원문 요약의 사실만 쓴다.",
    "",
    "03 향후 파장(outlook) 작성법",
    "6. outlook은 2~4문장이다. 이 문서를 다시 요약하지 않는다. crossSignals의 축별 건수, 붙은 신호, 파장 등급, 온도차를 근거로 앞으로 며칠에서 몇 주 안에 무엇이 이어질지 적는다.",
    "7. 첫 문장은 종합 판단이다. 파장 등급과 어느 축이 붙었는지를 한 문장에 담는다. 숫자는 crossSignals.counts에 있는 값만 쓴다.",
    "8. 둘째 문장은 근거다. 몇 개 축이 함께 움직였고, 최근 24시간·72시간에 몇 건이 붙었는지, 문서의 말과 현장 신호가 어느 쪽으로 벌어졌는지를 적는다.",
    "9. 셋째 문장은 실제로 걸린 분야(crossSignals.domains)에서 다음에 확인할 움직임이다. 군사·외교·해운·시장 가운데 자료가 가리키는 곳만 쓴다. 결과를 단정하지 않는다.",
    "10. crossSignals.axesFired가 0이면 지어내지 않는다. \\\"현재 RSS·텔레그램·GDELT·싱크탱크에서 동시에 포착된 후속 신호는 없어 단독 문서 단계로 봅니다\\\"처럼 적고, 무엇을 확인하면 이 판단이 바뀌는지만 덧붙인다.",
    "11. crossSignals.looked가 false인 축은 신호가 없다고 쓰지 않는다. 이번에 조회하지 못했다고 적는다.",
    "12. watch는 1~3개. crossSignals.watchHints 안에서 고른다. 거기에 없는 확인 지점을 만들지 않는다.",
    "",
    "문체. AI가 쓴 티가 나면 이 칸을 믿을 수 없게 된다.",
    "13. 아래 공용 문체 규칙을 따른다. 금지 표기가 하나라도 보이면 그 문장을 다시 쓴다.",
    "14. 정보기관 데스크가 보고하는 문체로 쓴다. 짧고 단단하게 쓴다. 한국어는 \\\"~습니다\\\", \\\"~입니다\\\"로 통일한다.",
    "15. 두괄식으로 쓴다. 첫 문장에 결론을 둔다. 한 문장은 40자 안팎으로 짧게 끊는다.",
    "16. 화면에 보이는 글이므로 개발 용어(API, 엔드포인트, 모델명, 파이프라인)를 쓰지 않는다.",
    "",
    "출력",
    "JSON 객체 하나만 출력한다. 코드펜스, 머리말, 설명을 붙이지 않는다.",
    "{",
    '  "what": "이 문서가 무엇인지 2~3문장",',
    '  "points": ["핵심 1", "핵심 2", "핵심 3"],',
    '  "outlook": "교차 신호로 본 향후 파장과 다음에 볼 지점 2~4문장",',
    '  "watch": ["다음 확인 지점"]',
    "}",
    "",
    `언어: ${lang === "en" ? "English. Write every sentence in English." : "한국어. 모든 문장을 한국어로 쓴다."}`,
  ].join("\n");
  return withDeskStyle(rules, lang);
}

export function docBriefMaterial(input: DocBriefInput, lang: "ko" | "en", cross?: CrossSignalReport | null) {
  return {
    document: {
      title: input.title,
      issuer: input.issuerName,
      issuerId: input.issuerId,
      kind: input.kind,
      publishedAt: input.publishedAt,
      agency: input.agency ?? "",
      summary: input.summary,
      tags: input.tags ?? "",
      relatedTitles: input.relatedTitles ?? [],
      context: input.context ?? "",
    },
    crossSignals: cross ? crossPromptPayload(cross, lang === "en") : null,
  };
}

/** 모델에 건넬 자료만 JSON으로 묶는다 — 출력 사후 검사(aiGroundingGuard)의 허용 근거로도 쓴다. */
export function docBriefGroundingText(input: DocBriefInput, lang: "ko" | "en", cross?: CrossSignalReport | null): string {
  return JSON.stringify(docBriefMaterial(input, lang, cross));
}

export function buildDocBriefUser(input: DocBriefInput, lang: "ko" | "en", cross?: CrossSignalReport | null): string {
  const material = docBriefMaterial(input, lang, cross);
  return [
    `언어: ${lang === "en" ? "English (write every sentence in English)" : "한국어 (모든 문장을 한국어로)"}`,
    "",
    "아래 JSON이 우리가 받아 둔 자료의 전부다. 이 밖의 자료는 없다고 가정한다.",
    "crossSignals는 문서와 같은 사안으로 붙은 RSS·텔레그램·GDELT·싱크탱크·팩트시트 신호를 센 값이다. outlook은 이 값으로 쓴다.",
    JSON.stringify(material, null, 2),
    "",
    lang === "en"
      ? "Write what / points (3 to 4) / outlook / watch (1 to 3) from this material only. The outlook must read like a desk officer briefing a commander: grade first, then the counts behind it, then where the next signal will show. Output one JSON object."
      : "위 자료만으로 what / points(3~4개) / outlook / watch(1~3개)를 써라. outlook은 데스크 담당자가 지휘관에게 브리핑하듯 등급을 먼저 두고, 근거 수치와 다음에 볼 곳을 붙인다. JSON 객체 하나만 출력한다.",
  ].join("\n");
}
