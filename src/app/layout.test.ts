import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// next/font/local 은 Next 빌드 밖에서 부르면 throw 하므로 테스트에서는 빈 객체를 돌려준다.
vi.mock("next/font/local", () => ({
  default: () => ({ variable: "--font-mock" }),
}));

import { VerificationMeta } from "next/dist/lib/metadata/generate/basic";
import { resolveVerification } from "next/dist/lib/metadata/resolvers/resolve-basics";
import { metadata } from "./layout";

const NAVER_SITE_VERIFICATION = "67452f579aeb23d372de82ab285d6bac53d8fbc1";

describe("layout metadata — 네이버 서치어드바이저 소유확인", () => {
  it("verification.other 에 naver-site-verification 토큰을 싣는다", () => {
    const other = metadata.verification?.other as Record<string, string> | undefined;
    expect(other?.["naver-site-verification"]).toBe(NAVER_SITE_VERIFICATION);
  });

  it("Next 메타 렌더러가 소유확인 태그를 그대로 출력한다", () => {
    const html = renderToStaticMarkup(
      createElement(VerificationMeta, {
        verification: resolveVerification(metadata.verification),
      }),
    );
    expect(html).toContain(
      `<meta name="naver-site-verification" content="${NAVER_SITE_VERIFICATION}"/>`,
    );
  });
});
