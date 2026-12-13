/**
 * 지구본 마커 문구의 화면 언어 정리.
 *
 * 마커 제목은 화면 문구가 아니라 자료(RSS·GDELT 원문)에서 온다. 그래서 EN 화면에도
 * 한국어 칸이 그대로 남는다 — 2026-12-13 실서버 EN 토글에서 마커 목록에
 * `[북한단신] 전국 370여개 농장에…`(연합뉴스 원문)와
 * `우크라이나 지정학 긴장 · 무력 충돌 · RUS · …`(인제스트 워커가 만든 GDELT 지명 라벨)가
 * 섞여 나왔다.
 *
 * 번역은 서버(`ensureEnglishNewsPayload`)가 맡고, 여기서는 번역이 끝내 오지 않은
 * 조각을 화면에 남기지 않는 마지막 그물만 친다.
 */

const HANGUL = /[\uac00-\ud7a3]/;

/** 한글이 한 글자라도 들어 있는가 */
export function hasHangul(text: string | null | undefined): boolean {
  return Boolean(text && HANGUL.test(text));
}

/**
 * 그 문구가 한글로만 되어 있는가.
 * `isMostlyKorean`(@/lib/koreanTranslate)과 같은 비율 기준을 쓰되, 이 파일은
 * 번역기·공급자 모듈을 끌어오지 않게 따로 둔다(지구본 화면 번들).
 */
export function mostlyKorean(text: string | null | undefined): boolean {
  const compact = (text ?? "").replace(/\s+/g, "");
  if (!compact) return false;
  const hangul = (compact.match(/[\uac00-\ud7a3]/g) || []).length;
  const latin = (compact.match(/[a-zA-Z]/g) || []).length;
  if (latin / compact.length >= 0.45) return false;
  return hangul / compact.length >= 0.28;
}

/**
 * ` · `로 이어 붙인 라벨에서 한글 조각만 걷어낸다.
 *
 * GDELT 지명 라벨은 인제스트 워커가 한국어로 붙인다(`우크라이나 지정학 긴장 · 무력 충돌 · RUS`).
 * EN 화면에서는 한국어 조각을 떼고 남는 것(행위자 코드 · 기사 제목)만 쓴다.
 * 남는 조각이 없으면 빈 문자열 — 부르는 쪽이 마커를 건너뛴다.
 */
export function dropKoreanSegments(text: string | null | undefined): string {
  return (text ?? "")
    .split(" · ")
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0 && !mostlyKorean(seg))
    .join(" · ");
}
