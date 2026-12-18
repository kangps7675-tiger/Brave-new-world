import { authorizeCronRequest, unauthorizedResponse } from "@/lib/auth/cronAuth";

const CASE_EDITOR_KEYS = ["CASE_EDITOR_SECRET"] as const;

/** 사건 파일 쓰기 API — Authorization: Bearer <CASE_EDITOR_SECRET> */
export function authorizeCaseEditor(request: Request): boolean {
  return authorizeCronRequest(request, CASE_EDITOR_KEYS);
}

/**
 * 편집자 비밀 키가 실제로 설정돼 있는지.
 * authorizeCaseEditor는 로컬·개발에서 시크릿이 비면 통과하는데, 사건 목록 읽기처럼
 * 개발 기본값으로도 열리면 안 되는 경로는 이 검사를 앞에 둔다(fail-closed).
 */
export function hasCaseEditorSecret(): boolean {
  return Boolean(process.env.CASE_EDITOR_SECRET?.trim());
}

export { unauthorizedResponse };
