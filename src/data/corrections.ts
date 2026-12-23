/**
 * 정정 기록 — 화면에 낸 판정이나 표시가 틀렸다는 걸 안 날, 무엇이 왜 틀렸는지, 어떻게 고쳤는지 적는다.
 *
 * 규칙
 *  - 지우지 않는다. 고친 뒤에도 남기고 상태만 바꾼다.
 *  - 판정(확인·유력·자료 없음)과 속보 분류, 숫자·출처 표시가 틀린 경우만 올린다. 문구 오탈자나 화면 깨짐은 여기 아니다.
 *  - 내부 PR 번호나 코드 이름은 쓰지 않는다. 읽는 사람이 무엇이 틀렸는지 알 수 있게 쓴다.
 *  - 항목은 최신순으로 위에 둔다. id는 날짜와 짧은 말로 정하고 바꾸지 않는다(공유 주소에 쓴다).
 */

export type CorrectionStatus = "fixing" | "fixed";

export type CorrectionEntry = {
  id: string;
  /** 틀린 것을 알게 된 날(한국 시간, YYYY-MM-DD) */
  foundOn: string;
  /** 고친 날. 아직이면 null */
  fixedOn: string | null;
  status: CorrectionStatus;
  title: { ko: string; en: string };
  /** 무엇이 화면에 나갔나 */
  whatShown: { ko: string; en: string };
  /** 왜 틀렸나 */
  why: { ko: string; en: string };
  /** 무엇을 했나, 무엇이 아직 그대로인가 */
  action: { ko: string; en: string };
};

export const CORRECTIONS: readonly CorrectionEntry[] = [
  {
    id: "2026-12-15-lead-case-off-topic",
    foundOn: "2026-12-15",
    fixedOn: null,
    status: "fixing",
    title: {
      ko: "오늘의 대표 사건에 지정학과 무관한 기사가 올라 있었다",
      en: "The lead case on the landing page was not a geopolitical story",
    },
    whatShown: {
      ko: "랜딩의 오늘의 대표 사건 자리에 모스크바 영화학교 강사 사임 기사(출처 Meduza, 독립 매체 1곳)가 「유력」으로 떠 있었습니다. 해커가 학교 누리집에 괴롭힘 폭로를 올린 일이라 군사나 외교와 관계가 없습니다.",
      en: "The lead-case slot on the landing page showed a story about a Moscow film school instructor resigning (Meduza, one independent outlet) labelled Likely. A hacker had posted harassment allegations on the school's website. It has nothing to do with military or diplomatic events.",
    },
    why: {
      ko: "판정은 독립 매체 수로 센 값이라 그대로입니다. 틀린 곳은 이 기사를 지정학 속보로 분류한 단계입니다. 속보 목록의 분류가 느슨해서 같은 응답에 항공사 재취항, 약값, 유가 전망 기사도 들어 있었습니다.",
      en: "The grade itself, counted from independent outlets, was as designed. The mistake is earlier: the story was classed as a geopolitical alert. The alert list's classification is loose, and the same response also held an airline relaunch, a drug-price story and an oil-price forecast.",
    },
    action: {
      ko: "첫 화면 카드는 제목과 요약에 군사·외교·제재·해상 위협 낱말이 하나도 없는 기사를 후보에서 빼도록 고치는 중입니다. 후보가 모두 빠지면 예시 카드가 서고 「예시」라고 적습니다. 지구본의 속보창은 같은 분류를 쓰고 있어서 아직 그대로입니다.",
      en: "The first-screen card is being changed to drop any story whose title and summary contain no military, diplomatic, sanctions or maritime-threat word. If every candidate is dropped, the example card appears and is labelled as an example. The alert panel on the globe uses the same classification and has not changed yet.",
    },
  },
];

export const CORRECTION_STATUS_LABEL: Record<CorrectionStatus, { ko: string; en: string }> = {
  fixing: { ko: "고치는 중", en: "Being fixed" },
  fixed: { ko: "고침", en: "Fixed" },
};
