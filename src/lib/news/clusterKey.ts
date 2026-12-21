/**
 * 같은 사건으로 묶는 열쇠 — 속보 판정(배지)과 사건 배지 적중률 기록이 같은 함수를 쓴다.
 *
 * 제목에서 4글자 넘는 낱말을 앞쪽부터 최대 6개 골라 정렬해 잇는다. 소문자·영숫자만 남기므로
 * 번역 전 원문(영어) 제목으로 계산해야 배지 계산(`pipeline.ts`)과 값이 같아진다.
 */
export function newsClusterKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3)
    .slice(0, 6)
    .sort()
    .join("-");
}
