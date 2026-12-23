/**
 * 자동화 스캐너 프로브·과대 요청 본문 1차 방어.
 *
 * 미들웨어에서 가장 먼저 도는 가벼운 검사만 둔다. 경로를 정규식으로 훑고
 * Content-Length 헤더만 보므로 본문을 읽지 않는다.
 */

/** 스캐너가 흔히 훑는 민감 파일·CMS·관리 엔드포인트 */
const SCANNER_PATH_PATTERNS: readonly RegExp[] = [
  // dotfile·비밀 설정 파일 (.env, .git/config, .aws/credentials 등)
  /(?:^|\/)\.(?:env|git|svn|hg|aws|ssh|docker|htaccess|htpasswd|ds_store|idea|vscode|npmrc|pypirc|bash_history|zsh_history)(?:[./_-]|$)/i,
  // WordPress·PHP 스캐너
  /^\/wp-(?:admin|login|content|includes|config|json)(?:[./_-]|$)/i,
  /^\/xmlrpc\.php(?:$|\/)/i,
  /^\/phpinfo(?:\.php)?(?:$|\/)/i,
  /^\/phpmyadmin(?:$|\/)/i,
  /^\/pma(?:$|\/)/i,
  // 서버 프레임워크 관리·진단 엔드포인트
  /^\/actuator(?:$|\/)/i,
  /^\/cgi-bin(?:$|\/)/i,
  /^\/vendor\/phpunit(?:$|\/)/i,
  /^\/server-status(?:$|\/)/i,
  /^\/solr(?:$|\/)/i,
  /^\/manager\/html(?:$|\/)/i,
  /^\/telescope(?:$|\/)/i,
];

/** 상한 — 일반 JSON API 쓰기 요청은 1 MiB 를 넘을 일이 없다 */
export const API_WRITE_BODY_MAX_BYTES = 1024 * 1024;

/**
 * 파일 업로드 예외. 사건 파일 증거 이미지(편집자 전용, Bearer CASE_EDITOR_SECRET)는
 * base64 이미지를 실어 보내므로 1 MiB 를 넘을 수 있다.
 */
const LARGE_BODY_EXEMPT_PATTERNS: readonly RegExp[] = [
  /^\/api\/cases\/[^/]+\/evidence-image$/,
];

const WRITE_BODY_METHODS = new Set(["POST", "PUT", "PATCH"]);

function decodePathRepeatedly(raw: string): string {
  let current = raw;
  for (let i = 0; i < 3; i += 1) {
    let next: string;
    try {
      next = decodeURIComponent(current);
    } catch {
      break;
    }
    if (next === current) break;
    current = next;
  }
  return current;
}

/** `..` 경로 탐색·백슬래시 우회·널바이트가 섞였는가 */
export function isPathTraversalProbe(pathname: string): boolean {
  const decoded = decodePathRepeatedly(pathname);
  for (const candidate of [pathname, decoded]) {
    if (!candidate) continue;
    if (candidate.includes("\0")) return true;
    const normalized = candidate.replace(/\\/g, "/");
    if (normalized.split("/").includes("..")) return true;
  }
  return false;
}

/** 민감 파일·스캐너 경로이거나 경로 탐색인가 */
export function isScannerProbePath(pathname: string): boolean {
  if (!pathname) return false;
  if (isPathTraversalProbe(pathname)) return true;
  const decoded = decodePathRepeatedly(pathname).replace(/\\/g, "/");
  return SCANNER_PATH_PATTERNS.some((pattern) => pattern.test(pathname) || pattern.test(decoded));
}

/** 스캐너 프로브 응답 — 403 + no-store */
export function scannerBlockedResponse(): Response {
  return Response.json(
    { error: "forbidden" },
    {
      status: 403,
      headers: {
        "Cache-Control": "no-store",
        "X-Security-Guard": "path-probe",
      },
    },
  );
}

/**
 * `/api/*` 쓰기 요청의 선언된 본문 크기가 상한을 넘는가.
 * Content-Length 가 없으면(청크 전송) 여기서는 판단하지 않는다.
 */
export function isApiWriteBodyTooLarge(
  pathname: string,
  method: string,
  contentLength: string | null,
): boolean {
  if (!WRITE_BODY_METHODS.has(method.toUpperCase())) return false;
  if (pathname !== "/api" && !pathname.startsWith("/api/")) return false;
  if (LARGE_BODY_EXEMPT_PATTERNS.some((pattern) => pattern.test(pathname))) return false;
  if (!contentLength) return false;
  const declared = Number(contentLength);
  if (!Number.isFinite(declared)) return false;
  return declared > API_WRITE_BODY_MAX_BYTES;
}

/** 과대 본문 응답 — 413 + no-store */
export function payloadTooLargeResponse(): Response {
  return Response.json(
    {
      error: "payload_too_large",
      limitBytes: API_WRITE_BODY_MAX_BYTES,
    },
    {
      status: 413,
      headers: {
        "Cache-Control": "no-store",
        "X-Security-Guard": "payload-cap",
      },
    },
  );
}
