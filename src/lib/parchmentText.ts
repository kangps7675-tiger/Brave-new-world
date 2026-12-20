/**
 * 양피지·속보 상세에 글자로 놓이는 문장에서 생 URL 문자열을 걷어 낸다.
 *
 * 주소는 본문 글자가 아니라 「원문 열기」/「Open Source」 버튼의 href로만 나간다.
 * `splitLiveuaTitleBody`는 제목에 붙은 URL을 본문 끝에 다시 붙이므로(원문 추적용),
 * 그 값을 그대로 그리면 양피지 위에 `https://…`가 줄줄이 보인다.
 */
const RAW_URL_RE = /(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;

export function stripRawUrls(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  return (
    raw
      // 주소 뒤에 붙은 문장부호·닫는 괄호는 URL이 아니라 본문의 것이다
      .replace(RAW_URL_RE, (match) => /[),.;:!?\]}]+$/.exec(match)?.[0] ?? " ")
      .replace(/[ \t]+([.,;:!?])/g, "$1")
      // 주소만 남아 있던 괄호("( )"·"[ ]")는 빈 괄호로 남기지 않는다
      .replace(/\(\s*\)/g, "")
      .replace(/\[\s*\]/g, "")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n[ \t]+/g, "\n")
      .replace(/[ \t]{2,}/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}
