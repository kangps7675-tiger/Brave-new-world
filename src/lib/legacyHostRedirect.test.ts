import { afterEach, describe, expect, it } from "vitest";
import { legacyRedirectTarget } from "./legacyHostRedirect";
import { SITE_URL } from "./siteUrl";

const base = { method: "GET", hostname: "conflict-view.vercel.app", pathname: "/", search: "" };

describe("legacyRedirectTarget", () => {
  afterEach(() => {
    delete process.env.LEGACY_HOST_REDIRECT;
  });

  it("옛 주소의 페이지 요청은 새 주소로, 경로와 쿼리를 붙여 넘긴다", () => {
    expect(legacyRedirectTarget({ ...base, pathname: "/korea", search: "?tab=1" })).toBe(`${SITE_URL}/korea?tab=1`);
    expect(legacyRedirectTarget({ ...base, method: "HEAD" })).toBe(`${SITE_URL}/`);
  });

  it("/api는 넘기지 않는다", () => {
    expect(legacyRedirectTarget({ ...base, pathname: "/api/news-stream" })).toBeNull();
    expect(legacyRedirectTarget({ ...base, pathname: "/api" })).toBeNull();
  });

  it("쓰기 요청은 넘기지 않는다", () => {
    expect(legacyRedirectTarget({ ...base, method: "POST", pathname: "/korea" })).toBeNull();
  });

  it("옛 도메인 verdictglobe.com은 www 포함 새 주소로 넘긴다", () => {
    expect(legacyRedirectTarget({ ...base, hostname: "verdictglobe.com", pathname: "/korea", search: "?tab=1" })).toBe(
      `${SITE_URL}/korea?tab=1`,
    );
    expect(legacyRedirectTarget({ ...base, hostname: "www.verdictglobe.com" })).toBe(`${SITE_URL}/`);
    expect(legacyRedirectTarget({ ...base, hostname: "verdictglobe.com", pathname: "/api/news-stream" })).toBeNull();
  });

  it("새 주소·미리보기 주소는 건드리지 않는다", () => {
    expect(legacyRedirectTarget({ ...base, hostname: "www.crosscheckglobe.com" })).toBeNull();
    expect(legacyRedirectTarget({ ...base, hostname: "crosscheckglobe.com" })).toBeNull();
    expect(legacyRedirectTarget({ ...base, hostname: "brave-new-world-git-dev-x.vercel.app" })).toBeNull();
  });

  it("LEGACY_HOST_REDIRECT=off면 끈다", () => {
    process.env.LEGACY_HOST_REDIRECT = "off";
    expect(legacyRedirectTarget(base)).toBeNull();
  });
});
