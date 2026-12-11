/**
 * 이메일 신청 폼의 봇 걸러내기용 숨은 칸.
 *
 * 이름이 `company`면 삼성 인터넷·크롬이 프로필의 회사명을 이 칸에 채워 넣는다. 값이 비어 있지
 * 않으니 서버의 스팸 필터(`company.trim() !== ""`)에 걸리고, 신청은 `200 ok`로 끝나는데
 * 메일은 가지 않는다. 그래서 자동완성이 알아보지 못할 이름을 쓰고, 칸에 든 값은 지금처럼
 * 서버의 `company` 필드로 보낸다(서버·기존 테스트는 그대로 둔다).
 *
 * `company`·`organization`·`name`·`email` 같은 흔한 이름은 자동완성 휴리스틱이 먼저 본다.
 * `cv_hp_ref`는 그 목록과 겹치지 않고, 아래 속성은 비밀번호 관리자와 자동완성을 한 번 더 막는다.
 */
export const EMAIL_HONEYPOT_FIELD = "cv_hp_ref";

export const EMAIL_HONEYPOT_PROPS = {
  type: "text",
  name: EMAIL_HONEYPOT_FIELD,
  // `off`는 모바일 브라우저가 무시한다. `new-password`는 자동완성 후보에서 빼는 값으로 통한다.
  autoComplete: "new-password",
  tabIndex: -1,
  "aria-hidden": "true",
  "data-lpignore": "true",
  "data-1p-ignore": "true",
  "data-bwignore": "true",
} as const;
