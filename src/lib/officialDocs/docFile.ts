/**
 * 공식 문서 원본 파일을 화면에 띄울 때 쓰는 두 가지 순수 함수.
 *
 *  - `docFileLinks` — 어디로 열어 줄지(우리 보관본 / 발행처 페이지 / 발행처 PDF / 웹 아카이브).
 *    원문을 보여 주는 칸(큰 화면 리더, 묶인 자료 목록)이 같은 규칙을 쓰도록 한 곳에 모은다.
 *  - `docFileHeaders` — 우리가 보관한 PDF를 내려줄 때의 응답 헤더.
 *    같은 사이트 안의 `<iframe>`에서 읽으려면 `frame-ancestors`/`X-Frame-Options`가 self 여야 한다.
 *    전역 `X-Frame-Options: DENY`(next.config.mjs)는 다른 사이트가 우리 화면을 감싸는 것을 막는
 *    설정이라 여기서도 `SAMEORIGIN`까지만 연다.
 */

export type DocFileLinkInput = {
  id: string;
  url?: string | null;
  pdfUrl?: string | null;
  archiveUrl?: string | null;
  /** 우리 서버에서 직접 띄워도 되는 발행처인가 */
  fileAvailable?: boolean;
  /** 기관이 올린 파일이 아니라 우리가 웹페이지를 PDF로 찍은 사본인가 */
  fileRendered?: boolean;
};

export type DocFileLinks = {
  /** 우리 서버가 보관한 원본 파일(PDF) 경로. 비어 있으면 우리 보관본을 띄울 수 없다 */
  savedFile: string;
  /** 발행처 문서 페이지 */
  publisherPage: string;
  /** 발행처가 올린 원문 PDF(페이지와 다른 주소일 때만) */
  publisherPdf: string;
  /** 웹 아카이브(archive.org) 보관본 */
  archive: string;
  /** 우리가 웹페이지를 PDF로 찍어 둔 사본인지 */
  rendered: boolean;
};

export function docFileLinks(doc: DocFileLinkInput): DocFileLinks {
  const publisherPage = doc.url?.trim() ?? "";
  const pdfUrl = doc.pdfUrl?.trim() ?? "";
  return {
    savedFile: doc.fileAvailable ? `/api/official-docs/file/${doc.id}` : "",
    publisherPage,
    publisherPdf: pdfUrl && pdfUrl !== publisherPage ? pdfUrl : "",
    archive: doc.archiveUrl?.trim() ?? "",
    rendered: Boolean(doc.fileRendered),
  };
}

export type DocFileHeaderInput = {
  id: string;
  /** 발행처 원문 주소(추적용 헤더) */
  url: string;
  /** 파일 SHA-256 — 우리가 받은 그 파일이라는 표시 */
  sha256: string;
};

export function docFileHeaders(input: DocFileHeaderInput): Record<string, string> {
  return {
    "Content-Type": "application/pdf",
    "Content-Disposition": `inline; filename="${input.id}.pdf"`,
    "X-Content-Type-Options": "nosniff",
    "X-Original-Url": encodeURI(input.url),
    ETag: `"${input.sha256}"`,
    "Cache-Control": "public, max-age=86400, immutable",
    "Accept-Ranges": "bytes",
    // 같은 사이트의 <iframe>에서는 열린다. 다른 사이트가 감싸는 것은 계속 막는다.
    "X-Frame-Options": "SAMEORIGIN",
    "Content-Security-Policy": "frame-ancestors 'self'",
  };
}
